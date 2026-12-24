export type Severity = "error" | "warning" | "suggestion";
export type FindingCategory = "syntax" | "security" | "bug" | "quality" | "optimization";
export type FindingSource = "static" | "ai";
export type AnalysisMode = "static_and_ai" | "static_only";

export interface Finding {
  id: string;
  source: FindingSource;
  tool: string;
  code: string;
  severity: Severity;
  category: FindingCategory;
  line: number | null;
  column: number | null;
  title: string;
  explanation: string;
  suggested_fix: string;
}

export interface CodeMetrics {
  total_lines: number;
  code_lines: number;
  comment_lines: number;
  functions_count: number;
  classes_count: number;
  imports_count: number;
  max_nesting: number;
}

export interface StaticAnalysisResult {
  syntax_valid: boolean;
  static_score: number;
  findings: Finding[];
  metrics: CodeMetrics;
}

export interface AiReviewResult {
  ok: boolean;
  summary?: string;
  ai_score?: number;
  findings?: Finding[];
  optimizations?: string[];
  corrected_code?: string;
  error?: string;
}

export interface PublicUser {
  id: number;
  full_name: string;
  email: string;
  created_at: string;
}

export interface ReviewRecord {
  id: number;
  user_id: number;
  title: string;
  filename: string;
  source_code: string;
  quality_score: number;
  static_score: number;
  errors_count: number;
  warnings_count: number;
  suggestions_count: number;
  analysis_mode: AnalysisMode;
  summary: string;
  static_findings: Finding[];
  ai_findings: Finding[];
  optimizations: string[];
  corrected_code: string;
  metrics: CodeMetrics;
  ai_error: string | null;
  created_at: string;
}

export interface ReviewSummaryItem {
  id: number;
  title: string;
  filename: string;
  quality_score: number;
  errors_count: number;
  warnings_count: number;
  suggestions_count: number;
  analysis_mode: AnalysisMode;
  created_at: string;
}

export interface DashboardPayload {
  user: PublicUser;
  stats: {
    total_reviews: number;
    total_errors: number;
    total_warnings: number;
    average_score: number;
    ai_reviews_count: number;
  };
  recent_reviews: ReviewSummaryItem[];
  score_trend: Array<{
    id: number;
    label: string;
    score: number;
    errors: number;
    created_at: string;
  }>;
}
