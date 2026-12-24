import { useMemo, useRef, useState, type DragEvent, type FormEvent, type KeyboardEvent } from "react";
import { Loader2, Upload, X } from "lucide-react";
import { api } from "../lib/api.ts";
import { PYTHON_SAMPLES } from "../lib/samples.ts";
import type { ReviewRecord } from "../types.ts";

interface NewReviewViewProps {
  geminiConfigured: boolean;
  onReviewCreated: (review: ReviewRecord) => void;
}

const MAX_BYTES = 256 * 1024;

export function NewReviewView({ geminiConfigured, onReviewCreated }: NewReviewViewProps) {
  const [title, setTitle] = useState("");
  const [filename, setFilename] = useState("snippet.py");
  const [sourceCode, setSourceCode] = useState("");
  const [useAi, setUseAi] = useState(geminiConfigured);
  const [dragActive, setDragActive] = useState(false);
  const [submittingMode, setSubmittingMode] = useState<"ai" | "static" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const actualLineCount = useMemo(() => {
    let count = 1;
    for (let i = 0; i < sourceCode.length; i++) {
      if (sourceCode.charCodeAt(i) === 10) count++;
    }
    return count;
  }, [sourceCode]);

  const gutterText = useMemo(() => {
    const rendered = Math.max(15, actualLineCount);
    const lines = new Array<string>(rendered);
    for (let i = 0; i < rendered; i++) {
      lines[i] = String(i + 1);
    }
    return lines.join("\n");
  }, [actualLineCount]);

  function validateAndLoadFile(file: File): void {
    setError(null);
    if (!file.name.toLowerCase().endsWith(".py")) {
      setError("Only Python (.py) files can be uploaded.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("File exceeds the 256 KB maximum upload size.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      setSourceCode(content);
      setFilename(file.name);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.py$/i, "").replace(/[_-]+/g, " "));
      }
    };
    reader.onerror = () => {
      setError("Could not read the selected file.");
    };
    reader.readAsText(file, "utf-8");
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    if (file) validateAndLoadFile(file);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === "Tab") {
      event.preventDefault();
      const target = event.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = `${sourceCode.slice(0, start)}    ${sourceCode.slice(end)}`;
      setSourceCode(updated);
      requestAnimationFrame(() => {
        target.selectionStart = start + 4;
        target.selectionEnd = start + 4;
      });
    }
  }

  async function runAnalysis(includeAi: boolean): Promise<void> {
    setError(null);

    if (!sourceCode.trim()) {
      setError("Paste Python code or upload a .py file before analyzing.");
      return;
    }

    const byteLen = new Blob([sourceCode]).size;
    if (byteLen > MAX_BYTES) {
      setError("Submitted code exceeds the 256 KB limit.");
      return;
    }

    setSubmittingMode(includeAi ? "ai" : "static");
    try {
      const res = await api.submitReview({
        title: title.trim() || filename.replace(/\.py$/i, "") || "Python Review",
        filename: filename.trim() || "snippet.py",
        source_code: sourceCode,
        use_ai: includeAi,
      });
      onReviewCreated(res.review);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Code analysis failed.");
    } finally {
      setSubmittingMode(null);
    }
  }

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    await runAnalysis(useAi);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            New Python Code Review
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Paste Python code or upload a .py file (up to 256 KB). Code is inspected statically and
            never executed on the server.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {PYTHON_SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => {
                setTitle(sample.title);
                setFilename(sample.filename);
                setSourceCode(sample.code);
                setError(null);
              }}
              className="px-3 py-1.5 rounded-md border border-slate-700 hover:border-slate-500 bg-[#0f172a] text-xs font-medium text-slate-300 hover:text-slate-100 transition-colors whitespace-nowrap"
            >
              Load: {sample.label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div
            role="alert"
            className="px-4 py-3 rounded-lg bg-red-950/50 border border-red-800/70 text-sm text-red-200"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5">
            <label htmlFor="review-title" className="block text-xs font-medium text-slate-300 mb-1.5">
              Review title
            </label>
            <input
              id="review-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Auth helper security check"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0f172a] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="review-filename" className="block text-xs font-medium text-slate-300 mb-1.5">
              File name
            </label>
            <input
              id="review-filename"
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder="snippet.py"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0f172a] border border-slate-700 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>

          <div className="lg:col-span-4">
            <span className="block text-xs font-medium text-slate-300 mb-1.5">
              Upload Python file (.py)
            </span>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`h-[42px] px-3.5 rounded-lg border border-dashed flex items-center justify-center gap-2 text-xs cursor-pointer transition-colors ${
                dragActive
                  ? "border-blue-400 bg-blue-950/30 text-blue-200"
                  : "border-slate-600 bg-[#0f172a] text-slate-300 hover:border-slate-500"
              }`}
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Browse or drop .py file (max 256 KB)</span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".py"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) validateAndLoadFile(file);
                e.target.value = "";
              }}
            />
          </div>
        </div>

        {/* Monospace line-numbered code editor */}
        <div className="rounded-xl border border-slate-800 bg-[#070d19] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 bg-[#0f172a]">
            <div className="text-xs font-mono text-slate-400 truncate">
              {filename || "snippet.py"}
              <span className="mx-2 text-slate-600">·</span>
              <span className="tabular-nums">{actualLineCount} lines</span>
            </div>
            {sourceCode && (
              <button
                type="button"
                onClick={() => setSourceCode("")}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 transition-colors whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="relative flex h-[410px]">
            <div
              ref={gutterRef}
              aria-hidden="true"
              className="w-12 shrink-0 select-none overflow-hidden py-4 pr-3 text-right font-mono text-[13px] leading-6 text-slate-600 bg-[#091122] border-r border-slate-800/80 tabular-nums whitespace-pre"
            >
              {gutterText}
            </div>
            <textarea
              ref={textareaRef}
              aria-label="Python source code editor"
              value={sourceCode}
              onChange={(e) => setSourceCode(e.target.value)}
              onKeyDown={handleKeyDown}
              onScroll={(e) => {
                if (gutterRef.current) {
                  gutterRef.current.scrollTop = e.currentTarget.scrollTop;
                }
              }}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              placeholder={"# Paste Python code here or load a sample above\ndef greet(name: str) -> str:\n    return f\"Hello, {name}\""}
              className="flex-1 w-full h-full py-4 px-4 bg-transparent font-mono text-[13px] leading-6 text-slate-100 placeholder:text-slate-600 resize-none focus:outline-none overflow-auto whitespace-pre"
            />
          </div>
        </div>

        {/* Bottom submission toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <label className="inline-flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={useAi}
              onChange={(e) => setUseAi(e.target.checked)}
              className="w-4 h-4 rounded border-slate-600 bg-[#0f172a] accent-blue-600"
            />
            <span>
              Include Gemini AI review &amp; corrected code
              {!geminiConfigured && (
                <span className="text-xs text-amber-400 ml-2">
                  (falls back to static-only mode when key is unset)
                </span>
              )}
            </span>
          </label>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={submittingMode !== null}
              onClick={() => runAnalysis(false)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 hover:border-slate-500 disabled:opacity-60 bg-[#0f172a] text-sm font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              {submittingMode === "static" && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submittingMode === "static" ? "Scanning..." : "Instant Static Scan"}</span>
            </button>

            <button
              type="submit"
              disabled={submittingMode !== null}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:text-blue-200 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              {submittingMode === "ai" && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {submittingMode === "ai" ? "Analyzing..." : "Analyze Python Code"}
              </span>
            </button>
          </div>
        </div>

        {submittingMode !== null && (
          <div className="px-4 py-3 rounded-lg bg-[#0f172a] border border-slate-800 text-xs text-slate-300">
            {submittingMode === "static"
              ? "Running fast Python AST static analysis..."
              : "Running Python AST static analysis and requesting concise Gemini AI explanations..."}
          </div>
        )}
      </form>
    </div>
  );
}
