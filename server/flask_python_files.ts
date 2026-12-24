export interface BundleFile {
  path: string;
  category: "core" | "backend" | "templates" | "static" | "deploy" | "tests";
  description: string;
  content: string;
}

export const FLASK_BACKEND_FILES: BundleFile[] = [
  {
    path: "run.py",
    category: "core",
    description: "Application entry point for local development and WSGI hosting.",
    content: `"""Entry point for running CodeGuard AI locally."""
from app import create_app

app = create_app()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
`,
  },
  {
    path: "config.py",
    category: "core",
    description: "Environment-based Flask, SQLite, upload limit, and Gemini configuration.",
    content: `"""Configuration settings for CodeGuard AI."""
import os
import secrets
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
    DATABASE_DIR = BASE_DIR / "instance"
    DATABASE_DIR.mkdir(exist_ok=True)
    SQLALCHEMY_DATABASE_URI = os.environ.get(
        "DATABASE_URL",
        f"sqlite:///{(DATABASE_DIR / 'codeguard.db').as_posix()}",
    )
    if SQLALCHEMY_DATABASE_URI.startswith("postgres://"):
        SQLALCHEMY_DATABASE_URI = SQLALCHEMY_DATABASE_URI.replace(
            "postgres://", "postgresql://", 1
        )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    MAX_CONTENT_LENGTH = 256 * 1024  # 256 KB max upload size
    ALLOWED_EXTENSIONS = {".py"}
    GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash").strip()
    ENABLE_PYLINT = os.environ.get("ENABLE_PYLINT", "true").lower() == "true"
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = os.environ.get("FLASK_ENV") == "production"


class TestingConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    WTF_CSRF_ENABLED = False
    ENABLE_PYLINT = False
    GEMINI_API_KEY = ""
    SESSION_COOKIE_SECURE = False
`,
  },
  {
    path: "app/__init__.py",
    category: "backend",
    description: "Flask application factory initializing SQLAlchemy, Flask-Login, and routes.",
    content: `"""Flask application factory for CodeGuard AI."""
from flask import Flask
from flask_login import LoginManager
from flask_sqlalchemy import SQLAlchemy
from config import Config

db = SQLAlchemy()
login_manager = LoginManager()
login_manager.login_view = "main.login"
login_manager.login_message = "Please sign in to access CodeGuard AI."
login_manager.login_message_category = "warning"


def create_app(config_class: type = Config) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_class)

    db.init_app(app)
    login_manager.init_app(app)

    from app.models import User  # noqa: F401
    from app.routes import main_bp

    @login_manager.user_loader
    def load_user(user_id: str) -> User | None:
        if not user_id.isdigit():
            return None
        return db.session.get(User, int(user_id))

    @app.after_request
    def set_security_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    app.register_blueprint(main_bp)

    with app.app_context():
        db.create_all()

    return app
`,
  },
  {
    path: "app/models.py",
    category: "backend",
    description: "SQLAlchemy database models for User accounts and saved CodeReview records.",
    content: `"""Database models for users and Python code review history."""
from datetime import datetime, timezone
import json
from flask_login import UserMixin
from werkzeug.security import check_password_hash, generate_password_hash
from app import db


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(UserMixin, db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    full_name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(180), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(256), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utc_now, nullable=False)

    reviews = db.relationship(
        "CodeReview",
        backref="owner",
        lazy="dynamic",
        cascade="all, delete-orphan",
    )

    def set_password(self, password: str) -> None:
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)


class CodeReview(db.Model):
    __tablename__ = "code_reviews"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    title = db.Column(db.String(160), nullable=False)
    filename = db.Column(db.String(160), nullable=False, default="snippet.py")
    source_code = db.Column(db.Text, nullable=False)
    quality_score = db.Column(db.Integer, nullable=False, default=0)
    static_score = db.Column(db.Integer, nullable=False, default=0)
    errors_count = db.Column(db.Integer, nullable=False, default=0)
    warnings_count = db.Column(db.Integer, nullable=False, default=0)
    suggestions_count = db.Column(db.Integer, nullable=False, default=0)
    analysis_mode = db.Column(db.String(32), nullable=False, default="static_only")
    summary = db.Column(db.Text, nullable=False, default="")
    static_findings_json = db.Column(db.Text, nullable=False, default="[]")
    ai_findings_json = db.Column(db.Text, nullable=False, default="[]")
    optimizations_json = db.Column(db.Text, nullable=False, default="[]")
    corrected_code = db.Column(db.Text, nullable=False, default="")
    ai_error = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=utc_now, nullable=False)

    @property
    def static_findings(self) -> list[dict]:
        return json.loads(self.static_findings_json or "[]")

    @property
    def ai_findings(self) -> list[dict]:
        return json.loads(self.ai_findings_json or "[]")

    @property
    def optimizations(self) -> list[str]:
        return json.loads(self.optimizations_json or "[]")
`,
  },
  {
    path: "app/code_analyzer.py",
    category: "backend",
    description: "Safe Python AST and optional Pylint static analyzer that never executes submitted code.",
    content: `"""Safe static analyzer using Python AST and optional Pylint.

Submitted code is NEVER executed or imported on the server.
"""
from __future__ import annotations

import ast
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

BUILTINS_SHADOW = {
    "list", "dict", "set", "tuple", "str", "int", "float",
    "id", "type", "input", "sum", "min", "max", "open",
}
SECRET_PATTERN = re.compile(
    r"(api[_-]?key|secret|password|passwd|access[_-]?token|private[_-]?key)",
    re.IGNORECASE,
)


def _finding(
    idx: int,
    tool: str,
    code: str,
    severity: str,
    category: str,
    line: int | None,
    title: str,
    explanation: str,
    suggested_fix: str,
) -> dict[str, Any]:
    return {
        "id": f"static-{idx}",
        "source": "static",
        "tool": tool,
        "code": code,
        "severity": severity,
        "category": category,
        "line": line,
        "title": title,
        "explanation": explanation,
        "suggested_fix": suggested_fix,
    }


def _call_name(node: ast.Call) -> str:
    if isinstance(node.func, ast.Name):
        return node.func.id
    if isinstance(node.func, ast.Attribute):
        parts = [node.func.attr]
        cur = node.func.value
        while isinstance(cur, ast.Attribute):
            parts.append(cur.attr)
            cur = cur.value
        if isinstance(cur, ast.Name):
            parts.append(cur.id)
        return ".".join(reversed(parts))
    return ""


def _run_pylint(source: str) -> list[dict[str, Any]]:
    """Run Pylint statically against a temporary file without executing user code."""
    results: list[dict[str, Any]] = []
    temp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w", suffix=".py", encoding="utf-8", delete=False
        ) as tmp:
            tmp.write(source)
            temp_path = Path(tmp.name)

        proc = subprocess.run(
            [
                sys.executable,
                "-m",
                "pylint",
                str(temp_path),
                "--output-format=json",
                "--score=n",
                "--disable=C0114,R0903",
            ],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
        raw = proc.stdout.strip()
        if not raw:
            return results
        items = json.loads(raw)
        severity_map = {
            "fatal": "error",
            "error": "error",
            "warning": "warning",
            "refactor": "suggestion",
            "convention": "suggestion",
        }
        for item in items[:15]:
            msg_type = item.get("type", "convention")
            results.append(
                _finding(
                    len(results) + 1,
                    "Pylint",
                    str(item.get("message-id", "PYL")),
                    severity_map.get(msg_type, "suggestion"),
                    "quality" if msg_type in {"convention", "refactor"} else "bug",
                    item.get("line"),
                    str(item.get("symbol", "pylint-issue")).replace("-", " ").title(),
                    str(item.get("message", "Pylint reported an issue.")),
                    "Update this line to satisfy Pylint static quality checks.",
                )
            )
    except (subprocess.TimeoutExpired, OSError, json.JSONDecodeError, ValueError):
        return []
    finally:
        if temp_path and temp_path.exists():
            try:
                temp_path.unlink()
            except OSError:
                pass
    return results


def analyze_python_code(source: str, enable_pylint: bool = True) -> dict[str, Any]:
    """Analyze Python source safely using AST and optional Pylint."""
    findings: list[dict[str, Any]] = []

    if not source or not source.strip():
        return {
            "syntax_valid": False,
            "static_score": 0,
            "findings": [
                _finding(
                    1, "Python AST", "SYN000", "error", "syntax", 1,
                    "Empty Python code",
                    "No code was submitted for analysis.",
                    "Paste Python code or upload a non-empty .py file.",
                )
            ],
        }

    try:
        tree = ast.parse(source)
    except SyntaxError as exc:
        line = exc.lineno or 1
        findings.append(
            _finding(
                1, "Python AST", "SYN001", "error", "syntax", line,
                "Syntax error prevents parsing",
                f"Python could not parse line {line}: {exc.msg}.",
                "Check colons, quotes, brackets, and indentation near this line.",
            )
        )
        return {"syntax_valid": False, "static_score": 25, "findings": findings}

    imported: list[tuple[str, int]] = []
    used_names: set[str] = set()

    for node in ast.walk(tree):
        if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load):
            used_names.add(node.id)
        elif isinstance(node, ast.Import):
            for alias in node.names:
                imported.append((alias.asname or alias.name.split(".")[0], node.lineno))
        elif isinstance(node, ast.ImportFrom):
            for alias in node.names:
                if alias.name == "*":
                    findings.append(
                        _finding(
                            len(findings) + 1, "Python AST", "QUA001", "warning", "quality",
                            node.lineno, "Wildcard import",
                            "Wildcard imports pull unknown names into scope.",
                            "Import only the specific symbols you need.",
                        )
                    )
                else:
                    imported.append((alias.asname or alias.name, node.lineno))
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            if not node.name.startswith("_") and not ast.get_docstring(node):
                findings.append(
                    _finding(
                        len(findings) + 1, "Python AST", "QUA002", "suggestion", "quality",
                        node.lineno, f"Missing docstring on '{node.name}'",
                        "Documenting public functions makes code easier to read and maintain.",
                        "Add a triple-quoted docstring describing purpose, inputs, and return value.",
                    )
                )
            for default in list(node.args.defaults) + [d for d in node.args.kw_defaults if d]:
                if isinstance(default, (ast.List, ast.Dict, ast.Set)):
                    findings.append(
                        _finding(
                            len(findings) + 1, "Python AST", "BUG001", "warning", "bug",
                            node.lineno, f"Mutable default argument in '{node.name}'",
                            "Mutable defaults are shared across function calls and can corrupt state.",
                            "Default to None and create the list, dict, or set inside the function.",
                        )
                    )
                    break
        elif isinstance(node, ast.ExceptHandler) and node.type is None:
            findings.append(
                _finding(
                    len(findings) + 1, "Python AST", "BUG002", "warning", "bug",
                    node.lineno, "Bare except clause",
                    "A bare except catches KeyboardInterrupt and SystemExit, hiding real bugs.",
                    "Catch specific exception types such as ValueError or OSError.",
                )
            )
        elif isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Div, ast.FloorDiv, ast.Mod)):
            if isinstance(node.right, ast.Constant) and node.right.value == 0:
                findings.append(
                    _finding(
                        len(findings) + 1, "Python AST", "BUG005", "error", "bug",
                        node.lineno, "Division by literal zero",
                        "This expression will raise ZeroDivisionError at runtime.",
                        "Validate that the denominator is non-zero before dividing.",
                    )
                )
        elif isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name):
                    if target.id in BUILTINS_SHADOW:
                        findings.append(
                            _finding(
                                len(findings) + 1, "Python AST", "QUA007", "suggestion", "quality",
                                target.lineno, f"Variable '{target.id}' shadows built-in",
                                f"Reassigning '{target.id}' overrides Python's built-in {target.id}.",
                                f"Rename to a more descriptive variable name.",
                            )
                        )
                    if (
                        SECRET_PATTERN.search(target.id)
                        and isinstance(node.value, ast.Constant)
                        and isinstance(node.value.value, str)
                        and len(node.value.value.strip()) >= 6
                    ):
                        findings.append(
                            _finding(
                                len(findings) + 1, "Python AST", "SEC001", "error", "security",
                                node.lineno, f"Possible hardcoded secret in '{target.id}'",
                                "Hardcoded credentials in source code can leak via GitHub or logs.",
                                "Load secrets from environment variables via os.environ.get().",
                            )
                        )
        elif isinstance(node, ast.Call):
            name = _call_name(node)
            if name in {"eval", "exec"}:
                findings.append(
                    _finding(
                        len(findings) + 1, "Python AST", "SEC002", "error", "security",
                        node.lineno, f"Unsafe call to {name}()",
                        f"{name}() executes arbitrary Python code and is dangerous with untrusted input.",
                        "Use ast.literal_eval() for safe literals or an explicit mapping.",
                    )
                )
            elif name in {"os.system", "os.popen"}:
                findings.append(
                    _finding(
                        len(findings) + 1, "Python AST", "SEC003", "error", "security",
                        node.lineno, f"Shell command risk via {name}()",
                        "Passing dynamic strings to a shell exposes the app to command injection.",
                        "Use subprocess.run([...], shell=False, check=True).",
                    )
                )
            elif name.startswith("subprocess.") and any(
                kw.arg == "shell" and isinstance(kw.value, ast.Constant) and kw.value.value is True
                for kw in node.keywords
            ):
                findings.append(
                    _finding(
                        len(findings) + 1, "Python AST", "SEC004", "error", "security",
                        node.lineno, "subprocess called with shell=True",
                        "shell=True enables shell injection if untrusted data enters the command.",
                        "Pass an argument list with shell=False.",
                    )
                )
            elif name in {"pickle.load", "pickle.loads"}:
                findings.append(
                    _finding(
                        len(findings) + 1, "Python AST", "SEC005", "error", "security",
                        node.lineno, f"Unsafe deserialization via {name}()",
                        "Untrusted pickle payloads can execute arbitrary code when loaded.",
                        "Use JSON for exchanging untrusted data.",
                    )
                )
            elif name.endswith(".execute") and node.args:
                if isinstance(node.args[0], (ast.JoinedStr, ast.BinOp)):
                    findings.append(
                        _finding(
                            len(findings) + 1, "Python AST", "SEC007", "error", "security",
                            node.lineno, "Potential SQL injection",
                            "Dynamic SQL strings built with f-strings or + allow SQL injection.",
                            "Use parameterized queries with placeholders and parameter tuples.",
                        )
                    )

    for name, lineno in imported:
        if name not in used_names:
            findings.append(
                _finding(
                    len(findings) + 1, "Python AST", "QUA008", "warning", "quality",
                    lineno, f"Unused import '{name}'",
                    f"'{name}' is imported but never referenced in the file.",
                    "Remove unused imports to keep code clean.",
                )
            )

    if enable_pylint:
        existing_keys = {(f["line"], f["code"]) for f in findings}
        for p_item in _run_pylint(source):
            if (p_item["line"], p_item["code"]) not in existing_keys:
                p_item["id"] = f"static-{len(findings) + 1}"
                findings.append(p_item)

    score = 100
    for f in findings:
        score -= 14 if f["severity"] == "error" else 6 if f["severity"] == "warning" else 2
    score = max(10, min(100, score))

    return {"syntax_valid": True, "static_score": score, "findings": findings}
`,
  },
  {
    path: "app/ai_reviewer.py",
    category: "backend",
    description: "Google Gemini API reviewer with structured JSON output and graceful static-only fallback.",
    content: `"""Google Gemini integration for plain-English code review and fixes."""
from __future__ import annotations

import json
import os
from typing import Any

from google import genai
from google.genai import types


def review_with_gemini(
    source_code: str,
    filename: str,
    static_findings: list[dict[str, Any]],
    api_key: str | None = None,
    model_name: str | None = None,
) -> dict[str, Any]:
    """Run an AI review using Google Gemini; degrades cleanly if unavailable."""
    key = (api_key or os.environ.get("GEMINI_API_KEY", "")).strip()
    if not key:
        return {
            "ok": False,
            "error": "GEMINI_API_KEY is not configured. Running in static-analysis-only mode.",
        }

    model = (model_name or os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")).strip()
    static_summary = "\\n".join(
        f"- [{f['severity'].upper()} {f['code']}] line {f.get('line') or 'file'}: {f['title']}"
        for f in static_findings[:20]
    ) or "None reported by static rules."

    prompt = (
        f"You are CodeGuard AI, a senior Python code reviewer.\\n"
        f"Review file: {filename}\\n\\n"
        f"Confirmed static findings:\\n{static_summary}\\n\\n"
        f"Source code:\\n\`\`\`python\\n{source_code}\\n\`\`\`\\n\\n"
        "Respond strictly as JSON with keys: "
        "summary (string), ai_score (int 0-100), "
        "findings (array of {severity, category, line, title, explanation, suggested_fix}), "
        "optimizations (array of strings), corrected_code (string). "
        "Explain issues in simple English. Never claim code is guaranteed safe."
    )

    try:
        client = genai.Client(api_key=key)
        response = client.models.generate_content(
            model=model,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.2,
            ),
        )
        raw_text = (response.text or "").strip()
        if not raw_text:
            return {"ok": False, "error": "Gemini returned an empty response."}

        data = json.loads(raw_text)
        ai_findings = []
        for idx, item in enumerate(data.get("findings", [])[:10], start=1):
            sev = item.get("severity", "suggestion")
            if sev not in {"error", "warning", "suggestion"}:
                sev = "suggestion"
            line_val = item.get("line")
            line_num = int(line_val) if isinstance(line_val, int) and line_val > 0 else None
            ai_findings.append(
                {
                    "id": f"ai-{idx}",
                    "source": "ai",
                    "tool": "Gemini AI",
                    "code": f"AI{idx:03d}",
                    "severity": sev,
                    "category": str(item.get("category", "quality")),
                    "line": line_num,
                    "title": str(item.get("title", "AI recommendation"))[:140],
                    "explanation": str(item.get("explanation", ""))[:800],
                    "suggested_fix": str(item.get("suggested_fix", ""))[:800],
                }
            )

        ai_score = data.get("ai_score")
        if not isinstance(ai_score, int):
            ai_score = 70
        ai_score = max(0, min(100, ai_score))

        return {
            "ok": True,
            "summary": str(data.get("summary", "AI review completed.")),
            "ai_score": ai_score,
            "findings": ai_findings,
            "optimizations": [str(x) for x in data.get("optimizations", [])[:8]],
            "corrected_code": str(data.get("corrected_code", source_code)),
        }
    except Exception:
        return {
            "ok": False,
            "error": "Gemini API request failed. Showing confirmed static analysis results only.",
        }
`,
  },
  {
    path: "app/routes.py",
    category: "backend",
    description: "Protected Flask routes for authentication, dashboard, review submission, history, reports, and downloads.",
    content: `"""HTTP routes for CodeGuard AI."""
from __future__ import annotations

import json
import re
from pathlib import Path
from flask import (
    Blueprint,
    Response,
    abort,
    current_app,
    flash,
    redirect,
    render_template,
    request,
    url_for,
)
from flask_login import current_user, login_required, login_user, logout_user
from sqlalchemy import func
from werkzeug.utils import secure_filename

from app import db
from app.ai_reviewer import review_with_gemini
from app.code_analyzer import analyze_python_code
from app.models import CodeReview, User

main_bp = Blueprint("main", __name__)
EMAIL_RE = re.compile(r"^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")


@main_bp.route("/")
def index():
    if current_user.is_authenticated:
        return redirect(url_for("main.dashboard"))
    return redirect(url_for("main.login"))


@main_bp.route("/register", methods=["GET", "POST"])
def register():
    if current_user.is_authenticated:
        return redirect(url_for("main.dashboard"))

    if request.method == "POST":
        full_name = request.form.get("full_name", "").strip()
        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")
        confirm = request.form.get("confirm_password", "")

        if len(full_name) < 2:
            flash("Please enter your full name (at least 2 characters).", "danger")
        elif not EMAIL_RE.match(email):
            flash("Please enter a valid email address.", "danger")
        elif len(password) < 8:
            flash("Password must be at least 8 characters long.", "danger")
        elif password != confirm:
            flash("Passwords do not match.", "danger")
        elif User.query.filter_by(email=email).first():
            flash("An account with that email already exists.", "danger")
        else:
            user = User(full_name=full_name, email=email)
            user.set_password(password)
            db.session.add(user)
            db.session.commit()
            login_user(user)
            flash("Account created. Welcome to CodeGuard AI!", "success")
            return redirect(url_for("main.dashboard"))

    return render_template("register.html")


@main_bp.route("/login", methods=["GET", "POST"])
def login():
    if current_user.is_authenticated:
        return redirect(url_for("main.dashboard"))

    if request.method == "POST":
        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")
        user = User.query.filter_by(email=email).first()
        if not user or not user.check_password(password):
            flash("Invalid email or password.", "danger")
        else:
            login_user(user)
            next_page = request.args.get("next", "")
            if next_page.startswith("/") and not next_page.startswith("//"):
                return redirect(next_page)
            return redirect(url_for("main.dashboard"))

    return render_template("login.html")


@main_bp.route("/logout", methods=["POST"])
@login_required
def logout():
    logout_user()
    flash("You have been signed out.", "info")
    return redirect(url_for("main.login"))


@main_bp.route("/dashboard")
@login_required
def dashboard():
    stats = (
        db.session.query(
            func.count(CodeReview.id),
            func.coalesce(func.sum(CodeReview.errors_count), 0),
            func.coalesce(func.avg(CodeReview.quality_score), 0),
        )
        .filter(CodeReview.user_id == current_user.id)
        .first()
    )
    total_reviews = int(stats[0] or 0)
    total_errors = int(stats[1] or 0)
    avg_score = int(round(float(stats[2] or 0)))

    recent_reviews = (
        CodeReview.query.filter_by(user_id=current_user.id)
        .order_by(CodeReview.created_at.desc())
        .limit(6)
        .all()
    )
    return render_template(
        "dashboard.html",
        total_reviews=total_reviews,
        total_errors=total_errors,
        avg_score=avg_score,
        recent_reviews=recent_reviews,
    )


@main_bp.route("/review", methods=["GET", "POST"])
@login_required
def review():
    if request.method == "POST":
        title = request.form.get("title", "").strip() or "Python Code Review"
        source_code = request.form.get("source_code", "")
        filename = "snippet.py"

        uploaded = request.files.get("python_file")
        if uploaded and uploaded.filename:
            safe_name = secure_filename(uploaded.filename)
            ext = Path(safe_name).suffix.lower()
            if ext not in current_app.config["ALLOWED_EXTENSIONS"]:
                flash("Only Python (.py) files are allowed.", "danger")
                return render_template("review.html", title=title, source_code=source_code), 400
            raw_bytes = uploaded.read()
            if len(raw_bytes) > current_app.config["MAX_CONTENT_LENGTH"]:
                flash("File exceeds maximum allowed size of 256 KB.", "danger")
                return render_template("review.html", title=title, source_code=source_code), 400
            try:
                source_code = raw_bytes.decode("utf-8")
            except UnicodeDecodeError:
                flash("Uploaded file must be UTF-8 encoded text.", "danger")
                return render_template("review.html", title=title, source_code=source_code), 400
            filename = safe_name or "uploaded.py"

        if not source_code.strip():
            flash("Please paste Python code or upload a .py file.", "danger")
            return render_template("review.html", title=title, source_code=source_code), 400

        static_res = analyze_python_code(
            source_code,
            enable_pylint=current_app.config.get("ENABLE_PYLINT", True),
        )
        static_findings = static_res["findings"]
        static_score = int(static_res["static_score"])

        ai_res = review_with_gemini(
            source_code=source_code,
            filename=filename,
            static_findings=static_findings,
            api_key=current_app.config.get("GEMINI_API_KEY"),
            model_name=current_app.config.get("GEMINI_MODEL"),
        )

        if ai_res["ok"]:
            mode = "static_and_ai"
            ai_findings = ai_res["findings"]
            optimizations = ai_res["optimizations"]
            corrected_code = ai_res["corrected_code"]
            summary = ai_res["summary"]
            overall_score = int(round((static_score * 0.55) + (ai_res["ai_score"] * 0.45)))
            ai_error = None
        else:
            mode = "static_only"
            ai_findings = []
            optimizations = [
                "Configure GEMINI_API_KEY in .env to enable AI-powered explanations and refactored code."
            ]
            corrected_code = source_code
            summary = (
                f"Static analysis completed with {len(static_findings)} finding(s) "
                f"and a static score of {static_score}/100."
            )
            overall_score = static_score
            ai_error = ai_res.get("error")

        combined = static_findings + ai_findings
        errors_count = sum(1 for item in combined if item["severity"] == "error")
        warnings_count = sum(1 for item in combined if item["severity"] == "warning")
        suggestions_count = sum(1 for item in combined if item["severity"] == "suggestion")

        record = CodeReview(
            user_id=current_user.id,
            title=title[:160],
            filename=filename[:160],
            source_code=source_code,
            quality_score=overall_score,
            static_score=static_score,
            errors_count=errors_count,
            warnings_count=warnings_count,
            suggestions_count=suggestions_count,
            analysis_mode=mode,
            summary=summary,
            static_findings_json=json.dumps(static_findings),
            ai_findings_json=json.dumps(ai_findings),
            optimizations_json=json.dumps(optimizations),
            corrected_code=corrected_code,
            ai_error=ai_error,
        )
        db.session.add(record)
        db.session.commit()
        return redirect(url_for("main.report", review_id=record.id))

    return render_template("review.html", title="", source_code="")


@main_bp.route("/history")
@login_required
def history():
    query = request.args.get("q", "").strip()
    reviews_q = CodeReview.query.filter_by(user_id=current_user.id)
    if query:
        like_term = f"%{query}%"
        reviews_q = reviews_q.filter(
            db.or_(CodeReview.title.ilike(like_term), CodeReview.filename.ilike(like_term))
        )
    reviews = reviews_q.order_by(CodeReview.created_at.desc()).all()
    return render_template("history.html", reviews=reviews, search_query=query)


@main_bp.route("/report/<int:review_id>")
@login_required
def report(review_id: int):
    record = CodeReview.query.filter_by(id=review_id, user_id=current_user.id).first()
    if not record:
        abort(404)
    return render_template("report.html", review=record)


@main_bp.route("/report/<int:review_id>/download")
@login_required
def download_corrected(review_id: int):
    record = CodeReview.query.filter_by(id=review_id, user_id=current_user.id).first()
    if not record:
        abort(404)
    base_name = secure_filename(Path(record.filename).stem) or "corrected"
    return Response(
        record.corrected_code or record.source_code,
        mimetype="text/x-python",
        headers={
            "Content-Disposition": f'attachment; filename="{base_name}_corrected.py"'
        },
    )


@main_bp.route("/report/<int:review_id>/delete", methods=["POST"])
@login_required
def delete_review(review_id: int):
    record = CodeReview.query.filter_by(id=review_id, user_id=current_user.id).first()
    if not record:
        abort(404)
    db.session.delete(record)
    db.session.commit()
    flash("Review deleted from history.", "info")
    return redirect(url_for("main.history"))


@main_bp.app_errorhandler(404)
def not_found(_err):
    return render_template("errors/404.html"), 404


@main_bp.app_errorhandler(500)
def server_error(_err):
    db.session.rollback()
    return render_template("errors/500.html"), 500
`,
  },
];
