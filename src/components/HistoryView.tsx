import { useState } from "react";
import { FileCode2, Plus, Search, Trash2 } from "lucide-react";
import { formatDateTime } from "../lib/api.ts";
import type { ReviewSummaryItem } from "../types.ts";

interface HistoryViewProps {
  reviews: ReviewSummaryItem[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
  modeFilter: "all" | "static_and_ai" | "static_only";
  onSearchChange: (q: string) => void;
  onModeChange: (mode: "all" | "static_and_ai" | "static_only") => void;
  onOpenReport: (id: number) => void;
  onDelete: (id: number) => Promise<void>;
  onNewReview: () => void;
}

export function HistoryView({
  reviews,
  loading,
  error,
  searchQuery,
  modeFilter,
  onSearchChange,
  onModeChange,
  onOpenReport,
  onDelete,
  onNewReview,
}: HistoryViewProps) {
  const [deletingId, setDeletingId] = useState<number | null>(null);

  async function handleDelete(id: number): Promise<void> {
    setDeletingId(id);
    try {
      await onDelete(id);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Review History</h1>
          <p className="text-sm text-slate-400 mt-1">
            Private SQLite review archive scoped exclusively to your account.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewReview}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Start New Review</span>
        </button>
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by review title or filename..."
            className="w-full pl-10 pr-4 py-2 rounded-lg bg-[#0f172a] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#0f172a] border border-slate-800 rounded-lg self-start md:self-auto">
          {(
            [
              ["all", "All"],
              ["static_and_ai", "Static + AI"],
              ["static_only", "Static only"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onModeChange(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                modeFilter === id ? "bg-blue-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-lg bg-red-950/50 border border-red-800/70 text-sm text-red-200">
          {error}
        </div>
      )}

      <div className="rounded-xl bg-[#0f172a] border border-slate-800 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-10 bg-slate-800/50 rounded animate-pulse" />
            ))}
          </div>
        ) : reviews.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <FileCode2 className="w-9 h-9 text-slate-600 mx-auto mb-3" strokeWidth={1.5} />
            <h2 className="text-sm font-medium text-slate-200">No matching reviews found</h2>
            <p className="text-xs text-slate-400 mt-1">
              {searchQuery || modeFilter !== "all"
                ? "Try clearing your search or switching the analysis mode filter."
                : "Submit your first Python review to start building your history."}
            </p>
            <button
              type="button"
              onClick={onNewReview}
              className="mt-5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition-colors whitespace-nowrap"
            >
              Start First Review
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-3 px-6 font-medium">Title</th>
                  <th className="py-3 px-4 font-medium">File</th>
                  <th className="py-3 px-4 font-medium">Mode</th>
                  <th className="py-3 px-4 font-medium text-right">Score</th>
                  <th className="py-3 px-4 font-medium text-right">E / W / S</th>
                  <th className="py-3 px-4 font-medium text-right">Date</th>
                  <th className="py-3 px-6 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-sm">
                {reviews.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-800/35 transition-colors">
                    <td className="py-3 px-6 font-medium text-slate-100 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenReport(item.id)}
                        className="hover:text-blue-300 transition-colors text-left"
                      >
                        {item.title}
                      </button>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400 whitespace-nowrap">
                      {item.filename}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-400 whitespace-nowrap">
                      {item.analysis_mode === "static_and_ai" ? "Static + AI" : "Static only"}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={
                          item.quality_score >= 80
                            ? "text-emerald-400"
                            : item.quality_score >= 55
                            ? "text-amber-400"
                            : "text-red-400"
                        }
                      >
                        {item.quality_score}/100
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-400 whitespace-nowrap">
                      <span className={item.errors_count > 0 ? "text-red-400" : ""}>
                        {item.errors_count}
                      </span>
                      {" / "}
                      <span className={item.warnings_count > 0 ? "text-amber-400" : ""}>
                        {item.warnings_count}
                      </span>
                      {" / "}
                      <span>{item.suggestions_count}</span>
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-slate-400 tabular-nums whitespace-nowrap">
                      {formatDateTime(item.created_at)}
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenReport(item.id)}
                          className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => handleDelete(item.id)}
                          aria-label={`Delete ${item.title}`}
                          className="text-slate-500 hover:text-red-400 transition-colors p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
