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



def load(base, folder, L, brain):
    rows = [json.loads(x) for x in open(f"{base}/{folder}_L{L}/games.jsonl", encoding="utf-8") if x.strip()]
    return [g for g in rows if g["brain"] == brain]


def main(on="solo", off="nobl", base="logs", levels=(2, 3, 4)):
    print("OVERKILL BLOCK TEST: the engine removes an attack option when earlier plans already kill that hero.")
    print("Here: block ON (normal game) against block OFF. Hero win % (lower = stronger monsters), 95% Wilson interval.")
    print("")
    print(f"{'level':<6}{'brain':<16}{'block':<7}{'games':>6}{'hero win%':>18}{'focus fire %':>14}{'two sides %':>13}{'protect %':>11}")
    wins = {}
    for L in levels:
        for brain in ("scripted", "always_attack"):
            for label, folder in (("ON", on), ("OFF", off)):
                gs = load(base, folder, L, brain)
                if not gs:
                    print(f"L{L:<5}{brain:<16}{label:<7}  (no games found in {folder}_L{L})")
                    continue
                w = sum(1 for g in gs if g["outcome"] == "win")
                lo, hi = wilson(w, len(gs))
                wins[(L, brain, label)] = (100 * w / len(gs), lo, hi)
                print(f"L{L:<5}{brain:<16}{label:<7}{len(gs):>6}{100 * w / len(gs):>8.1f} [{lo:4.1f},{hi:5.1f}]"
                      f"{rate(gs, 'focus_fire_rounds'):>14.1f}{rate(gs, 'flanking_rounds'):>13.1f}{rate(gs, 'protecting_rounds'):>11.1f}")
        print("")
    print("READING (different only when the 95% intervals do not overlap):")
    for L in levels:
        for brain in ("scripted", "always_attack"):
            a, b = wins.get((L, brain, "ON")), wins.get((L, brain, "OFF"))
            if not a or not b:
                continue
            if b[1] > a[2]:
                txt = "WITHOUT the block the monsters are clearly WEAKER: the block helps"
            elif b[2] < a[1]:
                txt = "WITHOUT the block the monsters are clearly STRONGER: the block did not help"
            else:
                txt = "NOT SHOWN different"
            same = " (EXACTLY the same numbers: check that the switch was applied)" if abs(a[0] - b[0]) < 1e-9 else ""
            print(f"Level {L} {brain}: ON {a[0]:.1f} [{a[1]:.1f}, {a[2]:.1f}] vs OFF {b[0]:.1f} [{b[1]:.1f}, {b[2]:.1f}] -> {txt}{same}")


if __name__ == "__main__":
    import sys
    main(*(sys.argv[1:3]))
