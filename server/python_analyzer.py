#!/usr/bin/env python3
"""
Safe static-only Python code analyzer for CodeGuard AI.

IMPORTANT:
- This script NEVER executes, imports, or compiles submitted user code into runnable bytecode.
- It inspects source text exclusively through Python's `ast` module and line-level heuristics.
- Input is read from stdin and structured JSON is written to stdout.
"""

from __future__ import annotations

import ast
import json
import re
import sys
from typing import Any

BUILTINS_SHADOW_WARN = {
    "list",
    "dict",
    "set",
    "tuple",
    "str",
    "int",
    "float",
    "bool",
    "id",
    "type",
    "input",
    "filter",
    "map",
    "sum",
    "min",
    "max",
    "open",
    "object",
    "len",
}

SECRET_NAME_PATTERN = re.compile(
    r"(api[_-]?key|secret|password|passwd|pwd|access[_-]?token|private[_-]?key|auth[_-]?token)",
    re.IGNORECASE,
)


def make_finding(
    idx: int,
    code: str,
    severity: str,
    category: str,
    line: int | None,
    column: int | None,
    title: str,
    explanation: str,
    suggested_fix: str,
    tool: str = "Python AST",
) -> dict[str, Any]:
    return {
        "id": f"static-{idx}",
        "source": "static",
        "tool": tool,
        "code": code,
        "severity": severity,
        "category": category,
        "line": line,
        "column": column,
        "title": title,
        "explanation": explanation,
        "suggested_fix": suggested_fix,
    }


def compute_max_nesting(tree: ast.AST) -> int:
    block_nodes = (ast.If, ast.For, ast.AsyncFor, ast.While, ast.With, ast.AsyncWith, ast.Try)

    def walk(node: ast.AST, depth: int) -> int:
        best = depth
        for child in ast.iter_child_nodes(node):
            next_depth = depth + 1 if isinstance(child, block_nodes) else depth
            sub = walk(child, next_depth)
            if sub > best:
                best = sub
        return best

    return walk(tree, 0)


def check_line_quality(lines: list[str], findings: list[dict[str, Any]]) -> None:
    long_lines_reported = 0
    trailing_ws_reported = 0

    for lineno, line in enumerate(lines, start=1):
        if len(line) > 100 and long_lines_reported < 5:
            long_lines_reported += 1
            findings.append(
                make_finding(
                    len(findings) + 1,
                    "STY001",
                    "suggestion",
                    "quality",
                    lineno,
                    101,
                    "Line exceeds 100 characters",
                    f"Line {lineno} is {len(line)} characters long, which can hurt readability in code reviews and split-screen editors.",
                    "Wrap long expressions or strings across multiple lines following PEP 8 style.",
                    tool="Style Rules",
                )
            )
        if line.rstrip(" \t") != line and line.strip() != "" and trailing_ws_reported < 3:
            trailing_ws_reported += 1
            findings.append(
                make_finding(
                    len(findings) + 1,
                    "STY002",
                    "suggestion",
                    "quality",
                    lineno,
                    len(line.rstrip(" \t")) + 1,
                    "Trailing whitespace detected",
                    "Extra spaces or tabs at the end of a line create noisy diffs.",
                    "Remove trailing spaces or configure your editor to trim whitespace on save.",
                    tool="Style Rules",
                )
            )


def get_call_name(node: ast.Call) -> str:
    func = node.func
    if isinstance(func, ast.Name):
        return func.id
    if isinstance(func, ast.Attribute):
        parts = [func.attr]
        cur = func.value
        while isinstance(cur, ast.Attribute):
            parts.append(cur.attr)
            cur = cur.value
        if isinstance(cur, ast.Name):
            parts.append(cur.id)
        return ".".join(reversed(parts))
    return ""


def is_dynamic_string_expr(node: ast.AST) -> bool:
    if isinstance(node, ast.JoinedStr):
        return True
    if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Add, ast.Mod)):
        return True
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr == "format":
        return True
    return False


def analyze_code(source: str) -> dict[str, Any]:
    lines = source.splitlines()
    total_lines = len(lines)
    comment_lines = sum(1 for ln in lines if ln.strip().startswith("#"))
    code_lines = sum(1 for ln in lines if ln.strip() and not ln.strip().startswith("#"))

    findings: list[dict[str, Any]] = []
    metrics = {
        "total_lines": total_lines,
        "code_lines": code_lines,
        "comment_lines": comment_lines,
        "functions_count": 0,
        "classes_count": 0,
        "imports_count": 0,
        "max_nesting": 0,
    }

    if not source.strip():
        return {
            "syntax_valid": False,
            "static_score": 0,
            "findings": [
                make_finding(
                    1,
                    "SYN000",
                    "error",
                    "syntax",
                    1,
                    1,
                    "Empty Python source",
                    "No Python code was provided to analyze.",
                    "Paste Python code or upload a non-empty .py file.",
                )
            ],
            "metrics": metrics,
        }

    try:
        tree = ast.parse(source)
    except SyntaxError as exc:
        err_line = exc.lineno or 1
        err_col = exc.offset or 1
        msg = exc.msg or "Invalid Python syntax"
        findings.append(
            make_finding(
                1,
                "SYN001",
                "error",
                "syntax",
                err_line,
                err_col,
                "Syntax error prevents parsing",
                f"Python could not parse this file near line {err_line}: {msg}.",
                "Check for missing colons, unclosed parentheses/quotes, or inconsistent indentation on or just above this line.",
            )
        )
        return {
            "syntax_valid": False,
            "static_score": 25,
            "findings": findings,
            "metrics": metrics,
        }

    metrics["max_nesting"] = compute_max_nesting(tree)

    # Track imports and used names for unused-import check
    imported_names: list[tuple[str, int, int]] = []
    used_names: set[str] = set()

    for node in ast.walk(tree):
        if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load):
            used_names.add(node.id)
        elif isinstance(node, ast.Attribute):
            # Capture root variable/module name
            cur: ast.AST = node.value
            while isinstance(cur, ast.Attribute):
                cur = cur.value
            if isinstance(cur, ast.Name):
                used_names.add(cur.id)

        if isinstance(node, ast.Import):
            metrics["imports_count"] += len(node.names)
            for alias in node.names:
                bound = alias.asname or alias.name.split(".")[0]
                imported_names.append((bound, node.lineno, node.col_offset + 1))

        elif isinstance(node, ast.ImportFrom):
            metrics["imports_count"] += len(node.names)
            for alias in node.names:
                if alias.name == "*":
                    findings.append(
                        make_finding(
                            len(findings) + 1,
                            "QUA001",
                            "warning",
                            "quality",
                            node.lineno,
                            node.col_offset + 1,
                            "Wildcard import obscures namespace",
                            f"'from {node.module or ''} import *' pulls unknown symbols into scope and risks accidental name collisions.",
                            "Import only the specific classes or functions your module needs.",
                        )
                    )
                else:
                    bound = alias.asname or alias.name
                    imported_names.append((bound, node.lineno, node.col_offset + 1))

        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            metrics["functions_count"] += 1

            # Missing docstring on public function
            if not node.name.startswith("_") and not ast.get_docstring(node):
                findings.append(
                    make_finding(
                        len(findings) + 1,
                        "QUA002",
                        "suggestion",
                        "quality",
                        node.lineno,
                        node.col_offset + 1,
                        f"Missing docstring on function '{node.name}'",
                        "Public functions are easier to maintain and review when their purpose, inputs, and return values are documented.",
                        "Add a short triple-quoted docstring directly below the function definition.",
                    )
                )

            # Mutable default arguments
            all_defaults = list(node.args.defaults) + [
                d for d in node.args.kw_defaults if d is not None
            ]
            for default in all_defaults:
                if isinstance(default, (ast.List, ast.Dict, ast.Set)):
                    findings.append(
                        make_finding(
                            len(findings) + 1,
                            "BUG001",
                            "warning",
                            "bug",
                            node.lineno,
                            default.col_offset + 1,
                            f"Mutable default argument in '{node.name}'",
                            "Default lists, dicts, or sets are created once when the function is defined and shared across all calls, causing hard-to-trace state bugs.",
                            "Use None as the default value and initialize a new list, dict, or set inside the function body.",
                        )
                    )
                    break

            # Too many arguments
            total_args = len(node.args.args) + len(node.args.kwonlyargs)
            if total_args > 6:
                findings.append(
                    make_finding(
                        len(findings) + 1,
                        "QUA003",
                        "suggestion",
                        "quality",
                        node.lineno,
                        node.col_offset + 1,
                        f"Function '{node.name}' accepts {total_args} parameters",
                        "Functions with many parameters are harder to read, test, and call correctly.",
                        "Group related parameters into a dataclass or dictionary, or split responsibilities into smaller functions.",
                    )
                )

            # Long function check
            if hasattr(node, "end_lineno") and node.end_lineno:
                length = node.end_lineno - node.lineno + 1
                if length > 50:
                    findings.append(
                        make_finding(
                            len(findings) + 1,
                            "QUA004",
                            "suggestion",
                            "quality",
                            node.lineno,
                            node.col_offset + 1,
                            f"Long function '{node.name}' ({length} lines)",
                            "Functions longer than ~50 lines often mix multiple tasks and become difficult to debug.",
                            "Extract cohesive sub-steps into well-named helper functions.",
                        )
                    )

            # Unreachable statements in function body
            check_unreachable(node.body, findings)

        elif isinstance(node, ast.ClassDef):
            metrics["classes_count"] += 1
            if not node.name.startswith("_") and not ast.get_docstring(node):
                findings.append(
                    make_finding(
                        len(findings) + 1,
                        "QUA005",
                        "suggestion",
                        "quality",
                        node.lineno,
                        node.col_offset + 1,
                        f"Missing docstring on class '{node.name}'",
                        "Documenting classes helps teammates understand their responsibility and usage.",
                        "Add a brief docstring right after the class header.",
                    )
                )

        elif isinstance(node, ast.ExceptHandler):
            if node.type is None:
                findings.append(
                    make_finding(
                        len(findings) + 1,
                        "BUG002",
                        "warning",
                        "bug",
                        node.lineno,
                        node.col_offset + 1,
                        "Bare 'except:' clause catches system exits",
                        "A bare except catches KeyboardInterrupt, SystemExit, and coding bugs, hiding failures and making debugging very difficult.",
                        "Catch specific exceptions such as ValueError, KeyError, or OSError, and log or handle them explicitly.",
                    )
                )
            elif (
                isinstance(node.type, ast.Name)
                and node.type.id == "Exception"
                and len(node.body) == 1
                and isinstance(node.body[0], ast.Pass)
            ):
                findings.append(
                    make_finding(
                        len(findings) + 1,
                        "BUG003",
                        "warning",
                        "bug",
                        node.lineno,
                        node.col_offset + 1,
                        "Exception silently swallowed with 'pass'",
                        "Ignoring broad exceptions hides real runtime errors and leaves the program in an unexpected state.",
                        "Catch only the expected exception type and log the error or return a safe fallback with context.",
                    )
                )

        elif isinstance(node, ast.Compare):
            for op, comp in zip(node.ops, node.comparators):
                if isinstance(op, (ast.Eq, ast.NotEq)) and isinstance(comp, ast.Constant):
                    if comp.value is None or isinstance(comp.value, bool):
                        val_name = repr(comp.value)
                        good_op = "is" if isinstance(op, ast.Eq) else "is not"
                        findings.append(
                            make_finding(
                                len(findings) + 1,
                                "QUA006",
                                "suggestion",
                                "quality",
                                node.lineno,
                                node.col_offset + 1,
                                f"Comparison to {val_name} using equality operator",
                                f"In Python, singleton values like {val_name} should be compared by identity rather than '==' or '!='.",
                                f"Replace the comparison with '{good_op} {val_name}' (or simplify boolean checks directly).",
                            )
                        )

        elif isinstance(node, ast.Dict):
            seen_keys: set[Any] = set()
            for k in node.keys:
                if isinstance(k, ast.Constant) and isinstance(k.value, (str, int, float, bool)):
                    if k.value in seen_keys:
                        findings.append(
                            make_finding(
                                len(findings) + 1,
                                "BUG004",
                                "warning",
                                "bug",
                                k.lineno,
                                k.col_offset + 1,
                                f"Duplicate dictionary key {k.value!r}",
                                "Later entries with the same key silently overwrite earlier values in a Python dictionary literal.",
                                "Remove the duplicate key or rename one of the entries.",
                            )
                        )
                    seen_keys.add(k.value)

        elif isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Div, ast.FloorDiv, ast.Mod)):
            if isinstance(node.right, ast.Constant) and node.right.value == 0:
                findings.append(
                    make_finding(
                        len(findings) + 1,
                        "BUG005",
                        "error",
                        "bug",
                        node.lineno,
                        node.col_offset + 1,
                        "Division by literal zero",
                        "Dividing or taking modulo by 0 will immediately raise ZeroDivisionError at runtime.",
                        "Ensure the divisor is non-zero before performing the calculation.",
                    )
                )

        elif isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name):
                    # Shadowing builtin
                    if target.id in BUILTINS_SHADOW_WARN:
                        findings.append(
                            make_finding(
                                len(findings) + 1,
                                "QUA007",
                                "suggestion",
                                "quality",
                                target.lineno,
                                target.col_offset + 1,
                                f"Variable '{target.id}' shadows a Python built-in",
                                f"Reassigning '{target.id}' hides Python's built-in {target.id}() inside this scope, causing confusing TypeErrors later.",
                                f"Rename the variable to something descriptive such as 'user_{target.id}' or 'item_{target.id}'.",
                            )
                        )

                    # Hardcoded secret heuristic
                    if (
                        SECRET_NAME_PATTERN.search(target.id)
                        and isinstance(node.value, ast.Constant)
                        and isinstance(node.value.value, str)
                        and len(node.value.value.strip()) >= 6
                    ):
                        lower_val = node.value.value.lower()
                        if not any(
                            ph in lower_val
                            for ph in ("your_", "example", "placeholder", "changeme", "xxx")
                        ):
                            findings.append(
                                make_finding(
                                    len(findings) + 1,
                                    "SEC001",
                                    "error",
                                    "security",
                                    node.lineno,
                                    node.col_offset + 1,
                                    f"Possible hardcoded secret in '{target.id}'",
                                    "Storing passwords, tokens, or API keys directly in source code risks credential leaks via version control or logs.",
                                    "Read the secret from an environment variable using os.environ.get('...') instead.",
                                )
                            )

        elif isinstance(node, ast.Call):
            call_name = get_call_name(node)

            if call_name in {"eval", "exec"}:
                findings.append(
                    make_finding(
                        len(findings) + 1,
                        "SEC002",
                        "error",
                        "security",
                        node.lineno,
                        node.col_offset + 1,
                        f"Unsafe dynamic code execution via {call_name}()",
                        f"Calling {call_name}() on untrusted input allows arbitrary code execution and full system compromise.",
                        "Replace eval()/exec() with ast.literal_eval() for literals, a strict allowlist mapping, or a dedicated parser.",
                    )
                )

            elif call_name in {"os.system", "os.popen"}:
                findings.append(
                    make_finding(
                        len(findings) + 1,
                        "SEC003",
                        "error",
                        "security",
                        node.lineno,
                        node.col_offset + 1,
                        f"Potential command injection via {call_name}()",
                        "Invoking a system shell with constructed command strings allows attackers to inject extra shell commands.",
                        "Use subprocess.run([...], shell=False, check=True) with an explicit argument list instead.",
                    )
                )

            elif call_name.startswith("subprocess."):
                for kw in node.keywords:
                    if (
                        kw.arg == "shell"
                        and isinstance(kw.value, ast.Constant)
                        and kw.value.value is True
                    ):
                        findings.append(
                            make_finding(
                                len(findings) + 1,
                                "SEC004",
                                "error",
                                "security",
                                node.lineno,
                                node.col_offset + 1,
                                "subprocess called with shell=True",
                                "Enabling shell=True passes the command through the system shell, exposing the app to shell injection if inputs are dynamic.",
                                "Pass arguments as a list and set shell=False (the default).",
                            )
                        )

            elif call_name in {"pickle.load", "pickle.loads", "marshal.load", "marshal.loads"}:
                findings.append(
                    make_finding(
                        len(findings) + 1,
                        "SEC005",
                        "error",
                        "security",
                        node.lineno,
                        node.col_offset + 1,
                        f"Unsafe deserialization using {call_name}()",
                        "Deserializing untrusted pickle or marshal payloads can execute arbitrary Python code during loading.",
                        "Use JSON or another safe data format for untrusted inputs.",
                    )
                )

            elif call_name == "yaml.load":
                has_safe_loader = any(
                    kw.arg == "Loader"
                    and isinstance(kw.value, ast.Attribute)
                    and kw.value.attr in {"SafeLoader", "CSafeLoader"}
                    for kw in node.keywords
                )
                if not has_safe_loader:
                    findings.append(
                        make_finding(
                            len(findings) + 1,
                            "SEC006",
                            "warning",
                            "security",
                            node.lineno,
                            node.col_offset + 1,
                            "Unsafe yaml.load() without SafeLoader",
                            "yaml.load() with the default or unsafe loader can instantiate arbitrary objects from YAML data.",
                            "Replace yaml.load() with yaml.safe_load().",
                        )
                    )

            elif call_name.endswith(".execute") and node.args:
                if is_dynamic_string_expr(node.args[0]):
                    findings.append(
                        make_finding(
                            len(findings) + 1,
                            "SEC007",
                            "error",
                            "security",
                            node.lineno,
                            node.col_offset + 1,
                            "Potential SQL injection in database query",
                            "Building SQL queries with f-strings, concatenation, or .format() lets user input alter the query structure.",
                            "Use parameterized queries with placeholders (e.g., cursor.execute('SELECT * FROM users WHERE email = ?', (email,))).",
                        )
                    )

            elif call_name in {"hashlib.md5", "hashlib.sha1"}:
                findings.append(
                    make_finding(
                        len(findings) + 1,
                        "SEC008",
                        "warning",
                        "security",
                        node.lineno,
                        node.col_offset + 1,
                        f"Weak hash algorithm {call_name}()",
                        "MD5 and SHA-1 are vulnerable to collision attacks and are unsafe for passwords or security signatures.",
                        "Use bcrypt/argon2/scrypt for passwords, and SHA-256 or SHA-512 for integrity checks.",
                    )
                )

            elif call_name == "tempfile.mktemp":
                findings.append(
                    make_finding(
                        len(findings) + 1,
                        "SEC009",
                        "warning",
                        "security",
                        node.lineno,
                        node.col_offset + 1,
                        "Insecure temporary file creation (mktemp)",
                        "tempfile.mktemp() introduces a race condition between generating a name and creating the file.",
                        "Use tempfile.NamedTemporaryFile() or tempfile.TemporaryDirectory().",
                    )
                )

            elif call_name.startswith("requests."):
                for kw in node.keywords:
                    if (
                        kw.arg == "verify"
                        and isinstance(kw.value, ast.Constant)
                        and kw.value.value is False
                    ):
                        findings.append(
                            make_finding(
                                len(findings) + 1,
                                "SEC010",
                                "warning",
                                "security",
                                node.lineno,
                                node.col_offset + 1,
                                "TLS certificate verification disabled (verify=False)",
                                "Disabling certificate verification exposes HTTP traffic to man-in-the-middle interception.",
                                "Remove verify=False and trust the proper CA bundle instead.",
                            )
                        )

    # Check unused imports
    for name, lineno, col in imported_names:
        if name not in used_names and not name.startswith("_"):
            findings.append(
                make_finding(
                    len(findings) + 1,
                    "QUA008",
                    "warning",
                    "quality",
                    lineno,
                    col,
                    f"Unused import '{name}'",
                    f"'{name}' is imported but never referenced anywhere in this file.",
                    "Remove unused imports to keep modules clean and startup time fast.",
                )
            )

    if metrics["max_nesting"] > 4:
        findings.append(
            make_finding(
                len(findings) + 1,
                "QUA009",
                "suggestion",
                "quality",
                None,
                None,
                f"Deep control-flow nesting (depth {metrics['max_nesting']})",
                "Deeply nested conditionals and loops increase cognitive load and hide edge cases.",
                "Use early returns (guard clauses) or extract inner blocks into helper functions.",
            )
        )

    check_line_quality(lines, findings)

    # Compute deterministic static quality score
    score = 100
    for f in findings:
        sev = f["severity"]
        if sev == "error":
            score -= 14
        elif sev == "warning":
            score -= 6
        else:
            score -= 2
    score = max(10, min(100, score))

    # Sort by severity then line number
    sev_order = {"error": 0, "warning": 1, "suggestion": 2}
    findings.sort(key=lambda item: (sev_order.get(item["severity"], 3), item["line"] or 999999))

    return {
        "syntax_valid": True,
        "static_score": score,
        "findings": findings,
        "metrics": metrics,
    }


def check_unreachable(stmts: list[ast.stmt], findings: list[dict[str, Any]]) -> None:
    for idx, stmt in enumerate(stmts):
        if isinstance(stmt, (ast.Return, ast.Raise, ast.Break, ast.Continue)):
            if idx < len(stmts) - 1:
                next_stmt = stmts[idx + 1]
                findings.append(
                    make_finding(
                        len(findings) + 1,
                        "BUG006",
                        "warning",
                        "bug",
                        next_stmt.lineno,
                        next_stmt.col_offset + 1,
                        "Unreachable code detected",
                        "This statement appears after a return, raise, break, or continue statement in the same block and will never run.",
                        "Remove the dead code or move it above the terminating statement if it should execute.",
                    )
                )
            break
        for child_body_attr in ("body", "orelse", "finalbody"):
            child_body = getattr(stmt, child_body_attr, None)
            if isinstance(child_body, list):
                check_unreachable(child_body, findings)


def main() -> None:
    source = sys.stdin.read()
    if len(source.encode("utf-8")) > 262_144:
        print(json.dumps({"error": "Submitted file exceeds 256 KB static analysis limit."}))
        sys.exit(1)
    result = analyze_code(source)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
