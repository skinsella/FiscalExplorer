"""Turn the story CSV snapshots into story-data.json for the explorer.

Run `python3 build_story.py` from the repository root, then `Rscript build.R`.
The CSVs are checked-in snapshots from the SurplusData and NormsMeasurement
workspaces (see README). Standard library only.
"""
import csv
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def rows(name):
    with open(HERE / name, newline="", encoding="utf-8") as f:
        out = []
        for r in csv.DictReader(f):
            clean = {}
            for k, v in r.items():
                if k in ("exhibit", "spell_year", "term", "outcome", "definition", "id", "claim", "source", "verdict", "measure", "iso3c"):
                    clean[k] = v
                    continue
                if v in ("", "NA", "nan"):
                    clean[k] = None
                    continue
                try:
                    num = float(v)
                    clean[k] = int(num) if num.is_integer() and k in ("year", "speeches", "n", "countries", "surplus", "n_cy", "event_time", "events", "n_treated", "n_ols", "n_mnl") else num
                except ValueError:
                    clean[k] = v
            out.append(clean)
        return out


est = rows("story-estimates.csv")
data = {
    "stance": rows("story-stance.csv"),
    "spell": [r for r in est if r["exhibit"] == "2a"],
    "event": [r for r in est if r["exhibit"] == "2b"],
    "timing": [r for r in est if r["exhibit"] == "3a"],
    "reverse": [r for r in est if r["exhibit"] == "3b"],
    "windfall": [r for r in est if r["exhibit"] == "5"],
    "ideology": rows("story-ideology.csv"),
    "register": rows("story-register.csv"),
    "facts": {
        "speeches": 2218216,
        "parliaments": 34,
        "first_year": 1988,
        "last_year": 2026,
        "share_none": 56.1, "share_expansion": 27.3, "share_restraint": 15.8, "share_mixed": 0.8,
        "main_effect": -5.1, "main_n": 572, "main_countries": 32,
        "mean_restraint": 36.5, "year_fe_effect": -3.8, "year_fe_abs": 3.8, "year_fe_p": 0.0008,
        "post_surplus_cy": 178, "within_lower": 17, "within_total": 24,
        "pooled_surplus": 36.9, "pooled_deficit": 36.7,
    },
}
# Spell facts computed from the Paper 1 panel already in explorer-data.json.
panel = json.loads((HERE / "explorer-data.json").read_text(encoding="utf-8"))["rows"]
by = {}
for r in panel:
    if r.get("surplus") is not None:
        by.setdefault(r["iso3c"], []).append(r)
closed, open_end, n_cy, n_s = [], 0, 0, 0
for rs in by.values():
    rs.sort(key=lambda r: r["year"])
    run, last = 0, None
    for r in rs:
        n_cy += 1
        n_s += r["surplus"] == 1
        if r["surplus"] == 1:
            run = run + 1 if (run and last == r["year"] - 1) else 1
        else:
            if run:
                closed.append(run)
            run = 0
        last = r["year"]
    if run:
        open_end += 1
closed.sort()
data["facts"].update({
    "panel_cy": n_cy, "panel_surplus_share": round(100 * n_s / n_cy, 1),
    "spells_closed": len(closed), "spells_open": open_end,
    "spell_median": closed[len(closed) // 2],
    "spell_short_share": round(100 * sum(s <= 2 for s in closed) / len(closed)),
    "spell_hist": [sum(s == k for s in closed) for k in range(1, 6)] + [sum(s >= 6 for s in closed)],
    "panel_first": min(r["year"] for r in panel), "panel_last": max(r["year"] for r in panel),
})
# Check the snapshot before writing it.
assert len(data["spell"]) == 5 and len(data["timing"]) == 3 and len(data["windfall"]) == 4
assert len(data["register"]) == 33 and len(data["ideology"]) == 5
assert all(r["restraint_share"] is None or 0 <= r["restraint_share"] <= 100 for r in data["stance"])
(HERE / "story-data.json").write_text(json.dumps(data, separators=(",", ":")).replace("<", "\\u003c"), encoding="utf-8")
print("story-data.json", len(data["stance"]), "country-years")
