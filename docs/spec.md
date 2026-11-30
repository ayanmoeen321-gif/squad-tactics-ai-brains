# Spec: Squad Tactics vs. a Team of Fast AI Brains

Status: **Approved (v2) + build decisions in section 17.** Date: 2026-11-18. Author: Ayan.
No code is written until this spec is approved.

---

## 1. Summary

A playable, turn-based 2D tactics game in the browser. The player controls a squad of 3 heroes. Up to 10 monsters fight back as a team. Monsters plan one by one, and each monster sees what the earlier monsters chose. The plans are shown as arrows before they happen, and the player can react before they play out.

Code does the thinking: distances, line of sight, legal actions, pathfinding, damage. A "System 1" decision model only picks one action from a short legal list. We compare six monster brains on win rate, teamwork, speed, compute time, and playtester ratings.

## 2. Goals and limits

**Goals**
- A game that works, is fun to play, and can be shared with a link.
- A fair comparison of monster brains, with real numbers and honest results.
- A project that is easy to explain on a CV.

**Limits**
- Cost target: $0. Every model is open and runs on your own computer or the university computers. Jev (hosted and paid) is cut.
- This is a first game project. Scope grows only after the core works.
- No deadline is set yet. The cut list (section 13) is how we react if one appears.
- No claims of "first ever". A negative result ("beats scripted at X, fails at Y") is a valid finding.

**Honest note on novelty.** Telegraphed enemy plans are not new (Into the Breach). Small-model game AI and System 1 benchmarks already exist (for example System1-Arena, which includes closed-loop environments). What may be less explored is a team of about 10 monsters planning together with System 1 models, compared fairly against scripted and random baselines, with real playtest data. Read the existing papers before making any novelty claim.

---

## 3. Heroes (the player side)

Three heroes, all controlled by the player. Stats live in `data/heroes.json`, not in code.

| Hero | HP | Move | Range | Damage | Skill | Cooldown |
|---|---|---|---|---|---|---|
| Tank | 20 | 3 | 1 (adjacent) | 4 | **Taunt** | 3 turns |
| Archer | 10 | 4 | 4 (needs line of sight) | 4 | **Piercing Shot**: hits every monster in a straight line, 4 damage each | 3 turns |
| Healer | 12 | 3 | 3 (needs line of sight) | 2 | **Heal**: restore 5 HP to one other hero within 3 tiles | 2 turns |

**Rules**
- Each hero gets **1 move + 1 action** per turn. The hero moves first (up to its Move), then does one action: attack, use the skill, or wait. A hero may skip the move.
- A hero's move can be **undone** until that hero attacks or uses a skill. Attacks and skills cannot be undone.
- Damage is **fixed**. There are no dice.
- The Healer cannot heal herself. Healing never goes above max HP.
- Heroes cannot walk onto a tile that a monster has reserved (section 6).
- **Taunt:** when used, every living monster within 3 tiles (walk distance) of the Tank that can reach the Tank this round attacks the Tank during this round's execution. It may walk to any free tile from which the Tank is in range, using the fewest steps. Its reserved tile is released. The preview arrows update at once.
- **Win:** all monsters are dead. **Lose:** all heroes are dead, or 30 rounds pass with monsters still alive (a timeout is a loss). The limit of 30 can be tuned.
- Later extension (not in this version): add a Mage and let the player pick 3 of 4 heroes. Because stats are data, this means adding one entry.

---

## 4. Monsters

Four types. Stats live in `data/monsters.json`.

| Monster | HP | Move | Range | Damage | Special |
|---|---|---|---|---|---|
| Goblin | 4 | 4 | 1 | 2 | Fast, weak melee |
| Brute | 12 | 2 | 1 | 3 | Tough blocker, melee |
| Archer | 5 | 3 | 4 (line of sight) | 3 | Ranged, fragile |
| Healer | 6 | 3 | 3 (line of sight) | 1 | **Heal**: restore 3 HP to one hurt ally within 3 tiles, no cooldown |

**Monsters per level** (stored in `data/levels/levelN.json`)

| Level | Total | Mix |
|---|---|---|
| 1 (easy) | 5 | 3 Goblins, 1 Brute, 1 Archer |
| 2 (medium) | 8 | 3 Goblins, 2 Brutes, 2 Archers, 1 Healer |
| 3 (hard) | 10 | 4 Goblins, 2 Brutes, 3 Archers, 1 Healer |

**Action list.** On its turn each monster picks exactly one action. The code builds the list, and it only shows actions that are legal and make sense right now.

| Action (option id) | What the code does | Shown only when |
|---|---|---|
| Attack a hero (`attack_<hero>`) | Move if needed to the best tile, then hit that hero | That hero can be attacked this turn (it is "in reach") and earlier plans do not already kill it |
| Advance (`advance`) | Walk toward the nearest hero | A path to a hero exists |
| Flank a hero (`flank_<hero>`) | Walk to a free tile next to that hero, on a side no ally occupies or plans to use | Melee monsters only. Such a tile exists and is reachable |
| Hold chokepoint (`hold_chokepoint`) | Move to or stay on a chokepoint tile | A chokepoint tile is reachable this turn |
| Protect ally (`protect_<ally>`) | Move between a weak ally and the nearest hero | A weak ally exists (see assumptions) |
| Retreat (`retreat`) | Walk away from the heroes | The monster's HP is below 50% |
| Heal an ally (`heal_<ally>`) | Move if needed, then heal that ally | Healer monster only. A hurt ally can be reached to be within range. At most 3 options (lowest HP first) |

- **Focus fire is not an action.** The attack option carries a tag such as "Goblin 1 also attacking". The code counts focus fire from the logs.
- **Overkill block:** the code adds up planned damage on each hero (including cover). When earlier plans already kill a hero, `attack_<hero>` is removed from later lists.
- If a monster's list is empty, it waits.
- **Tile choice is done by code**, never by the model. Tie-breaks, in order: fewest steps, cover tile, lowest row, lowest column. Monsters never choose a lava tile as a destination.
- **Option order is fixed:** attack options first, then advance, flank, hold chokepoint, protect, retreat, heal.

---

## 5. Map

- **Size:** 12 x 12 for all three levels. Coordinates are `(row, col)`, counted from 0 at the top left. The map edge blocks movement. There is no forced border wall.
- **Movement:** 4 directions (up, down, left, right). Units block movement, and there is one unit per tile.
- **Tiles**

| Symbol | Tile | Rule |
|---|---|---|
| `.` | Floor | Walkable |
| `#` | Wall | Blocks walking and line of sight |
| `C` | Cover | A unit standing on it takes 1 less damage from ranged attacks (minimum damage 1) |
| `L` | Lava | A unit that **ends its phase** on lava takes 3 damage. Passing through is free. Applies to both sides. |
| `1` `2` `3` | Hero starts | 1 = Tank, 2 = Archer, 3 = Healer |
| `g` `b` `a` `h` | Monster starts | Goblin, Brute, Archer, Healer |

- **Chokepoints** are not drawn. The code finds them: a floor tile with walls on two opposite sides, like a doorway.
- Maps are text files: `data/levels/level1.txt`, `level2.txt`, `level3.txt`. The game checks each map when it loads (right size, right unit counts, no unit on lava, every hero start can reach every monster start).
- Note: this spec uses `1 2 3` and `g b a h` instead of the interview symbols `H` and `M`, so nothing has to be guessed.
- Later extras: pit and collapsing floor. Tile types are data, so they can be added without rewriting the game.

**Level 1: open room.** No lava. Teaches the controls and basic fighting.
```
............
............
......#.....
......#..g..
.2...C..C...
...1.....gb.
.3.........a
.....C..C...
......#..g..
......#.....
............
............
```

**Level 2: split room.** One doorway (a chokepoint) at `(5,6)` and one small lava patch near the door on the monster side. Hold the doorway, or get flanked once they pass it.
```
......#.....
......#.....
......#.C...
......#..b..
..2.C.#.g.a.
....1...g..h
..3...#.g.a.
....C.#LLb..
......#L....
......#.C...
......#.....
......#.....
```

**Level 3: two doors.** Doorways at `(3,6)` and `(8,6)`, several cover tiles, lava near the middle, and monsters in two groups. Monsters can attack from two sides, so teamwork matters most.
```
......#.....
......#..C..
......#.g.a.
....C..b..h.
...C..#.gC..
.2...L#LL...
...1.L#LL...
.3.C..#.gC..
....C..b..a.
......#.g.a.
......#..C..
......#.....
```

---

## 6. Turn flow

One round has these steps, in this order. This is a **telegraph** design: monsters plan first, the player sees the plan, the player counters, then the plan plays out.

1. **Start of round.** Hero cooldowns go down by 1.
2. **Monster planning** (on the server).
   - Order: closest to the nearest hero first (walk distance). Ties go to the lower monster ID. The order is always the same, so any game can be replayed exactly.
   - Each monster gets its state text and question, and the model picks one option (section 7 and 8). The code then chooses the tile and **reserves** it. Later monsters cannot use reserved tiles.
   - A tile that an earlier monster plans to leave can be reserved by a later monster.
   - The overkill block applies (section 4).
3. **Preview.** The plans are drawn as arrows.
4. **Player phase.** Each hero moves, then acts. The player can undo moves (section 3). Heroes cannot enter reserved tiles. The player presses End Turn.
5. **End of player phase.** Lava damage to heroes on lava. Check win or lose.
6. **Monster execution**, in the same order as planning. Each plan is re-checked first.
   - **Plan still valid:** it plays out as planned.
   - **Plan broken** (for example the target moved away or died): the monster walks to its planned tile, then attacks the same target if still in range. If not, it attacks the nearest hero in range. If none, it does nothing more.
   - If the planned tile is occupied or the path is blocked, the monster stops on the nearest free tile along its path.
7. **End of monster phase.** Lava damage to monsters on lava. Check win or lose. If round 30 ends with monsters alive, the heroes lose.

Win and lose are also checked after every attack.

---

## 7. Game state to text

The hardest function in the project. It lives in `engine/` as `build_monster_view()`. Each monster gets **two parts**, the way System 1 models expect: a **state** and a **question**.

**State** (facts the code worked out):
- Round number out of the limit.
- The monster's own name, type and role, HP, and tile.
- For each hero: HP, `straight` distance, `walk` distance, in reach or not, on cover or not, skill ready or not.
- All **earlier plans** this round, one short line each, with that ally's HP. Allies that have not planned yet are not listed.

**Question**: "Which action should this monster take?" The legal options are the answers, each with a label and one short line of facts and tags. A short legend defines the two distances once:
- `straight` = tiles in a line, ignoring walls (Manhattan distance).
- `walk` = steps the monster would really take, going around walls.
- "In reach" uses `walk`.

**Example**
```
STATE
Round 7 of 30. You are Goblin 2: fast, weak melee. HP 4/4. Tile (5,7).
Heroes:
- Archer: HP 10/10, straight 3, walk 3, in reach, on cover, skill ready
- Tank: HP 20/20, straight 4, walk 4, in reach, no cover, skill ready
- Healer: HP 12/12, straight 6, walk 8, not in reach, no cover, skill ready
Earlier plans this round:
- Goblin 1 (HP 4/4): attack Archer
- Brute 1 (HP 12/12): hold chokepoint (6,5)

QUESTION
Which action should Goblin 2 take?
straight = tiles in a line, ignoring walls. walk = steps you would really walk, around walls. In reach uses walk.
Options:
attack_archer: hit the Archer (HP 10/10, on cover). Goblin 1 also attacking.
attack_tank: hit the Tank (HP 20/20).
advance: walk toward the nearest hero.
flank_archer: go to a free side of the Archer.
```
(`retreat` is not listed because the Goblin's HP is full.)

**Rules**
- **Token budget:** the whole text (state + question) stays **under about 400 tokens**, even for the last monster on Level 3. Laya's English model has a 512-token limit, and its options share a fixed token budget (192 tokens on English, 256 on the 1024-context checkpoints). With 9 options that is only about 19 to 26 tokens per option, so option lines stay short, or we start from a 1024-context Laya checkpoint. Kev's validated context is 8,192 tokens. A test checks the length on every level. If the text is too long, shorten the wording first. Do not silently drop plan lines.
- The first version has no ASCII map. Later extras: an ASCII map, a shuffled option order, and a label-only test.

---

## 8. AI layer

**Six brains** compared (random, scripted, and four System 1 setups):

| Brain | What it is | Runs where | Cost |
|---|---|---|---|
| Random | Picks a random legal option (seeded) | Anywhere | $0 |
| Scripted | Hand-coded rules (draft below) | Anywhere | $0 |
| Laya-A | Open System 1 model (Laya, Apache 2.0), fine-tuned on scripted-brain choices | CPU is enough to play (about 1 GB RAM). Fine-tuning on the university GPU | $0 |
| Laya-B | Same model, fine-tuned on a stronger code teacher | Same | $0 |
| Kev (zero-shot) | Open System 1 model (Kev-4B, Apache-2.0), released checkpoint, no training | University GPU only (CUDA, ROCm or Apple MLX; CPU serving is not documented) | $0 |
| Kev-A | Same model, fine-tuned on scripted-brain choices (LoRA adapter) | University GPU only | $0 |

Optional extras: Kev-B (Kev fine-tuned on the lookahead teacher), a large LLM as a reference, and Jev (hosted and paid, cut for now).

**Interface.** Every brain implements the same function: `choose(monster_view) -> option id + probabilities`. Random and scripted return no probabilities. Laya and Kev both serve the same `/v1/systemone` wire protocol, so one System 1 client class serves both. A brain is picked by base URL and model name.

**How a choice is made.** The brain takes the **top option every time**, so the same input gives the same action. Later extras: sampling with a seed for variety, and a fallback to scripted when confidence is low.

**Scripted brain (draft, finalized in build step 3).** Priority order: heal a hurt ally (Healer), retreat when HP is under 50% (ranged and Healer), attack the hero that earlier plans are already focusing and can still be killed, otherwise attack the lowest-HP hero in reach, flank (melee), hold a chokepoint (Brutes), advance. It reads earlier plans, so it also coordinates. It must be final before any Laya data is made.

**Laya training**
- Laya out of the box is close to random (0.362 zero-shot on its own benchmark). Fine-tuning is required. The vendor says it is "a fast base to specialise".
- **Laya-A:** the scripted brain plays many games on training seeds. We save (state, question, chosen option) and fine-tune Laya on it. Best case: it matches scripted.
- **Laya-B:** a **lookahead teacher** written in code. For each legal option it simulates the rest of the round and picks the best outcome. It is free, deterministic, and must beat scripted in dev tests, or Laya-B is not meaningful and we report that.
- Training seeds are separate from evaluation seeds.
- Dataset size is decided in build step 5 from the first results. My rough estimate is 20,000 to 30,000 decisions, which is about 150 to 300 scripted games. Kev's authors saw no clear gain from 400 records, and clear gains from about 1,000 to 5,000.
- Start from a 1024-context checkpoint (`laya-typed-decisions` or `laya-multilingual`) or the English `laya`. A quick test in step 4 picks one.
- Laya fine-tuning uses `laya.train.finetune` on a JSONL file. The first thing to test (build step 4): that it accepts our custom per-call options. Its exact data format is not verified.

**Kev**
- Kev-4B (Qwen3.5-4B base + a small LoRA adapter, Apache-2.0). Fallback: Kev-0.8B, which needs only a 4 GB GPU. Not verified: Kev-4B on a 24 GB card. Its README lists L40S and H100 GPUs for serving and an H100 for its example fine-tune.
- **Kev (zero-shot)** uses the released checkpoint with no training. Its README reports 0.817 accuracy on new sources, measured by the authors (Jev scored 0.857 on the same suite).
- **Kev-A:** fine-tune from the released checkpoint with `kev.train --init_from jaredpalmer/kev-4b`, using the same scripted-brain data as Laya-A, written as JSONL with a label for each question. Use a small learning rate (the README suggests 2e-5 as a start). Starting from the base model instead throws away what Kev already knows.
- Context is validated to 8,192 tokens, so our text fits easily. A choice question takes 1 to 255 options.
- Kev runs as its own server (`python -m kev.serve`, default port 8009) in its own environment (Python 3.12 or 3.13, uv). The backend calls it over HTTP. CPU serving is not documented, so Kev cannot play on your laptop. Playtests with Kev need a university GPU computer.

**Jev** (hosted, paid) is cut. It may come back as an extra. It uses the same interface, so adding it later means one more brain, a pinned model version, a private `.env` key, and a cache.

**When a model call fails:** timeout is **3 seconds** for every brain. Retry once, then use the scripted brain for that one decision. Every fallback is logged. A game with too many fallbacks (default more than 5% of decisions) is marked "not a fair test of that brain".

---

## 9. Backend

- **Python + FastAPI.** It holds the rules and runs all brains. It also serves the built web page, so there is one link and one program.
- **Rules live in Python only.** The browser (Phaser) draws the board and sends clicks. Test games use the same engine with no browser.
- **Proposed endpoints:** new game, get state, hero move, hero action, undo, end turn (returns a list of events for the browser to animate), submit rating. FastAPI also gives a free test page for trying the rules.
- **Secrets:** none needed now, because every model is open and runs locally. If Jev is added later, its key lives only in a private `.env` file on the backend, with `.env` in `.gitignore`, and is never sent to the browser.
- **Logging:** every model decision is one JSON line in `logs/`: game id, seed, level, brain, hero bot, round, monster id, state text, options, probabilities, chosen option, latency, tokens, retry, fallback and reason. Each game also gets a summary line (outcome, rounds, heroes alive, teamwork counts, compute time).
- **Cache:** none. All models are local and free. A cache is only needed if Jev is added.
- **Hosting:** your laptop with a free tunnel link for playtests. A free cloud host later, if its limits allow. The web folder stays separate, so a separate page host is possible later. Laya, scripted and random can run on your laptop. Kev needs a GPU, so games that use Kev run on a university GPU computer.
- A 10-monster plan needs about 10 calls one after another, because each monster sees the earlier plans. Laya on a laptop CPU may take several seconds for 10 calls (my untested guess). On a GPU it should be well under a second. The UI shows a "monsters are planning" animation.

---

## 10. Evaluation

**Setup.** 6 brains x 3 levels x 3 hero bots x 50 seeds = **2,700 games**. Development runs use 20 seeds (1,080 games) to check that everything works. Games run headless, with no browser. Training seeds are separate from evaluation seeds.

**Hero bots** (kept in `data/hero_bots.json`)
- **Aggressive:** rushes the nearest monster and uses skills when ready.
- **Defensive:** stays near cover and doorways, attacks only what comes into range, heals.
- **Focus-fire:** all heroes attack the weakest monster in reach.
- Each bot gets small seeded changes: which hero starts on which start tile, and tie-breaks.
- Honest limit: bots are not humans. The playtest covers that.

**Metrics**

| Metric | Definition |
|---|---|
| Win rate | Share of games where the heroes kill all monsters. A timeout is a loss. Shown with a 95% confidence interval. |
| Survival time | Rounds until the game ends, and heroes alive at the end |
| Decision speed | Average and worst time per decision |
| Compute time per game | Total model time per game. All models are free, so the hardware used is written next to every number. |
| Reliability | Fallback rate, and how often each option position (1st, 2nd, ...) is picked, to check for position bias |
| Focus fire rate | % of rounds where one hero is attacked by 2 or more monsters |
| Flanking rate | % of rounds where one hero is attacked by 2 or more melee monsters from different sides (overlaps with focus fire on purpose) |
| Protecting rate | % of rounds where at least one monster carries out "protect ally" |

After the first results: a **payoff check**. Do rounds with coordination kill more heroes or deal more damage than rounds without?

**Option-order check (small).** Position bias is a known problem: Laya's authors measured it, and an outside probe of Jev saw the same effect. Each System 1 brain also plays a small set of games with the option order reversed (suggested 10 seeds per combination). We compare win rate and how often the top option changes.

**Playtest (blind comparison)**
- 8 to 10 friends and classmates.
- Each plays the same level twice against two different brains, in random order, without being told which is which.
- After each game they rate **fun**, **difficulty**, and **"did the monsters feel like a team?"** from 1 to 5, in a form inside the game. Ratings are saved with the game log. No names are stored.
- The decision log hides probabilities and brain names in playtest mode.
- Which level and which two brains are chosen after the final results. Kev needs a GPU, so a playtest that includes Kev must run on a university GPU computer. Laya, scripted and random can run on your laptop.
- The report calls these results **indicative**, not conclusive.

**Outputs:** result tables, charts (pandas + matplotlib), the logs, a short report, and a demo video.

---

## 11. UI

**Six screens:** Title, Level select (level + difficulty), Game, Result (outcome, stats, rating form in playtest mode), Tutorial (short rules), Settings (animation speed and sound only).

**Difficulty.** The names are Easy, Medium, Hard. The brain behind each is set **after the evaluation**, ranked by hero win rate, in `data/difficulty.json`. In blind playtests the game chooses the brain.

**Controls (mouse or tap only).** Click a hero, and its reachable tiles light up. Click a tile to move. Click a target to attack, or press the skill button. Buttons: End Turn and Undo (moves only). Keyboard shortcuts are a later extra.

**Board**
- Flat top-down square grid. Plain colored squares first. Each unit is a square with a letter and a thin health bar inside its own tile.
- Hover or tap a unit to see an **info card** (HP, move, range, damage, cooldown) and its reach highlighted. The card appears in a side panel and never covers the unit.
- **No overlapping:** one unit per tile. Health bars stay inside their tile and are drawn above the unit. Units animate one at a time, in plan order. Dead units are removed at once. Damage numbers appear one after another.
- **Preview arrows** are drawn under the units, thin and semi-transparent, offset and colored per monster so crossing arrows can still be followed. Readability is tested early on Level 3.
- **Decision log** (side panel): one simple line per monster, such as `Goblin 2 -> Attack Archer`. A config flag turns on probabilities for demos and debugging. It is locked off in playtests.

---

## 12. Tech

**Folders (one repository)**
```
engine/    game rules (Python, no web code)
brains/    random, scripted, laya, kev, lookahead teacher
server/    FastAPI
web/       Phaser + Vite (browser part)
data/      heroes.json, monsters.json, levels/, hero_bots.json, difficulty.json, config.json
eval/      test runner and result analysis
logs/      decision logs and playtest ratings
tests/     pytest rule tests
```

**Libraries:** Python 3.10 or newer, FastAPI, pytest, laya (pip), Phaser, Vite, pandas, matplotlib. Kev is installed from its GitHub repo with uv and needs Python 3.12 or 3.13, so it gets its own environment and runs as a separate server. The backend calls Laya and Kev over the same `/v1/systemone` protocol.

**Run:** one script (for example `python run.py`) starts the server and the web page. The README also lists the two separate commands.

**Deploy:** your laptop with a free tunnel for now. A free cloud host later if limits allow. Docker is a later extra (check that the university computers allow it).

**University computers:** code goes there through GitHub (`git clone`), and results come back by push or copy. You confirmed the network will not block it. You need in-person access and permission for long jobs.

**Art:** plain colored squares. Free packs (Kenney.nl, itch.io, OpenGameArt) are an extra. Check licenses.

---

## 13. Scope, build order, cut list

**Core (never cut):** Python engine, 3 levels, 3 heroes, 4 monster types, turn flow with preview, random and scripted brains, hero bots, headless runner, logging, state-to-text, Laya-A, the evaluation (up to 2,700 games), report.

**Standard (planned):** browser game with plain squares, preview arrows, info cards, 6 screens, Laya-B, Kev zero-shot, Kev-A, blind playtest, demo video.

**Extras (only if time):** art, Mage and 3-of-4 hero choice, pit and collapsing floor, ASCII map in the text, shuffled option order, label-only test, sampling and low-confidence fallback, large LLM brain, Jev (hosted, paid), Kev-B, payoff check, keyboard shortcuts, Docker, cloud host with a separate page, bigger online playtest, co-op mode, leaderboard.

**Build order**
1. **Engine core.** Grid, units, tiles, legal moves, pathfinding, line of sight, damage, lava, win and lose. Stats and maps in data files. pytest rule tests. The engine can copy a state and replay from a seed.
2. **Turn flow.** Planning, tile reservation, overkill block, execution with the fallback rule. Random and scripted brains. FastAPI test page.
3. **Hero bots, headless runner, logging.** First baseline results. Balance tuning. Scripted brain finalized.
4. **State-to-text and question builder.** Token check (under 400). A tiny Laya fine-tune smoke test and a Kev zero-shot smoke test on the university GPU, to find lab, install and data-format problems early.
5. **Laya-A.** Generate data, fine-tune, plug in, dev evaluation (20 seeds).
6. **Kev.** Run Kev zero-shot first (free, no training), then fine-tune Kev-A on the same data as Laya-A, plug in, dev evaluation.
7. **Laya-B.** Lookahead teacher, new data, fine-tune, plug in.
8. **Browser game.** Title, Level select, Game, Result. Board, controls, arrows, info cards, decision log, rating form. Arrow readability check on Level 3.
9. **Final evaluation.** 50 seeds for random, scripted, Kev zero-shot, Laya-A, Kev-A, Laya-B. Option-order check. Charts.
10. **Difficulty mapping and blind playtest.**
11. **Tutorial and Settings screens, report, demo video.**
12. **Extras**, including art if time allows. If art is promoted to Standard, it goes after step 10 so every tester sees the same version.

**Cut list** (drop in this order if time runs short)
1. Tutorial and Settings screens
2. Cloud hosting and the public link
3. Playtest size
4. Art (only if promoted to Standard)
5. Kev-A (Kev zero-shot stays as a baseline)
6. Laya-B

---

## 14. Risks and honest notes

1. **Laya may not learn well.** It is near random without fine-tuning, and calibration is poor. We do not yet know if `laya.train.finetune` accepts our custom options. Test in step 4.
2. **Imitation ceiling.** Laya-A can at best match scripted. Laya-B depends on the teacher being stronger. If it is not, say so.
3. **Training and test overlap.** The teacher and the test games use the same hero bot styles. Training seeds are separate, but the report must state this. Human playtests are the check.
4. **Kev needs a GPU and its fit is unconfirmed.** Kev-4B on a 24 GB card is not verified (fallback: Kev-0.8B). CPU serving is not documented, so playtests with Kev need a university GPU computer. Kev's numbers are author-reported.
5. **Novelty.** Related System 1 benchmarks exist. Do not claim "first".
6. **Scope.** Big for a first game, and no deadline means scope can grow. Use the cut list.
7. **University GPU.** All fine-tuning and large runs depend on it.
8. **Hero bots are not humans.**
9. **Arrow clutter** with 10 monsters on Level 3.
10. **Text length.** The 400-token cap is tight for the last monster on Level 3.
11. **Teacher approval.** The proposal is not confirmed yet. The engine, state-to-text, and model-comparison setup carry over to the racing benchmark if it is rejected. The security project stays as the fallback.
12. **Option order changes answers.** Laya's authors measured a position bias, and an outside probe saw the same effect in Jev. We log which option position is picked and run a small reversed-order check.

---

## 15. Assumptions I filled in (please check)

These were not decided in the interview.
1. Movement is 4-directional. Straight distance is Manhattan. Units block movement and line of sight ignores units.
2. Heroes move first, then act. Cooldowns tick down at the start of each round.
3. **Taunt** works as described in section 3 (it overrides the plans of nearby monsters for this round). The interview only said "monsters prefer the Tank for 1 turn".
4. Cover reduces all ranged damage by 1, with a minimum damage of 1. Piercing Shot goes in one of 4 directions, up to range 4, stopped by walls.
5. "Weak ally" for Protect means HP under 50%, or an Archer or Healer type. Flank is for melee monsters only.
6. Heal options are capped at 3. Healer monsters heal allies, not themselves.
7. Map symbols changed to `1 2 3` and `g b a h`. Levels 2 and 3 map designs are mine.
8. Flank rate overlaps with focus fire rate on purpose.
9. Fallback threshold is 5%. Seeds: training seeds are separate from evaluation seeds.
10. Plan lines in the state text only list allies that have already planned.
11. Kev-4B is the Kev size (fallback Kev-0.8B). Kev zero-shot counts as a brain, and Kev-A copies Laya-A's training data.
12. Laya starts from a 1024-context checkpoint or the English `laya`, picked by a quick test.
13. The small reversed-option-order check is in Standard (10 seeds per combination).
14. The training set is about 20,000 to 30,000 decisions (rough guess).
15. Jev is cut. The paid-model parts of the plan (key, cache, cost per game) were removed.

## 16. To-do for Ayan

- Talk to your teacher: proposal approval.
- Ask the lab admin: GPU account and permission for long jobs.
- Ask the lab admin: can the GPU computers run Kev (Python 3.12 or 3.13, uv), and is there a GPU with 24 GB or more?
- Tell your teacher that Jev is cut (cost) and that open System 1 models (Laya and Kev) are the plan. Your emailed proposal names Jev.
- Read System1-Arena and the related System 1 papers before claiming novelty.

---

**Approval:** reply "approved", or tell me what to change. After approval I make the build plan and start coding at build step 1.


---

## 17. Build decisions (made while coding; the code follows these)

**Monster options (`engine/options.py`)**
- Option order is fixed: attack, advance, flank, hold chokepoint, protect, retreat, heal. Hero targets are always listed Tank, Archer, Healer.
- Advance is shown only if the walk distance to the nearest hero gets smaller.
- Retreat is shown only if HP is below 50% AND the walk distance to the nearest hero gets bigger.
- Flank: melee monsters only. It never uses the tile the monster already stands on. A monster already next to a hero still has the Attack option.
- Protect: at most 2 options, ranked by lowest HP, then lower monster number. (The spec set no cap before.)
- Heal: at most 3 options, same ranking.
- Attack range uses straight distance plus line of sight (ranged monsters only), checked from the destination tile. Walk distance is used for movement only.
- Tiles reserved by earlier plans are blocked for later monsters, as a destination and as a path. A tile an earlier monster plans to leave is free, unless another plan reserves it.
- Distance-to-hero maps use walls only.

**Outcome**
- If all heroes and all monsters die at the same time, it counts as a loss.
- The timeout (round 30) is checked only at the end of a round.

**Execution (`engine/execution.py`)**
- Only attack and heal plans act after moving. Advance, flank, hold, protect and retreat only move.
- A broken attack or heal (target dead, out of range, or ally already at full HP) falls back to the nearest hero in range, else nothing. The fallback never hits an ally.
- If the path is blocked, the monster walks along its path and stops before the blocker, then uses the same fallback. Usual blockers: a hero standing on the path, or an earlier monster that was itself stopped short.
- Execution stops at once when all heroes are dead. Monster lava damage is applied only at the very end, so it is skipped after an early loss.
- Monsters can only die from lava, at the end of the phase. If lava kills the last monster, the result is a win.

**Player phase (`engine/player.py`)**
- A hero moves at most once, and only before it acts. After any action (including wait) it cannot move.
- Heroes cannot enter a tile a monster stands on, or a tile reserved by a living monster's plan (as a destination or as a path). A reserved tile is free again if that monster dies.
- Moving to the tile the hero already stands on is not a move; the player just skips the move.
- Undo puts the hero back on its start tile and allows a new move. It is not possible after any action.
- End of the player phase: lava damage to heroes, then the win/lose check.

**Taunt details**
- Tie-break for the Taunt tile: fewest steps, then a cover tile wins, then lowest row, then lowest column.
- Re-planning is one monster at a time, in plan order. A monster not yet re-planned keeps its old tile reserved, so there are never two monsters on one tile. Cost: an earlier monster cannot take the old tile of a later taunted monster.
- A monster that cannot reach a hitting tile keeps its old plan and its old reservation.
- Taunt ignores the overkill block on purpose: the forced attack is the point of the skill. The preview can therefore show more damage on the Tank than its HP.
- The `taunted` flag is on the plan and on every event of that monster's turn (move, attack, fallback attack). The logger must record it, so the evaluation can count Taunt effects.
- Extras list: the UI shows "affects N monsters" before the Taunt click, because skills cannot be undone.

**Round loop (`engine/game.py`)**
- Plans for a round are made as soon as the round starts, so the preview is ready at once.
- Hero cooldowns tick down by 1 at the start of each round. A skill used in round 1 with cooldown 3 is ready again in round 4 (Healer, cooldown 2: round 3).
- `end_turn` runs: player-phase end (lava on heroes), monster execution, then the next round. Calling it after the game is over is an error.

**Scripted brain, version 1 (`brains/scripted_brain.py`)**
- Priority: heal > retreat (Archers and Healers only) > attack > flank > hold chokepoint (Brutes only) > advance > first option.
- Heal: lowest absolute HP first (not percent). Ties go to the monster that comes first in the map's reading order.
- Attack choice, in order: a hero that earlier plans' damage plus this monster's damage would kill; then a hero earlier plans already attack; then lowest HP; then Tank, Archer, Healer order.
- Flank is reached mostly when Attack is blocked by the overkill block (a monster that can reach a flank tile normally also has an Attack option). Choice: the hero with the fewest earlier attack or flank plans, then hero order.
- Deterministic. It is the teacher for Laya-A and Kev-A, so it is frozen before any training data is made. Any rule change after that needs a new `version` and new data.
- Retreat stays in the option list for every monster, so the models may pick it; only the scripted brain ignores it for Goblins and Brutes.

**Hero bots (`brains/hero_bots.py`)**
- A bot plays all living heroes for one player phase through the public `PlayerPhase` methods, in the order Tank, Archer, Healer.
- Errors are loud: if an action raises `ActionError`, the bot records it in `bot.errors` and the hero waits so the game can continue. Tests fail if any error is recorded. The evaluation runner must abort a run if `bot.errors` is not empty.
- Each bot has its own RNG, seeded from "style:game seed". It is separate from the engine RNG and is used only to break ties between equal choices. Swapping which hero starts on which start tile is done by the runner, not by the bot.
- Tank uses Taunt when the real Taunt rule, tried on a copy of the plans, would affect 2 or more monsters. Archer uses Piercing Shot when it hits 2 or more monsters. Healer heals the lowest-HP other hero below 60% HP within range, never herself.
- Aggressive: moves to a tile from which it can hit the nearest monster, otherwise walks toward it.
- Defensive: prefers a tile from which it can hit, then cover or a chokepoint, with the smallest move.
- Focus-fire: one shared target per turn, the lowest-HP monster that at least one hero that has not acted can hit this turn (moving included). If none can be hit, the monster closest to the heroes. Heroes that cannot hit it move toward it. If the target dies mid-turn, a new one is picked by the same rule.
- All bots avoid ending on lava when a safe tile exists.
- Balance check: each bot's win rate against the scripted brain is checked in the build step 3 baseline runs and adjusted then if far off.

**Headless runner and logging (`eval/runner.py`)**
- `run_game(level, seed, brain, hero_bot, log_dir, swap_starts)` plays one full game and returns a summary. With `log_dir` it appends one JSON line per monster decision to `decisions.jsonl` and one summary line per game to `games.jsonl`.
- Every line carries `schema_version` (1), `game_id`, `seed`, `level`, `brain`, `bot`, and `swap_order`; decision lines also carry `round`, `monster`, the option ids in the order they were presented, the chosen option, its position and the latency. The summary has `rounds` instead of `round`. State text, probabilities, tokens, retry and fallback fields are added in build step 4 as optional fields, so older logs stay valid.
- The runner aborts (RunnerError) if a hero bot records an error, so a broken rule never turns into quiet "wait" moves in the results.
- Hero start tiles are shuffled only by the runner (`Game(..., hero_start_order=...)`), using its own RNG stream seeded from "start:" plus the game seed. The browser game never shuffles: the player always gets the map as designed. All evaluation results are therefore for shuffled starts. The baseline runs check win rates per start order, to catch a level that becomes unwinnable.
- Teamwork rates count monster phases after execution: focus fire = one hero attacked by 2+ monsters; flanking = one hero attacked by melee monsters from 2+ sides; protecting = a protect plan whose monster ended on its planned tile. Normal, fallback and taunted attacks all count. Heroes' own attacks are not counted.
- The summary also records taunt count, heroes alive, hero HP left, decision count, option position counts, model time and worst decision time.

**Scripted brain experiment (Nov 2026, not adopted)**
- Tested version 2: a Brute holds a chokepoint only if a hero is within walk distance 6, otherwise it advances. Result over 300 games per level: Level 2 stayed at 80.0% hero wins, Level 3 fell from 26.7% to 10.3%. Version 2 was dropped and version 1 stays the frozen teacher.
- Conclusion: the doorway jam seen in one Level 3 game was not the main cause of Level 3's difficulty. The real cause is not found yet. Do not retry this fix.
- Level difficulty is tuned through level data (monster counts, HP, damage), not by changing the teacher. A level where hero win rates sit well away from 0% and 100% separates brains best.

**Defensive bot stall rule (Nov 2026)**
- Found with `eval.diagnose` and `eval.watch`: on Level 3 all 23 timeouts (scripted brain v1, 150 games) were the defensive bot. The last hero sat on a cover tile while the monsters held their doorway, so nobody moved until round 30.
- Fix: `DefensiveBot` counts player phases in which no hero can hit any monster (`idle`). After `STALL_ROUNDS` (5, tunable) such phases in a row it walks toward the nearest monster like the aggressive bot. The counter resets as soon as a hit is possible.
- Result (50 seeds x 3 bots per level): timeouts 23 -> 0. Level 3 hero wins stayed 37 of 150, so the stalled games now end as hero deaths. Levels 1 and 2 are unchanged.
- Conclusion: Level 3 is hard because of attrition, not because of a stuck bot. The earlier baseline numbers for the defensive bot are out of date and must be re-run (`python -m eval.baseline 100`) before level tuning.

**Scripted brain v1 frozen (Nov 2026)**
- Scripted brain version 1 is frozen as the teacher for Laya-A and Kev-A. Any rule change needs a new version number and new data.
- Fresh baseline after the defensive bot fix (100 seeds x 3 bots = 300 games per level, shuffled starts): hero wins vs scripted L1 100%, L2 80.0%, L3 26.7%. Random: L1 100%, L2 99.3%, L3 94.7%. By hero bot vs scripted: aggressive 57.0%, defensive 74.3%, focus 75.3%.
- Level 3 by start order (scripted): the designed order (Tank, Archer, Healer) gives only 10.0% hero wins (n=60). Other orders give 14% to 56%. The browser always uses the designed order, so a human sees the hardest version.
- Decision: do not tune Level 3 now. Evaluation balance (shuffled starts, bots) and human difficulty are related but not the same. Build the game first.
- **Condition for build step 10 (playtest):** test Level 3 with the real browser start order before the blind playtest. If it is frustrating or unfair, adjust the level data then (monster counts, HP, damage), and re-run the evaluation numbers that depend on it.

**State-to-text builder (build step 4, part 1)**
- `engine/view.py`: `build_monster_view(state, monster, options, plans)` returns `state`, `question`, `options` (id and text, same order as the legal options) and `text` (STATE + QUESTION). `rough_tokens(text)` = characters / 3, a rough proxy only.
- Plan lines list only allies that already planned. Option lines are short; attack lines carry "X also attacking" tags.
- Token check (scripted brain, 45 whole games, 3 levels x 3 bots x 5 seeds): longest view L1 322, L2 305, L3 372 rough tokens, under the 400 cap. The margin is thin and the proxy is not Laya's tokenizer. Re-check with the real tokenizer in the Laya smoke test. If over, shorten wording first (for example plan-line HP), never drop plan lines.

**Laya data format and smoke checks (build step 4, part 2)**
- Laya 0.5.0 installs and imports on Python 3.14 (separate test venv `D:\laya-test-venv`, pulls in torch). No separate Python environment is needed for Laya; Kev still needs its own.
- `laya.load()` with no argument now loads **vega**, a different default model. We do not use it. We start from the old checkpoints in the Hub repo `convaiinnovations/laya` (Apache 2.0): English (843 MB), `typed-decisions` (843 MB, 1024 context, tokenizer 3.6 MB), `multilingual` (644 MB).
- The fine-tune function is `laya.train.finetune(data, model_dir, output_dir, config, device)` (not `laya.train.finetune` as a module). Data is JSONL, one row per decision: `{state, questions: {id: {type: "choice", instructions, criteria: {option_id: option_text}}}, expected: {id: option_id}}` (or `gold` with probabilities). `TrainConfig(shuffle_options=("choice",))` re-orders options each epoch and can help with position bias.
- `eval/laya_export.py` `to_laya_row` builds that row from `build_monster_view`. Question id is `action`; the legend and question line go in `instructions`.
- Real tokenizer check (typed-decisions tokenizer, scripted brain, 45 games per level): longest total 322 / 313 / 375 tokens (L1/L2/L3), longest state 233, longest single option 27. Margin to 400 is 25 tokens.
- `items_from_rows(tok, rows, 1024, 256)` accepted all 133 Level 2 rows and all 1,670 Level 3 rows with nothing skipped.
- Not yet tested: loading the model weights, training, inference speed, whether Laya learns. Next: tiny fine-tune smoke test (university GPU, or CPU for a few rows).

**Laya CPU smoke test (build step 4)**
- Tiny fine-tune on this laptop: 40 Level 2 rows (36 train, 4 calibration), 1 epoch, `freeze_encoder=True`, device cpu, `typed-decisions` checkpoint: finished in 245 seconds with no memory error. This shows the loop runs (load, train, calibrate, save). It does not show that Laya learns (loss 0.57, 1.45, 1.35, mean 1.30; 4 calibration items, temperature not fitted because 10 are needed).
- Full fine-tuning (encoder not frozen) was not tried on CPU; it needs more RAM and goes to the university GPU.
- Warning "Conflicting schema detected for question 'action' across rows" is harmless for training. It is raised after training when `finetune` writes `questions.json` next to the checkpoint and keeps the first row's question. Training items use each row's own options. Our client sends options with every call, so `questions.json` is not needed.
- Local files, not committed: `D:\laya-test-venv` (venv + checkpoint, about 3 GB+), `sample_laya*.jsonl`, `tiny_laya.jsonl`.

**Runner log fields (build step 4, part 3)**
- `LoggingBrain` copies optional fields from `brain.last_info` into each decision line: `probabilities`, `tokens`, `retry`, `fallback`, `fallback_reason`. It resets `last_info` before every call, so values never carry over. Scripted and random set nothing, so their lines are unchanged. Other keys in `last_info` are ignored.
- `run_game(..., log_text=True)` also writes `state_text` (the full STATE + QUESTION text) on each decision line. Off by default because it makes logs large.
- The game summary has a new `fallbacks` count (decisions where `last_info["fallback"]` is true), for the 5% fair-test rule. Older logs without it stay valid.
- Contract for model brains: set `self.last_info = {...}` on every `choose` call.

**Laya-A training data (build step 5, part 1)**
- `eval/make_laya_data.py`: `python -m eval.make_laya_data N [out]` plays scripted-brain v1 games and writes Laya rows (`{state, questions, expected}`) to `logs/laya_a_train.jsonl` (git-ignored) until at least N rows exist.
- Training seeds start at 1000 (evaluation seeds are 0 to 49); the script refuses lower seeds. Each seed plays levels 1 to 3 against all 3 hero bots, with shuffled starts as in the evaluation. Equal shares by game, not by row.
- First run: 10,013 rows from 261 games (seeds 1000 to 1028): L1 1,549, L2 3,402, L3 5,062 rows.
- Same call gives the same rows (tested).

**Laya-A data filter and CPU plan (build step 5, part 2)**
- `make_rows(..., min_options=1)` and `--min-options N` drop rows with fewer than N options. Rows with one option teach nothing (15% of the first 10,013-row set), so training data uses `--min-options 2`. At play time the brain should skip the model call when only one option exists.
- Training set: `python -m eval.make_laya_data 8500 logs/laya_a_train.jsonl --min-options 2` gave 8,511 rows from 263 games (seeds 1000 to 1029): L1 1,382, L2 2,737, L3 4,392.
- Label mix in the first (unfiltered) set: attack 43.2%, advance 28.6%, protect 8.9%, heal 8.2%, hold 8.0%, retreat 2.9%, flank 0.1% (13 rows). Flank is almost never chosen by the scripted teacher, so the models cannot learn it. This is a teacher limit and is stated in the report; examples are not added artificially.
- Evaluation of Laya-A must be compared with an "always attack if available" baseline, not only with chance.
- Decision (Ayan): no GPU access for about 4 days, so Laya-A is fine-tuned on the laptop CPU, with the full encoder (no `freeze_encoder`), no cost cuts. Risk: full fine-tuning RAM is estimated at about 7 GB (not measured) against a laptop with 8 GB or less. Test with a tiny run first. Kev steps wait for GPU access.

**Laya-A fine-tune on Colab, and the Laya brain (build step 5, part 3)**
- Laptop RAM is only 3.7 GB, so full fine-tuning on CPU failed with an out-of-memory error (Adam state allocation). Fine-tuning moved to free Google Colab (Tesla T4, 15.6 GB VRAM). University GPU stays Plan B.
- Notebook: `laya_squad_finetuning.ipynb` (on Google Drive only; to be downloaded and committed under `colab/` later). Drive folder `My Drive/squad-laya/`: `laya_a_train.jsonl` (8,511 rows, from `logs/laya_a_train.jsonl`), `ckpt/typed-decisions` (start checkpoint), `run_e1` ... `run_e4` (outputs).
- Training: full fine-tune (encoder not frozen), 4 chunks of 1 epoch each, each chunk starting from the previous chunk's folder. `micro_batch=4`, `grad_accum=2`, `amp=True`, `max_len=1024`, `head_max_len=256`, default `rlcd` loss, `shuffle_options=("choice",)` (against position bias), `seed` = chunk number. A resume cell picks the first chunk without `train_report.json`.
- Limitation: the learning-rate schedule restarts in every chunk, so this is not identical to one continuous 4-epoch run.
- Per chunk: about 925 s, peak GPU 8.4 GB, 8,111 train items and 400 calibration items. Mean loss 0.48, 0.23, 0.15, 0.135. Logged loss was often exactly -0.0000 with occasional spikes up to 8.0; whether that is good fitting or a weak reward term is not known. Calibration accuracy (in-sample, 400 items) 0.99 to 0.9975. These numbers are NOT evidence of generalization.
- Laya-A is judged only on held-out games (seeds 0 to 49) against random, scripted and an always-attack-if-available baseline. If results are poor, try `loss="soft-ce"` as a separate, recorded experiment.
- `Agent.predict(state, questions)` returns `answers.<id>.choice`, `answers.<id>.probabilities`, and `usage.input_tokens` (also `state_tokens`, `truncated`).
- `brains/laya_brain.py` `LayaBrain(agent, timeout=3.0)`: one option means no model call; error, timeout or invalid choice means one retry, then scripted fallback, logged via `last_info`. `brains/baseline_brains.py` `AlwaysAttackBrain`: hits the lowest-HP hero if an attack option exists, else scripted.

**Laya-A held-out evaluation (build step 5, result)**
- Run: `python -m eval.compare <run_e4> --seeds 50` on Colab (T4), seeds 0 to 49, levels 1 to 3, 3 hero bots, shuffled starts. 450 games per brain, same seeds, starts and bots for every brain. Total 740 s. Results and logs on Drive: `squad-laya/results/compare_full_run_e4*`.
- Hero win rate (lower = better for monsters), 150 games per level, 95% Wilson interval:
  - Level 1: random 100%, always_attack 100%, scripted 100%, Laya-A 100%.
  - Level 2: random 99.3%, always_attack 84.7% [78.0, 89.6], scripted 80.7% [73.6, 86.2], Laya-A 81.3% [74.3, 86.8].
  - Level 3: random 95.3%, always_attack 33.3% [26.3, 41.2], scripted 24.7% [18.5, 32.1], Laya-A 25.3% [19.0, 32.8].
- Laya-A minus scripted: +0.7 pp on Levels 2 and 3 (noise). Minus always_attack: -3.3 pp (L2), -8.0 pp (L3); intervals overlap, so not a clear difference. Minus random: -18.0 pp (L2), -70.0 pp (L3).
- Fallbacks: 0 for Laya-A. Speed on the T4: about 34 to 38 ms per decision (averaged over all decisions, single-option ones skip the model). Level 3 took 345 s for 150 games.
- Reading: Laya-A imitates the scripted teacher (the expected best case) and clearly beats random. The scripted teacher itself is only slightly better than always-attack, so there is little for imitation to add. Level 1 separates no brain.
- Limits: one training run, one checkpoint, one data size; hero bots only (no humans); the option-order check is not done yet; whether Laya-A generalizes beyond scripted-style situations is not tested. The `soft-ce` loss was not tried.
- Next: Laya-B needs a lookahead teacher that beats scripted in dev tests; if it does not, report that.

**Project rule: a failed target means keep improving**
- A missed target is not a result to file away. When something does not work or misses its agreed target, we diagnose it and improve it through controlled experiments, one justified change at a time, until it works. Reporting a failure is only the record of the step, never the end of the work. The original result stays in the spec unchanged, and every later experiment is recorded separately.

**Lookahead teacher, experiment 1 (build step 7)**
- `brains/lookahead_brain.py` (`LookaheadBrain`, version "1"): for each option, copy the state, plan later monsters with scripted v1, play the monster phase with heroes standing still, score from the monster point of view. Score = hero HP lost + 6 per hero killed - 3 per monster HP lost - 2 per monster killed; a monster win is +inf and a hero win is -inf; ties go to the first option; one option means no rollout. A full Level 3 game takes about 0.7 s.
- Pass line (fixed before running): scripted hero win rate minus lookahead hero win rate, Levels 2 and 3 pooled, same seeds, starts and bots, must be at least 8 points.
- Result, seeds 0 to 19, 3 bots, 120 games per brain: scripted 76.7% (L2) and 26.7% (L3), pooled 51.7%; lookahead 80.0% (L2) and 10.0% (L3), pooled 45.0%. Difference +6.7 points: below the 8-point line by 1.3 points. At 120 games the interval is about plus or minus 9 points, so this run cannot separate 6.7 from 8.
- Reading: lookahead is clearly better on Level 3 (-16.7 points) and not better on Level 2 (+3.3 points, noise). Hypotheses, not verified: heroes standing still in the simulation, the untested weights, the scripted-rollout assumption for later monsters.
- Next: diagnose on dev seeds 100 and up (seeds 0 to 49 stay reserved for the final evaluation): win rates by level and hero bot, and the decisions where lookahead differs from scripted. Then one change at a time.

**Lookahead teacher, experiment 2 (build step 7)**
- Diagnosis of experiment 1 (dev seeds 100 to 279): lookahead 1 assumed the heroes stand still. Against the aggressive hero bot on Level 2 it was far worse than scripted (45% to 95% hero wins), because it left the doorway and got rushed. Against the defensive bot it was better. The Level 3 gain came from Brutes leaving the chokepoint. Forcing scripted's retreats (A) or holds (B) did not fix Level 2.
- `brains/lookahead2_brain.py` (`Lookahead2Brain`, version "1"): same as lookahead 1, but after planning the later monsters with scripted v1, each of the 3 hero bots plays the heroes' turn on the state copy (through `PlayerPhase`), then the monsters execute, then the score is taken. The 3 scores are averaged. A game win or loss counts as +/-1000 so averages work. Speed: a Level 3 game takes about 2.2 s.
- Result on fresh dev seeds 280 to 339 (Levels 2 and 3, 3 bots, 360 games per brain), hero win rate: scripted L2 76.7%, L3 29.4%, pooled 53.1%; lookahead 1 L2 88.9%, L3 11.7%, pooled 50.3% (+2.8 points); lookahead 2 L2 53.3%, L3 3.9%, pooled 28.6% (+24.4 points). The pass line (+8) is met.
- Concern: Level 3 is now very hard for the heroes (3.9% hero wins against the bots). The goal is hard but beatable, so level data (monster counts, HP, damage) may need loosening later, checked with human playtests. The teacher is not changed for difficulty.
- Next: generate Laya-B training data from lookahead 2 (seeds 1000 and up) and fine-tune on Colab.

**Laya-B training data (build step 7, part 1)**
- `eval/make_laya_data.py` has `--teacher scripted|lookahead2` (default scripted, so Laya-A data is unchanged). `make_rows(..., teacher=...)` refuses unknown teachers.
- Laya-B data: `python -m eval.make_laya_data 8500 logs/laya_b_train.jsonl --min-options 2 --teacher lookahead2` gave 8,505 rows from 289 games (seeds 1000 to 1032): L1 1,654, L2 2,803, L3 4,048. Same size and filter as Laya-A, so the comparison is fair.
- Drive plan: upload as `squad-laya/laya_b_train.jsonl`; train from the original `ckpt/typed-decisions` checkpoint (not from Laya-A) in 4 chunks of 1 epoch with the same settings, outputs `run_b_e1` ... `run_b_e4`.

**Laya-B first result and run C (soft-ce), build step 7**
- Laya-B (default rlcd loss, lookahead2 data), held-out seeds 0 to 49, 150 games per level, hero win %: L2 85.3 [78.8, 90.1], L3 12.7 [8.3, 18.9]. Level 3 clearly better than scripted (24.7). Level 2 worse than scripted (80.7) and far from the teacher (57.3). Training loss rose over the chunks (0.68, 0.85, 1.03, 1.57); in-sample numbers are not evidence.
- Run C: same data and settings, `loss="soft-ce"`, trained on Kaggle. Loss was steady (chunk 4: 0.47). Held-out: L2 85.3 [78.8, 90.1], L3 8.7 [5.1, 14.3]. Level 2 unchanged. Level 3 not shown better than Laya-B (intervals overlap). Checkpoint was not saved (download failed); only the numbers are kept.
- Reading: the loss was not the cause of the Level 2 gap. The model could not see what the heroes can do next turn, which the teacher simulates.

**State text change: heroes that can hit you here next turn (build step 7)**
- `engine/view.py` `threats_at(state, tile)`: heroes that can reach a tile within their move and then hit the monster's current tile. Uses only positions and stats, never the player's choices. New state line: `Heroes that can hit you here next turn: Archer, Tank.` (or `none`).
- Real tokenizer check (scripted games, 45 per level): longest text 323 / 313 / 375 before, 342 / 332 / 389 after (L1/L2/L3). Under 400, margin 11. Lookahead2 games were not measured. A per-option exposure tag does not fit in the budget.
- This changes the text, so Laya-A, Laya-B and run C no longer match the current format. Their results stay valid for the old text.

**Run D: new text + lookahead2 data (build step 7)**
- Data: `logs/laya_c_train.jsonl`, 8,505 rows, same seeds (1000 to 1032), games and level split as the Laya-B data, all rows contain the new line. Training: soft-ce, same settings as run C, from the original checkpoint, 4 chunks (mean loss 0.58, 0.53, 0.48, 0.44). Run D was trained twice on Kaggle because a session restart wiped the first; the second run is the one evaluated.
- Held-out (seeds 0 to 49, 150 games per level, hero win %): L2 **59.3** [51.3, 66.9], L3 **13.3** [8.8, 19.7]. Reference: scripted 80.7 / 24.7, lookahead2 57.3 / 3.3, Laya-B 85.3 / 12.7, run C 85.3 / 8.7. Zero fallbacks, about 27 to 33 ms per decision.
- Reading: Level 2 is clearly better than scripted and Laya-B (intervals do not overlap) and within 2 points of the teacher. Level 3 is not shown better than Laya-B or run C (intervals overlap) and is 10 points from the teacher. One run, one seed set.
- Run D is the baseline for later experiments and must not be overwritten. It is stored in a private Hugging Face repo (`squad-laya-run-d`, `model.safetensors` 842,609,220 bytes).
- Next: more Level 3 data as a separate experiment (new files and run names `run_e_*`).

**Project goals and free GPU notes**
- One main goal is a real, playable, fun browser game that uses a System 1 model as the monsters' brain. Comparing brains is a way to pick the best one. The game should be hard but beatable. The brain must not break on a new map or monster (a Level 4 test is planned earlier).
- Colab free GPU quota ran out after about 3 hours (2026-11-20). Kaggle (T4 x2, about 30 hours per week) is the second free GPU. Kaggle `/kaggle/working` is wiped when a session restarts, and file downloads from it can fail, so save checkpoints to a private Hugging Face repo right after training.

**Run E: same as run D with double the data (build step 7)**
- Data: `logs/laya_e_train.jsonl`, 17,007 rows from 581 lookahead2 games (seeds 1000 to 1064), all with the new text line: L1 3,288, L2 5,669, L3 8,050. Same settings as run D, 4 chunks (mean loss 0.45, 0.40, 0.36 for chunks 2 to 4). Stored in private Hugging Face repo `squad-laya-run-e`.
- Held-out (seeds 0 to 49, 150 games per level, hero win %): L2 59.3 [51.3, 66.9], L3 12.0 [7.7, 18.2]. Run D: 59.3 and 13.3. Teacher: 57.3 and 3.3. Zero fallbacks, about 28 to 33 ms per decision.
- Reading: doubling the data did not improve held-out play, although training loss kept falling. Level 3 stays about 9 points behind the teacher. One run, one seed set. Cause not found yet (untested ideas: missing information in the text on Level 3, specific situations where the model differs from the teacher, limits of imitating a simulation from text).

**Decision: build the browser game now (build step 8)**
- Run D is the current best candidate brain, not a final or optimal one. It stays frozen and must not be overwritten.
- Level 3 diagnosis continues after a playable game exists, so the model can be judged in context. The project rule still applies: the Level 3 gap is open work, not accepted.

**Browser game progress and decisions (build step 8)**
- Server: `server/app.py` (FastAPI, one game at a time). Endpoints: new (level, seed, brain scripted or random), state, move, undo, attack, heal, wait, taunt, piercing_shot, end_turn. State includes grid, units, plans, and per hero: reachable tiles, can_attack, can_heal, skill_ready, moved, acted. Rules stay in Python.
- Web: `web/` (Vite 8, Phaser 4). Vite forwards `/api` to the server on port 8000. Plain colored squares, click to move and attack, skill and End turn buttons, goal line, how-to-play text, turn log with [HERO] or [MONSTER] tags, plan arrows with arrowheads and red attack markers, HP numbers, hover info card.
- Laya speed on the laptop CPU (Run D, 3 Level 3 games): load 18 s, about 4 to 5.5 s per decision. Too slow for live play under the 3 s timeout. On a T4 it is about 30 ms. Decision: the game ships with scripted as the default brain; Laya plays live only through a GPU server. The server picks the brain per game.
- First playtest by the author: a new player does not know what to do or what the arrows mean. This is a game problem, not a player problem.
- **Tutorial promoted from the cut list to Standard.** Plan: a guided Level 0 (tiny map, 1 or 2 weak monsters, steps highlight what to click, skippable) plus a Help button on every level with short tips for what is on screen. Based on a short literature check: learning by doing and context-sensitive hints beat text walls; a UW study found tutorials mattered little for simple games, but ours has skills and plans. Settings stays on the cut list.
- Known small issues: Taunt on 0 monsters and Heal with +0 still use the skill (Healer button now checks for a hurt hero; Taunt not yet).

**Requirement: a clean clone must run**
- Anyone must be able to clone the public repo and run the game. Needed: README with exact steps, `requirements.txt`, `web/package.json` (exists), one start command (`python run.py`), scripted brain as the default, Laya and Kev optional, no secrets or personal paths in the repo.
- Final check before calling the project done: clone into an empty folder, follow only the README, and confirm the game starts.

---

## 18. Menu, tutorial, run.py, README, clean clone (build step 8, part 2)

**Menu and tutorial (`web/src/boot.js`, `menu.js`, `main.js`)**
- `boot.js` loads the menu when the address has no `?level=`, otherwise the game. Address parameters: `?level=N&seed=S&brain=scripted|random&tutorial=1`.
- The menu shows the title, the goal, a brain dropdown (Scripted or Random), a blue Tutorial button, and Level 1, 2 and 3 buttons. Scripted is the default brain.
- Level 0 (`data/levels/level0.txt`) is the tutorial map: heroes on the left, 6 goblins on the right, one cover tile, one lava tile. It is not part of the evaluation.
- Tutorial banner steps follow what the player actually did (tracked by API calls): select Tank, move, End turn, attack, Taunt, Piercing Shot, Heal (only if a hero is hurt), tips about lava and cover, finish. Skill steps stay until the last goblin dies. It can be skipped with Menu. A player can still finish without using every skill.
- Help button on every level is not built yet.

**One command to run (`run.py`, `server/main.py`, `requirements.txt`)**
- `python run.py` starts the server on 127.0.0.1:8000. `server/main.py` mounts the game API under `/api` and serves `web/dist` at `/` if it exists. `run.py` prints a warning if `web/dist` is missing.
- `requirements.txt` pins fastapi 0.165.0, uvicorn 0.54.0, httpx 0.28.1, pytest 9.2.0.
- `web/dist` is not in the repo yet. It is committed last, with `git add -f` or a `.gitignore` change.

**README**
- The README has a game overview, how to play, and how to run. The README says tested on Python 3.14, Windows. Mac and Linux are untested. Screenshots are placeholders (`docs/images/`).
- The README says the trained model is not in the live game yet.

**Clean-clone test (2026-11-22): PASSED**
- Fresh `git clone` into `D:\clean-test`, a new venv, `pip install -r requirements.txt`, `npm install`, `npm run build`: no errors (only a harmless chunk-size warning).
- `pytest -q`: 307 passed, 0 failures (1 harmless httpx/starlette deprecation warning).
- `python run.py`: the game started, and the Tutorial was played through to a win in the browser.
- The test folder was deleted afterwards.
- Small issues seen: the log lines do not show the round number.

---

## 19. Taunt refusal, Help button, arrows (build step 8, part 3)

**Taunt refusal (`engine/player.py`)**
- Taunt now raises `ActionError` when `apply_taunt` affects no monster. The cooldown is not set and the Tank has not acted, so the player can still use the Tank. The browser shows the message under the board.
- Two old tests in `tests/test_taunt.py` expected `affected == []` and now expect the error. New test: `tests/test_taunt_refused.py`. Tests: 308 passed.
- Heal with +0 is still allowed by the engine (only the Healer button checks).

**Help button (`web/src/main.js`)**
- A Help button toggles a tips box at the top of the side panel. With nothing selected it shows the basics. With a hero selected it shows tips for that hero. It updates on every redraw, so clicking another hero changes the tips.

**Arrows**
- Found by the author: nothing in the game explained the arrows. Fixed in the Help box, Tutorial step 3 and the "How to play" text.
- Meaning: a colored arrow is one monster moving from where it stands to where it will walk (the arrowhead is its destination). The color only tells monsters apart. A thick red line from the destination to the target means it will attack that target. No arrow means it stays.
- Bug fixed: the first monster's arrow was red, the same color as the attack line. Monster colors now start at hue 0.1 and skip red; the attack line is thicker (5 px) and pure red.
- Known: the X on the attack line is hidden under the target square, so the text says "thick red line", not "line with an X". Arrow readability on Level 3 is still to be checked.

---

## 20. Danger badges instead of always-on arrows (build step 8, part 4)

**Why:** the author asked whether arrows are the best way to show monster plans. On Level 3 (10 monsters) the arrows piled up, and arrowheads were hidden under units. A short web search (articles and forum posts, no player tests) found: Into the Breach marks the tile each enemy will hit, Slay the Spire puts an icon with the damage above each enemy, and one design write-up warns that too many telegraphs at once become noise. None of these games has 10 monsters that both walk and attack, so this is direction, not proof.

**What was built**
- Server (`server/app.py`): each hero in the state has `incoming` (total planned damage) and `attackers` (monster ids). Dead monsters are skipped. A plan counts only if the monster can still hit that hero from its planned tile (`_can_hit_from`). Damage uses `damage_against`, so cover is counted. The badge does not predict the fallback retarget of a broken plan (spec section 6). Test: `tests/test_server_incoming.py`. Tests: 309 passed.
- Browser (`web/src/main.js`): a red badge with the incoming damage on each threatened hero. A hero whose incoming damage is at or above its HP gets a bigger, bright-red badge with a white border and "!". Monsters that will attack get a red outline. Each monster that will move has a thin outline in its own color, and its destination is a faint square with an outline in the same color. A monster's full arrow shows only while it is hovered. An Arrows button shows all arrows at once (off by default).
- The Help box, Tutorial step 3 and "How to play" were rewritten for the new view.
- The log shows the round number on every line (`R3 [HERO] ...`).

**Author feedback:** less clutter, but harder to see all monsters at once, and planning takes longer. Fixes: matching color outlines and the Arrows button. Decision: keep it. If a full-game playtest prefers plain arrows, go back to the commit before `1ec509f` for `web/src/main.js` and `server/app.py`.

**Known**
- The hover card shows "Plan: advance" with no destination tile.
- Some blue and purple outlines look alike. Pairing still works because each square sits beside its monster.
- A Brute next to the Tank had no red outline in round 4. Probable cause is the overkill block (earlier plans already kill the Tank), not verified.
- A human can still reach the round 30 timeout on Level 3 (Tank alone, a Brute holding a doorway). To be checked in the Level 3 playtest step.

---

## 21. Result screen (build step 8, part 5)

- When a game ends, a panel covers the board with a dark layer: Victory (green) or Defeat (red), the reason (all monsters dead, all heroes dead, or the 30-round limit), the round it ended in, heroes alive with HP, and monsters left.
- Buttons: Play again, Next level (only after a win on Levels 0 to 2), View board (hides the panel to look at the final position), Menu. The panel is placed over the canvas using its position on the page. It resets when a new game starts.
- The server was not changed. The button row under the board now wraps (it ran into the side panel after the Arrows button was added). The tutorial win banner says "Press Next level".
- Known: "Ended in round N" is capped at 30 because it was not checked whether the round counter advances when the game ends. Not tested on a window of a different size. Settings screen is still not built (first on the cut list).

---

## 22. Level 3 human playtest (author, 2026-11-22) and balance decision

**What the author found (2 games on Level 3, designed start order, scripted brain)**
- Game 1 (lost): felt very difficult. Only the Archer was useful: it could move to a safe tile and shoot from range. The Tank and Healer took damage every round, because there are many more monsters than heroes.
- Game 2 (won in round 21): the Archer went to one doorway and sniped with Piercing Shot while the Tank and Healer stayed in a corner out of sight. The monsters split into two groups. The group at the other doorway held it and did not advance (scripted Brutes hold chokepoints), which gave the Archer time to clear one side, move down, get healed, and clear the other. The Tank got one assist. The Healer healed the Archer and stayed safe.
- The author's reading: the win depended on half the monsters holding a doorway. A brain that advances would probably have won. So Level 3 is hard but beatable with a good plan, and the plan relies on the stall.
- The author's balance idea: more Tank HP (the Tank is melee and must stand in front), and maybe Healer HP 12 to 14 or 15. Not tested.

**Notes for later (not verified)**
- The Tank can one-hit Goblins (4 damage vs 4 HP). Its problem is that it is melee and takes the hits.
- Hero stats are global, so changing Tank or Healer HP also changes the Tutorial and Levels 1 and 2. Level 2 is already about 80% hero wins against scripted. The spec rule is to tune through level data (monster counts, HP, damage), which would only touch Level 3.
- Win rates depend on the brain: smarter monster brains do not wait at doorways, so Level 3 would be harder for them.
- Two games by the person who built the game are a small sample.

**Decision (author): balancing is postponed to the end, after the rest of the project.** Even if the balance is not perfect, the project can be finished. At that time: test options with headless runs on dev seeds (340 and up, never 0 to 49), for example Tank HP 26 and Healer HP 15 on all levels, or two fewer monsters on Level 3. Any change to Level 3 data means re-running the evaluation numbers and probably retraining the Laya models on the new Level 3.

---

## 23. Laya as a live brain through a server (build step 8, part 6)

**What was built**
- `brains/remote_agent.py` (`RemoteAgent`): same `predict(state, questions)` as a local Laya agent, but it posts to a Laya server (`POST /v1/systemone`) and always sends `"model": "squad"`, so the server cannot route to another checkpoint. `LayaBrain` is unchanged.
- `server/app.py`: `/new` accepts `brain: "laya"`. Settings from environment variables: `LAYA_URL` (default `http://127.0.0.1:8100`), `LAYA_MODEL` (default `squad`), `LAYA_TIMEOUT` (default 3.0 s, the spec rule). Before the game starts it asks `/health`; an unreachable server or a missing model gives a clear 400, not silent scripted play. The menu has a third entry, "Laya (needs a GPU server)". Scripted stays the default.
- Every live Laya decision is logged to `logs/live_decisions.jsonl` (git-ignored; folder set by `LIVE_LOG_DIR`) with game number, round, monster, options, choice, fallback and latency, using `LoggingBrain`. The game state has `brain_stats` and the page shows "Laya: N decisions, F fell back to scripted, avg s, worst s" (red if any fallback). `/new` calls are serialized with a lock. Tests: 316 passed.

**How the Laya server was run on the laptop (CPU)**
- `laya-serve` is configured only by environment variables. It needs `uvicorn` and `fastapi` installed in the Laya venv. Run D is registered with `LAYA_EXTRA_MODELS='{"squad": "D:/squad-models/run_d_e4"}'`, plus `LAYA_MODELS=squad`, `LAYA_DEFAULT_MODEL=squad`, `LAYA_DEVICE=cpu`, `LAYA_HOST=127.0.0.1`, `LAYA_PORT=8100`. Setting `LAYA_MODELS` matters: without it the server may preload every built-in checkpoint, which does not fit in the laptop's 3.7 GB RAM (it already used 3.2 GB with only Run D loaded).
- `/health` reported only `squad` loaded, device cpu, 0 CPU fallbacks.

**Results (one author, Level 1, scripted heroes not used: a human played)**
- Smoke test (Level 2, round 1 plans): 6 model calls, 0 fallbacks, 4.37 s average per model call.
- Live games on Level 1: 3 games won by the human heroes (rounds 12, 6, 6). In the logged runs: 0 fallbacks. Average 6.3 to 7.2 s per decision (including one-option decisions that skip the model), worst 10.83 s. A whole game took about 2 minutes. Slower than the smoke test; cause not verified (low RAM or a busy CPU).
- The brain really chooses: attack options when a hero is in reach, advance otherwise. One game says nothing about strength.

**Limits and bugs found**
- The laptop CPU is far too slow for the 3 s rule. The live test used `LAYA_TIMEOUT=60`. A GPU server (about 30 ms per decision) is the plan; the tunnel to Kaggle or Colab is not tried yet.
- The first Laya game was not logged. Its stats and the "monsters move late" impression cannot be checked. The likely cause was slowness (30 to 40 s per round), not a bug, but not proven.
- A test wrote fake rows into the real log. Fixed: the test uses a temporary folder.
- A rebuild was needed before the page showed the stats line: the `web/dist` built at 08:00 did not contain the change (cause not found).
- Two `/new` calls were seen once in the first logged game; a later game with one fresh load made exactly one. Probably an extra tab or refresh, not proven.
- `LayaBrain` keeps a one-worker pool and does not cancel a timed-out call, so a slow server can make later calls queue behind it. Not fixed.
---

## 24. Laya pool fix, GPU server research, demo options (2026-11-23)

**LayaBrain pool fix (commit 2938058)**
- `LayaBrain` now has a pool of 2 workers. Before, a timed-out call kept the only worker busy, so the retry waited behind it. Found by a failing test (`tests/test_laya_brain_timeout.py`), then fixed. Tests: 317 passed.

**Running Laya live: research (web search, Nov 2026; no official rule found either way for Kaggle)**
- Colab free: its FAQ restricts web-service offerings unrelated to interactive compute, remote proxies, and (free tier) bypassing the notebook UI. Runtimes can end without warning. Wrong place for a public tunnel.
- Kaggle: public templates exist for FastAPI GPU servers with Cloudflare tunnels, but a user comment says tunnels got banned. Sessions count toward the weekly hours even when idle. A free trycloudflare link is temporary and changes each time. Anyone with the link can call the server; Laya supports `LAYA_API_KEY`, but `RemoteAgent` does not send a key yet.
- Laya on the laptop CPU takes about 4 to 7 s per decision (Run D), far over the 3 s rule.

**Demo options (safest first)**
1. Play live with the scripted brain (same game, instant) and show Laya and Kev through tables, charts and a demo video recorded on a GPU.
2. Run both servers on a GPU computer at the demo and play in that machine's browser.
3. A free Hugging Face Space on CPU (unverified: memory and speed).
4. A Kaggle tunnel (policy unclear; do not rely on it in front of an audience).
5. Make Laya faster on the laptop (quantization etc.; changes the model; least certain).
- Decision (Ayan, 2026-11-24): the university computers are not part of the GPU plan. All GPU work runs on free Kaggle and Colab.

---

## 25. Kev on free GPUs (Kaggle and Colab T4) (2026-11-24 to 2026-11-26)

**Setup facts (measured on a Kaggle T4, 15 GB; Python 3.13 works on Kaggle and Colab)**
- Kev installs with `uv sync --extra serve` from the GitHub repo. Servers: `python -m kev.serve --run <model or folder> --port N`. The API is the same System One shape, so `RemoteAgent` and `LayaBrain` work unchanged (model name `kev-latest`).
- `eval/compare.py` got `--remote URL`, `--remote-model` and a `kev_zero` brain (commit ad87bd6; test `tests/test_compare_remote.py`). The table label `kev_zero` is used for every Kev model played through a server; the run name must be said next to the numbers. `eval/kev_convert.py` turns Laya rows (`expected`) into Kev rows (`label`) (commit 81e958f; `tests/test_kev_convert.py`).
- Kev-4B serving: 14.3 GB of 15.4 GB used, about 0.9 to 1.2 s per decision. Kev-0.8B serving: 3.9 GB, about 160 to 210 ms per decision. Laya on a T4 is about 30 ms.
- `flash-linear-attention` 0.5.2 (the version Kev pins) made no difference to serving speed and made training slower (4B, 128 longest rows: 8.66 s per row with it, 5.2 s without). Training runs without it.
- First calls after a server start can time out (4 fallbacks in one game, all in round 1). Fix: send 6 warm-up requests before the games. After that, 0 fallbacks in every full run.
- Two Kev servers (one per T4) with different levels played in parallel and cut the evaluation time (4B zero-shot: 2.4 hours instead of about 5).

**Kev-4B training on a T4**
- With the README command (`--dtype bf16` only) it ran out of memory while loading, because the frozen backbone was kept in fp32. Adding `--weights_dtype bf16` fixed it: 9.1 to 9.7 GB peak, 5.2 s per row on the 128 longest rows, so one epoch would take about 8 to 11 hours (not measured on a full run). Its effect on quality is unknown. The 4B was not fine-tuned.
- Decision (Ayan, 2026-11-24): keep Kev-4B zero-shot as a baseline in the report and fine-tune Kev-0.8B instead.

**Kev-0.8B training**
- README recipe unchanged: `--init_from jaredpalmer/kev-0.8b`, lr 2e-5, batch 1, accum 8, bf16, checkpointing on, 11.3M trainable parameters, 3.4 GB peak. About 0.82 s per row, 1.94 to 1.98 hours per epoch.
- Data: the Run D file (8,505 rows, lookahead2 teacher, new text line) converted with `kev_convert`. Each epoch was a saved chunk (seed = chunk number), each uploaded to a private Hugging Face repo right after training. The learning-rate schedule restarts in every chunk.
- Lessons: a session restart lost 2 hours of evaluation that had not been uploaded, so every level is now uploaded when it finishes. A leftover Kev server kept 14.9 GB on a GPU and training failed with "Device probe failed"; servers are now killed with `pkill -f kev.serve`.

**Held-out results (seeds 0 to 49, 150 games per level, hero win %, lower = stronger monsters, 95% Wilson interval)**

| Brain | L1 | L2 | L3 | ms per decision |
|---|---|---|---|---|
| Kev-4B zero-shot | 100.0 [97.5, 100.0] | 96.7 [92.4, 98.6] | 34.0 [26.9, 41.9] | 910 to 1,120 |
| Kev-0.8B zero-shot | 100.0 [97.5, 100.0] | 88.7 [82.6, 92.8] | 58.7 [50.7, 66.2] | 160 to 190 |
| Kev-0.8B, 2 epochs | 100.0 [97.5, 100.0] | 83.3 [76.6, 88.4] | 10.0 [6.2, 15.8] | 160 to 210 |
| Kev-0.8B, 4 epochs | 100.0 [97.5, 100.0] | 76.7 [69.3, 82.7] | 7.3 [4.1, 12.7] | 160 to 210 |
| scripted (same games) | 100.0 | 80.7 [73.6, 86.2] | 24.7 [18.5, 32.1] | none |
| Laya Run D (for reference) | | 59.3 [51.3, 66.9] | 13.3 [8.8, 19.7] | about 30 |

- Zero fallbacks in all Kev runs. Hugging Face repos (private): `AyanMoeen/squad-kev-zero` (4B zero-shot), `squad-kev08-zero` (0.8B zero-shot), `squad-kev08-run-k1` (chunks 1 to 4; `eval` = 2 epochs, `eval4` = 4 epochs), `squad-kev08-run-e` (the Run E experiment below).
- Reading: training took Kev-0.8B on Level 3 from 58.7 to 10.0 (clear). It is clearly better than scripted there and not shown different from Run D. 2 vs 4 epochs overlap on both levels, so 4 epochs is not shown better than 2. On Level 2 trained Kev sits at scripted level and is clearly worse than Run D; this gap is open work (project rule). Untested ideas: more or different data, the small adapter (11.3M trainable parameters against Laya's 421M), full-weight training (`--full_ft`; fit on a T4 not checked). One run per setting, one seed set. Kev is too slow for the live game unless shown otherwise; not tested live.

**In progress (2026-11-26):** Kev-0.8B, 1 epoch over the Run E data (17,007 rows, lookahead2, new text), saved in 4 parts (`part1` to `part4`) across Colab and Kaggle sessions, then evaluated. It sees the same number of rows as the 2-epoch Run D run. Learning-rate schedule restarts 4 times. Result not known yet.
---

## 26. Kev-0.8B Run E: double the data (2026-11-27)

**What was run:** Kev-0.8B, 1 epoch over the Run E data (17,007 rows, lookahead2 teacher, new text line), converted with `kev_convert`. The epoch was split into 4 saved parts (fixed shuffle, 4,251 / 4,251 / 4,251 / 4,254 rows), each part starting from the previous one, each uploaded to the private Hugging Face repo `AyanMoeen/squad-kev08-run-e` right after training. Same recipe as the earlier Kev-0.8B runs (lr 2e-5, batch 1, accum 8, bf16, checkpointing, `--init_from jaredpalmer/kev-0.8b`). The learning-rate schedule restarts in every part (4 restarts, against 2 in the 2-epoch run). Parts 2 and 3 trained on a Colab T4 in 1.04 and 1.03 hours (about 0.87 s per row). The logs of part 1 and part 4 were not seen (part 4 was trained in another session), so their time and loss are not recorded. Evaluation: Kaggle, two T4s (one Kev server per GPU), 0.14 / 0.26 / 0.42 hours for Levels 1 / 2 / 3. Results are in the repo under `eval_1ep/`.

**Held-out result (seeds 0 to 49, 150 games per level, hero win %, 95% Wilson interval; the table label is `kev_zero`, this is the trained model)**

| Kev-0.8B | L1 | L2 | L3 | ms per decision |
|---|---|---|---|---|
| 1 epoch, 17,007 rows (Run E) | 100.0 [97.5, 100.0] | 76.7 [69.3, 82.7] | 9.3 [5.6, 15.1] | 160 to 200 |
| 2 epochs, 8,505 rows | 100.0 | 83.3 [76.6, 88.4] | 10.0 [6.2, 15.8] | 160 to 210 |
| 4 epochs, 8,505 rows | 100.0 | 76.7 [69.3, 82.7] | 7.3 [4.1, 12.7] | 160 to 210 |
| scripted (same games) | 100.0 | 80.7 [73.6, 86.2] | 24.7 [18.5, 32.1] | none |
| Laya Run D (reference) | | 59.3 [51.3, 66.9] | 13.3 [8.8, 19.7] | about 30 |

- Zero fallbacks. The three trained Kev runs overlap on both levels, so none is shown better than another. Doubling the data did not help Kev, as it did not help Laya (Run D vs Run E).
- Level 3: clearly better than scripted (intervals do not overlap), not shown different from Run D.
- Level 2: at scripted's level and clearly worse than Run D (intervals do not overlap). The gap stayed the same across 2 epochs, 4 epochs and double the data. Cause not found; this is open work under the project rule. Hypotheses, not tested: the learning rate is too small for this task (2e-5 is the README's value for keeping the released model's skills), the small adapter (11.3M trainable parameters against Laya's 421M all trained).

**Notes from `kev/train.py` (GitHub main, read 2026-11-27, not run)**
- `--full_ft 1` trains the whole backbone (bf16 weights, fp32 masters in `MasterAdamW`, gradient clip 1.0); needs `--weights_dtype bf16`; on one GPU the masters and moments live in host memory; several GPUs only through torchrun + FSDP2. Its checkpoint has `lora=0`, `weights="full"`, so a warm start from the released adapter checkpoint is probably refused (not tested). Fit on a T4 and speed: not tested. The README's 27B full fine-tune used lr 2e-6.
- `--lr` default is 2e-4 (README: 1e-4 for the first stage of Kev-0.8B, 2e-5 as a small rate for `--init_from` fine-tunes).

**Next (planned, not run):** (A) the 2-epoch run on the Run D data with only the learning rate changed to 1e-4, new repo `squad-kev08-run-k2`, compared with the 2-epoch run above; (B) a short full-weight feasibility test on a T4 (memory, speed, whether `--init_from` is accepted).
---

## 27. Level 4: a new map with the same monsters (2026-11-27)

**Design:** `data/levels/level4.txt`, 8 monsters (3 goblins, 2 brutes, 2 archers, 1 healer, the Level 2 mix), the same tiles and stats as Levels 1 to 3, no new rule or monster type. Heroes start at the bottom, monsters at the top, a horizontal wall with two doorways at (5,3) and (5,8), cover tiles and one lava patch. It tests a new map only: nothing else is new, so a bad result could not be blamed on a new monster or longer text. The map was chosen to be in the middle of the difficulty range, not as hard as Level 3. Models were trained on Levels 1 to 3 only. Tests: `tests/test_level4.py` (326 passed in total).

**Checks before the model run (dev seeds 340 to 349, 30 games per brain):** hero win rate scripted 53.3 [36.1, 69.8], always_attack 53.3, random 100.0. Longest view 289 rough tokens (scripted, heroes standing still, 8 rounds).

**Pass line (fixed before the run):** Run D on seeds 0 to 49 (150 games) must (1) be clearly better than scripted (intervals do not overlap) and (2) be at most 10 points behind lookahead2.

**Result (seeds 0 to 49, 150 games, hero win %, 95% Wilson interval; the table label `laya_b` is Run D):**

| Brain | L4 |
|---|---|
| Laya Run D | 32.0 [25.1, 39.8] |
| lookahead2 | 20.0 [14.4, 27.1] |
| scripted | 54.7 [46.7, 62.4] |
| always_attack | 55.3 [47.3, 63.1] |
| random | 98.7 [95.3, 99.6] |

- Zero fallbacks for every brain. Laya on a Kaggle T4: about 31 ms per decision, 6,562 model calls, longest real input 354 tokens, none over 400. Logs: private Hugging Face repo `AyanMoeen/squad-laya-level4`.
- Line (1): met (22.7 points better than scripted, intervals do not overlap). Line (2): missed by 2 points (12.0 behind the teacher); the intervals overlap, so the difference is not statistically shown.
- Share of the scripted-to-teacher gap that Run D closes: about 91% on Level 2, 53% on Level 3, 65% on Level 4 (own calculation).
- Reading: the model generalizes to a new map with the same monsters and still beats scripted clearly; the gap to the teacher is larger on the hard levels (3 and 4), the same open issue as the Level 3 gap. One run, one seed set, bots only, no humans. A new monster type or a longer text was not tested.
- Next: diagnose where Run D and the teacher differ on Levels 3 and 4 (a shadow run: Run D plays, the teacher chooses on the same states, both choices are logged).
---

## 28. Shadow run: where Laya Run D differs from the lookahead2 teacher (2026-11-27)

**What was built:** `brains/shadow_brain.py` (`ShadowBrain`): the student (Laya Run D) plays; at every decision with 2 or more options the teacher (`Lookahead2Brain`, its own `_try` method, nothing copied) also scores every option on the same state, and the decision is logged with the student's pick, the teacher's pick, all teacher scores and the regret (the teacher's best score minus its score for the student's pick; a game win or loss counts 1000). The game follows the student. `eval/shadow.py` plays the games (dev seeds only, 340 and up; it can resume), `eval/shadow_report.py` summarizes. Tests: a check that the teacher choice equals a real `Lookahead2Brain` choice on real states, regret never negative and zero for the teacher against itself, and the report numbers. 330 tests pass.

**Run:** Run D on a Kaggle T4, Levels 3 and 4, dev seeds 350 to 389, 3 hero bots (120 games per level), 625 s and 479 s. Logs in the private Hugging Face repo `AyanMoeen/squad-laya-shadow`.

**Result (10,312 decisions with 2 or more options; the scores are the teacher's own estimates from simulations with scripted monsters and 3 hero bots, not the truth)**
- Agreement with the teacher 79.8%, mean regret 8.565, decisive mistakes (regret of 300 or more, my threshold) 148. Level 3: 5,242 decisions, 79.2% agreement, mean regret 10.753, 105 decisive. Level 4: 5,070 decisions, 80.4%, 6.303, 43 decisive.
- By monster: goblin 85.8% agreement, brute 80.1%, archer 77.8%, healer 71.0% (mean regret 13.551, the highest).
- By round: rounds 1 to 5 agreement 81.6%, mean regret 2.325 (7,822 decisions); rounds 6 to 10 agreement 74.0%, mean regret 27.683 (2,399 decisions, 23% of all) and 116 of the 148 decisive mistakes (78%); round 11 and later 91 decisions, 6 decisive. Higher stakes in the mid-game inflate regret by themselves; the drop in agreement is separate from that.
- Disagreements, Laya option to teacher option, by total regret: attack to advance 265 times (21,669), attack to flank 205 (18,767), attack to protect 207 (13,019), advance to heal 77 (7,515), attack to a different attack 675 (6,484), advance to hold 63 (5,190), attack to retreat 37 (4,110). Laya picking attack where the teacher picks something else is at least 68% of all regret (own calculation from the listed pairs); a wrong target inside attack is cheap (9.6 per decision).

**Check of the Run D training data (`logs/laya_c_train.jsonl`, 8,505 rows)**
- Rows by round: 1 to 5 81.3% (6,911), 6 to 10 17.3% (1,472), 11 and later 1.4% (122). In Laya's own shadow games: 75.9%, 23.3%, 0.9% (not like for like: training includes the short Level 1 games; the shadow run had Levels 3 and 4 only).
- Teacher labels: attack 58.5%, advance 28.8%, protect 4.7%, heal 3.6%, hold 2.3%, flank 1.7%, retreat 0.4%. Rounds 6 to 10: attack 65.6%, advance 18.3%, heal 7.5%, protect 3.7%, hold 2.0%, retreat 1.6%, flank 1.3% (about 19 flank rows). Run E (double the teacher's own games) did not help Level 3, so more data of the same kind is not the fix.

**Reading and hypothesis (not proven):** Laya's mistakes sit in the mid-game and lean toward the most common label (attack) where the teacher wants a positional move (advance, flank, protect, hold, heal). The training data has few examples of those choices, and it comes from the teacher's own positions, not from the positions Laya reaches. Untested idea: add rows from Laya's own positions labelled by the teacher (DAgger), Levels 1 to 3 only so that Level 4 stays an unseen-map test. One model, one set of dev seeds, bots only.

**Planned, not run (Run F):** Laya Run D plays Levels 1 to 3 on fresh training seeds (2000 and up), the teacher labels every decision, those rows are added to the 8,505 Run D rows (about 17,000 in total, the same size as Run E), trained from the original checkpoint with the same recipe. Compared with Run E (same size, different distribution) and Run D. The pass line is fixed before the run.

## 29. Option-order check, DAgger data for Run F (2026-11-27)

**Option-order check (Run D, Levels 2 and 3, seeds 0 to 9):** `eval/option_order.py` (`OrderProbe` asks the model twice on the same state, normal and reversed options; `ReversedBrain` plays a whole game with reversed options; compare brain `laya_rev`). Probe: 2,209 decisions with 2+ options, same choice in both orders 97.1% (L2 97.8%, L3 96.6%). Win rates, normal vs reversed (30 games per level and order): L2 63.3 [45.5, 78.1] vs 80.0 [62.7, 90.5]; L3 10.0 [3.5, 25.6] vs 13.3 [5.3, 29.7]. Intervals overlap: no difference shown (small sample; the L2 point estimate is 16.7 points worse reversed). Only one alternative order was tested; training used shuffled option order. Results: private HF repo `AyanMoeen/squad-laya-option-order`. Tests: 338 passed.

**DAgger data (Run F):** `eval/make_dagger_data.py`: Run D plays (the game follows Run D), the lookahead2 teacher labels every decision with 2+ options on the same state, seeds 2000 and up, Levels 1 to 3 only (Level 4 stays unseen), 3 hero bots, shuffled starts; resumes from a `.games` file. Result: 8,540 rows from 286 games (rows by level 1,534 / 2,879 / 4,127), 0 fallbacks, Laya agreed with the teacher on 81.6%, all rows have the new text line, at least 2 options, and a label that is an option. Saved in private HF repo `AyanMoeen/squad-laya-run-f` (`data/laya_f_new.jsonl`, `.games`).

**Run F plan (not run):** the 8,505 Run D rows plus these 8,540 rows (17,045 in total, the size of Run E), same recipe as Runs D and E, 4 chunks of 1 epoch from the original `typed-decisions` checkpoint. Pass line, fixed before the run (held-out seeds 0 to 49, 150 games per level): (1) Level 3 hero win rate 7.0% or lower (5 points better than Run E's 12.0); (2) Level 2 64.3% or lower (no more than 5 points worse than Run E's 59.3); (3) Level 4 37.0% or lower (no more than 5 points worse than Run D's 32.0). Compared with Run E (same size, different data distribution) and Run D. Overlapping intervals are reported as not proven. Decision (2026-11-27): Run F training happens at the very end, only if all required work is done and time is left.

## 30. Submission decisions (2026-11-27)

- **Playtest dropped** (decision 2026-11-27): no way to give 5 people the game links in time. The report says it was not done; the only human evidence is the author's 2 games on Level 3.
- **`web/dist` is committed** (`git add -f`), so a fresh clone runs the game without Node. Rebuild and commit it again after any change in `web/`.
- **Clean-clone test passed** (clone, venv, `pip install -r requirements.txt`, `pytest -q`, `python run.py`, game loads and plays).
- **Demo:** a teammate with a 16 GB laptop clones the repository and screen-records the game (scripted brain, tutorial, Level 2). Laya results are shown through the report charts. Not tested: Laya playing live in the video.
- Report is submitted as PDF (`docs/report.pdf`, built from `docs/report.md` with a local script outside the repository). Deadline 2026-11-30.

## 31. Results: Kev-0.8B learning rate 1e-4, Run F (2026-11-28)

**Kev-0.8B, learning rate 1e-4:** 2 epochs (2 chunks of 1 epoch) over the 8,505 Run D rows, same recipe as before except the learning rate. Held-out seeds 0 to 49, 150 games per level: Level 1 100.0 [97.5, 100.0]; Level 2 77.3 [70.0, 83.3]; Level 3 12.7 [8.3, 18.9]; 0 fallbacks; 170 to 218 ms per decision. The earlier 2-epoch run: Level 2 83.3 [76.6, 88.4], Level 3 10.0 [6.2, 15.8]. Intervals overlap: no difference shown. The idea "the learning rate was too small" was tested and not supported. Results are in a private Hugging Face repo.

**Run F (DAgger), result against the pass line fixed in section 29:** 4 chunks of 1 epoch over 17,045 rows (8,505 Run D rows plus 8,540 DAgger rows, shuffled with seed 0), about 0.55 h per chunk on a Colab GPU, mean loss per chunk 0.584, 0.521, 0.472, 0.436. Held-out seeds 0 to 49, 150 games per level:

| Level | Run F | Pass line | Result | Run D |
|---|---|---|---|---|
| 2 | 70.0 [62.2, 76.8] | 64.3 or lower | MISSED | 59.3 [51.3, 66.9] |
| 3 | 10.0 [6.2, 15.8] | 7.0 or lower | MISSED | 13.3 [8.8, 19.7] |
| 4 | 49.3 [41.4, 57.3] | 37.0 or lower | MISSED | 32.0 [25.1, 39.8] |

Against Run D: Level 2 overlaps (no difference shown; the estimate is 10.7 points worse); Level 3 overlaps (3.3 points better, not shown); Level 4 does not overlap: clearly worse, by 17.3 points, and close to scripted (54.7). Conclusion: the DAgger data in this form did not help; Run D stays the best model. Possible reasons, not tested: the new data has Levels 1 to 3 only, two data distributions are mixed, one run and one seed set. Decision: no second DAgger round and no more Laya training. Files: private repo `AyanMoeen/squad-laya-run-f-model` (`chunk1` to `chunk4`, `eval/`).

## 32. Option-order check at full size (2026-11-28)

Run D, normal vs reversed option order (`laya_b` vs `laya_rev`), held-out seeds 0 to 49, 150 games per level, Levels 2 and 3, same games for both orders. Level 2: normal 59.3 [51.3, 66.9], reversed 70.7 [62.9, 77.4]. Level 3: normal 13.3 [8.8, 19.7], reversed 14.0 [9.3, 20.5]. 0 fallbacks, about 26 ms (Level 2) and 31 ms (Level 3) per decision on the GPU. The normal-order rows equal the earlier Run D results (59.3 and 13.3), so the runs are reproducible. Level 3: no difference. Level 2: about 11 points worse when reversed; the intervals overlap, so by the project rule no difference is shown, but the direction matches the earlier 30-game test (63.3 vs 80.0, probably part of these games, so not independent). A Level 2 order effect is plausible and not ruled out. Only one alternative order was tested; training used shuffled option order. Files: private repo `AyanMoeen/squad-laya-option-order`, folder `full150/`.

## 33. Run D again with a different training seed (2026-11-28)

**Question:** is Run D reproducible? Same data (8,505 Run D rows), same recipe (4 chunks of 1 epoch from the original `typed-decisions` checkpoint), only the chunk seeds changed (101 to 104 instead of 1 to 4). Reading rule fixed before the run: if Levels 2, 3 and 4 fall inside the original Run D intervals, "reproduced"; otherwise "training varies from run to run". Training: about 0.3 h per chunk on a Colab GPU, mean loss 0.581, 0.533, 0.497, 0.466.

**Result** (held-out seeds 0 to 49, 150 games per level): Level 2 64.0 [56.1, 71.2], inside the original 51.3 to 66.9: reproduced. Level 3 4.0 [1.8, 8.5], outside the original 8.8 to 19.7: NOT reproduced. Level 4 34.7 [27.5, 42.6], inside the original 25.1 to 39.8: reproduced.

**Conclusions:** (1) The Level 2 effect of the extra text line is reproduced in two trainings. (2) Level 3 varies clearly between training seeds (13.3 vs 4.0), so Level 3 differences of a few points between single runs (Laya-B 12.7, C 8.7, D 13.3, E 12.0, F 10.0) are inside training noise. A plain reseed of Run D would have met the Run F Level 3 pass line (7.0), so that line did not separate the DAgger idea from noise. (3) Run F on Level 4 (49.3 [41.4, 57.3]) is 15 to 17 points above both Run D runs: clearly worse than the first, intervals touch the second (41.4 vs 42.6). (4) The first Run D stays the reference in the tables; the second run is reported next to it, not instead of it. Limits: two runs only; no claim about which run is typical. Files: private repo `AyanMoeen/squad-laya-run-d-seed2` (`chunk1` to `chunk4`, `eval/`).
## 34. Front end: art, pop-up, buttons, log, title screen (2026-11-28)

**Art (replaces the "plain colored squares" line in sections 11 and 12; the old text stays as the record).** Unit sprites come from Kenney "Tiny Dungeon" (CC0, license text in `web/public/sprites/License.txt`, credit on the title screen and in the README). Frames in `tilemap_packed.png` (16x16, 12 per row): Tank 97, Archer 112, Healer 99, Goblin 110, Brute 109, monster Archer 111, monster Healer 108. Floor, walls, cover and lava are drawn by code. Each unit sits on a team plate: blue circle = hero, coral rounded square = monster. Game rules, `engine/`, `brains/` and the API were not changed. Levels 0 to 4 are unchanged.

**Principle: a sprite alone is never the only description.** Every unit has text: the hover card (name, one role line, stats, plan), names in the battle log, a Skills tab with sprite, name and description, and the legend on the title screen with names under every sprite.

**How to play pop-up** (`web/src/howto.js`, shared by the menu and the game): a gold button opens a centered pop-up with four tabs (Your turn, Danger, Skills, Terrain). It closes with the X, Esc or a click outside. The Terrain swatches use the same shapes and colors as the board tiles. The old tips box and help text were removed from the side panel, which now holds the unit card and the log.

**Buttons:** all CSS, raised look with a hard bottom shadow, hover lift and glow, press moves down 2 px. End turn is blue, Wait, Undo move and Skill are secondary, Menu, Restart and Arrows are quiet, How to play is gold. The Kenney UI pack was not used because its style would not match the sprites.

**Battle log:** rows are built from the server events (not from text lines): round dividers, a "Monsters strike" ribbon, attacker and target sprites with names, red damage, green heals, a gold "defeated" tag. Only the last 3 rounds are shown; older ones are folded into a count. Events of type `move` are not shown (as before); any other unknown event type is shown as a plain grey line.

**Title screen:** full-screen scene with heroes on the left, monsters on the right (idle bob, drifting embers, light flicker, vignette). Buttons Play, Tutorial and How to play. Play slides to the brain selector and Level 1 to 3. The links are unchanged. Animations respect `prefers-reduced-motion`.

**Not checked:** how the pages look on small windows or phones; whether event types other than the five handled ones occur; the sprite facing on the title screen was judged by eye on one screenshot. No human playtest of the new look beyond the author.
## 35. Kev-0.8B on Level 4 (2026-11-28)

**Question:** how does the trained Kev-0.8B do on the unseen Level 4 map? Laya Run D had been tested there (section 27), Kev had not. No training: the model is `chunk2` of the 2-epoch run (learning rate 2e-5, Run D data, section 25), restored from the private Hugging Face repo `AyanMoeen/squad-kev08-run-k1`. One Kev server on a Kaggle T4, 6 warm-up requests, a 1-seed smoke test, then the full run with `eval.compare` (seeds 0 to 49, 3 hero bots, shuffled starts, same games for every brain). The reading rule was fixed before the run: "clearly better or worse" only when the 95% intervals do not overlap.

**Result (Level 4, 150 games, hero win %, 95% Wilson interval):** Kev-0.8B 2 epochs 43.3 [35.7, 51.3], 0 fallbacks, about 176 ms per decision (1,362 s for 150 games). Scripted on the same games 54.7 [46.7, 62.4], the same as in section 27. Reference from section 27, 33 and 31: Laya Run D 32.0 [25.1, 39.8], Run D second seed 34.7 [27.5, 42.6], Run F 49.3 [41.4, 57.3].

**Reading:** the Kev interval overlaps scripted, both Run D runs and Run F, so Kev is not shown better than scripted and not shown different from Run D on Level 4. The point estimate lies between scripted and Run D. Limits: one run, one seed set, bots only, Kev not trained on Level 4 (training used Levels 1 to 3), only the 2-epoch model was tested. Kev is not playable in the game (the game server knows scripted, random and Laya). Results: private repo `AyanMoeen/squad-kev08-run-k1`, folder `eval_l4/`.
## 36. Teamwork check (2026-11-30)

**What:** the teamwork measures from section 4 (focus fire, flanking, protecting rates, and the payoff check) were counted for the first time. The code counted them from the start (`eval/runner.py`, fields `focus_fire_rounds`, `flanking_rounds`, `protecting_rounds`, `monster_rounds` in `games.jsonl`), but no results had been written up.

**How:** `colab/teamwork_check_colab.ipynb`, one cell, T4 GPU. Run D from Hugging Face (`AyanMoeen/squad-laya-run-d`), repository commit 22c4bde, held-out seeds 0 to 49, 3 hero bots, 150 games per brain and level, Levels 2, 3, 4. Rates are pooled over monster rounds, with 95% intervals from resampling whole games. "Flanking" here means one hero attacked by melee monsters from 2 or more sides (the outcome), not the flank action.

**Check:** hero win % matched the report exactly (scripted 80.7 / 24.7 / 54.7; always attack 84.7 / 33.3 / 55.3; teacher 57.3 / 3.3 / 20.0; Run D 59.3 / 13.3 / 32.0).

Focus fire % [95% interval]:

| Brain | Level 2 | Level 3 | Level 4 |
|---|---|---|---|
| scripted | 25.9 [23.0, 28.8] | 40.2 [37.2, 43.4] | 32.3 [29.6, 35.1] |
| always attack | 28.4 [25.5, 31.0] | 35.3 [31.9, 38.8] | 38.4 [35.8, 41.2] |
| lookahead2 (teacher) | 34.5 [31.9, 37.0] | 66.8 [64.4, 69.2] | 50.8 [48.2, 53.5] |
| Laya Run D | 36.5 [34.7, 38.4] | 63.0 [61.1, 64.9] | 45.7 [43.3, 48.2] |

Flanking % [95% interval]:

| Brain | Level 2 | Level 3 | Level 4 |
|---|---|---|---|
| scripted | 0.3 [0.0, 0.6] | 5.3 [3.9, 6.9] | 2.9 [2.0, 4.0] |
| always attack | 0.8 [0.1, 1.7] | 4.4 [3.1, 5.8] | 4.5 [3.2, 5.8] |
| lookahead2 (teacher) | 0.1 [0.0, 0.2] | 23.2 [20.8, 25.7] | 10.2 [8.4, 12.1] |
| Laya Run D | 0.1 [0.0, 0.2] | 23.0 [20.9, 25.4] | 7.9 [6.3, 9.5] |

Protecting % [95% interval]:

| Brain | Level 2 | Level 3 | Level 4 |
|---|---|---|---|
| scripted | 35.5 [33.0, 38.1] | 30.4 [27.5, 33.5] | 29.9 [26.7, 33.2] |
| always attack | 35.1 [32.1, 38.1] | 28.5 [25.6, 31.5] | 38.2 [34.9, 41.5] |
| lookahead2 (teacher) | 30.4 [28.5, 32.1] | 17.5 [14.9, 20.4] | 29.3 [27.1, 31.6] |
| Laya Run D | 23.8 [21.9, 25.6] | 13.1 [10.9, 15.5] | 30.5 [28.2, 32.7] |

**Payoff check** (Spearman correlation, focus fire rate per game against hero hit points left at the end; with about 150 games, a value between -0.16 and +0.16 is not different from zero):

| Brain | Level 2 | Level 3 | Level 4 |
|---|---|---|---|
| scripted | -0.17 | -0.47 | -0.48 |
| always attack | -0.35 | -0.50 | -0.55 |
| lookahead2 (teacher) | -0.42 | -0.31 | -0.57 |
| Laya Run D | -0.41 | -0.36 | -0.55 |

**Reading (by the rule: different only when the 95% intervals do not overlap):**
- Run D and the teacher focus fire clearly more than scripted on Levels 3 and 4, and Run D also on Level 2. Run D and the teacher are not shown different in focus fire on any level (Level 4 intervals touch at 48.2).
- Attacks from two sides: Run D and the teacher are clearly above scripted on Levels 3 and 4 (Level 4 Run D 7.9 against 2.9). Run D and the teacher are not shown different.
- Protecting: Run D is clearly lower than the teacher on Level 2; not shown different on Levels 3 and 4.
- Payoff: for all 12 brain and level pairs the correlation is negative, and 11 are beyond -0.16 (scripted Level 2, -0.17, is barely beyond it). More focus fire goes with fewer hero hit points left.

**Not proven:** causation (a game the monsters are winning also has more focus fire; the reverse direction is possible). The rates are measured against hero bots, one seed set, one Run D training run. No human playtest, so "did the monsters feel like a team" was not measured. Run D was only checked on the first training run (the second training seed was not counted).

### 36.1 Teamwork rates (150 games per cell, seeds 0 to 49)
Focus fire % (L2/L3/L4): random 15.8/21.6/14.9; scripted 25.9/40.2/32.3; always attack 28.4/35.3/38.4; teacher 34.5/66.8/50.8; Run D 36.5/63.0/45.7.
Two sides %: random 0.1/1.4/0.9; scripted 0.3/5.3/2.9; always attack 0.8/4.4/4.5; teacher 0.1/23.2/10.2; Run D 0.1/23.0/7.9.
Protecting %: random 58.6/63.4/56.5; scripted 35.5/30.4/29.9; always attack 35.1/28.5/38.2; teacher 30.4/17.5/29.3; Run D 23.8/13.1/30.5.

### 36.2 With and without plans (600 games per cell, seeds 0 to 199)
Hero win %: teacher 55.3 [51.3,59.3] / 3.5 [2.3,5.3] / 22.7 [19.5,26.2]; teacher blind to plans (`brains/lookahead2_solo_brain.py`) 85.8 [82.8,88.4] / 9.7 [7.6,12.3] / 27.2 [23.8,30.9]. Clearly weaker on L2 and L3; L4 not shown.
Focus fire teacher vs blind: 37.4 vs 33.4; 67.2 vs 57.0; 50.3 vs 46.1 (all clearly lower). Two sides L3 25.1 vs 19.3 (clearly lower); L2 0.1 vs 0.2 and L4 10.4 vs 10.2 same. Protect 29.3/17.7/29.9 vs 29.7/18.1/32.0.
Scripted vs scripted_solo: 75.2/31.0/56.2 vs 79.3/31.2/54.0, not shown different.

### 36.3 Overkill block (`OVERKILL_BLOCK` in engine/options.py, default True)
ON vs OFF, hero win %: scripted L2 75.2 vs 78.5, L3 31.0 vs 35.8, L4 56.2 vs 58.5 (not shown); always attack L2 79.0 vs 81.3, L4 58.0 vs 52.8 (not shown), L3 32.8 [29.2,36.7] vs 22.0 [18.9,25.5] (clearly stronger monsters without the block).
Hero alive after the blocked plans ran (eval/overkill_check.py): scripted L2 43.9% (487/1110), L3 48.6% (788/1620), L4 31.9% (354/1108); always attack 52.0% (422/811), 52.6% (931/1770), 44.4% (533/1200).

### 36.4 Other trained models and correlations
All seven trained models (Run D seed 2, Run F, Kev 2 epochs, Kev 4 epochs, Kev lr 1e-4, Kev 17k, Run D reversed options) show team rates like the teacher (L3 focus fire 56.0 to 62.4%). Spearman across all brains (hero win % vs focus fire): L4 -0.95 (n=8), L3 -0.59 (n=11), L2 -0.26 (n=11, not shown). Among trained models only: L3 +0.61 (n=7), L2 +0.58 (n=7), L4 -0.80 (n=4): not shown. The rates do not rank trained models.
### 36.5 Laya Run D with the earlier plans hidden (sensitivity check)
Script `eval/laya_noplans.py` sets `engine.view.HIDE_PLANS = True`: the "Earlier plans" block and the "also attacking" tags are removed from the text. Run D (first run) on Colab T4, seeds 0 to 49, 150 games per level, 0 fallbacks. Laya never saw text without plans in training, so a drop shows it uses the information, but the input also changes: not a clean test. The scripted rows in the same run equal the normal run (80.7 / 24.7 / 54.7), so the switch only changes the text.
Hero win % (L2/L3/L4): hidden 89.3 [83.4,93.3] / 11.3 [7.2,17.4] / 45.3 [37.6,53.3]; normal 59.3 [51.3,66.9] / 13.3 [8.8,19.7] / 32.0 [25.1,39.8]. Clearly weaker monsters without plans on L2; L3 and L4 not shown.
Focus fire % hidden: 31.5 [29.7,33.1] / 58.5 [56.3,60.6] / 43.0 [40.8,45.3] against normal 36.5 [34.7,38.4] / 63.0 [61.1,64.9] / 45.7 [43.3,48.2]: clearly lower on L2 and L3, not shown on L4.
Two sides % hidden: 0.0 / 20.7 [18.3,23.1] / 6.1 [4.8,7.4] (normal 0.1 / 23.0 / 7.9). Protect % hidden: 27.1 / 12.4 / 27.5 (normal 23.8 / 13.1 / 30.5).
In the sanity print the sampled monster had no teammate attacking its target, so "also attacking" was absent in both settings; the "Earlier plans" block was removed as intended.
Not tested: human playtest.
