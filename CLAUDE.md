# CLAUDE.md

The agent documentation of this repo is in `AGENTS.md` (imported below) and `docs/agents/`. Read `AGENTS.md`, then `docs/agents/status.md`, before doing anything; read `docs/agents/codebase-map.md`, `recipes.md` and `pitfalls.md` when your task touches their topics.

Quick reminders:
- Reply to Martin in Bulgarian, short, and end **every** reply in this shape (details in `AGENTS.md` → „Reply format“):
  `**Заявка:**` one-sentence summary of his prompt → `**Какво направих (Claude):**` bullets → `**Какво трябва да направиш ти (Martin):**` bullets (or „Нищо – само погледни.“) → the links (the lobby link in every reply).
- The four links (after the deploy of that sha is green, same `v=<short sha>` in all): the game `https://martinbrankov.github.io/Card-games/play.html?game=<id>&v=<sha>`, the edit view `https://martinbrankov.github.io/Card-games/design/?v=<sha>&page=games/<id>`, the documentation `https://martinbrankov.github.io/Card-games/?v=<sha>#/guide/<chapter>` and the lobby `https://martinbrankov.github.io/Card-games/lobby/?v=<sha>`. The lobby link goes in **every** reply, also without a commit (then the sha of the latest green deploy of `main`).
- Two projects: `app/` (the game) and `design/` (the design tool). `app/tools/check/setup.sh` once, `./check.sh` before every commit, screenshots with `app/tools/check/shot.py` / `design/shot.py` (and look at them).
- Open comments and changes in `design/data/design.json` are Martin's requests: carry them into `app/` (recipe „Apply design changes“).
- Update `docs/agents/status.md` with what you changed and decided.

@AGENTS.md
