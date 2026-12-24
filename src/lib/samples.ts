export interface CodeSample {
  id: string;
  label: string;
  title: string;
  filename: string;
  code: string;
}

export const PYTHON_SAMPLES: CodeSample[] = [
  {
    id: "security",
    label: "Security Risks",
    title: "User Lookup Security Audit",
    filename: "user_lookup.py",
    code: `import os
import pickle
import sqlite3
import subprocess

API_KEY = "sk_live_example_hardcoded_secret"


def get_user(conn, email):
    cursor = conn.cursor()
    query = f"SELECT id, name FROM users WHERE email = '{email}'"
    cursor.execute(query)
    return cursor.fetchone()


def run_report(user_flag):
    subprocess.run("ls " + user_flag, shell=True)


def load_cache(raw_bytes):
    return pickle.loads(raw_bytes)


def calc(expression):
    return eval(expression)
`,
  },
  {
    id: "buggy",
    label: "Buggy Logic",
    title: "Order Calculator Bugs",
    filename: "order_calculator.py",
    code: `import json
import math


def add_item(item, cart=[]):
    cart.append(item)
    return cart


def parse_discount(value):
    try:
        return int(value) / 0
    except:
        return 0


def check_flag(flag):
    if flag == True:
        return "enabled"
    return "disabled"
    print("unreachable log")


def build_summary():
    data = {"subtotal": 50, "tax": 5, "subtotal": 60}
    list = [1, 2, 3]
    return data, list
`,
  },
  {
    id: "syntax",
    label: "Syntax Error",
    title: "Broken Function Definition",
    filename: "broken_parser.py",
    code: `def calculate_average(numbers)
    if len(numbers) == 0:
        return 0
    total = sum(numbers)
    return total / len(numbers)


scores = [85, 92, 78, 95]
print("Average:", calculate_average(scores))
`,
  },
];
