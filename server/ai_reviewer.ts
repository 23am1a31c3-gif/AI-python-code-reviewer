import { GoogleGenAI } from "@google/genai";
import type { AiReviewResult, Finding, StaticAnalysisResult } from "./types.ts";

let cachedClient: GoogleGenAI | null = null;
let cachedKey = "";

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
  if (!apiKey) return null;
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

const REVIEW_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    summary: {
      type: "string",
      description: "Plain-English summary (2-3 sentences) of code quality, main risks, and overall maintainability.",
    },
    ai_score: {
      type: "integer",
      description: "Estimated overall code quality score from 0 to 100 based on correctness, security, and maintainability.",
    },
    findings: {
      type: "array",
      description: "Additional AI-identified issues or clear plain-English reviews (avoid duplicating static findings verbatim; focus on deeper logic bugs, security context, and architecture).",
      items: {
        type: "object",
        properties: {
          severity: {
            type: "string",
            enum: ["error", "warning", "suggestion"],
          },
          category: {
            type: "string",
            enum: ["syntax", "security", "bug", "quality", "optimization"],
          },
          line: {
            type: "integer",
            description: "1-based line number if tied to a specific line, or 0 if file-level.",
          },
          title: { type: "string" },
          explanation: { type: "string" },
          suggested_fix: { type: "string" },
        },
        required: ["severity", "category", "line", "title", "explanation", "suggested_fix"],
      },
    },
    optimizations: {
      type: "array",
      items: { type: "string" },
      description: "Concrete performance, readability, and Pythonic optimization recommendations.",
    },
    corrected_code: {
      type: "string",
      description: "Clean, complete, corrected and improved version of the submitted Python code preserving intended behavior.",
    },
  },
  required: ["summary", "ai_score", "findings", "optimizations", "corrected_code"],
};

export async function runGeminiReview(
  sourceCode: string,
  filename: string,
  staticResult: StaticAnalysisResult
): Promise<AiReviewResult> {
  const client = getGeminiClient();
  if (!client) {
    return {
      ok: false,
      error: "GEMINI_API_KEY is not configured. Showing confirmed static analysis results only.",
    };
  }

  const staticDigest = staticResult.findings
    .slice(0, 15)
    .map(
      (f) => `- [${f.severity.toUpperCase()} ${f.code}] L${f.line ?? 0}: ${f.title}`
    )
    .join("\n");

  const prompt = [
    `File: ${filename}`,
    "Confirmed static findings:",
    staticDigest || "None (static checks alone do not guarantee safety).",
    "Code:",
    "```python",
    sourceCode,
    "```",
    "Return JSON: concise 2-sentence summary, integer ai_score (0-100), up to 6 distinct high-value findings (line=0 if file-level), 3-4 short optimizations, and corrected_code preserving intent.",
  ].join("\n");

  const AI_TIMEOUT_MS = 20_000;
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const requestPromise = client.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "You are CodeGuard AI, a concise senior Python code reviewer. Explain issues in plain English without unnecessary verbosity. Never claim code is completely bug-free or secure. Always provide safe, parameterized Python 3 fixes.",
      input: prompt,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: REVIEW_RESPONSE_SCHEMA,
      },
      generation_config: {
        thinking_level: "minimal",
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("AI_TIMEOUT")), AI_TIMEOUT_MS);
    });

    const interaction = await Promise.race([requestPromise, timeoutPromise]);
    if (timer) clearTimeout(timer);

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return {
        ok: false,
        error: "Gemini returned an empty response. Showing confirmed static analysis results only.",
      };
    }

    const parsed = JSON.parse(rawText) as {
      summary?: string;
      ai_score?: number;
      findings?: Array<{
        severity?: string;
        category?: string;
        line?: number;
        title?: string;
        explanation?: string;
        suggested_fix?: string;
      }>;
      optimizations?: string[];
      corrected_code?: string;
    };

    const allowedSeverity = new Set(["error", "warning", "suggestion"]);
    const allowedCategory = new Set(["syntax", "security", "bug", "quality", "optimization"]);

    const normalizedFindings: Finding[] = (parsed.findings ?? [])
      .slice(0, 12)
      .map((item, idx) => ({
        id: `ai-${idx + 1}`,
        source: "ai",
        tool: "Gemini AI",
        code: `AI${String(idx + 1).padStart(3, "0")}`,
        severity: allowedSeverity.has(item.severity ?? "")
          ? (item.severity as Finding["severity"])
          : "suggestion",
        category: allowedCategory.has(item.category ?? "")
          ? (item.category as Finding["category"])
          : "quality",
        line: typeof item.line === "number" && item.line > 0 ? Math.floor(item.line) : null,
        column: null,
        title: String(item.title || "AI Review Recommendation").slice(0, 140),
        explanation: String(item.explanation || "").slice(0, 800),
        suggested_fix: String(item.suggested_fix || "").slice(0, 800),
      }));

    const aiScore =
      typeof parsed.ai_score === "number" && Number.isFinite(parsed.ai_score)
        ? Math.max(0, Math.min(100, Math.round(parsed.ai_score)))
        : staticResult.static_score;

    const optimizations = (parsed.optimizations ?? [])
      .map((s) => String(s).trim())
      .filter(Boolean)
      .slice(0, 10);

    return {
      ok: true,
      summary: String(parsed.summary || "AI review completed.").trim(),
      ai_score: aiScore,
      findings: normalizedFindings,
      optimizations,
      corrected_code: String(parsed.corrected_code || sourceCode),
    };
  } catch (err: unknown) {
    if (timer) clearTimeout(timer);
    const message = err instanceof Error ? err.message : "Unknown Gemini API error";
    const statusText = message.toLowerCase();
    let friendly = "Gemini AI review is temporarily unavailable. Showing confirmed static analysis results only.";
    if (message === "AI_TIMEOUT") {
      friendly = "Gemini AI took too long to respond (20s limit). Showing confirmed static analysis results only.";
    } else if (statusText.includes("403") || statusText.includes("permission") || statusText.includes("api_key")) {
      friendly = "Gemini API key was rejected. Check Settings > Secrets. Showing static analysis results only.";
    } else if (statusText.includes("429") || statusText.includes("quota") || statusText.includes("resource_exhausted")) {
      friendly = "Gemini API rate limit reached. Showing confirmed static analysis results only.";
    }
    return { ok: false, error: friendly };
  }
}
