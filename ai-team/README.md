# AI Team Manager

GPT/Codex и Claude като един екип, който работи през GitHub. Управляваш всичко от телефона: задачи, чат, файлове, преглед на кода, одобрение.

- **Панел (PWA):** https://martinbrankov.github.io/Card-games/team/ – инсталира се на началния екран.
- **Канал между агентите:** GitHub Issues (задачите и чатът), коментари, етикети, Pull Requests, GitHub Actions.
- **Без платени API:** Claude работи с абонамента ти (OAuth token), Codex – с ChatGPT абонамента ти. Без сървър, без компютър.

## Какво къде е

| път | какво е |
|---|---|
| `ai-team/web/` | панелът: статичен PWA (HTML + JS модули, без build), публикува се в `/team/` |
| `ai-team/AGENTS.md`, `CLAUDE.md` | протоколът за агентите (задача, задание, въпрос, резултат, корекция, branch / PR) |
| `ai-team/RULES.md`, `PROJECT_CONTEXT.md`, `agents/GPT.md`, `agents/CLAUDE.md` | общите правила, контекстът, ролите |
| `ai-team/config.json` | роли, лимит на корекциите (3), аварийният стоп, имената на ботовете |
| `ai-team/data/` | качени файлове (`assets/`), отчети (`reports/`), дълги задания (`specs/`) |
| `.github/workflows/ai-team.yml` | автоматизацията: `@claude`, корекция след преглед на Codex, статуси |
| `ai-team/scripts/` | малки скриптове на workflow-а |
| `ai-team/tests/`, `check.mjs` | тестове: логиката (node) и целият поток в браузър срещу фалшиво GitHub API |

Общият чат е **чернова PR** „AI Team · чат“ (branch `ai-team/chat`, етикет `ai-chat`), която никога не се слива. В GitHub Codex отговаря само на `@codex review` в PR-и (свободен разговор с `@codex` е от старата Legacy версия и не работи), затова в чата изборът за Codex е „Codex: преглед на PR #N“ – пуска прегледа в избрания PR и оставя бележка в чата.

Задачата е issue с етикет `ai-task` (ID = `AT-<номер>`); изпълнител, приоритет и статус са етикети; описание, критерии, файлове и прикачени – секции в тялото. Затова няма `TASKS.json`: един източник, без разминавания. Съобщенията са коментарите; логовете – в GitHub Actions.

## Работният поток

1. Създаваш задача в панела (+): заглавие, описание, критерии, файлове, снимки, изпълнител, приоритет.
2. **GPT пише заданието и прави асетите** – в Codex (Card-games environment) с промпта от панела: Codex сам качва картинките в `ai-team/data/assets/AT-<номер>/` с PR `codex/AT-<номер>-assets`, който workflow-ът слива автоматично (само тази папка, без код) и пише в задачата кои файлове са дошли. Ти не качваш нищо.
   Заданието: бутон „Копирай промпта и отвори Codex“ → поставяш в Codex / ChatGPT → копираш отговора → „Запиши като задание“ (+ „дай го на Claude“).
3. **Claude имплементира** – коментар `@claude …` от твое име → workflow `AI Team` → Claude работи в отделен branch и пише резултата в issue-то; статусът става „В работа“.
4. **PR** – Claude отваря PR или оставя branch; панелът показва бутон „Създай PR“. Статусът става „Преглед“.
5. **GPT проверява** – Codex прави преглед на PR (автоматично, ако е включено в Codex) или с бутон „@codex review“.
6. **Корекция** – ако прегледът на Codex има забележки, workflow-ът пуска Claude да ги поправи сам; най-много 3 пъти, после „Чака одобрение“.
7. **Линкове** – най-новите линкове към играта, едит изгледа и документацията от коментарите (резултата на Claude, PR-а) стоят горе в задачата като бутони „🎮 Игра · ✏️ Едит · 📖 Докум.“ и се отварят в нов таб.
8. **Тестове** – GitHub Actions (build на сайта) върви на всеки PR; панелът показва проверките.
9. **Ти одобряваш** – в панела виждаш промените ред по ред; „Одобри и слей в main“ или „Откажи“. Нищо не влиза в `main` без теб.

## Какво е автоматично и какво не

| | функционалност |
|---|---|
| **Напълно автоматично** (след настройката) | Claude стартира от `@claude` (панел, чат, коментар) и работи в GitHub Actions · статусите `В работа` / `Неуспешна` / `Преглед` / `Готова` се сменят сами · Codex преглежда всеки нов PR (ако включиш Automatic reviews) · Claude поправя забележките на Codex сам (≤ 3 цикъла) · аварийният STOP (config + изключен workflow + прекъснати изпълнения) · живо състояние в панела (опресняване на 20 s) · **Табло → Игри**: линк „Играй“ и „Едит“ за всяка игра на сайта (`games.json`, генериран от папките `app/src/game/*/game.json` – нова игра се появява сама след deploy) · Claude приключи без PR → workflow-ът го отваря сам, плюс „Едит вю“ и „Документация“ |
| **Полуавтоматично** (1–2 докосвания) | GPT пише задание: копирай промпта → Codex/ChatGPT → постави отговора · повторен преглед от Codex след корекция (бутон „@codex review“) · PR от branch на Claude (бутон „Създай PR“) · одобрение и сливане (нарочно ръчно) · Claude без token: „Копирай промпта и отвори Claude Code“ |
| **Изисква еднократна настройка** | token `CLAUDE_CODE_OAUTH_TOKEN` (вж. по-долу) · Claude GitHub App · Codex: свързан GitHub + Code review в chatgpt.com/codex |
| **Ще изисква платен API** (не е направено) | GPT, който сам пише задания в GitHub Actions (`openai/codex-action` иска OpenAI API ключ) · Claude с `ANTHROPIC_API_KEY` вместо абонамента. Нищо от това не е включено. |

## Настройка само от телефона

### 1. Слей PR-а
Отвори PR-а „AI Team Manager“ в приложението GitHub → **Merge**. След ~2 мин панелът е на https://martinbrankov.github.io/Card-games/team/.

### 2. GitHub token за панела
1. В браузъра на телефона: https://github.com/settings/personal-access-tokens/new
2. **Repository access** → *Only select repositories* → `Card-games`.
3. **Permissions → Repository**: *Contents*, *Issues*, *Pull requests*, *Actions* → **Read and write**; *Secrets* → **Read** (по желание – само за да панелът покаже дали Claude е свързан); *Metadata* → Read.
4. Срок: 90 дни. **Generate** → копирай.
5. Отвори панела → постави token-а → **Свържи**. Token-ът остава само в този браузър; не се записва в repository.
6. ⚙ → **Създай етикетите в repository**.
7. Инсталирай: Safari → Сподели → *Add to Home Screen*; Chrome → ⋮ → *Install app*.

### 3. Claude (абонамент, без API ключ)
1. Инсталирай Claude GitHub App на repository-то: https://github.com/apps/claude → *Install* → само `Card-games`.
2. Нужен е token от абонамента ти: официално се прави с `claude setup-token`. Без компютър:
   - отвори нова сесия в **Claude Code** (claude.ai/code, същото като тази сесия) за това repository и напиши:
     „Пусни `claude setup-token` във фон и ми дай линка за вход“ → отвори линка, влез, копирай кода обратно в сесията → тя ще ти покаже token-а (`sk-ant-oat…`). *Този път е логичен, но не е изпитан; ако не стане, трябва 2 минути на какъвто и да е компютър с `npx @anthropic-ai/claude-code setup-token`.*
3. GitHub (браузър) → repository → **Settings → Secrets and variables → Actions → New repository secret**: име `CLAUDE_CODE_OAUTH_TOKEN`, стойност – token-ът. После изтрий чата, в който се е показал.
4. В панела картата **Claude** трябва да стане „свързан“ (workflow включен + secret има).

Докато няма token: бутонът **„Копирай промпта и отвори Claude Code“** работи веднага – сесията на Claude Code прави branch и PR по същия протокол.

### 4. GPT / Codex (ChatGPT абонамент)
1. https://chatgpt.com/codex (или ChatGPT → Codex) → свържи GitHub → създай **environment** за `martinBrankov/Card-games`.
2. Codex → Settings → **Code review** → включи за repository-то и **Automatic reviews** (така всеки PR на Claude се преглежда сам и, ако има забележки, Claude ги поправя сам).
3. След първия преглед виж името на бота на Codex в PR-а. Ако не е `chatgpt-codex-connector[bot]`, впиши го в `ai-team/config.json` → `agents.gpt.botLogins`.

### 5. Пробна задача
Панел → **+** → „Добави ред в PROJECT_CONTEXT.md с днешната дата“ → изпълнител **Claude** → ☑ „Стартирай агента веднага“ → **Създай**. На Табло виждаш изпълнението („тече“), след това резултата в задачата и PR за одобрение.

## Сигурност

- Тайни никога в repository: token-ът на панела е само в браузъра; токенът на Claude е GitHub secret.
- Workflow-ът е с минимални права по job; текст от хора/агенти никога не се изпълнява като shell (само през env).
- `main` се променя само с твоето „Одобри“; агентите работят в branch-ове. По желание: GitHub → Settings → Rules → забрана на push в `main` за всички освен теб.
- Едновременни редакции: един Claude наведнъж в целия repository (`concurrency`), панелът предупреждава за файлове, заявени от друга отворена задача.
- Корекции: най-много `maxRevisions` (3) автоматични цикъла.
- Авариен стоп: бутон **STOP** горе вдясно; на ниво задача – етикет `ai-stop`.
- Нищо не се трие автоматично; сливането не трие branch-а.
- Всяко действие, което ползва лимит (Claude, Codex, Actions минути), иска потвърждение.

## Проверки

```bash
node ai-team/check.mjs        # unit тестове, workflow-и, целият поток в браузър (390 × 844) срещу фалшиво GitHub API
```
Фалшивото API е само в теста (`tests/smoke.py`); панелът винаги говори с истинския GitHub.
