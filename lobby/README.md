# Лоби

Всички игри от `app/` като банери, разделени по видове (Карти, Пасианси, Казино, Пъзели, Настолни, 3D приключения, Физика, Строене, Деца, Други). Отделен проект като `design/`: чете каталога на игрите от `app/src` (`@app/…`), без Pixi.

Как работи, форматът на `data/lobby.json`, формите на банерите и картините: глава **Лоби** от ръководството – [`app/docs/lobby.md`](../app/docs/lobby.md) (на сайта `#/guide/lobby`).

```bash
node lobby/check.mjs                 # тестове + typecheck + build → lobby/.site
python3 lobby/shot.py --tab casino   # снимки в lobby/.shots (--wide за компютър)
node lobby/build.mjs app/dist/lobby  # така го прави деплоят (/Card-games/lobby/)
python3 lobby/scripts/small.py       # малките копия на картините (след нови картини)
python3 lobby/perf.py --finger       # колко плавно се скролва с пръст (телефон, 4× по-бавен процесор)
```

Картините на банерите: `banners/<id>-<wide|panorama|square|tall|tower>.webp` (+ `<id>-logo.webp`); фон на раздел `banners/section-<вид>-panorama.webp`, лого на лобито `banners/lobby-logo.webp`; сцените на шапката `banners/header-<сцена>-panorama.webp` + `-front.webp` (+ `lobby-spark`, `lobby-divider`); промптът за GPT – `banners/PROMPT.md` (там е и поръчката за шапката).
