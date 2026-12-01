# ⚔️ Squad Tactics

**Three heroes. A whole team of monsters that plan together. You get to see their plans, and then you get one turn to ruin them.**

A turn-based tactics game that runs in your browser. The monsters don't just run at you one by one: each monster looks at what the monsters before it decided, and picks a move that fits the team. Before you act, the board shows what each monster plans to do and how much damage your heroes are about to take.

![Title screen](docs/images/menu.png)

![A Level 2 game: the board, the monsters' plans and the battle log](docs/images/game.png)

<!-- materials:start -->
## Project materials

| What | Open |
|---|---|
| Demo video (monsters played by the Laya model) | [Watch on Google Drive](https://drive.google.com/file/d/1Eucb4kN2XewlsCojOBeU3BqLdgLnUnWF/view?usp=sharing) |
| Project report | [PDF](docs/report.pdf) / [Markdown](docs/report.md) |
| Project presentation | [PDF](docs/presentation.pdf) / [PowerPoint](docs/presentation.pptx) |
| Project proposal | [PDF](docs/Project%20Proposal%20Squad%20Tactics.pdf) |
| Full specification (every decision and result) | [docs/spec.md](docs/spec.md) |
| Trained Laya model (Run D) | [Hugging Face](https://huggingface.co/AyanMoeen/squad-laya-run-d) |
<!-- materials:end -->

<!-- scripts:start -->
## Training and evaluation scripts

Models were fine-tuned on free cloud GPUs (Google Colab and Kaggle, Tesla T4). The generated training data files are not committed; `eval/make_laya_data.py` regenerates them.

**Notebooks** (`colab/`)

- [`kev_run_e_1epoch_colab.ipynb`](colab/kev_run_e_1epoch_colab.ipynb): Kev-0.8B fine-tuning: 1 epoch over 17,007 rows
- [`kev_run_k2_lr1e4_colab.ipynb`](colab/kev_run_k2_lr1e4_colab.ipynb): Kev-0.8B fine-tuning with learning rate 1e-4
- [`kev_squad_finetuning.ipynb`](colab/kev_squad_finetuning.ipynb): Kev-0.8B fine-tuning (main notebook)
- [`laya_runs_c_d_e_kaggle.ipynb`](colab/laya_runs_c_d_e_kaggle.ipynb): Laya fine-tuning: Runs C, D and E (Kaggle T4)
- [`laya_runs_f_and_d_seed2_colab.ipynb`](colab/laya_runs_f_and_d_seed2_colab.ipynb): Laya fine-tuning: Run F (DAgger data) and the second Run D training seed
- [`teamwork_check_colab.ipynb`](colab/teamwork_check_colab.ipynb): Teamwork rates: Run D, teacher, scripted and the other brains
- [`teamwork_models_colab.ipynb`](colab/teamwork_models_colab.ipynb): Teamwork rates for the other trained models
- [`teamwork_noplans_colab.ipynb`](colab/teamwork_noplans_colab.ipynb): Teamwork test: Laya Run D with the earlier plans hidden

**Key scripts**

- [`eval/make_laya_data.py`](eval/make_laya_data.py): generates the training data (the teacher labels game states)
- [`eval/compare.py`](eval/compare.py): plays the fair comparison: same seeds, hero bots and levels for every brain
- [`eval/laya_noplans.py`](eval/laya_noplans.py): runs the comparison with the earlier plans hidden from the text

**Folders**

- [`colab/`](colab/): notebooks for training and for the big evaluation runs
- [`eval/`](eval/): evaluation, data generation and teamwork scripts
- [`brains/`](brains/): the monster brains: random, always attack, scripted, the teacher, Laya, Kev
- [`engine/`](engine/): the game rules, the legal options and the text the models read
- [`tests/`](tests/): automatic tests (run with `python -m pytest`)

Full details of every run and setting are in [docs/spec.md](docs/spec.md).
<!-- scripts:end -->

## 🎮 How a round works

1. **The monsters plan.** Red badges show how much damage each hero is about to take, monsters that will attack get a red outline, and every monster that will move has a matching colored square where it will end up. Hover a monster to see its arrow, or turn on the **Arrows** switch to see them all.
2. **You move.** Each hero gets one move and one action. You can undo a move until the hero acts.
3. **You press End turn.** The monsters' plans play out, and a new round starts.

**You win** by killing every monster. **You lose** if all your heroes die, or if 30 rounds pass. A result screen tells you why the game ended and lets you play again or go to the next level.

## 🛡️ Your squad

| Hero | HP | Move | Range | Special skill |
|---|---|---|---|---|
| Tank | 20 | 3 | adjacent | **Taunt**: nearby monsters must attack the Tank this round |
| Archer | 10 | 4 | 4 tiles | **Piercing Shot**: hits every monster in a straight line |
| Healer | 12 | 3 | 3 tiles | **Heal**: restore 5 HP to another hero |

Watch the ground: **lava** (orange) burns anyone who ends their turn on it, **cover** (green) reduces ranged damage by 1, and **walls** (grey) block movement and line of sight.

## 👹 The monsters

Goblins (fast, weak), Brutes (tough blockers), Archers (fragile, ranged), and Healers (they patch up their friends). There are four levels to play:

| Level | Monsters | Feel |
|---|---|---|
| Tutorial | 6 goblins | The game holds your hand. Skippable, and it teaches every skill. |
| 1 | 5 | Open room. Learn the basics. |
| 2 | 8 | A split room with one doorway. Hold it, or get flanked. |
| 3 | 10 | Two doors, lava, two groups. Teamwork matters most. |

## 🚀 Play it

**You need:** Python (tested on 3.14, on Windows). That's it, if the `web/dist` folder is in the repo.

~~~powershell
git clone https://github.com/ayanmoeen321-gif/squad-tactics-ai-brains.git
cd squad-tactics-ai-brains
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python run.py
~~~

Then open **http://127.0.0.1:8000** in your browser and pick the Tutorial.

**No `web/dist` folder?** Then build the web page once. This needs [Node.js](https://nodejs.org) (tested with v26):

~~~powershell
cd web
npm install
npm run build
cd ..
~~~

Then run `python run.py` again.

Mac and Linux are untested. The same steps should work, with `source .venv/bin/activate` instead of the activation line.

## 🧠 The monster brains

The game has swappable monster "brains". The menu lets you pick **Scripted** (hand-made rules, the default), **Random** (easy mode) or **Laya** (the trained model, which needs its own GPU server, see below).

The research side of the project trains small open "System 1" models ([Laya](https://github.com/convaiinnovations/laya)) to play the monsters. They don't write text: for each monster they pick one action from a short list of legal moves. Code does all the thinking about distances and line of sight; the model only chooses.

Results so far, on held-out test games against scripted hero bots (hero win rate, lower means stronger monsters):

| Level | Scripted brain | Trained Laya model | Lookahead teacher |
|---|---|---|---|
| 2 | 80.7% | 59.3% | 57.3% |
| 3 | 24.7% | 13.3% | 3.3% |

These are test games with bots, not human players. Level 3 changes a lot between training runs (a second run of the same training scored 64.0% on Level 2 and 4.0% on Level 3), so small Level 3 differences mean little. All tables with confidence intervals are in docs/report.md. The **Laya** menu option plays the monsters live through a separate Laya server: set `LAYA_URL` (and optionally `LAYA_MODEL` and `LAYA_TIMEOUT`) before `python run.py`. The trained checkpoints are not in this repo, so you need your own. On a laptop CPU Laya takes about 4 to 7 seconds per decision, too slow for the 3 second limit, so it needs a GPU server (about 30 ms on a T4). The default game needs none of this.

**Kev** is a second open System 1 model we also tested, in a big version (4 billion parameters) and a small one (0.8 billion). Without any training on this game, Kev-4B scored 96.7% on Level 2 and 34.0% on Level 3, and Kev-0.8B scored 88.7% and 58.7%. After training, Kev-0.8B scored 76.7% and 7.3% (4 epochs). Kev is much slower than Laya (about 0.2 to 1 second per decision on a T4, against about 0.03), so it does not suit the live game. Kev is not playable in the game. No blind human playtest was done.

## 🧪 Run the tests

~~~powershell
pytest -q
~~~

## 🗂️ What's inside

~~~
engine/   game rules (Python, no web code)
brains/   random, scripted, lookahead teachers, Laya
server/   FastAPI backend
web/      Phaser + Vite browser game
data/     heroes, monsters, level maps
eval/     headless test runner and training data tools
tests/    pytest tests
docs/     the full design spec
~~~

All the rules live in Python. The browser only draws the board and sends your clicks.

## 📜 Status

Course project. The full plan, decisions and results are in [docs/spec.md](docs/spec.md). The report is docs/report.pdf (source: docs/report.md).

Unit sprites: Tiny Dungeon by Kenney (CC0), kenney.nl

## Run the Laya brain (optional)

The game works without this. The Laya brain is the trained model that plays the monsters. It runs as a separate
server. The model is Run D, public on Hugging Face: https://huggingface.co/AyanMoeen/squad-laya-run-d (about 840 MB).
It is a fine-tuned copy of Laya (Apache 2.0, https://huggingface.co/convaiinnovations/laya), changed by us.

Use a second virtual environment for the Laya server (PowerShell):

    python -m venv .venv-laya
    .venv-laya\Scripts\activate
    pip install "laya[serve]" uvicorn fastapi huggingface_hub
    python -c "from huggingface_hub import snapshot_download; snapshot_download('AyanMoeen/squad-laya-run-d', local_dir='models/run_d')"
    $env:LAYA_EXTRA_MODELS = '{"squad": "' + (Resolve-Path models/run_d).Path.Replace('\','/') + '"}'
    $env:LAYA_MODELS = "squad"; $env:LAYA_DEFAULT_MODEL = "squad"
    $env:LAYA_DEVICE = "cpu"; $env:LAYA_HOST = "127.0.0.1"; $env:LAYA_PORT = "8100"
    laya-serve

Use `LAYA_DEVICE = "cuda"` if you have an NVIDIA GPU. Then, in a second terminal in the game folder (normal
environment):

    $env:LAYA_TIMEOUT = "20"
    python run.py

Open the game and pick Laya in the menu. On a CPU, Laya takes about 4 to 7 seconds per decision, so the 20 second
timeout is needed (the default is 3 seconds). With a GPU, about 30 ms. The `models/` folder is not part of the repo.