import type {
  DashboardPayload,
  FlaskBundleFile,
  PublicUser,
  ReviewRecord,
  ReviewSummaryItem,
} from "../types.ts";

let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  if (memoryToken) {
    headers.set("Authorization", `Bearer ${memoryToken}`);
  }

  const res = await fetch(path, { ...init, headers });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error(`Unexpected response from server (${res.status}).`);
    }
  }

  if (!res.ok) {
    const errMsg =
      typeof data.error === "string" && data.error
        ? data.error
        : `Request failed (${res.status}).`;
    throw new Error(errMsg);
  }

  return data as T;
}

export const api = {
  health: () => apiRequest<{ status: string; geminiConfigured: boolean }>("/api/health"),

  register: (payload: { full_name: string; email: string; password: string }) =>
    apiRequest<{ token: string; user: PublicUser }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiRequest<{ token: string; user: PublicUser }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  logout: () =>
    apiRequest<{ ok: boolean }>("/api/auth/logout", {
      method: "POST",
    }),

  dashboard: () => apiRequest<DashboardPayload>("/api/dashboard"),

  submitReview: (payload: {
    title: string;
    filename: string;
    source_code: string;
    use_ai: boolean;
  }) =>
    apiRequest<{ review: ReviewRecord }>("/api/reviews", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listReviews: (params?: { q?: string; mode?: string }) => {
    const qs = new URLSearchParams();
    if (params?.q?.trim()) qs.set("q", params.q.trim());
    if (params?.mode && params.mode !== "all") qs.set("mode", params.mode);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiRequest<{ reviews: ReviewSummaryItem[] }>(`/api/reviews${suffix}`);
  },

  getReview: (id: number) => apiRequest<{ review: ReviewRecord }>(`/api/reviews/${id}`),

  deleteReview: (id: number) =>
    apiRequest<{ ok: boolean }>(`/api/reviews/${id}`, {
      method: "DELETE",
    }),

  flaskFiles: () => apiRequest<{ files: FlaskBundleFile[] }>("/api/flask-project/files"),
};

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
