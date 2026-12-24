#!/usr/bin/env python3
"""Histogram of solve lengths from rubiks-hist.json."""
import json, os, sys
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
data = json.load(open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "rubiks-hist.json")))
ok = [x for x in data if x is not None]
failed = len(data) - len(ok)
c = Counter(ok)
xs = sorted(c)
ys = [c[k] for k in xs]

fig, ax = plt.subplots(figsize=(9, 5), dpi=130)
bars = ax.bar(xs, ys, color="#4477aa", edgecolor="white")
mean = sum(ok) / len(ok)
srt = sorted(ok)
median = srt[len(srt) // 2]
ax.axvline(mean, color="#cc3311", ls="--", lw=1.2, label=f"mean {mean:.2f}")
for b, k in zip(bars, xs):
    ax.text(b.get_x() + b.get_width() / 2, b.get_height(), str(c[k]),
            ha="center", va="bottom", fontsize=8)
ax.set_xlabel("solution length (moves, half-turn metric)")
ax.set_ylabel("cubes")
ax.set_title(f"{len(data):,} random 20-move scrambles, solved in 20 moves or fewer"
             + (f" · {failed} failures" if failed else ""))
ax.legend()
ax.set_xticks(xs)
fig.tight_layout()
out = os.path.join(HERE, "rubiks-hist.png")
fig.savefig(out)
print(out, json.dumps({"n": len(ok), "failed": failed, "min": min(ok),
                       "median": median, "mean": round(mean, 2), "max": max(ok),
                       "counts": {str(k): c[k] for k in xs}}))
