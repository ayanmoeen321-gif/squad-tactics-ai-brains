"""Teamwork test: play eval.compare with the engine's overkill block switched off.
Run from the repository root:  python -m eval.overkill_run LEVEL [SEEDS] [PREFIX]
Default: 50 seeds, log folder logs/nobl_L<LEVEL>. Example: python -m eval.overkill_run 3 200 big_off"""
import runpy
import sys

import engine.options as options

options.OVERKILL_BLOCK = False
level = sys.argv[1]
seeds = sys.argv[2] if len(sys.argv) > 2 else "50"
prefix = sys.argv[3] if len(sys.argv) > 3 else "nobl"
print("OVERKILL_BLOCK is", options.OVERKILL_BLOCK, "| seeds:", seeds, "| log folder:", f"logs/{prefix}_L{level}")
sys.argv = ["eval.compare", "--brains", "scripted,always_attack", "--seeds", seeds,
            "--levels", level, "--log-dir", f"logs/{prefix}_L{level}"]
runpy.run_module("eval.compare", run_name="__main__")
