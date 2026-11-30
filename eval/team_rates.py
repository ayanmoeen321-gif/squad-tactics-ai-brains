import json, math, random

BRAINS = [("scripted", "scripted"), ("always_attack", "always attack"), ("lookahead2", "lookahead2 (teacher)"), ("laya_b", "Laya Run D")]


def wilson(k, n, z=1.96):
    if n == 0:
        return (0.0, 0.0)
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return (100 * (c - h), 100 * (c + h))


def rate(gs, key):
    den = sum(g["monster_rounds"] for g in gs)
    return 100.0 * sum(g[key] for g in gs) / den if den else float("nan")


def boot_ci(gs, key, reps=2000):
    rng = random.Random(0)
    vals = []
    for _ in range(reps):
        s = [gs[rng.randrange(len(gs))] for _ in gs]
        vals.append(rate(s, key))
    vals = sorted(v for v in vals if v == v)
    return vals[int(0.025 * len(vals))], vals[int(0.975 * len(vals)) - 1]


def ranks(xs):
    order = sorted(range(len(xs)), key=lambda i: xs[i])
    r = [0.0] * len(xs)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and xs[order[j + 1]] == xs[order[i]]:
            j += 1
        for k in range(i, j + 1):
            r[order[k]] = (i + j) / 2 + 1
        i = j + 1
    return r


def spearman(a, b):
    ra, rb = ranks(a), ranks(b)
    n = len(a)
    ma, mb = sum(ra) / n, sum(rb) / n
    cov = sum((x - ma) * (y - mb) for x, y in zip(ra, rb))
    va = math.sqrt(sum((x - ma) ** 2 for x in ra))
    vb = math.sqrt(sum((y - mb) ** 2 for y in rb))
    return cov / (va * vb) if va and vb else float("nan")



def main(paths):
    print("TEAMWORK RATES per log folder: % of monster rounds, 95% interval from resampling whole games.")
    print("Hero win % is shown too (lower = stronger monsters).")
    print("")
    print(f"{'folder':<28}{'brain':<16}{'games':>6}{'hero win%':>18}{'focus fire %':>24}{'two sides %':>22}{'protect %':>22}")
    for p in paths:
        rows = [json.loads(x) for x in open(f"{p}/games.jsonl", encoding="utf-8") if x.strip()]
        for brain in sorted({g["brain"] for g in rows}):
            gs = [g for g in rows if g["brain"] == brain]
            w = sum(1 for g in gs if g["outcome"] == "win")
            lo, hi = wilson(w, len(gs))
            cells = []
            for k in ("focus_fire_rounds", "flanking_rounds", "protecting_rounds"):
                r = rate(gs, k)
                a, b = boot_ci(gs, k)
                cells.append(f"{r:5.1f} [{a:5.1f},{b:5.1f}]")
            print(f"{p:<28}{brain:<16}{len(gs):>6}{100 * w / len(gs):>8.1f} [{lo:4.1f},{hi:5.1f}]" + "".join(f"{c:>24}" for c in cells))


if __name__ == "__main__":
    import sys
    main(sys.argv[1:])
