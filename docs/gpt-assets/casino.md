# Казино: Тексас холдем, Омаха, Покер, Бакара, Блекджек

Стил: „Злато“ ([README.md](README.md)). Всички пет ползват масата, портретите, бутоните и табелките от „Злато“ (✅ GPT). Общото, което липсва, е в [shared.md](shared.md):

- **чипове** `shared/chip-1`, `-5`, `-25`, `-100`, `-500` – сега кодът рисува цветни кръгове;
- **бутони „−“ / „+“** `shared/stepper-minus`, `shared/stepper-plus` за залога – сега са нарисувани кръгове;
- `shared/card-slot` (празни места за карти), `shared/badge` (броячи на тестетата), лицата на картите (41).

## Тексас холдем (`holdem`) · пакет `gold`

✅ **GPT:** маса, 4 портрета, бутони, табелки за статус („малък блинд“, „пас“).

🟡 **Плоско (Codex, AT-24), още не е в играта:** `ai-team/data/assets/AT-24/dealer.png`, `small-blind.png`, `big-blind.png` – кръгли знаци с латински „D“, „SB“, „BB“.

❌ **Липсва:**

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `casino/dealer-button` | бутон на раздаващия | 1:1 | прозрачен | Ivory dealer puck seen from above with a thin gold ring and a plain top (the game writes „Д“ on it) |

Плюс общите: чипове, ±, `shared/card-slot` за петте общи карти.

## Омаха (`omaha`) · пакет `gold`

✅ **GPT:** маса, портрети, бутони, табелки.

❌ **Липсва:** `casino/dealer-button` (същият като в Холдем) и общите: чипове, ±, `shared/card-slot` (петте празни места на масата сега са нарисувани правоъгълници).

## Покер (`poker`) · пакет `gold`

✅ **GPT:** маса, портрети, бутони, табелки.

❌ **Липсва:**

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `casino/card-pick` | знак „за смяна“ | 1:1 | прозрачен | Small round gold seal with a dark-green check mark, put on a card the player chose to exchange |

Плюс общите: чипове, ±, `casino/dealer-button`.

## Бакара (`baccarat`) · пакет `gold`

✅ **GPT:** маса, бутони, табелки („Играч“, „Банкер“, „Баланс“).

❌ **Липсва** (изборът на залог сега е с нарисувани радиобутони):

| код | какво | форма | фон | описание |
|---|---|---|---|---|
| `baccarat/bet-spot` | поле за залог | 3:2 широко | прозрачен | Betting area printed on green felt: rounded rectangle with a thin gold double line, plain inside (the game writes „Играч 1:1“…); 9-slice |
| `baccarat/bet-spot-on` | избрано поле | 3:2 широко | прозрачен | Same area glowing warm gold, as when a bet is placed on it |
| `shared/avatar-dealer` | портрет „Дилър“ | | | виж [shared.md](shared.md) |

Плюс общите: чипове, ±, `shared/card-slot` + `shared/badge` („Тесте“ / „Изиграни“).

## Блекджек (`blackjack`) · пакет `gold`

✅ **GPT:** маса, бутони, табелки.

❌ **Липсва:** `shared/avatar-dealer` („Крупие“ – сега е портретът на Георги) и общите: чипове, ±, `shared/card-slot`, `shared/badge`.
