import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import express, { type NextFunction, type Request, type Response } from "express";
import { createServer as createViteServer } from "vite";
import { runGeminiReview } from "./server/ai_reviewer.ts";
import {
  createSession,
  createUser,
  deleteReviewForUser,
  getDashboardData,
  getReviewForUser,
  getSessionUser,
  getUserByEmail,
  listReviewsForUser,
  revokeSession,
  saveReview,
  verifyPassword,
} from "./server/db.ts";
import { buildFlaskProjectZip, getFlaskBundleFiles } from "./server/flask_bundle.ts";
import type { PublicUser, StaticAnalysisResult } from "./server/types.ts";

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const MAX_CODE_BYTES = 256 * 1024; // 256 KB
const ANALYZER_SCRIPT = path.resolve(process.cwd(), "server", "python_analyzer.py");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface AuthedRequest extends Request {
  user?: PublicUser;
  sessionToken?: string;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token || null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  const user = getSessionUser(token);
  if (!user) {
    res.status(401).json({ error: "Your session has expired. Please sign in again." });
    return;
  }
  req.user = user;
  req.sessionToken = token;
  next();
}

function runPythonStaticAnalyzer(sourceCode: string): Promise<StaticAnalysisResult> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      "python3",
      [ANALYZER_SCRIPT],
      { timeout: 8000, maxBuffer: 2 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          reject(
            new Error(
              stderr?.trim() || err.message || "Static analyzer failed to run."
            )
          );
          return;
        }
        try {
          const parsed = JSON.parse(stdout) as StaticAnalysisResult & { error?: string };
          if (parsed.error) {
            reject(new Error(parsed.error));
            return;
          }
          resolve(parsed);
        } catch {
          reject(new Error("Static analyzer returned malformed output."));
        }
      }
    );

    child.stdin?.write(sourceCode, "utf-8");
    child.stdin?.end();
  });
}

function sanitizeFilename(input: unknown): string {
  const raw = typeof input === "string" ? input.trim() : "";
  if (!raw) return "snippet.py";
  const base = path.basename(raw).replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!base.toLowerCase().endsWith(".py")) {
    return `${base.replace(/\.[^.]*$/, "") || "snippet"}.py`;
  }
  return base.slice(0, 120);
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable("x-powered-by");

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  app.use(express.json({ limit: "512kb" }));

  // Health & runtime capability info (never reveals secret values)
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  // Authentication routes
  app.post("/api/auth/register", async (req, res) => {
    try {
      const fullName = typeof req.body?.full_name === "string" ? req.body.full_name.trim() : "";
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      const password = typeof req.body?.password === "string" ? req.body.password : "";

      if (fullName.length < 2 || fullName.length > 120) {
        res.status(400).json({ error: "Full name must be between 2 and 120 characters." });
        return;
      }
      if (!EMAIL_RE.test(email) || email.length > 180) {
        res.status(400).json({ error: "Please enter a valid email address." });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: "Password must be at least 8 characters long." });
        return;
      }

      if (getUserByEmail(email)) {
        res.status(409).json({ error: "An account with this email already exists." });
        return;
      }

      const user = await createUser(fullName, email, password);
      const session = createSession(user.id);
      res.status(201).json({ token: session.token, user });
    } catch {
      res.status(500).json({ error: "Unable to create account right now." });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      const password = typeof req.body?.password === "string" ? req.body.password : "";

      if (!EMAIL_RE.test(email) || !password) {
        res.status(400).json({ error: "Please enter both your email and password." });
        return;
      }

      const userRow = getUserByEmail(email);
      if (!userRow || !(await verifyPassword(password, userRow.password_hash))) {
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }

      const session = createSession(userRow.id);
      res.json({
        token: session.token,
        user: {
          id: userRow.id,
          full_name: userRow.full_name,
          email: userRow.email,
          created_at: userRow.created_at,
        },
      });
    } catch {
      res.status(500).json({ error: "Unable to sign in right now." });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      revokeSession(token);
    }
    res.json({ ok: true });
  });

  app.get("/api/auth/me", requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  // Protected dashboard summary
  app.get("/api/dashboard", requireAuth, (req: AuthedRequest, res) => {
    try {
      const payload = getDashboardData(req.user!);
      res.json(payload);
    } catch {
      res.status(500).json({ error: "Failed to load dashboard metrics." });
    }
  });

  // Protected review submission & analysis
  app.post("/api/reviews", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const titleRaw = typeof req.body?.title === "string" ? req.body.title.trim() : "";
      const filenameRaw = typeof req.body?.filename === "string" ? req.body.filename.trim() : "";
      const sourceCode = typeof req.body?.source_code === "string" ? req.body.source_code : "";
      const useAi = req.body?.use_ai !== false;

      if (filenameRaw && !filenameRaw.toLowerCase().endsWith(".py")) {
        res.status(400).json({ error: "Only Python (.py) files are supported." });
        return;
      }

      if (!sourceCode.trim()) {
        res.status(400).json({ error: "Please paste Python code or upload a .py file." });
        return;
      }

      if (Buffer.byteLength(sourceCode, "utf-8") > MAX_CODE_BYTES) {
        res.status(400).json({ error: "Submitted Python code exceeds the 256 KB limit." });
        return;
      }

      const title = (titleRaw || (filenameRaw ? filenameRaw.replace(/\.py$/i, "") : "Python Review")).slice(0, 140);
      const filename = sanitizeFilename(filenameRaw || "snippet.py");

      const staticResult = await runPythonStaticAnalyzer(sourceCode);

      let analysisMode: "static_and_ai" | "static_only" = "static_only";
      let aiFindings = [] as typeof staticResult.findings;
      let optimizations: string[] = [];
      let correctedCode = sourceCode;
      let summary = "";
      let overallScore = staticResult.static_score;
      let aiError: string | null = null;

      if (useAi) {
        const aiResult = await runGeminiReview(sourceCode, filename, staticResult);
        if (aiResult.ok) {
          analysisMode = "static_and_ai";
          aiFindings = aiResult.findings ?? [];
          optimizations = aiResult.optimizations ?? [];
          correctedCode = aiResult.corrected_code ?? sourceCode;
          summary =
            aiResult.summary ||
            `Static and AI review completed with a quality score of ${aiResult.ai_score}/100.`;
          overallScore = Math.max(
            0,
            Math.min(
              100,
              Math.round(staticResult.static_score * 0.55 + (aiResult.ai_score ?? staticResult.static_score) * 0.45)
            )
          );
        } else {
          aiError = aiResult.error ?? "AI analysis unavailable. Showing static analysis only.";
          summary = `Static analysis completed with ${staticResult.findings.length} finding(s) and a static quality score of ${staticResult.static_score}/100.`;
          optimizations = buildStaticOptimizationHints(staticResult);
        }
      } else {
        summary = `Static-only analysis completed with ${staticResult.findings.length} finding(s) and a score of ${staticResult.static_score}/100.`;
        optimizations = buildStaticOptimizationHints(staticResult);
      }

      const combined = [...staticResult.findings, ...aiFindings];
      const errorsCount = combined.filter((f) => f.severity === "error").length;
      const warningsCount = combined.filter((f) => f.severity === "warning").length;
      const suggestionsCount = combined.filter((f) => f.severity === "suggestion").length;

      const saved = saveReview({
        user_id: req.user!.id,
        title,
        filename,
        source_code: sourceCode,
        quality_score: overallScore,
        static_score: staticResult.static_score,
        errors_count: errorsCount,
        warnings_count: warningsCount,
        suggestions_count: suggestionsCount,
        analysis_mode: analysisMode,
        summary,
        static_findings: staticResult.findings,
        ai_findings: aiFindings,
        optimizations,
        corrected_code: correctedCode,
        metrics: staticResult.metrics,
        ai_error: aiError,
      });

      res.status(201).json({ review: saved });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unable to complete code analysis.";
      res.status(500).json({ error: msg });
    }
  });

  app.get("/api/reviews", requireAuth, (req: AuthedRequest, res) => {
    try {
      const search = typeof req.query.q === "string" ? req.query.q : undefined;
      const mode = typeof req.query.mode === "string" ? req.query.mode : undefined;
      const reviews = listReviewsForUser(req.user!.id, search, mode);
      res.json({ reviews });
    } catch {
      res.status(500).json({ error: "Failed to load review history." });
    }
  });

  app.get("/api/reviews/:id", requireAuth, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid review ID." });
      return;
    }
    const review = getReviewForUser(id, req.user!.id);
    if (!review) {
      res.status(404).json({ error: "Review not found." });
      return;
    }
    res.json({ review });
  });

  app.delete("/api/reviews/:id", requireAuth, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid review ID." });
      return;
    }
    const deleted = deleteReviewForUser(id, req.user!.id);
    if (!deleted) {
      res.status(404).json({ error: "Review not found." });
      return;
    }
    res.json({ ok: true });
  });

  // Downloadable Flask + SQLite + Bootstrap 5 project source & ZIP
  app.get("/api/flask-project/files", (_req, res) => {
    const files = getFlaskBundleFiles().map((f) => ({
      path: f.path,
      category: f.category,
      description: f.description,
      size: Buffer.byteLength(f.content, "utf-8"),
      content: f.content,
    }));
    res.json({ files });
  });

  app.get("/api/flask-project/zip", async (_req, res) => {
    try {
      const zipBuffer = await buildFlaskProjectZip();
      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="codeguard-ai-flask.zip"'
      );
      res.setHeader("Content-Length", String(zipBuffer.length));
      res.send(zipBuffer);
    } catch {
      res.status(500).json({ error: "Failed to generate Flask project ZIP." });
    }
  });

  // Vite dev middleware or static production build
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  // Error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const msg = err instanceof Error ? err.message : "Unexpected server error.";
    if (res.headersSent) return;
    res.status(500).json({ error: msg });
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CodeGuard AI server running on http://localhost:${PORT}`);
  });
}

function buildStaticOptimizationHints(result: StaticAnalysisResult): string[] {
  const hints: string[] = [];
  const categories = new Set(result.findings.map((f) => f.category));
  if (categories.has("security")) {
    hints.push("Prioritize removing unsafe dynamic execution, SQL string interpolation, and hardcoded secrets before deploying.");
  }
  if (categories.has("bug")) {
    hints.push("Add unit tests covering edge cases around exception handling, mutable defaults, and arithmetic divisors.");
  }
  if (result.metrics.max_nesting > 3) {
    hints.push("Flatten deeply nested conditionals with early returns (guard clauses) to improve readability.");
  }
  if (result.findings.some((f) => f.code === "QUA002" || f.code === "QUA005")) {
    hints.push("Document public functions and classes with concise docstrings and type annotations.");
  }
  if (hints.length === 0) {
    hints.push("Consider enabling Gemini AI review mode for deeper logic checks, refactoring suggestions, and automated code corrections.");
  }
  return hints;
}

startServer().catch((err) => {
  console.error("Failed to start CodeGuard AI server:", err);
  process.exit(1);
});
