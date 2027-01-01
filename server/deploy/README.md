# Сървърът на игрите в реално време (Hetzner)

Тук е цялата настройка на сървъра, на който работят „Съзвучия“ (`server/associations`), „Полет“ (`server/flight`) и операторската платформа (`server/platform`). На машината не се пази нищо ръчно настроено. Нов сървър се вдига с една команда.

| | |
|---|---|
| машина | Hetzner Cloud **CPX12** (1 AMD vCPU, 2 GB RAM, 40 GB), Helsinki, Ubuntu 26.04, име `gamuko` |
| адрес | IPv4 `5.222.101.228`, IPv6 `2a01:4f9:c018:d88d::1` |
| домейн | `api.gamuko.com` (A и AAAA записи в DNS на GoDaddy) |
| вход | `ssh -i ~/.ssh/oracle_card_games root@5.222.101.228`, само с ключ (паролите са изключени) |

## Какво прави `setup.sh`

1. Обновява системата и включва автоматичните обновления, също за Node и Caddy. При обновление на ядрото рестартира в 04:30.
2. Добавя 2 GB swap, защитна стена (`ufw`: SSH, 80, 443) и изключва входа с парола.
3. Инсталира Node 24 (NodeSource) и Caddy (официалното му хранилище).
4. Клонира проекта в `/opt/card-games` само с нужните папки (`server`, `app/src`, `app/scripts`, `lobby/data`, `shared`) и слага `esbuild` (версията от `app/package-lock.json`) в `/opt/npm-tools`. `start.mjs` го намира там.
5. Пуска услугите `card-game@associations` (порт 8787) и `card-game@flight` (8788) от потребител `games`. Слушат само на `127.0.0.1`. Настройките им са в `/etc/card-games/<игра>.env`, а позволените страници са `https://gamuko.com`, `https://www.gamuko.com` и `https://martinbrankov.github.io`.
6. Пуска операторската платформа `card-platform` (`server/platform/serve.mjs`) от потребител `games`. Тя включва:
   - политиките и API на бекофиса (`127.0.0.1:9120`);
   - билетите (9121);
   - сървърите на Съзвучия (9122), Полет (9123), Шах (9129) и Белот (9130);
   - ботовете (9132).

   Настройките са в `/etc/card-games/platform.env`. Ключовете, базите SQLite (оператори, игри и групи, ботове) и паролата на базата на Supabase (`database.json`, след като администратор я въведе в бекофиса) са в `/var/lib/card-platform`. Пакетът `pg` е от `server/platform/package-lock.json` (`npm ci`). Те остават при всяко публикуване. Административният ключ се създава там при първото пускане и не напуска сървъра. Бекофисът на `admin.gamuko.com` влиза със Supabase профил с `app_metadata.admin = true`. Платформата проверява подписа на токена (ES256, публичните ключове на проекта).
7. Caddy дава HTTPS за `api.gamuko.com`. Сертификатът се взима сам, щом DNS сочи към сървъра.
   - `wss://…/associations` и `wss://…/flight`: самостоятелните сървъри.
   - `…/platform/v1/…`: API на платформата. Vercel препраща `admin.gamuko.com/v1/…` дотук. `…/platform/v1/launch` дава билетите на операторите.
   - `…/games/<игра>/enter` и `wss://…/games/<игра>`: игрите на платформата. Линкът от билета отваря `https://gamuko.com/play.html`.
   - `…/site/lobby.json` и `…/site/flags.json`: живите настройки на сайта (лобито и игрите ги четат).
   - `…/health` → `ok`.
8. Пуска `card-games-update.timer`.

## Автоматично публикуване

На всеки 10 минути `card-games-update` (`update.sh`) пита GitHub за най-новия commit в `main` със зелени „Checks“. Ако е по-нов от текущия, сървърът минава на него. **Никой не се прекъсва:** рестартът изтрива масите в паметта, затова `update.sh` само праща `SIGUSR2`, а сървърът изчаква, докато няма нито един играч (`server/quiet.mjs`), и тогава тръгва с новата версия. Колко чака, личи в лога („a new version waits: … here“). При спешна поправка: `systemctl restart card-platform`, което прекъсва игрите.

Сървър на игра минава на нова версия само ако компилираният му файл се е променил. Платформата се обновява само при промяна в нейните файлове или компилации. В тях влизат и правилата за ограниченията (`shared/siteRules.ts`), и каталогът (`app/src/game/*/game.json`), защото се четат веднъж при старта. При промяна в `server/deploy/` се пуска отново `setup.sh`.

## Нов сървър от нулата

```sh
scp -r server/deploy root@<IP>:/root/
ssh root@<IP> 'SRC=/root/deploy sh /root/deploy/setup.sh'
```

`SRC` указва откъде да се вземат unit файловете, преди кодът да е клониран. След първия път `sh /opt/card-games/server/deploy/setup.sh` стига. Ако IP-то е ново, смени A и AAAA записите на `api.gamuko.com`.

Операторите, игрите им и настройките на ботовете се връщат сами от копието в базата (`platform.copies`), щом главен админ въведе паролата на базата в бекофиса. Ключът за администратора (`keys.json`) се създава нов.

## Какво има в `/var/lib/card-platform`

| файл | какво е |
|---|---|
| `keys.json` | административният ключ |
| `database.json` | входът на сървъра в базата (`card_platform`, вижда само схемата `platform`) |
| `settings.json` | последните настройки от базата: важат, докато тя не отговаря |
| `operators.sqlite`, `networks.sqlite`, `bots.sqlite` | операторите, игрите им, ботовете; копие в базата всеки ден |
| `players.sqlite.moved` | играчите отпреди базата, ако е имало такива; вече са преместени в нея |

## Проверка и логове

```sh
systemctl status card-game@associations card-game@flight card-platform caddy
journalctl -u card-game@associations -f        # логът на „Съзвучия“
journalctl -u card-platform -f                  # логът на платформата
journalctl -u card-games-update --since today   # кога какво е публикувано
curl https://api.gamuko.com/health
```

Линк за игра срещу този сървър: `…/play.html?game=associations&server=wss://api.gamuko.com/associations`.
