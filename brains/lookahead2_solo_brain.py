from brains.lookahead2_brain import Lookahead2Brain


class Lookahead2SoloBrain(Lookahead2Brain):
    """The lookahead2 teacher, but blind to its teammates: it ignores what earlier monsters planned.
    Used only to test whether the strongest brain needs the earlier plans (team play).
    The engine still removes overkill attack options before the brain sees them."""

    name = "lookahead2_solo"
    version = "1"

    def choose(self, state, monster, options, plans):
        return super().choose(state, monster, options, [])