"""Recomputes one fund's ratios in plain Python, from a separate source (mfapi.in).
Run: python3 tests/cross_check.py [AMFI code]   Compare with the figures on screen."""
import json, statistics as st, subprocess, sys
from pathlib import Path
code = sys.argv[1] if len(sys.argv) > 1 else "101762"
ds = json.loads((Path(__file__).resolve().parent.parent / "data/dataset.json").read_text())
raw = json.loads(subprocess.run(["curl", "-sSL", f"https://api.mfapi.in/mf/{code}"], capture_output=True, check=True).stdout)
nav = {"-".join(reversed(x["date"].split("-"))): float(x["nav"]) for x in raw["data"]}
v = [nav[max(d for d in nav if d <= ref)] for ref in ds["dates"][-37:]]
on = sorted((f["navs"][-1] / f["navs"][-37]) ** (1 / 3) - 1 for f in ds["funds"] if f["category"] == "Overnight" and f["navs"][-1] and f["navs"][-37])
rf = st.median(on); r = [b / a - 1 for a, b in zip(v, v[1:])]; m = (1 + rf) ** (1 / 12) - 1
sd = st.stdev(r) * 12 ** .5; down = (sum(min(x - m, 0) ** 2 for x in r) / 36) ** .5 * 12 ** .5; ex = (st.mean(r) - m) * 12
print(raw["meta"]["scheme_name"], f"| rf {rf:.4%} | SD {sd:.4%} | Sharpe {ex/sd:.4f} | Sortino {ex/down:.4f} | 3y {(v[-1]/v[0])**(1/3)-1:.4%}")
