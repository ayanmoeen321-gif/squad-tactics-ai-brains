"""Sensitivity check: play eval.compare with the earlier monsters' plans hidden from the text the model reads.
Run from the repository root; all arguments go to eval.compare, for example:
  python -m eval.laya_noplans RUN_D_FOLDER --as laya_b --brains scripted --seeds 50 --levels 2 --device cuda --log-dir logs/noplans_L2
Laya never saw text without plans in training, so a drop shows it uses the information, but the input also
changes, so it is not a clean test."""
import runpy
import sys

import engine.view as view

view.HIDE_PLANS = True
print("HIDE_PLANS is", view.HIDE_PLANS)
sys.argv = ["eval.compare"] + sys.argv[1:]
runpy.run_module("eval.compare", run_name="__main__")
