#!/usr/bin/env python3
"""Histogram of solve lengths from rubiks-hist.json."""
import json, sys
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from collections import Counter

data = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "/home/ken/Documents/Github/rubiks-cube-solver/experiments/histogram/rubiks-hist.json"))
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
ax.axvline(median, color="#228833", ls="--", lw=1.2, label=f"median {median}")
for b, k in zip(bars, xs):
    ax.text(b.get_x() + b.get_width() / 2, b.get_height(), str(c[k]),
            ha="center", va="bottom", fontsize=8)
ax.set_xlabel("solution length (moves, half-turn metric)")
ax.set_ylabel("cubes")
ax.set_title(f"1000 random 20-move scrambles, solved with two-phase IDA*\n"
             f"min {min(ok)} · median {median} · mean {mean:.2f} · max {max(ok)}"
             + (f" · {failed} failures" if failed else ""))
ax.legend()
ax.set_xticks(xs)
fig.tight_layout()
out = "/home/ken/Documents/Github/rubiks-cube-solver/experiments/histogram/rubiks-hist.png"
fig.savefig(out)
print(out, json.dumps({"n": len(ok), "failed": failed, "min": min(ok),
                       "median": median, "mean": round(mean, 2), "max": max(ok),
                       "counts": {str(k): c[k] for k in xs}}))
