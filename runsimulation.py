#!/usr/bin/env python3
"""Run Monopoly personality simulations for several rule scenarios and write AI-friendly results.

Examples
  python run_simulations.py                                   # 4 scenarios x 10,000 games
  python run_simulations.py --personalities my_roles.json     # use your tuned roles
  python run_simulations.py --games 500 --workers 4           # quick test
  python run_simulations.py --scenarios classic cash_3000     # subset

Outputs (in --out, default ./results):
  results.json       everything: rules, personality configs, per-scenario stats, head-to-head, cross-scenario table
  results_long.csv   one row per (scenario, personality) - easy for spreadsheets / any AI
  report.md          readable tables + how to interpret the numbers
"""
import argparse, csv, json, math, os, random, sys, time
from collections import defaultdict
from multiprocessing import Pool, cpu_count

import simulation as sim

SCENARIOS = {
    "classic":                {"label": "Classic rules ($1500, 32 houses / 12 hotels)",
                               "rules": dict(start_cash=1500, houses=32, hotels=12, fp_bonus=0)},
    "free_parking_100":       {"label": "Free Parking pays $100 (bank), $1500 start",
                               "rules": dict(start_cash=1500, houses=32, hotels=12, fp_bonus=100)},
    "cash_3000":              {"label": "$3000 start, classic building limits",
                               "rules": dict(start_cash=3000, houses=32, hotels=12, fp_bonus=0)},
    "cash_2500_bank_100_50":  {"label": "$2500 start, 100 houses / 50 hotels in bank",
                               "rules": dict(start_cash=2500, houses=100, hotels=50, fp_bonus=0)},
}


def _work(args):
    n, size, seed, cfg_path, rules, max_rounds = args
    CFG = sim.load_cfg(cfg_path)
    names = list(CFG)
    rng = random.Random(seed)
    st = {k: dict(games=0, wins=0, stall_wins=0, place_sum=0, survived=0, out_n=0, out_round_sum=0) for k in names}
    h2h = defaultdict(lambda: [0, 0])
    rounds_total = stalled = 0
    for _ in range(n):
        table = rng.sample(names, size)
        g = sim.Game(table, CFG, random.Random(rng.random()), rules=rules)
        w, stl = g.run(max_rounds)
        alive = sorted([p for p in g.active() if p is not w], key=g.nw, reverse=True)
        ranking = [w] + alive + list(reversed(g.order))
        pos = {p.name: i + 1 for i, p in enumerate(ranking)}
        rounds_total += g.rnd; stalled += stl
        for p in g.players:
            r = st[p.name]
            r["games"] += 1; r["place_sum"] += pos[p.name]
            if p.bankrupt:
                r["out_n"] += 1; r["out_round_sum"] += getattr(p, "out_round", g.rnd)
            else:
                r["survived"] += 1
        st[w.name]["wins"] += 1
        if stl: st[w.name]["stall_wins"] += 1
        for i in range(len(g.players)):
            for j in range(i + 1, len(g.players)):
                a, b = sorted((g.players[i].name, g.players[j].name))
                h2h[(a, b)][1] += 1
                if pos[a] < pos[b]: h2h[(a, b)][0] += 1
    return st, dict(h2h), rounds_total, stalled, n


def run_scenario(key, sc, args, idx, pool):
    chunk = max(50, args.games // (args.workers * 4))
    jobs, left, k = [], args.games, 0
    while left > 0:
        n = min(chunk, left)
        jobs.append((n, args.table_size, args.seed + idx * 1_000_003 + k, args.personalities, sc["rules"], args.max_rounds))
        left -= n; k += 1
    st, h2h, rounds, stalled, total = None, defaultdict(lambda: [0, 0]), 0, 0, 0
    done = 0
    for r_st, r_h, r_rounds, r_stalled, r_n in pool.imap_unordered(_work, jobs):
        if st is None: st = {k_: dict(v) for k_, v in r_st.items()}
        else:
            for name, v in r_st.items():
                for f, x in v.items(): st[name][f] += x
        for pair, (a, b) in r_h.items():
            h2h[pair][0] += a; h2h[pair][1] += b
        rounds += r_rounds; stalled += r_stalled; total += r_n; done += r_n
        print("  %s: %d/%d games" % (key, done, args.games), file=sys.stderr, end="\r")
    print(file=sys.stderr)
    expected = 100.0 / args.table_size
    rows = {}
    for name, v in st.items():
        g_ = v["games"]; p_ = v["wins"] / g_
        rows[name] = dict(
            games=g_, wins=v["wins"], win_pct=round(100 * p_, 2),
            win_ci95=round(196 * math.sqrt(p_ * (1 - p_) / g_), 2),
            lift_vs_chance=round(100 * p_ - expected, 2),
            avg_place=round(v["place_sum"] / g_, 3),
            survive_pct=round(100 * v["survived"] / g_, 2),
            avg_bankrupt_round=round(v["out_round_sum"] / v["out_n"], 1) if v["out_n"] else None,
            stall_win_pct_of_wins=round(100 * v["stall_wins"] / v["wins"], 1) if v["wins"] else None)
    ranked = sorted(rows, key=lambda n_: -rows[n_]["win_pct"])
    for i, n_ in enumerate(ranked): rows[n_]["rank"] = i + 1
    h = {}
    for (a, b), (ahead, tot) in h2h.items():
        h.setdefault(a, {})[b] = round(100 * ahead / tot, 1)
        h.setdefault(b, {})[a] = round(100 * (tot - ahead) / tot, 1)
    return dict(label=sc["label"], rules=sc["rules"], games=total,
                avg_rounds=round(rounds / total, 1), stalled_pct=round(100 * stalled / total, 2),
                personalities=rows,
                head_to_head_pct_finishing_ahead=h)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    here = os.path.dirname(os.path.abspath(__file__))
    ap.add_argument("--personalities", default=os.path.join(here, "monopoly_personalities.json"))
    ap.add_argument("--games", type=int, default=10000, help="games per scenario")
    ap.add_argument("--table-size", type=int, default=4)
    ap.add_argument("--seed", type=int, default=2026)
    ap.add_argument("--workers", type=int, default=max(1, cpu_count() - 1))
    ap.add_argument("--max-rounds", type=int, default=300)
    ap.add_argument("--scenarios", nargs="*", default=list(SCENARIOS), choices=list(SCENARIOS))
    ap.add_argument("--out", default="results")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)

    raw = json.load(open(args.personalities))
    CFG = sim.load_cfg(args.personalities)
    info = {}
    for name, d in raw.items():
        c = CFG[name]
        info[name] = dict(reserve_floor=d["reserve_floor"], favored_colors=d["favored_colors"],
                          behaviours=d["behaviours"],
                          sim_params={k: (sorted(v) if isinstance(v, set) else v) for k, v in c.items()
                                      if k not in ("name", "floor", "fav", "difficulty")})
    out = dict(
        meta=dict(games_per_scenario=args.games, table_size=args.table_size, seed=args.seed,
                  max_rounds=args.max_rounds, chance_win_pct=round(100 / args.table_size, 2),
                  metric_notes=dict(
                      win_pct="share of games where this personality won (last one standing; at round cap the richest by net worth)",
                      win_ci95="+/- 95% confidence half-width in percentage points; differences smaller than ~2x this are noise",
                      lift_vs_chance="win_pct minus chance win rate",
                      avg_place="1=winner ... table_size=first bankrupt (lower is better)",
                      survive_pct="% of games where it was not bankrupt at the end",
                      avg_bankrupt_round="average round of bankruptcy in games it went bankrupt",
                      head_to_head="head_to_head[A][B] = % of shared games where A finished ahead of B")),
        personalities=info, scenarios={})
    t0 = time.time()
    with Pool(args.workers, initializer=None) as pool:
        for idx, key in enumerate(args.scenarios):
            print("Scenario %d/%d: %s" % (idx + 1, len(args.scenarios), SCENARIOS[key]["label"]), file=sys.stderr)
            out["scenarios"][key] = run_scenario(key, SCENARIOS[key], args, idx, pool)
            json.dump(out, open(os.path.join(args.out, "results.json"), "w"), indent=1)   # save progressively
    print("done in %.0fs" % (time.time() - t0), file=sys.stderr)

    # cross-scenario table
    names = list(info)
    cross = {n: {k: out["scenarios"][k]["personalities"][n]["win_pct"] for k in out["scenarios"]} for n in names}
    out["cross_scenario_win_pct"] = cross
    json.dump(out, open(os.path.join(args.out, "results.json"), "w"), indent=1)

    with open(os.path.join(args.out, "results_long.csv"), "w", newline="") as f:
        w = csv.writer(f)
        cols = ["scenario", "personality", "rank", "games", "wins", "win_pct", "win_ci95", "lift_vs_chance",
                "avg_place", "survive_pct", "avg_bankrupt_round", "stall_win_pct_of_wins"]
        w.writerow(cols)
        for k, sc in out["scenarios"].items():
            for n, r in sorted(sc["personalities"].items(), key=lambda kv: kv[1]["rank"]):
                w.writerow([k, n] + [r[c] for c in cols[2:]])

    L = ["# Monopoly personality simulation report", "",
         "%d games per scenario, %d players per table, chance win rate %.0f%%. Seats and opponents are random. "
         "Win = last player standing (or richest at the %d-round cap)." % (args.games, args.table_size, 100 / args.table_size, args.max_rounds), ""]
    for k, sc in out["scenarios"].items():
        L += ["## %s" % sc["label"], "", "avg rounds %s, games hitting round cap %s%%" % (sc["avg_rounds"], sc["stalled_pct"]), "",
              "| # | Personality | Win % | +/-95% | Avg place | Survive % | Avg bankrupt round |", "|---|---|---|---|---|---|---|"]
        for n, r in sorted(sc["personalities"].items(), key=lambda kv: kv[1]["rank"]):
            L.append("| %d | %s | %.1f | %.1f | %.2f | %.1f | %s |" % (r["rank"], n, r["win_pct"], r["win_ci95"], r["avg_place"], r["survive_pct"], r["avg_bankrupt_round"]))
        L.append("")
    ks = list(out["scenarios"])
    L += ["## Win % across scenarios", "", "| Personality | " + " | ".join(ks) + " |", "|---|" + "---|" * len(ks)]
    for n in sorted(names, key=lambda n: -sum(cross[n].values())):
        L.append("| %s | %s |" % (n, " | ".join("%.1f" % cross[n][k] for k in ks)))
    L += ["", "## How to use this with another AI", "",
          "Give it results.json (or results_long.csv) plus your personalities JSON. Suggested prompt: "
          "\"Here are simulation results for Monopoly AI personalities across rule variants. Win rates near chance are balanced; "
          "differences smaller than 2x win_ci95 are noise. Propose tweaks to reserve_floor, favored_colors, behaviours and sim_params "
          "so every personality lands within about +/-4 points of chance in the classic scenario while keeping each one distinct. "
          "Return the full updated JSON.\"", ""]
    open(os.path.join(args.out, "report.md"), "w").write("\n".join(L))
    print("Wrote %s/{results.json,results_long.csv,report.md}" % args.out)


if __name__ == "__main__":
    main()