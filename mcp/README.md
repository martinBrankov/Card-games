# MCP сървър

Инструменти за агентите (Claude) в този проект.

| инструмент | какво дава |
|---|---|
| `list_assets` | пакетите с асети: роли, файлове, тема, коя игра кой пакет и тесте ползва |
| `blender_status` | има ли Blender и направените файлове на сцената със самурая |
| `blender_samurai_build` | прави наново `app/.blender/Samurai.blend` и `chonmage.glb` |
| `blender_samurai_preview` | снимка на един кадър от сцената |

- Пуска се сам в Claude Code от [`.mcp.json`](../.mcp.json) (`node mcp/server.mjs`); няма зависимости. С `--blender-only` остават само инструментите за Blender.
- Без MCP (или за проба): `node mcp/check.mjs <инструмент> '<json>'`, напр. `node mcp/check.mjs list_assets '{"pack":"gold"}'`. Само `node mcp/check.mjs` е проверката (влиза в `./check.sh`).
