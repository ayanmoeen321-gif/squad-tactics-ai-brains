"""Teamwork check: when the overkill block removes an attack option, did that hero really die?
Run from the repository root:  python -m eval.overkill_check [SEEDS]   (default 200; try 3 first)

How the game runs: monsters plan the NEXT round at the end of the current one, then the heroes act
(they can heal, kill the planner, move away, taunt), then the plans are executed.
So: when the block removes an attack during planning, we remember (monster, hero). At the next end_turn
(the execution of exactly those plans) we look at whether that hero is still alive afterwards."""
import runpy
import sys

import engine.options as opt
from engine.game import Game

SEEDS = sys.argv[1] if len(sys.argv) > 1 else "200"
cur = {"removed": set(), "detail": {}}
stats = {"rounds": 0, "pairs": 0, "heroes": 0, "alive": 0, "printed": 0}

_orig_attack_options = opt._attack_options


def _attack_options(state, monster, plans, reach):
    on = _orig_attack_options(state, monster, plans, reach)
    prev = opt.OVERKILL_BLOCK
    opt.OVERKILL_BLOCK = False
    try:
        off = _orig_attack_options(state, monster, plans, reach)
    finally:
        opt.OVERKILL_BLOCK = prev
    kept = {o["id"] for o in on}
    for o in off:
        if o["id"] not in kept:
            hid = o["target"]
            cur["removed"].add((monster.id, hid))
            hero = state.units[hid]
            d = cur["detail"].setdefault(hid, {
                "hp_before": hero.hp, "planned": opt.planned_damage(state, hero, plans),
                "attackers": [p["monster"] for p in plans if p["kind"] == "attack" and p["target"] == hid],
                "blocked_monsters": []})
            d["blocked_monsters"].append(monster.id)
    return on


opt._attack_options = _attack_options
_orig_end_turn = Game.end_turn


def _end_turn(self):
    # the removals collected so far belong to the plans that this end_turn is about to execute
    to_check = {h for _, h in cur["removed"]}
    details = dict(cur["detail"])
    pairs = len(cur["removed"])
    cur["removed"], cur["detail"] = set(), {}
    events = _orig_end_turn(self)  # executes those plans, then plans the next round (fills cur again)
    stats["rounds"] += 1
    stats["pairs"] += pairs
    for hid in to_check:
        hero = self.state.units.get(hid)
        alive = hero is not None and hero.alive
        stats["heroes"] += 1
        stats["alive"] += 1 if alive else 0
        if stats["printed"] < 25 and hid in details:
            d = details[hid]
            stats["printed"] += 1
            evs = [repr(e)[:150] for e in events if hid in repr(e)][:3]
            print(f"  EXAMPLE {hid}: hp_at_planning={d['hp_before']} planned_damage={d['planned']} "
                  f"planned_attackers={d['attackers']} blocked_monsters={sorted(set(d['blocked_monsters']))} "
                  f"-> after execution hp={getattr(hero, 'hp', None)} alive={alive}")
            print("     EVENTS about this hero:", evs if evs else "none")
    return events


Game.end_turn = _end_turn

print("seeds:", SEEDS, "(3 hero bots per seed)")
for level in ("2", "3", "4"):
    for brain in ("scripted", "always_attack"):
        for k in stats:
            stats[k] = 0
        cur["removed"], cur["detail"] = set(), {}
        sys.argv = ["eval.compare", "--brains", brain, "--seeds", SEEDS, "--levels", level,
                    "--log-dir", f"logs/chk_{brain}_L{level}"]
        runpy.run_module("eval.compare", run_name="__main__")
        h, a = stats["heroes"], stats["alive"]
        pct = (100.0 * a / h) if h else float("nan")
        print(f"RESULT level {level} {brain}: monster rounds {stats['rounds']}; "
              f"rounds where a hero was blocked from an extra attack {h}; "
              f"that hero was still alive after the plans were executed {a} ({pct:.1f}%); "
              f"blocked monster-hero pairs {stats['pairs']}")
