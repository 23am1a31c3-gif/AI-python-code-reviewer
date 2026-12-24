import { useState } from "react";
import { ArrowLeft, Check, Copy, Download, Trash2 } from "lucide-react";
import { formatDateTime } from "../lib/api.ts";
import type { Finding, ReviewRecord } from "../types.ts";

interface ReportViewProps {
  review: ReviewRecord;
  onBack: () => void;
  onNewReview: () => void;
  onDelete: (id: number) => Promise<void>;
}

type ReportTab = "all" | "static" | "ai" | "code" | "optimizations";

export function ReportView({ review, onBack, onNewReview, onDelete }: ReportViewProps) {
  const [tab, setTab] = useState<ReportTab>("all");
  const [copied, setCopied] = useState(false);
  const [compareMode, setCompareMode] = useState<"corrected" | "split">("corrected");
  const [deleting, setDeleting] = useState(false);

  async function handleCopyCorrected(): Promise<void> {
    try {
      await navigator.clipboard.writeText(review.corrected_code || review.source_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard fallback ignored if blocked by browser policy
    }
  }

  function handleDownloadCorrected(): void {
    const base = review.filename.replace(/\.py$/i, "") || "codeguard";
    const blob = new Blob([review.corrected_code || review.source_code], {
      type: "text/x-python;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${base}_corrected.py`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleDeleteClick(): Promise<void> {
    setDeleting(true);
    try {
      await onDelete(review.id);
    } finally {
      setDeleting(false);
    }
  }

  const allFindings = [...review.static_findings, ...review.ai_findings];
  const scoreTone =
    review.quality_score >= 80
      ? "text-emerald-400"
      : review.quality_score >= 55
      ? "text-amber-400"
      : "text-red-400";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to history</span>
          </button>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 truncate">
            {review.title}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
            <span className="font-mono text-slate-300">{review.filename}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatDateTime(review.created_at)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {review.analysis_mode === "static_and_ai"
                ? "Static Analysis + Gemini AI"
                : "Static Analysis Only"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadCorrected}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-700 hover:border-slate-500 bg-[#0f172a] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download .py</span>
          </button>
          <button
            type="button"
            onClick={handleDeleteClick}
            disabled={deleting}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-800 hover:border-red-700/70 bg-[#0f172a] text-xs font-medium text-slate-300 hover:text-red-300 transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{deleting ? "Deleting..." : "Delete"}</span>
          </button>
          <button
            type="button"
            onClick={onNewReview}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition-colors whitespace-nowrap"
          >
            New Review
          </button>
        </div>
      </div>

      {/* Honest static analysis disclaimer */}
      <div className="px-4 py-3 rounded-lg bg-[#0f192d] border border-slate-800 text-xs text-slate-300 leading-relaxed">
        Confirmed static findings come directly from Python AST and quality rules; AI suggestions
        are generated separately by Gemini. Passing static checks does not guarantee code is free of
        logic bugs or security vulnerabilities.
      </div>

      {review.ai_error && (
        <div className="px-4 py-3 rounded-lg bg-amber-950/30 border border-amber-800/60 text-xs text-amber-200">
          {review.ai_error}
        </div>
      )}

      {/* 4-column flat summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-800 rounded-xl bg-[#0f172a] overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
        <div className="p-5">
          <div className="text-xs text-slate-400">Overall Quality Score</div>
          <div className={`text-3xl font-semibold font-mono tabular-nums mt-1.5 ${scoreTone}`}>
            {review.quality_score}
            <span className="text-base font-normal text-slate-500">/100</span>
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            Static base: {review.static_score}/100
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-400">Errors</div>
          <div className="text-3xl font-semibold font-mono tabular-nums text-red-400 mt-1.5">
            {review.errors_count}
          </div>
          <div className="text-xs text-slate-500 mt-1">Syntax, security, critical bugs</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-400">Warnings</div>
          <div className="text-3xl font-semibold font-mono tabular-nums text-amber-400 mt-1.5">
            {review.warnings_count}
          </div>
          <div className="text-xs text-slate-500 mt-1">Reliability and unused code</div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-400">Suggestions</div>
          <div className="text-3xl font-semibold font-mono tabular-nums text-slate-100 mt-1.5">
            {review.suggestions_count}
          </div>
          <div className="text-xs text-slate-500 mt-1">Style and maintainability</div>
        </div>
      </div>

      {/* Executive Summary */}
      <div className="p-5 rounded-xl bg-[#0f172a] border border-slate-800 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-100">Review Summary</h2>
          <div className="text-xs text-slate-400 font-mono tabular-nums">
            {review.metrics.total_lines} lines · {review.metrics.functions_count} funcs ·{" "}
            {review.metrics.classes_count} classes · max depth {review.metrics.max_nesting}
          </div>
        </div>
        <p className="text-sm text-slate-300 leading-relaxed">{review.summary}</p>
      </div>

      {/* Interactive section tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#0f172a] border border-slate-800 rounded-lg overflow-x-auto">
        {(
          [
            ["all", `All Issues (${allFindings.length})`],
            ["static", `Static Findings (${review.static_findings.length})`],
            ["ai", `AI Suggestions (${review.ai_findings.length})`],
            ["code", "Corrected Code"],
            ["optimizations", `Optimizations (${review.optimizations.length})`],
          ] as Array<[ReportTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === id ? "bg-blue-600 text-white" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Findings panels */}
      {(tab === "all" || tab === "static") && (
        <section className="rounded-xl bg-[#0f172a] border border-slate-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">
              Confirmed Static Analysis Findings
            </h3>
            <span className="text-xs text-slate-400 tabular-nums">
              Python AST &amp; Quality Rules · {review.static_findings.length} item(s)
            </span>
          </div>
          <FindingList
            findings={review.static_findings}
            emptyMessage="No static rule violations were triggered. Continue inspecting business logic and edge cases manually."
          />
        </section>
      )}

      {(tab === "all" || tab === "ai") && (
        <section className="rounded-xl bg-[#0f172a] border border-slate-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">
              AI-Generated Suggestions
            </h3>
            <span className="text-xs text-slate-400 tabular-nums">
              Google Gemini · {review.ai_findings.length} item(s)
            </span>
          </div>
          <FindingList
            findings={review.ai_findings}
            emptyMessage={
              review.analysis_mode === "static_only"
                ? "AI review was not run for this submission. Static analysis findings are shown above."
                : "Gemini did not report additional issues beyond the static findings."
            }
          />
        </section>
      )}

      {(tab === "all" || tab === "code") && (
        <section className="rounded-xl bg-[#0f172a] border border-slate-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">Corrected Python Code</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {review.analysis_mode === "static_and_ai"
                  ? "Generated by Gemini AI to address reported issues while preserving intent."
                  : "Showing original source because AI refactoring was unavailable."}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#090f1c] border border-slate-800">
                <button
                  type="button"
                  onClick={() => setCompareMode("corrected")}
                  className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap ${
                    compareMode === "corrected"
                      ? "bg-slate-700 text-slate-100"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Corrected
                </button>
                <button
                  type="button"
                  onClick={() => setCompareMode("split")}
                  className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap ${
                    compareMode === "split"
                      ? "bg-slate-700 text-slate-100"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Compare
                </button>
              </div>
              <button
                type="button"
                onClick={handleCopyCorrected}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied" : "Copy Code"}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCorrected}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .py</span>
              </button>
            </div>
          </div>

          {compareMode === "split" ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
              <div>
                <div className="px-4 py-2 text-xs text-slate-400 bg-[#0b1220] border-b border-slate-800">
                  Original ({review.filename})
                </div>
                <pre className="p-4 overflow-x-auto bg-[#070d19] font-mono text-[12.5px] leading-6 text-slate-300 max-h-[460px]">
                  <code>{review.source_code}</code>
                </pre>
              </div>
              <div>
                <div className="px-4 py-2 text-xs text-blue-300 bg-[#0b1220] border-b border-slate-800">
                  Corrected version
                </div>
                <pre className="p-4 overflow-x-auto bg-[#070d19] font-mono text-[12.5px] leading-6 text-slate-100 max-h-[460px]">
                  <code>{review.corrected_code || review.source_code}</code>
                </pre>
              </div>
            </div>
          ) : (
            <pre className="p-5 overflow-x-auto bg-[#070d19] font-mono text-[13px] leading-6 text-slate-100 max-h-[520px]">
              <code>{review.corrected_code || review.source_code}</code>
            </pre>
          )}
        </section>
      )}

      {(tab === "all" || tab === "optimizations") && (
        <section className="p-6 rounded-xl bg-[#0f172a] border border-slate-800">
          <h3 className="text-sm font-semibold text-slate-100 mb-3">
            Optimization Recommendations
          </h3>
          {review.optimizations.length === 0 ? (
            <p className="text-sm text-slate-400">No additional optimization notes recorded.</p>
          ) : (
            <ol className="space-y-2.5 text-sm text-slate-300 list-decimal list-inside leading-relaxed">
              {review.optimizations.map((tip, idx) => (
                <li key={idx}>{tip}</li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}

function FindingList({
  findings,
  emptyMessage,
}: {
  findings: Finding[];
  emptyMessage: string;
}) {
  if (findings.length === 0) {
    return <p className="px-6 py-8 text-sm text-slate-400">{emptyMessage}</p>;
  }

  return (
    <div className="divide-y divide-slate-800/90">
      {findings.map((f) => {
        const sevClass =
          f.severity === "error"
            ? "text-red-400"
            : f.severity === "warning"
            ? "text-amber-400"
            : "text-blue-400";
        const sevLabel =
          f.severity === "error"
            ? "Error"
            : f.severity === "warning"
            ? "Warning"
            : "Suggestion";

        return (
          <div key={f.id} className="px-6 py-4 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
              <span className={`font-semibold ${sevClass}`}>{sevLabel}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="font-mono text-slate-400">
                {f.tool} {f.code}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-400 capitalize">{f.category}</span>
              {f.line !== null && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-mono text-slate-300 tabular-nums">Line {f.line}</span>
                </>
              )}
            </div>
            <h4 className="text-sm font-semibold text-slate-100">{f.title}</h4>
            <p className="text-sm text-slate-300 leading-relaxed">{f.explanation}</p>
            <p className="text-xs text-blue-300 pt-0.5 leading-relaxed">
              Suggested solution: {f.suggested_fix}
            </p>
          </div>
        );
      })}
    </div>
  );
}
