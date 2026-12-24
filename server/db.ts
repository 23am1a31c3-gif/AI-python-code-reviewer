import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  AnalysisMode,
  CodeMetrics,
  DashboardPayload,
  Finding,
  PublicUser,
  ReviewRecord,
  ReviewSummaryItem,
} from "./types.ts";

const DATA_DIR = path.resolve(process.cwd(), "data");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, "codeguard.sqlite");
const db = new DatabaseSync(DB_PATH);

db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    filename TEXT NOT NULL,
    source_code TEXT NOT NULL,
    quality_score INTEGER NOT NULL,
    static_score INTEGER NOT NULL,
    errors_count INTEGER NOT NULL,
    warnings_count INTEGER NOT NULL,
    suggestions_count INTEGER NOT NULL,
    analysis_mode TEXT NOT NULL,
    summary TEXT NOT NULL,
    static_findings_json TEXT NOT NULL,
    ai_findings_json TEXT NOT NULL,
    optimizations_json TEXT NOT NULL,
    corrected_code TEXT NOT NULL,
    metrics_json TEXT NOT NULL,
    ai_error TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_reviews_user_created
    ON reviews(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_sessions_user
    ON sessions(user_id);
`);

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(`${salt}:${derivedKey.toString("hex")}`);
    });
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return Promise.resolve(false);
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return Promise.resolve(false);

  return new Promise((resolve) => {
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) {
        resolve(false);
        return;
      }
      try {
        const expected = Buffer.from(keyHex, "hex");
        if (expected.length !== derivedKey.length) {
          resolve(false);
          return;
        }
        resolve(crypto.timingSafeEqual(derivedKey, expected));
      } catch {
        resolve(false);
      }
    });
  });
}

function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function getUserByEmail(email: string): (PublicUser & { password_hash: string }) | null {
  const stmt = db.prepare(
    "SELECT id, full_name, email, password_hash, created_at FROM users WHERE email = ?"
  );
  const row = stmt.get(normalizeEmail(email)) as
    | (PublicUser & { password_hash: string })
    | undefined;
  return row ?? null;
}

export function getUserById(id: number): PublicUser | null {
  const stmt = db.prepare("SELECT id, full_name, email, created_at FROM users WHERE id = ?");
  const row = stmt.get(id) as PublicUser | undefined;
  return row ?? null;
}

export async function createUser(
  fullName: string,
  email: string,
  password: string
): Promise<PublicUser> {
  const passwordHash = await hashPassword(password);
  const createdAt = new Date().toISOString();
  const normalized = normalizeEmail(email);
  const stmt = db.prepare(
    "INSERT INTO users (full_name, email, password_hash, created_at) VALUES (?, ?, ?, ?)"
  );
  const result = stmt.run(fullName.trim(), normalized, passwordHash, createdAt);
  return {
    id: Number(result.lastInsertRowid),
    full_name: fullName.trim(),
    email: normalized,
    created_at: createdAt,
  };
}

export function createSession(userId: number): { token: string; expires_at: string } {
  // Clean up expired sessions occasionally
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(new Date().toISOString());

  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();

  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)"
  ).run(tokenHash, userId, now.toISOString(), expiresAt);

  return { token, expires_at: expiresAt };
}

export function getSessionUser(token: string): PublicUser | null {
  const tokenHash = hashSessionToken(token);
  const stmt = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.created_at, s.expires_at
    FROM sessions s
    INNER JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `);
  const row = stmt.get(tokenHash) as (PublicUser & { expires_at: string }) | undefined;
  if (!row) return null;

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }

  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    created_at: row.created_at,
  };
}

export function revokeSession(token: string): void {
  const tokenHash = hashSessionToken(token);
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
}

interface RawReviewRow {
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
  static_findings_json: string;
  ai_findings_json: string;
  optimizations_json: string;
  corrected_code: string;
  metrics_json: string;
  ai_error: string | null;
  created_at: string;
}

function hydrateReview(row: RawReviewRow): ReviewRecord {
  const safeParse = <T>(raw: string, fallback: T): T => {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  };

  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    filename: row.filename,
    source_code: row.source_code,
    quality_score: row.quality_score,
    static_score: row.static_score,
    errors_count: row.errors_count,
    warnings_count: row.warnings_count,
    suggestions_count: row.suggestions_count,
    analysis_mode: row.analysis_mode,
    summary: row.summary,
    static_findings: safeParse<Finding[]>(row.static_findings_json, []),
    ai_findings: safeParse<Finding[]>(row.ai_findings_json, []),
    optimizations: safeParse<string[]>(row.optimizations_json, []),
    corrected_code: row.corrected_code,
    metrics: safeParse<CodeMetrics>(row.metrics_json, {
      total_lines: 0,
      code_lines: 0,
      comment_lines: 0,
      functions_count: 0,
      classes_count: 0,
      imports_count: 0,
      max_nesting: 0,
    }),
    ai_error: row.ai_error,
    created_at: row.created_at,
  };
}

export interface CreateReviewInput {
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
}

export function saveReview(input: CreateReviewInput): ReviewRecord {
  const createdAt = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO reviews (
      user_id, title, filename, source_code, quality_score, static_score,
      errors_count, warnings_count, suggestions_count, analysis_mode, summary,
      static_findings_json, ai_findings_json, optimizations_json,
      corrected_code, metrics_json, ai_error, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    input.user_id,
    input.title,
    input.filename,
    input.source_code,
    input.quality_score,
    input.static_score,
    input.errors_count,
    input.warnings_count,
    input.suggestions_count,
    input.analysis_mode,
    input.summary,
    JSON.stringify(input.static_findings),
    JSON.stringify(input.ai_findings),
    JSON.stringify(input.optimizations),
    input.corrected_code,
    JSON.stringify(input.metrics),
    input.ai_error,
    createdAt
  );

  const id = Number(result.lastInsertRowid);
  const created = getReviewForUser(id, input.user_id);
  if (!created) {
    throw new Error("Failed to read back created review record.");
  }
  return created;
}

export function getReviewForUser(reviewId: number, userId: number): ReviewRecord | null {
  const stmt = db.prepare("SELECT * FROM reviews WHERE id = ? AND user_id = ?");
  const row = stmt.get(reviewId, userId) as RawReviewRow | undefined;
  return row ? hydrateReview(row) : null;
}

export function listReviewsForUser(
  userId: number,
  search?: string,
  mode?: string
): ReviewSummaryItem[] {
  const clauses = ["user_id = ?"];
  const params: Array<string | number> = [userId];

  if (mode === "static_and_ai" || mode === "static_only") {
    clauses.push("analysis_mode = ?");
    params.push(mode);
  }

  if (search && search.trim()) {
    clauses.push("(LOWER(title) LIKE ? OR LOWER(filename) LIKE ?)");
    const like = `%${search.trim().toLowerCase()}%`;
    params.push(like, like);
  }

  const sql = `
    SELECT id, title, filename, quality_score, errors_count, warnings_count,
           suggestions_count, analysis_mode, created_at
    FROM reviews
    WHERE ${clauses.join(" AND ")}
    ORDER BY created_at DESC, id DESC
  `;

  return db.prepare(sql).all(...params) as unknown as ReviewSummaryItem[];
}

export function deleteReviewForUser(reviewId: number, userId: number): boolean {
  const result = db
    .prepare("DELETE FROM reviews WHERE id = ? AND user_id = ?")
    .run(reviewId, userId);
  return Number(result.changes) > 0;
}

export function getDashboardData(user: PublicUser): DashboardPayload {
  const statsRow = db
    .prepare(`
      SELECT
        COUNT(*) AS total_reviews,
        COALESCE(SUM(errors_count), 0) AS total_errors,
        COALESCE(SUM(warnings_count), 0) AS total_warnings,
        COALESCE(AVG(quality_score), 0) AS average_score,
        COALESCE(SUM(CASE WHEN analysis_mode = 'static_and_ai' THEN 1 ELSE 0 END), 0) AS ai_reviews_count
      FROM reviews
      WHERE user_id = ?
    `)
    .get(user.id) as {
    total_reviews: number;
    total_errors: number;
    total_warnings: number;
    average_score: number;
    ai_reviews_count: number;
  };

  const recentReviews = db
    .prepare(`
      SELECT id, title, filename, quality_score, errors_count, warnings_count,
             suggestions_count, analysis_mode, created_at
      FROM reviews
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT 6
    `)
    .all(user.id) as unknown as ReviewSummaryItem[];

  const trendRows = db
    .prepare(`
      SELECT id, title, quality_score, errors_count, created_at
      FROM reviews
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT 10
    `)
    .all(user.id) as unknown as Array<{
    id: number;
    title: string;
    quality_score: number;
    errors_count: number;
    created_at: string;
  }>;

  const scoreTrend = trendRows
    .reverse()
    .map((r, idx) => ({
      id: r.id,
      label: `#${idx + 1}`,
      score: r.quality_score,
      errors: r.errors_count,
      created_at: r.created_at,
    }));

  return {
    user,
    stats: {
      total_reviews: Number(statsRow.total_reviews || 0),
      total_errors: Number(statsRow.total_errors || 0),
      total_warnings: Number(statsRow.total_warnings || 0),
      average_score: Math.round(Number(statsRow.average_score || 0)),
      ai_reviews_count: Number(statsRow.ai_reviews_count || 0),
    },
    recent_reviews: recentReviews,
    score_trend: scoreTrend,
  };
}
