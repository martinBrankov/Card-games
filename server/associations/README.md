# Сървър „Съзвучия“

Авторитетен WebSocket сървър за играта `associations`. Без npm пакети – само Node (≥ 22.6, препоръчително 24; зарежда `app/src/game/associations/engine.ts` директно, същия файл, който ползва офлайн играта).

## Локално стартиране

```bash
node server/associations/server.mjs            # слуша на ws://localhost:8787 (PORT=… за друг порт)
node server/associations/test.mjs              # интеграционен тест с реални сокети
```

Клиентът: `play.html?game=associations&server=ws://localhost:8787` (за публичен HTTPS клиент – само `wss://`, иначе браузърът блокира връзката).
Покана: `…/play.html?game=associations&server=<адрес>&room=<КОД>`.

## Настройка

| променлива | значение |
|---|---|
| `PORT` | порт (по подразбиране 8787) |
| `ALLOWED_ORIGINS` | списък през запетая, напр. `https://martinbrankov.github.io`; празно = всеки произход (само за локално ползване) |

Сървърът слуша обикновен HTTP/WS; за `wss://` сложи го зад TLS прокси (Caddy, nginx, Cloudflare Tunnel…). `GET /health` → `ok`.

**Публично пускане:** хостингът не е избран – съгласувай го с Мартин преди пускане. GitHub Pages е статичен и не може да изпълнява този сървър.

## Протокол (рамките на `core/net/protocol.ts`)

| клиент → сървър | отговор |
|---|---|
| `assoc:create {name, token}` | `{code, playerId}` |
| `assoc:join {code, name, token}` | `{code, playerId}` или грешка (пълна стая, партията е започнала, няма такава стая) |
| `assoc:resume {code, token}` | `{code, playerId}` – връща мястото след презареждане |
| `assoc:start` · `assoc:hints {round, cards[2], hints[2]}` · `assoc:answer {round, cards[2]}` · `assoc:leave` · `assoc:sync` | `{}` или грешка |

Сървърът праща `assoc:view` (изглед по роля) след всяка промяна и на всеки 500 ms при изтекъл срок. Целевата двойка и чуждите отговори са в изгледа само след разкриването. `remaining` е относително време – часовниците не трябва да са синхронни.
