import { useCallback, useEffect, useState } from "react";
import {
  FileCode2,
  FolderArchive,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import { AuthScreen } from "./components/AuthScreen.tsx";
import { DashboardView } from "./components/DashboardView.tsx";
import { FlaskExportView } from "./components/FlaskExportView.tsx";
import { HistoryView } from "./components/HistoryView.tsx";
import { NewReviewView } from "./components/NewReviewView.tsx";
import { ReportView } from "./components/ReportView.tsx";
import { api, setAuthToken } from "./lib/api.ts";
import type {
  AppView,
  DashboardPayload,
  PublicUser,
  ReviewRecord,
  ReviewSummaryItem,
} from "./types.ts";

export default function App() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [guestFlaskPreview, setGuestFlaskPreview] = useState(false);
  const [view, setView] = useState<AppView>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState(true);

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const [historyItems, setHistoryItems] = useState<ReviewSummaryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [modeFilter, setModeFilter] = useState<"all" | "static_and_ai" | "static_only">("all");

  const [activeReport, setActiveReport] = useState<ReviewRecord | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  useEffect(() => {
    api
      .health()
      .then((res) => setGeminiConfigured(res.geminiConfigured))
      .catch(() => setGeminiConfigured(false));
  }, []);

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      const payload = await api.dashboard();
      setDashboard(payload);
    } catch (err: unknown) {
      setDashboardError(err instanceof Error ? err.message : "Failed to load dashboard.");
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  const loadHistory = useCallback(
    async (q: string, mode: "all" | "static_and_ai" | "static_only") => {
      setHistoryLoading(true);
      setHistoryError(null);
      try {
        const res = await api.listReviews({ q, mode });
        setHistoryItems(res.reviews);
      } catch (err: unknown) {
        setHistoryError(err instanceof Error ? err.message : "Failed to load history.");
      } finally {
        setHistoryLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!user) return;
    if (view === "dashboard") {
      loadDashboard();
    } else if (view === "history") {
      const timeout = setTimeout(() => {
        loadHistory(searchQuery, modeFilter);
      }, searchQuery ? 250 : 0);
      return () => clearTimeout(timeout);
    }
  }, [user, view, loadDashboard, loadHistory, searchQuery, modeFilter]);

  async function handleOpenReport(id: number): Promise<void> {
    setView("report");
    setMobileMenuOpen(false);
    setReportLoading(true);
    setReportError(null);
    try {
      const res = await api.getReview(id);
      setActiveReport(res.review);
    } catch (err: unknown) {
      setActiveReport(null);
      setReportError(err instanceof Error ? err.message : "Could not open review report.");
    } finally {
      setReportLoading(false);
    }
  }

  async function handleDeleteReview(id: number): Promise<void> {
    await api.deleteReview(id);
    if (activeReport?.id === id) {
      setActiveReport(null);
      setView("history");
    }
    const tasks: Array<Promise<void>> = [loadDashboard()];
    if (view === "history") {
      tasks.push(loadHistory(searchQuery, modeFilter));
    }
    await Promise.all(tasks);
  }

  async function handleLogout(): Promise<void> {
    try {
      await api.logout();
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
    setDashboard(null);
    setHistoryItems([]);
    setActiveReport(null);
    setView("dashboard");
    setMobileMenuOpen(false);
  }

  function handleNavigate(next: AppView): void {
    setView(next);
    setMobileMenuOpen(false);
  }

  // Unauthenticated view
  if (!user) {
    if (guestFlaskPreview) {
      return (
        <div className="min-h-screen bg-[#090f1c] px-4 py-8 sm:px-8 lg:px-12">
          <div className="max-w-6xl mx-auto">
            <FlaskExportView onBack={() => setGuestFlaskPreview(false)} />
          </div>
        </div>
      );
    }
    return (
      <AuthScreen
        onAuthenticated={(signedInUser) => {
          setUser(signedInUser);
          setGuestFlaskPreview(false);
          setView("dashboard");
        }}
        onOpenFlaskPreview={() => setGuestFlaskPreview(true)}
      />
    );
  }

  const navItems: Array<{ id: AppView; label: string; icon: typeof LayoutDashboard }> = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "review", label: "New Review", icon: FileCode2 },
    { id: "history", label: "Review History", icon: History },
    { id: "flask", label: "Flask Project ZIP", icon: FolderArchive },
  ];

  const breadcrumbLabel: Record<AppView, string> = {
    dashboard: "Dashboard",
    review: "New Review",
    history: "Review History",
    report: activeReport ? activeReport.title : "Analysis Report",
    flask: "Flask Project ZIP",
  };

  return (
    <div className="min-h-screen bg-[#090f1c] text-slate-100 flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 border-r border-slate-800 bg-[#0f172a] sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-800 shrink-0">
          <ShieldCheck className="w-5 h-5 text-blue-400 shrink-0" strokeWidth={1.9} />
          <span className="text-base font-semibold tracking-tight text-slate-50 whitespace-nowrap">
            CodeGuard AI
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              view === item.id || (view === "report" && item.id === "history");
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-blue-600/15 text-blue-300"
                    : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3 shrink-0">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-100 truncate">{user.full_name}</div>
            <div className="text-xs text-slate-400 truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-300 hover:text-slate-100 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-[#0f172a] border-r border-slate-800 flex flex-col h-full z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-blue-400" strokeWidth={1.9} />
                <span className="text-base font-semibold text-slate-50">CodeGuard AI</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-slate-400 hover:text-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  view === item.id || (view === "report" && item.id === "history");
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? "bg-blue-600/15 text-blue-300"
                        : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800 space-y-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-100 truncate">{user.full_name}</div>
                <div className="text-xs text-slate-400 truncate">{user.email}</div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-8 border-b border-slate-800 bg-[#090f1c]/95 sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-400 hover:text-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                CodeGuard AI
              </span>
              <span className="text-slate-700 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-100 truncate">
                {breadcrumbLabel[view]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {view !== "review" && (
              <button
                type="button"
                onClick={() => handleNavigate("review")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Review</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8 max-w-6xl w-full mx-auto">
          {view === "dashboard" && (
            <DashboardView
              data={dashboard}
              loading={dashboardLoading}
              error={dashboardError}
              onStartReview={() => handleNavigate("review")}
              onViewHistory={() => handleNavigate("history")}
              onOpenReport={handleOpenReport}
              onRetry={loadDashboard}
            />
          )}

          {view === "review" && (
            <NewReviewView
              geminiConfigured={geminiConfigured}
              onReviewCreated={(review) => {
                setActiveReport(review);
                setView("report");
                loadDashboard();
              }}
            />
          )}

          {view === "history" && (
            <HistoryView
              reviews={historyItems}
              loading={historyLoading}
              error={historyError}
              searchQuery={searchQuery}
              modeFilter={modeFilter}
              onSearchChange={setSearchQuery}
              onModeChange={setModeFilter}
              onOpenReport={handleOpenReport}
              onDelete={handleDeleteReview}
              onNewReview={() => handleNavigate("review")}
            />
          )}

          {view === "report" && (
            <>
              {reportLoading ? (
                <div className="space-y-4">
                  <div className="h-12 w-72 bg-slate-800/60 rounded animate-pulse" />
                  <div className="h-28 bg-[#0f172a] border border-slate-800 rounded-xl animate-pulse" />
                  <div className="h-64 bg-[#0f172a] border border-slate-800 rounded-xl animate-pulse" />
                </div>
              ) : reportError ? (
                <div className="p-6 rounded-xl bg-[#0f172a] border border-red-800/60 max-w-xl">
                  <h2 className="text-base font-semibold text-slate-100">
                    Unable to open report
                  </h2>
                  <p className="text-sm text-slate-400 mt-1">{reportError}</p>
                  <button
                    type="button"
                    onClick={() => handleNavigate("history")}
                    className="mt-4 px-4 py-2 rounded-lg bg-blue-600 text-xs font-medium text-white"
                  >
                    Back to History
                  </button>
                </div>
              ) : activeReport ? (
                <ReportView
                  review={activeReport}
                  onBack={() => handleNavigate("history")}
                  onNewReview={() => handleNavigate("review")}
                  onDelete={handleDeleteReview}
                />
              ) : null}
            </>
          )}

          {view === "flask" && <FlaskExportView />}
        </main>
      </div>
    </div>
  );
}
