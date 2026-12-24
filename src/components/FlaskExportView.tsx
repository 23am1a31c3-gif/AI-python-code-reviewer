import { useEffect, useState } from "react";
import { ArrowLeft, Check, Copy, Download, FileText } from "lucide-react";
import { api } from "../lib/api.ts";
import type { FlaskBundleFile } from "../types.ts";

interface FlaskExportViewProps {
  onBack?: () => void;
}

export function FlaskExportView({ onBack }: FlaskExportViewProps) {
  const [files, setFiles] = useState<FlaskBundleFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>("README.md");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .flaskFiles()
      .then((res) => {
        if (!active) return;
        setFiles(res.files);
        if (res.files.length > 0 && !res.files.some((f) => f.path === "README.md")) {
          setSelectedPath(res.files[0].path);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load Flask project files.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedFile = files.find((f) => f.path === selectedPath) ?? files[0] ?? null;

  async function handleCopyFile(): Promise<void> {
    if (!selectedFile) return;
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to sign in</span>
            </button>
          )}
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            Flask Project Source &amp; ZIP Download
          </h1>
          <p className="text-sm text-slate-400 max-w-2xl">
            Complete, runnable Python Flask + SQLite + Bootstrap 5 + Flask-Login + AST + Pylint +
            Google Gemini repository configured for Windows PowerShell, GitHub, and Render.
          </p>
        </div>

        <a
          href="/api/flask-project/zip"
          download="codeguard-ai-flask.zip"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Download Project ZIP</span>
        </a>
      </div>

      {/* Quick setup strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 border border-slate-800 rounded-xl bg-[#0f172a] divide-y md:divide-y-0 md:divide-x divide-slate-800 text-xs">
        <div className="p-4 space-y-1">
          <div className="font-semibold text-slate-200">01. Install on Windows (PowerShell)</div>
          <code className="block font-mono text-slate-400 leading-relaxed">
            python -m venv .venv
            <br />
            .\.venv\Scripts\Activate.ps1
            <br />
            pip install -r requirements.txt
          </code>
        </div>
        <div className="p-4 space-y-1">
          <div className="font-semibold text-slate-200">02. Configure &amp; Run Locally</div>
          <code className="block font-mono text-slate-400 leading-relaxed">
            Copy-Item .env.example .env
            <br />
            python run.py
            <br />
            # Optional: set GEMINI_API_KEY
          </code>
        </div>
        <div className="p-4 space-y-1">
          <div className="font-semibold text-slate-200">03. Test &amp; Deploy to Render</div>
          <code className="block font-mono text-slate-400 leading-relaxed">
            pytest
            <br />
            Build: pip install -r requirements.txt
            <br />
            Start: gunicorn run:app
          </code>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-lg bg-red-950/50 border border-red-800/70 text-sm text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-[460px] rounded-xl bg-[#0f172a] border border-slate-800 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden min-h-[520px]">
          {/* File tree */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-800 max-h-[300px] lg:max-h-[600px] overflow-y-auto p-3 space-y-0.5">
            <div className="px-2.5 py-1.5 text-xs font-medium text-slate-400">
              codeguard-ai-flask ({files.length} files)
            </div>
            {files.map((file) => {
              const active = file.path === selectedFile?.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-left text-xs font-mono transition-colors ${
                    active
                      ? "bg-blue-600/20 text-blue-300"
                      : "text-slate-300 hover:bg-slate-800/60"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  <span className="truncate">{file.path}</span>
                </button>
              );
            })}
          </div>

          {/* Code preview */}
          <div className="lg:col-span-8 flex flex-col bg-[#070d19]">
            {selectedFile && (
              <>
                <div className="px-4 py-3 border-b border-slate-800 bg-[#0f172a] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-mono text-xs text-slate-100 truncate">
                      {selectedFile.path}
                    </div>
                    <div className="text-xs text-slate-400 truncate mt-0.5">
                      {selectedFile.description}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyFile}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                </div>
                <pre className="p-5 overflow-auto font-mono text-[12.5px] leading-6 text-slate-200 max-h-[540px] flex-1">
                  <code>{selectedFile.content}</code>
                </pre>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
