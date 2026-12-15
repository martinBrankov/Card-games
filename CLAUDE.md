# CLAUDE.md

The agent documentation of this repo is in `AGENTS.md` (imported below) and `docs/agents/`. Read `AGENTS.md`, then `docs/agents/status.md`, before doing anything; read `docs/agents/codebase-map.md`, `recipes.md` and `pitfalls.md` when your task touches their topics.

Quick reminders:

- For every task, commit all its changes directly to `main`, push, wait for the automatic build and GitHub Pages deployment for that commit, then send the updated links. Follow [Publication](AGENTS.md#publication), including for AI Team tasks.
- Follow the [reply format for all agents](AGENTS.md#reply-format) in every reply to Martin. Write briefly in Bulgarian. Use **Заявка** → **Какво направих** → **Какво остава** → **Какво трябва да направиш ти**. Write „Нищо.“ for any empty action list and always finish with the live lobby link.
- The four links (after the deploy of that sha is green, same `v=<short sha>` in all): the game `https://martinbrankov.github.io/Card-games/play.html?game=<id>&v=<sha>`, the edit view `https://martinbrankov.github.io/Card-games/design/?v=<sha>&page=games/<id>`, the documentation `https://martinbrankov.github.io/Card-games/?v=<sha>#/guide/<chapter>` and the lobby `https://martinbrankov.github.io/Card-games/lobby/?v=<sha>`. The lobby link goes in **every** reply, also without a commit (then the sha of the latest green deploy of `main`).
- Two projects: `app/` (the game) and `design/` (the design tool). `app/tools/check/setup.sh` once, `./check.sh` before every commit, screenshots with `app/tools/check/shot.py` / `design/shot.py` (and look at them).
- Open comments and changes in `design/data/design.json` are Martin's requests: carry them into `app/` (recipe „Apply design changes“).
- Update `docs/agents/status.md` with what you changed and decided.

@AGENTS.md
