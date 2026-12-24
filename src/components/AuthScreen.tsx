import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { api, setAuthToken } from "../lib/api.ts";
import type { PublicUser } from "../types.ts";

interface AuthScreenProps {
  onAuthenticated: (user: PublicUser) => void;
  onOpenFlaskPreview: () => void;
}

const AUTH_IMAGE = "/src/assets/images/auth_navy_architecture_1798093702396.jpg";

export function AuthScreen({ onAuthenticated, onOpenFlaskPreview }: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (mode === "register") {
      if (fullName.trim().length < 2) {
        setError("Please enter your full name (at least 2 characters).");
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters long.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === "register") {
        const res = await api.register({
          full_name: fullName.trim(),
          email: email.trim(),
          password,
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await api.login({
          email: email.trim(),
          password,
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#090f1c] grid grid-cols-1 lg:grid-cols-2">
      {/* Left architectural panel */}
      <div className="relative hidden lg:flex flex-col justify-between p-12 border-r border-slate-800 overflow-hidden bg-[#0b1324]">
        {!imgFailed ? (
          <img
            src={AUTH_IMAGE}
            alt="Layered dark navy architectural geometry representing code verification"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_30%,#172a4a_0%,#090f1c_70%)]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090f1c] via-[#090f1c]/55 to-[#090f1c]/65" />

        <div className="relative z-10 flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-blue-400" strokeWidth={1.9} />
          <span className="text-lg font-semibold tracking-tight text-slate-50">
            CodeGuard AI
          </span>
        </div>

        <div className="relative z-10 max-w-md space-y-5">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-50 leading-tight [text-wrap:balance]">
            Static Python verification paired with clear AI explanations
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Inspect uploaded or pasted Python code safely without executing it. Separate confirmed
            AST findings from Gemini suggestions, track quality scores over time, and download the
            complete Flask source package for your portfolio.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 pt-2">
            <span>Python AST analysis</span>
            <span aria-hidden="true">·</span>
            <span>SQLite history</span>
            <span aria-hidden="true">·</span>
            <span>Gemini AI explanations</span>
          </div>
        </div>

        <div className="relative z-10">
          <button
            type="button"
            onClick={onOpenFlaskPreview}
            className="text-xs font-medium text-blue-300 hover:text-blue-200 underline underline-offset-4 transition-colors whitespace-nowrap"
          >
            Preview downloadable Flask + SQLite ZIP project
          </button>
        </div>
      </div>

      {/* Right authentication form */}
      <div className="flex flex-col items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-2.5 mb-8">
            <ShieldCheck className="w-5 h-5 text-blue-400" strokeWidth={1.9} />
            <span className="text-lg font-semibold tracking-tight text-slate-50">
              CodeGuard AI
            </span>
          </div>

          <div className="mb-8">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-50">
              {mode === "login" ? "Sign in to your workspace" : "Create your account"}
            </h2>
            <p className="text-sm text-slate-400 mt-1.5">
              {mode === "login"
                ? "Access your Python reviews, security findings, and history."
                : "Register to store private code reviews in SQLite."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-[#0f172a] border border-slate-800 rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === "login"
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === "register"
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 px-3.5 py-2.5 rounded-lg bg-red-950/50 border border-red-800/70 text-sm text-red-200"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div>
                <label
                  htmlFor="full-name"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Full name
                </label>
                <input
                  id="full-name"
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Sujitha Chakali"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0f172a] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="email"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Email address
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="developer@example.com"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0f172a] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                minLength={mode === "register" ? 8 : 1}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "register" ? "Minimum 8 characters" : "Enter your password"}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0f172a] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>

            {mode === "register" && (
              <div>
                <label
                  htmlFor="confirm-password"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Confirm password
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0f172a] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 mt-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:text-blue-200 text-sm font-medium text-white transition-colors whitespace-nowrap"
            >
              {loading
                ? mode === "login"
                  ? "Signing in..."
                  : "Creating account..."
                : mode === "login"
                ? "Sign In"
                : "Create Account"}
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>Passwords hashed securely on server</span>
            <button
              type="button"
              onClick={onOpenFlaskPreview}
              className="lg:hidden text-blue-400 hover:text-blue-300 underline underline-offset-4 whitespace-nowrap"
            >
              Flask ZIP
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
