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



BRAINS3 = [("scripted", "scripted (reads earlier plans)"), ("scripted_solo", "scripted_solo (ignores them)"), ("always_attack", "always attack")]


def load(base, L, prefix="solo"):
    return [json.loads(x) for x in open(f"{base}/{prefix}_L{L}/games.jsonl", encoding="utf-8") if x.strip()]


def main(prefix="solo", base="logs", levels=(2, 3, 4)):
    print("TEAM PLAY TEST: same rules, with and without reading the earlier monsters' plans")
    print("Hero win % (lower = stronger monsters), 95% Wilson interval. Teamwork rates: % of monster rounds.")
    print("")
    print(f"{'level':<6}{'brain':<34}{'games':>6}{'hero win%':>18}{'focus fire %':>14}{'two sides %':>13}{'protect %':>11}")
    wins = {}
    for L in levels:
        games = load(base, L, prefix)
        for key, name in BRAINS3:
            gs = [g for g in games if g["brain"] == key]
            if not gs:
                print(f"L{L:<5}{name:<34}  (no games found)")
                continue
            w = sum(1 for g in gs if g["outcome"] == "win")
            lo, hi = wilson(w, len(gs))
            wins[(L, key)] = (100 * w / len(gs), lo, hi)
            print(f"L{L:<5}{name:<34}{len(gs):>6}{100 * w / len(gs):>8.1f} [{lo:4.1f},{hi:5.1f}]"
                  f"{rate(gs, 'focus_fire_rounds'):>14.1f}{rate(gs, 'flanking_rounds'):>13.1f}{rate(gs, 'protecting_rounds'):>11.1f}")
        print("")
    print("READING (different only when the 95% intervals do not overlap):")
    for L in levels:
        a, b = wins.get((L, "scripted")), wins.get((L, "scripted_solo"))
        if not a or not b:
            continue
        if b[1] > a[2]:
            txt = "WITHOUT earlier plans the monsters are clearly WEAKER (hero win % clearly higher): reading plans helps"
        elif b[2] < a[1]:
            txt = "WITHOUT earlier plans the monsters are clearly STRONGER: reading plans did not help"
        else:
            txt = "NOT SHOWN different: reading earlier plans is not shown to help"
        print(f"Level {L}: scripted {a[0]:.1f} [{a[1]:.1f}, {a[2]:.1f}] vs solo {b[0]:.1f} [{b[1]:.1f}, {b[2]:.1f}] -> {txt}")


if __name__ == "__main__":
    import sys
    main(*(sys.argv[1:2]))
