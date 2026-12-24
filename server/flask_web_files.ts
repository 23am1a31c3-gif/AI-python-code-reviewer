import type { BundleFile } from "./flask_python_files.ts";

export const FLASK_WEB_AND_DEPLOY_FILES: BundleFile[] = [
  {
    path: "app/templates/base.html",
    category: "templates",
    description: "Base Bootstrap 5 dark navy layout with responsive sidebar and navigation.",
    content: `<!doctype html>
<html lang="en" data-bs-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{% block title %}CodeGuard AI{% endblock %} – Python Code Reviewer</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet" />
  <link rel="stylesheet" href="{{ url_for('static', filename='css/styles.css') }}" />
</head>
<body>
  {% if current_user.is_authenticated %}
  <div class="d-flex min-vh-100">
    <aside class="cg-sidebar d-none d-lg-flex flex-column p-3">
      <a class="cg-brand text-decoration-none mb-4" href="{{ url_for('main.dashboard') }}">CodeGuard AI</a>
      <nav class="nav flex-column gap-1 flex-grow-1">
        <a class="nav-link cg-nav-link {% if request.endpoint == 'main.dashboard' %}active{% endif %}" href="{{ url_for('main.dashboard') }}">Dashboard</a>
        <a class="nav-link cg-nav-link {% if request.endpoint == 'main.review' %}active{% endif %}" href="{{ url_for('main.review') }}">New Review</a>
        <a class="nav-link cg-nav-link {% if request.endpoint in ['main.history', 'main.report'] %}active{% endif %}" href="{{ url_for('main.history') }}">Review History</a>
      </nav>
      <div class="border-top border-secondary-subtle pt-3">
        <div class="small text-secondary mb-2 text-truncate">{{ current_user.full_name }}</div>
        <form method="post" action="{{ url_for('main.logout') }}">
          <button type="submit" class="btn btn-outline-secondary btn-sm w-100">Sign Out</button>
        </form>
      </div>
    </aside>

    <div class="flex-grow-1 d-flex flex-column">
      <header class="cg-topbar d-flex align-items-center justify-content-between px-4 py-3 d-lg-none">
        <a class="cg-brand text-decoration-none" href="{{ url_for('main.dashboard') }}">CodeGuard AI</a>
        <div class="d-flex gap-2">
          <a class="btn btn-sm btn-outline-light" href="{{ url_for('main.review') }}">Review</a>
          <a class="btn btn-sm btn-outline-secondary" href="{{ url_for('main.history') }}">History</a>
          <form method="post" action="{{ url_for('main.logout') }}">
            <button type="submit" class="btn btn-sm btn-outline-secondary">Out</button>
          </form>
        </div>
      </header>

      <main class="flex-grow-1 p-4 p-lg-5">
        {% with messages = get_flashed_messages(with_categories=true) %}
          {% if messages %}
            {% for category, message in messages %}
              <div class="alert alert-{{ category }} alert-dismissible fade show" role="alert">
                {{ message }}
                <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
              </div>
            {% endfor %}
          {% endif %}
        {% endwith %}
        {% block content %}{% endblock %}
      </main>
    </div>
  </div>
  {% else %}
  <main class="min-vh-100 d-flex align-items-center justify-content-center p-4">
    <div class="w-100" style="max-width: 440px;">
      {% with messages = get_flashed_messages(with_categories=true) %}
        {% if messages %}
          {% for category, message in messages %}
            <div class="alert alert-{{ category }}" role="alert">{{ message }}</div>
          {% endfor %}
        {% endif %}
      {% endwith %}
      {% block auth_content %}{% endblock %}
    </div>
  </main>
  {% endif %}
  <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
  <script src="{{ url_for('static', filename='js/app.js') }}"></script>
</body>
</html>
`,
  },
  {
    path: "app/templates/login.html",
    category: "templates",
    description: "Clean dark navy sign-in page.",
    content: `{% extends "base.html" %}
{% block title %}Sign In{% endblock %}
{% block auth_content %}
<div class="cg-card p-4 p-md-5">
  <h1 class="h4 fw-semibold mb-1">CodeGuard AI</h1>
  <p class="text-secondary small mb-4">Sign in to review Python code and view your saved reports.</p>
  <form method="post" action="{{ url_for('main.login') }}">
    <div class="mb-3">
      <label class="form-label small" for="email">Email</label>
      <input class="form-control cg-input" id="email" name="email" type="email" required />
    </div>
    <div class="mb-4">
      <label class="form-label small" for="password">Password</label>
      <input class="form-control cg-input" id="password" name="password" type="password" required />
    </div>
    <button class="btn btn-primary w-100 mb-3" type="submit">Sign In</button>
    <p class="text-center small text-secondary mb-0">
      No account? <a href="{{ url_for('main.register') }}" class="text-info">Create one</a>
    </p>
  </form>
</div>
{% endblock %}
`,
  },
  {
    path: "app/templates/register.html",
    category: "templates",
    description: "Registration page with full name, email, and password confirmation.",
    content: `{% extends "base.html" %}
{% block title %}Create Account{% endblock %}
{% block auth_content %}
<div class="cg-card p-4 p-md-5">
  <h1 class="h4 fw-semibold mb-1">Create Account</h1>
  <p class="text-secondary small mb-4">Start analyzing Python files safely with CodeGuard AI.</p>
  <form method="post" action="{{ url_for('main.register') }}">
    <div class="mb-3">
      <label class="form-label small" for="full_name">Full name</label>
      <input class="form-control cg-input" id="full_name" name="full_name" type="text" required minlength="2" />
    </div>
    <div class="mb-3">
      <label class="form-label small" for="email">Email</label>
      <input class="form-control cg-input" id="email" name="email" type="email" required />
    </div>
    <div class="mb-3">
      <label class="form-label small" for="password">Password (8+ characters)</label>
      <input class="form-control cg-input" id="password" name="password" type="password" required minlength="8" />
    </div>
    <div class="mb-4">
      <label class="form-label small" for="confirm_password">Confirm password</label>
      <input class="form-control cg-input" id="confirm_password" name="confirm_password" type="password" required minlength="8" />
    </div>
    <button class="btn btn-primary w-100 mb-3" type="submit">Create Account</button>
    <p class="text-center small text-secondary mb-0">
      Already registered? <a href="{{ url_for('main.login') }}" class="text-info">Sign in</a>
    </p>
  </form>
</div>
{% endblock %}
`,
  },
  {
    path: "app/templates/dashboard.html",
    category: "templates",
    description: "Developer dashboard displaying metrics and recent review history.",
    content: `{% extends "base.html" %}
{% block title %}Dashboard{% endblock %}
{% block content %}
<div class="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
  <div>
    <h1 class="h3 fw-semibold mb-1">Welcome back, {{ current_user.full_name }}</h1>
    <p class="text-secondary small mb-0">Overview of your Python static analysis and AI code reviews.</p>
  </div>
  <div class="d-flex gap-2">
    <a href="{{ url_for('main.review') }}" class="btn btn-primary">Start New Review</a>
    <a href="{{ url_for('main.history') }}" class="btn btn-outline-secondary">View Review History</a>
  </div>
</div>

<div class="row g-3 mb-4">
  <div class="col-md-4">
    <div class="cg-card p-3">
      <div class="text-secondary small">Total Reviews</div>
      <div class="h3 fw-semibold mt-1 mb-0">{{ total_reviews }}</div>
    </div>
  </div>
  <div class="col-md-4">
    <div class="cg-card p-3">
      <div class="text-secondary small">Detected Errors</div>
      <div class="h3 fw-semibold mt-1 mb-0 text-danger">{{ total_errors }}</div>
    </div>
  </div>
  <div class="col-md-4">
    <div class="cg-card p-3">
      <div class="text-secondary small">Average Quality Score</div>
      <div class="h3 fw-semibold mt-1 mb-0 text-info">{{ avg_score }}/100</div>
    </div>
  </div>
</div>

<div class="cg-card p-4">
  <h2 class="h6 fw-semibold mb-3">Recent Review History</h2>
  {% if recent_reviews %}
  <div class="table-responsive">
    <table class="table table-dark table-hover align-middle mb-0">
      <thead>
        <tr>
          <th>Review</th>
          <th>File</th>
          <th>Mode</th>
          <th class="text-end">Score</th>
          <th class="text-end">Issues</th>
          <th class="text-end">Date</th>
        </tr>
      </thead>
      <tbody>
        {% for item in recent_reviews %}
        <tr>
          <td><a class="text-decoration-none text-light" href="{{ url_for('main.report', review_id=item.id) }}">{{ item.title }}</a></td>
          <td class="font-monospace small text-secondary">{{ item.filename }}</td>
          <td class="small text-secondary">{{ "Static + AI" if item.analysis_mode == "static_and_ai" else "Static only" }}</td>
          <td class="text-end font-monospace">{{ item.quality_score }}/100</td>
          <td class="text-end font-monospace small">{{ item.errors_count }}E · {{ item.warnings_count }}W</td>
          <td class="text-end small text-secondary">{{ item.created_at.strftime('%Y-%m-%d %H:%M') }}</td>
        </tr>
        {% endfor %}
      </tbody>
    </table>
  </div>
  {% else %}
  <p class="text-secondary small mb-3">No reviews saved yet. Submit your first Python snippet or file to generate a report.</p>
  <a href="{{ url_for('main.review') }}" class="btn btn-sm btn-primary">Start First Review</a>
  {% endif %}
</div>
{% endblock %}
`,
  },
  {
    path: "app/templates/review.html",
    category: "templates",
    description: "Python code editor and .py file upload submission form.",
    content: `{% extends "base.html" %}
{% block title %}New Review{% endblock %}
{% block content %}
<h1 class="h3 fw-semibold mb-1">New Python Code Review</h1>
<p class="text-secondary small mb-4">Paste Python code below or upload a .py file (up to 256 KB). Submitted code is analyzed statically and never executed.</p>

<form id="review-form" method="post" action="{{ url_for('main.review') }}" enctype="multipart/form-data" class="cg-card p-4">
  <div class="row g-3 mb-3">
    <div class="col-md-7">
      <label class="form-label small" for="title">Review title</label>
      <input class="form-control cg-input" id="title" name="title" type="text" value="{{ title }}" placeholder="e.g., Auth helper security check" />
    </div>
    <div class="col-md-5">
      <label class="form-label small" for="python_file">Or upload a .py file</label>
      <input class="form-control cg-input" id="python_file" name="python_file" type="file" accept=".py" />
    </div>
  </div>

  <div class="mb-3">
    <label class="form-label small" for="source_code">Python source code</label>
    <textarea class="form-control cg-input font-monospace" id="source_code" name="source_code" rows="15" placeholder="def greet(name):\n    print('Hello, ' + name)">{{ source_code }}</textarea>
  </div>

  <div class="d-flex align-items-center justify-content-between gap-3">
    <span class="small text-secondary" id="analysis-status">Ready to analyze.</span>
    <button class="btn btn-primary" id="submit-btn" type="submit">Analyze Python Code</button>
  </div>
</form>
{% endblock %}
`,
  },
  {
    path: "app/templates/history.html",
    category: "templates",
    description: "Searchable list of user-specific review reports.",
    content: `{% extends "base.html" %}
{% block title %}Review History{% endblock %}
{% block content %}
<div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
  <div>
    <h1 class="h3 fw-semibold mb-1">Review History</h1>
    <p class="text-secondary small mb-0">All saved reviews belonging exclusively to your account.</p>
  </div>
  <form method="get" action="{{ url_for('main.history') }}" class="d-flex gap-2">
    <input class="form-control form-control-sm cg-input" type="search" name="q" value="{{ search_query }}" placeholder="Search title or file..." />
    <button class="btn btn-sm btn-outline-light" type="submit">Filter</button>
  </form>
</div>

<div class="cg-card p-4">
  {% if reviews %}
  <div class="table-responsive">
    <table class="table table-dark table-hover align-middle mb-0">
      <thead>
        <tr>
          <th>Title</th>
          <th>File</th>
          <th>Mode</th>
          <th class="text-end">Score</th>
          <th class="text-end">E / W / S</th>
          <th class="text-end">Created</th>
          <th class="text-end">Actions</th>
        </tr>
      </thead>
      <tbody>
        {% for item in reviews %}
        <tr>
          <td>{{ item.title }}</td>
          <td class="font-monospace small text-secondary">{{ item.filename }}</td>
          <td class="small text-secondary">{{ "Static + AI" if item.analysis_mode == "static_and_ai" else "Static only" }}</td>
          <td class="text-end font-monospace">{{ item.quality_score }}/100</td>
          <td class="text-end font-monospace small">{{ item.errors_count }} / {{ item.warnings_count }} / {{ item.suggestions_count }}</td>
          <td class="text-end small text-secondary">{{ item.created_at.strftime('%Y-%m-%d %H:%M') }}</td>
          <td class="text-end">
            <a class="btn btn-sm btn-outline-info me-1" href="{{ url_for('main.report', review_id=item.id) }}">Open</a>
            <form method="post" action="{{ url_for('main.delete_review', review_id=item.id) }}" class="d-inline">
              <button class="btn btn-sm btn-outline-danger" type="submit">Delete</button>
            </form>
          </td>
        </tr>
        {% endfor %}
      </tbody>
    </table>
  </div>
  {% else %}
  <p class="text-secondary small mb-3">No matching reviews found.</p>
  <a class="btn btn-sm btn-primary" href="{{ url_for('main.review') }}">Start New Review</a>
  {% endif %}
</div>
{% endblock %}
`,
  },
  {
    path: "app/templates/report.html",
    category: "templates",
    description: "Detailed analysis report clearly separating static AST/Pylint findings from Gemini AI suggestions.",
    content: `{% extends "base.html" %}
{% block title %}Report: {{ review.title }}{% endblock %}
{% block content %}
<div class="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-4">
  <div>
    <h1 class="h3 fw-semibold mb-1">{{ review.title }}</h1>
    <div class="small text-secondary">
      {{ review.filename }} · {{ review.created_at.strftime('%Y-%m-%d %H:%M UTC') }} ·
      {{ "Static Analysis + Gemini AI" if review.analysis_mode == "static_and_ai" else "Static Analysis Only" }}
    </div>
  </div>
  <div class="d-flex gap-2">
    <a class="btn btn-sm btn-outline-light" href="{{ url_for('main.download_corrected', review_id=review.id) }}">Download Corrected .py</a>
    <a class="btn btn-sm btn-primary" href="{{ url_for('main.review') }}">New Review</a>
  </div>
</div>

{% if review.ai_error %}
<div class="alert alert-warning small">{{ review.ai_error }}</div>
{% endif %}

<div class="cg-note small mb-4">
  Passing static analysis does not prove code is free of bugs or security flaws. Always combine automated review with manual inspection and tests.
</div>

<div class="row g-3 mb-4">
  <div class="col-6 col-md-3"><div class="cg-card p-3"><div class="small text-secondary">Quality Score</div><div class="h3 mb-0 text-info">{{ review.quality_score }}/100</div></div></div>
  <div class="col-6 col-md-3"><div class="cg-card p-3"><div class="small text-secondary">Errors</div><div class="h3 mb-0 text-danger">{{ review.errors_count }}</div></div></div>
  <div class="col-6 col-md-3"><div class="cg-card p-3"><div class="small text-secondary">Warnings</div><div class="h3 mb-0 text-warning">{{ review.warnings_count }}</div></div></div>
  <div class="col-6 col-md-3"><div class="cg-card p-3"><div class="small text-secondary">Suggestions</div><div class="h3 mb-0">{{ review.suggestions_count }}</div></div></div>
</div>

<div class="cg-card p-4 mb-4">
  <h2 class="h6 fw-semibold mb-2">Summary</h2>
  <p class="text-secondary small mb-0">{{ review.summary }}</p>
</div>

<div class="cg-card p-4 mb-4">
  <h2 class="h6 fw-semibold mb-3">Confirmed Static Analysis Findings (AST & Pylint)</h2>
  {% if review.static_findings %}
    {% for f in review.static_findings %}
    <div class="border-top border-secondary-subtle py-3">
      <div class="small mb-1">
        <strong class="text-uppercase">{{ f.severity }}</strong> · {{ f.tool }} {{ f.code }}
        {% if f.line %}· Line {{ f.line }}{% endif %}
      </div>
      <div class="fw-semibold">{{ f.title }}</div>
      <div class="small text-secondary mt-1">{{ f.explanation }}</div>
      <div class="small text-info mt-1">Suggested fix: {{ f.suggested_fix }}</div>
    </div>
    {% endfor %}
  {% else %}
    <p class="small text-secondary mb-0">No static issues reported by AST or Pylint rules.</p>
  {% endif %}
</div>

<div class="cg-card p-4 mb-4">
  <h2 class="h6 fw-semibold mb-3">AI-Generated Suggestions (Google Gemini)</h2>
  {% if review.ai_findings %}
    {% for f in review.ai_findings %}
    <div class="border-top border-secondary-subtle py-3">
      <div class="small mb-1">
        <strong class="text-uppercase">{{ f.severity }}</strong> · Gemini AI {{ f.code }}
        {% if f.line %}· Line {{ f.line }}{% endif %}
      </div>
      <div class="fw-semibold">{{ f.title }}</div>
      <div class="small text-secondary mt-1">{{ f.explanation }}</div>
      <div class="small text-info mt-1">Suggested fix: {{ f.suggested_fix }}</div>
    </div>
    {% endfor %}
  {% else %}
    <p class="small text-secondary mb-0">No AI-generated findings recorded for this review.</p>
  {% endif %}
</div>

<div class="cg-card p-4 mb-4">
  <div class="d-flex justify-content-between align-items-center mb-3">
    <h2 class="h6 fw-semibold mb-0">Corrected Python Code</h2>
    <button type="button" class="btn btn-sm btn-outline-light" data-copy-target="corrected-code-block">Copy Code</button>
  </div>
  <pre class="cg-code mb-0"><code id="corrected-code-block">{{ review.corrected_code }}</code></pre>
</div>

<div class="cg-card p-4">
  <h2 class="h6 fw-semibold mb-2">Optimization Recommendations</h2>
  <ul class="small text-secondary mb-0">
    {% for opt in review.optimizations %}
      <li class="mb-1">{{ opt }}</li>
    {% endfor %}
  </ul>
</div>
{% endblock %}
`,
  },
  {
    path: "app/templates/errors/404.html",
    category: "templates",
    description: "Custom 404 error page.",
    content: `{% extends "base.html" %}
{% block title %}Not Found{% endblock %}
{% block content %}
<div class="cg-card p-5 text-center">
  <h1 class="h3 fw-semibold mb-2">Page Not Found</h1>
  <p class="text-secondary small mb-4">The requested review or page does not exist or belongs to another account.</p>
  <a href="{{ url_for('main.dashboard') }}" class="btn btn-primary">Return to Dashboard</a>
</div>
{% endblock %}
`,
  },
  {
    path: "app/templates/errors/500.html",
    category: "templates",
    description: "Custom 500 error page.",
    content: `{% extends "base.html" %}
{% block title %}Server Error{% endblock %}
{% block content %}
<div class="cg-card p-5 text-center">
  <h1 class="h3 fw-semibold mb-2">Something Went Wrong</h1>
  <p class="text-secondary small mb-4">An unexpected error occurred while processing your request.</p>
  <a href="{{ url_for('main.dashboard') }}" class="btn btn-primary">Return to Dashboard</a>
</div>
{% endblock %}
`,
  },
  {
    path: "app/static/css/styles.css",
    category: "static",
    description: "Dark navy and blue developer dashboard stylesheet.",
    content: `:root {
  --cg-bg: #090f1c;
  --cg-surface: #0f172a;
  --cg-border: #1e293b;
  --cg-accent: #3b82f6;
}

body {
  background-color: var(--cg-bg);
  color: #f1f5f9;
}

.cg-sidebar {
  width: 248px;
  background-color: var(--cg-surface);
  border-right: 1px solid var(--cg-border);
}

.cg-topbar {
  background-color: var(--cg-surface);
  border-bottom: 1px solid var(--cg-border);
}

.cg-brand {
  color: #f8fafc;
  font-weight: 700;
  font-size: 1.05rem;
  letter-spacing: -0.02em;
}

.cg-nav-link {
  color: #94a3b8;
  border-radius: 6px;
  padding: 0.55rem 0.75rem;
  font-size: 0.9rem;
}

.cg-nav-link:hover,
.cg-nav-link.active {
  color: #f8fafc;
  background-color: #162238;
}

.cg-card {
  background-color: var(--cg-surface);
  border: 1px solid var(--cg-border);
  border-radius: 10px;
}

.cg-input {
  background-color: #0b1220;
  border-color: var(--cg-border);
  color: #f1f5f9;
}

.cg-input:focus {
  background-color: #0b1220;
  border-color: var(--cg-accent);
  color: #f1f5f9;
  box-shadow: none;
}

.cg-code {
  background-color: #070d19;
  border: 1px solid var(--cg-border);
  border-radius: 8px;
  padding: 1rem;
  color: #e2e8f0;
  font-size: 0.85rem;
  overflow-x: auto;
}

.cg-note {
  background-color: #0f1b30;
  border: 1px solid #243b61;
  border-radius: 8px;
  padding: 0.75rem 1rem;
  color: #cbd5e1;
}
`,
  },
  {
    path: "app/static/js/app.js",
    category: "static",
    description: "Client-side helper for copy button, loading state, and tab indentation in the editor.",
    content: `document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("review-form");
  if (form) {
    form.addEventListener("submit", () => {
      const btn = document.getElementById("submit-btn");
      const status = document.getElementById("analysis-status");
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Analyzing...";
      }
      if (status) {
        status.textContent = "Running AST / Pylint static analysis and Gemini AI review...";
      }
    });
  }

  const editor = document.getElementById("source_code");
  if (editor) {
    editor.addEventListener("keydown", (event) => {
      if (event.key === "Tab") {
        event.preventDefault();
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        editor.value =
          editor.value.substring(0, start) + "    " + editor.value.substring(end);
        editor.selectionStart = editor.selectionEnd = start + 4;
      }
    });
  }

  document.querySelectorAll("[data-copy-target]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const targetId = btn.getAttribute("data-copy-target");
      const el = document.getElementById(targetId);
      if (!el) return;
      await navigator.clipboard.writeText(el.textContent || "");
      const original = btn.textContent;
      btn.textContent = "Copied";
      setTimeout(() => {
        btn.textContent = original;
      }, 1500);
    });
  });
});
`,
  },
  {
    path: "requirements.txt",
    category: "deploy",
    description: "Python dependencies for local development and Render deployment.",
    content: `Flask==3.1.0
Flask-Login==0.6.3
Flask-SQLAlchemy==3.1.1
Werkzeug==3.1.3
python-dotenv==1.0.1
google-genai==1.10.0
pylint==3.3.4
gunicorn==23.0.0
pytest==8.3.4
`,
  },
  {
    path: "render.yaml",
    category: "deploy",
    description: "Render Blueprint configuration for one-click web service deployment.",
    content: `services:
  - type: web
    name: codeguard-ai
    env: python
    plan: free
    buildCommand: pip install -r requirements.txt
    startCommand: gunicorn run:app
    envVars:
      - key: FLASK_ENV
        value: production
      - key: SECRET_KEY
        generateValue: true
      - key: GEMINI_API_KEY
        sync: false
      - key: ENABLE_PYLINT
        value: "true"
`,
  },
  {
    path: "Procfile",
    category: "deploy",
    description: "Process definition for Gunicorn on Render.",
    content: `web: gunicorn run:app
`,
  },
  {
    path: ".env.example",
    category: "deploy",
    description: "Environment variable template without real credentials.",
    content: `SECRET_KEY=replace-with-a-random-long-secret
FLASK_ENV=development
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
ENABLE_PYLINT=true
DATABASE_URL=sqlite:///instance/codeguard.db
`,
  },
  {
    path: ".gitignore",
    category: "deploy",
    description: "Ignore virtual environments, caches, SQLite database files, and secrets.",
    content: `.venv/
venv/
__pycache__/
*.pyc
.env
instance/
*.db
*.sqlite
.pytest_cache/
`,
  },
  {
    path: "tests/test_app.py",
    category: "tests",
    description: "Automated pytest suite verifying auth, syntax checks, upload validation, history, and access control.",
    content: `"""Automated tests for CodeGuard AI Flask application."""
import io
import pytest
from app import create_app, db
from config import TestingConfig


@pytest.fixture()
def app():
    application = create_app(TestingConfig)
    with application.app_context():
        yield application
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


def register_user(client, name="Test Dev", email="dev@example.com", password="Password123"):
    return client.post(
        "/register",
        data={
            "full_name": name,
            "email": email,
            "password": password,
            "confirm_password": password,
        },
        follow_redirects=True,
    )


def test_register_and_login_flow(client):
    res = register_user(client)
    assert res.status_code == 200
    assert b"Welcome back, Test Dev" in res.data

    client.post("/logout", follow_redirects=True)
    bad = client.post(
        "/login",
        data={"email": "dev@example.com", "password": "wrong"},
        follow_redirects=True,
    )
    assert b"Invalid email or password" in bad.data


def test_syntax_error_detection_and_history(client):
    register_user(client)
    res = client.post(
        "/review",
        data={"title": "Broken syntax", "source_code": "def broken(x\\n    return x"},
        follow_redirects=True,
    )
    assert res.status_code == 200
    assert b"Syntax error prevents parsing" in res.data

    hist = client.get("/history")
    assert b"Broken syntax" in hist.data


def test_file_upload_validation(client):
    register_user(client)
    bad_file = client.post(
        "/review",
        data={
            "title": "Bad ext",
            "python_file": (io.BytesIO(b"hello"), "notes.txt"),
        },
        content_type="multipart/form-data",
    )
    assert bad_file.status_code == 400
    assert b"Only Python (.py) files are allowed" in bad_file.data


def test_user_access_isolation(client):
    register_user(client, name="Alice", email="alice@example.com")
    client.post(
        "/review",
        data={"title": "Alice secret", "source_code": "def ok():\\n    return 1\\n"},
        follow_redirects=True,
    )
    client.post("/logout")

    register_user(client, name="Bob", email="bob@example.com")
    res = client.get("/report/1")
    assert res.status_code == 404
`,
  },
  {
    path: "README.md",
    category: "deploy",
    description: "Complete setup instructions for Windows PowerShell + VS Code, GitHub, Gemini, and Render.",
    content: `# CodeGuard AI – Intelligent Python Code Reviewer

A full-stack Flask + SQLite + Bootstrap 5 web application combining **safe static analysis (Python AST & Pylint)** with **Google Gemini AI** explanations and corrected code suggestions.

## Features
- Secure registration and login (Flask-Login + Werkzeug password hashing)
- Protected dashboard with review metrics and recent history
- Paste Python code or upload \`.py\` files (256 KB max, never executed on the server)
- Clear separation of confirmed static-analysis findings vs AI-generated suggestions
- Copy or download corrected Python files
- Works locally **without** a Gemini API key (static-analysis-only mode)
- Ready for Render deployment with \`render.yaml\` and \`Procfile\`

## Run on Windows (VS Code + PowerShell)

1. Open the extracted folder in **VS Code** and open a **PowerShell** terminal.
2. Create and activate a virtual environment:
   \`\`\`powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   \`\`\`
3. Install dependencies:
   \`\`\`powershell
   pip install -r requirements.txt
   \`\`\`
4. Copy the environment template:
   \`\`\`powershell
   Copy-Item .env.example .env
   \`\`\`
5. *(Optional)* Add your Gemini API key inside \`.env\`:
   \`\`\`env
   GEMINI_API_KEY=your_key_here
   \`\`\`
   Without it, CodeGuard AI runs automatically in **static-analysis-only** mode.
6. Run the app:
   \`\`\`powershell
   python run.py
   \`\`\`
   Open \`http://127.0.0.1:5000\` in your browser.

## Run Automated Tests
\`\`\`powershell
pytest
\`\`\`

## Upload to GitHub
\`\`\`powershell
git init
git add .
git commit -m "Initial commit: CodeGuard AI"
git branch -M main
git remote add origin https://github.com/<your-username>/codeguard-ai.git
git push -u origin main
\`\`\`

## Deploy on Render
1. Sign in at Render and click **New +** -> **Web Service**.
2. Connect your GitHub repository.
3. Build command: \`pip install -r requirements.txt\`
4. Start command: \`gunicorn run:app\`
5. Add environment variables:
   - \`SECRET_KEY\`: random strong string
   - \`FLASK_ENV\`: \`production\`
   - \`GEMINI_API_KEY\`: *(optional)* your Gemini API key
6. Click **Create Web Service**.
`,
  },
];
