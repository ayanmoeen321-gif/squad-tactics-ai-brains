from brains.scripted_brain import ScriptedBrain
from engine.combat import damage_against
from engine.options import HERO_ORDER


class ScriptedSoloBrain(ScriptedBrain):
    """Same rules as ScriptedBrain, but it ignores what earlier monsters planned.
    Used only to test whether reading earlier plans (team play) helps.
    Attack: a hero this monster can kill alone first, then the lowest HP, then hero order.
    Flank: hero order only. Heal, retreat, hold and advance are unchanged."""

    name = "scripted_solo"
    version = "1"

    def _pick_attack(self, state, monster, attacks, plans):
        def key(o):
            hero = state.units[o["target"]]
            own = damage_against(state, hero, monster.damage, monster.range > 1)
            return (not own >= hero.hp, hero.hp, HERO_ORDER.index(hero.id))

        return min(attacks, key=key)

    def _pick_flank(self, flanks, plans):
        return min(flanks, key=lambda o: HERO_ORDER.index(o["target"]))
