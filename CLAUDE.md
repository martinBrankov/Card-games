# CLAUDE.md

The agent documentation of this repo is in `AGENTS.md` (imported below) and `docs/agents/`. Read `AGENTS.md`, then `docs/agents/status.md`, before doing anything; read `docs/agents/codebase-map.md`, `recipes.md` and `pitfalls.md` when your task touches their topics.

Quick reminders:
- Reply to Martin in Bulgarian, short; end every reply that changed something with three live links: the game `…/Card-games/play.html?game=<id>&v=<short sha>`, the edit view `…/Card-games/design/?v=<short sha>&page=games/<id>` and the documentation `…/Card-games/?v=<short sha>#/guide/<chapter>`.
- Two projects: `app/` (the game) and `design/` (the design tool). `app/tools/check/setup.sh` once, `./check.sh` before every commit, screenshots with `app/tools/check/shot.py` / `design/shot.py` (and look at them).
- Open comments and changes in `design/data/design.json` are Martin's requests: carry them into `app/` (recipe „Apply design changes“).
- Update `docs/agents/status.md` with what you changed and decided.

@AGENTS.md
