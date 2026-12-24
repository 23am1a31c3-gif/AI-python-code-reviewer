import { ArrowRight, FileCode2, History, Plus } from "lucide-react";
import { formatDateTime } from "../lib/api.ts";
import type { DashboardPayload } from "../types.ts";

interface DashboardViewProps {
  data: DashboardPayload | null;
  loading: boolean;
  error: string | null;
  onStartReview: () => void;
  onViewHistory: () => void;
  onOpenReport: (id: number) => void;
  onRetry: () => void;
}

export function DashboardView({
  data,
  loading,
  error,
  onStartReview,
  onViewHistory,
  onOpenReport,
  onRetry,
}: DashboardViewProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-14 w-80 bg-slate-800/60 rounded-lg animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-[#0f172a] border border-slate-800 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-[#0f172a] border border-slate-800 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 rounded-xl bg-[#0f172a] border border-red-800/60 max-w-xl">
        <h2 className="text-base font-semibold text-slate-100">Unable to load dashboard</h2>
        <p className="text-sm text-slate-400 mt-1">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition-colors whitespace-nowrap"
        >
          Try Again
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { user, stats, recent_reviews, score_trend } = data;
  const firstName = user.full_name.split(" ")[0] || user.full_name;

  return (
    <div className="space-y-8">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50 [text-wrap:balance]">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-slate-400 mt-1.5">
            Track Python quality scores, confirmed AST findings, and saved review reports.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onViewHistory}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 hover:border-slate-600 bg-[#0f172a] text-sm font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <History className="w-4 h-4 text-slate-400" />
            <span>View Review History</span>
          </button>
          <button
            type="button"
            onClick={onStartReview}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Start New Review</span>
          </button>
        </div>
      </div>

      {/* 4-column flat hairline KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-800 rounded-xl bg-[#0f172a] overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-slate-800">
        <div className="p-5">
          <div className="text-xs text-slate-400">Total Code Reviews</div>
          <div className="text-3xl font-semibold text-slate-50 font-mono tabular-nums mt-2">
            {stats.total_reviews}
          </div>
          <div className="text-xs text-slate-500 mt-1.5 tabular-nums">
            {stats.ai_reviews_count} with AI review
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-400">Detected Errors</div>
          <div className="text-3xl font-semibold text-red-400 font-mono tabular-nums mt-2">
            {stats.total_errors}
          </div>
          <div className="text-xs text-slate-500 mt-1.5">
            Across all saved reviews
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-400">Average Quality Score</div>
          <div className="text-3xl font-semibold text-blue-400 font-mono tabular-nums mt-2">
            {stats.average_score}
            <span className="text-base font-normal text-slate-500">/100</span>
          </div>
          <div className="text-xs text-slate-500 mt-1.5">
            Combined static &amp; AI rating
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-400">Total Warnings</div>
          <div className="text-3xl font-semibold text-amber-400 font-mono tabular-nums mt-2">
            {stats.total_warnings}
          </div>
          <div className="text-xs text-slate-500 mt-1.5">
            Bugs, style, and hygiene items
          </div>
        </div>
      </div>

      {/* Score trend chart (when data exists) */}
      {score_trend.length >= 2 && (
        <section className="p-6 rounded-xl bg-[#0f172a] border border-slate-800">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Quality Score Trend</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Last {score_trend.length} completed Python reviews (0 to 100 scale)
              </p>
            </div>
            <div className="text-xs text-slate-400 font-mono tabular-nums">
              Latest: {score_trend[score_trend.length - 1].score}/100
            </div>
          </div>
          <ScoreTrendChart points={score_trend} onSelect={onOpenReport} />
        </section>
      )}

      {/* Recent review history */}
      <section className="rounded-xl bg-[#0f172a] border border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-100">Recent Review History</h2>
          {recent_reviews.length > 0 && (
            <button
              type="button"
              onClick={onViewHistory}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors whitespace-nowrap"
            >
              <span>See all reviews</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {recent_reviews.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <FileCode2 className="w-9 h-9 text-slate-600 mx-auto mb-3" strokeWidth={1.5} />
            <h3 className="text-sm font-medium text-slate-200">No Python reviews yet</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
              Submit a Python snippet or upload a .py file to see AST static analysis, security
              checks, quality scoring, and AI-powered suggestions.
            </p>
            <button
              type="button"
              onClick={onStartReview}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Start First Review</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400 font-medium">
                  <th className="py-3 px-6 font-medium">Review</th>
                  <th className="py-3 px-4 font-medium">File</th>
                  <th className="py-3 px-4 font-medium">Mode</th>
                  <th className="py-3 px-4 font-medium text-right">Score</th>
                  <th className="py-3 px-4 font-medium text-right">Issues</th>
                  <th className="py-3 px-6 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-sm">
                {recent_reviews.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => onOpenReport(item.id)}
                    className="hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-6 font-medium text-slate-100 whitespace-nowrap">
                      {item.title}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400 whitespace-nowrap">
                      {item.filename}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-400 whitespace-nowrap">
                      {item.analysis_mode === "static_and_ai" ? "Static + AI" : "Static only"}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className={scoreTextColor(item.quality_score)}>
                        {item.quality_score}/100
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-400 whitespace-nowrap">
                      <span className={item.errors_count > 0 ? "text-red-400" : ""}>
                        {item.errors_count}E
                      </span>
                      <span className="mx-1.5 text-slate-600">·</span>
                      <span className={item.warnings_count > 0 ? "text-amber-400" : ""}>
                        {item.warnings_count}W
                      </span>
                      <span className="mx-1.5 text-slate-600">·</span>
                      <span>{item.suggestions_count}S</span>
                    </td>
                    <td className="py-3 px-6 text-right text-xs text-slate-400 tabular-nums whitespace-nowrap">
                      {formatDateTime(item.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function scoreTextColor(score: number): string {
  if (score >= 80) return "text-emerald-400";
  if (score >= 55) return "text-amber-400";
  return "text-red-400";
}

function ScoreTrendChart({
  points,
  onSelect,
}: {
  points: DashboardPayload["score_trend"];
  onSelect: (id: number) => void;
}) {
  const width = 760;
  const height = 180;
  const padX = 36;
  const padY = 20;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;

  const coords = points.map((pt, idx) => {
    const x = points.length === 1 ? width / 2 : padX + (idx / (points.length - 1)) * chartW;
    const y = padY + ((100 - pt.score) / 100) * chartH;
    return { ...pt, x, y };
  });

  const linePath = coords.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-44 min-w-[440px]"
        role="img"
        aria-label="Line chart of recent Python code quality scores"
      >
        {[0, 50, 100].map((tick) => {
          const y = padY + ((100 - tick) / 100) * chartH;
          return (
            <g key={tick}>
              <line
                x1={padX}
                x2={width - padX}
                y1={y}
                y2={y}
                stroke="#1e293b"
                strokeWidth="1"
              />
              <text
                x={padX - 8}
                y={y + 4}
                textAnchor="end"
                fill="#64748b"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
              >
                {tick}
              </text>
            </g>
          );
        })}

        <defs>
          <linearGradient id="scoreArea" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#scoreArea)" />
        <path
          d={linePath}
          fill="none"
          stroke="#3b82f6"
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {coords.map((pt) => (
          <g
            key={pt.id}
            onClick={() => onSelect(pt.id)}
            className="cursor-pointer"
          >
            <circle cx={pt.x} cy={pt.y} r="8" fill="transparent" />
            <circle
              cx={pt.x}
              cy={pt.y}
              r="4"
              fill="#0f172a"
              stroke="#60a5fa"
              strokeWidth="2"
            />
            <text
              x={pt.x}
              y={height - 4}
              textAnchor="middle"
              fill="#64748b"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {pt.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
