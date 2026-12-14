# Самураят в Blender

Използваме Blender 4.5 LTS и пакетите на приложението. Задайте BLENDER_BIN към изпълнимия файл, ако blender не е в PATH. Командите се изпълняват от корена на проекта.

- `node mcp/check.mjs blender_status` проверява инсталацията.
- `node mcp/check.mjs blender_samurai_build` създава отново `app/.blender/Samurai.blend`, междинния rig.json и chonmage.glb. За ръчна работа използвайте Save As в отделен файл.
- `node mcp/check.mjs blender_samurai_preview '{"frame":241}'` рендерира избрания кадър с Cycles на CPU. Резултатът е в app/.blender/preview0241.png.
- За достъп само до тези инструменти стартирайте MCP през `node mcp/server.mjs --blender-only` по stdio.

Сцената съдържа текстурите, камерата, осветлението и анимация с ключови кадри на отделните части при 30 кадъра/секунда. Idle започва от 1, Big Win от 182, Free Spins от 297. Последният кадър е 377. Главата има отделен ключ за мигане. Материалите на лицето в Blender са приближение на шейдъра в браузъра.

Косата е отделен модел в метри с начало в основата на врата. След преглед копирайте chonmage.glb в app/public/asset-packs/gold/games/samurai/ за тестовата сцена. Публикуването на приложението използва готовия файл и не изисква Blender.
