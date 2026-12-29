"""Checks the hand-identified codes in amfi.REGULAR_GROWTH against NAV history.

A regular growth plan should trail its direct twin by a small, steady cost.
Run after a data refresh: python3 tests/check_overrides.py
"""
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "app"))
import amfi
DIRECT = {"127039": "127042", "152352": "152354", "152650": "152651", "152794": "152796", "152761": "152760",
          "145946": "145834", "151133": "151130", "151062": "151067", "147907": "147908", "138876": "138875", "154630": "154628"}
months = [json.loads(p.read_text())["navs"] for p in sorted((amfi.DATA / "months").glob("*.json"))]
for reg, direct in DIRECT.items():
    pairs = [(m[reg], m[direct]) for m in months if reg in m and direct in m]
    years = (len(pairs) - 1) / 12
    cagr = lambda i: (pairs[-1][i] / pairs[0][i]) ** (1 / years) - 1
    gap = (cagr(1) - cagr(0)) * 100
    print("OK   " if 0.05 < gap < 2.5 else "CHECK", reg, f"trails direct by {gap:.2f}% a year over {len(pairs) - 1} months")
