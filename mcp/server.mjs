#!/usr/bin/env node
/**
 * MCP server of the Card Games repo (stdio, JSON-RPC 2.0, no dependencies).
 *
 * Gives an agent what Martin does in the design tool and what the app really is:
 *   - comments, part changes and scenes from design/data/design.json (read, reply, close, clear)
 *   - every frame of the design tool (elements, components, games, scenes) inspected live in a
 *     headless browser: parts tree with paths, positions, bounds and full config; pictures
 *   - asset packs: roles, files, which game uses which pack
 *
 * Registered for Claude Code in /.mcp.json. Writes design/data/design.json and generated Blender workspace files; the agent
 * commits. Live tools build the design tool once (node design/build.mjs) and need Playwright
 * (Node) + Chrome / Chromium.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync, createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DOC = join(ROOT, 'design/data/design.json');
const DATA = join(ROOT, 'design/data');
const SITE = join(ROOT, 'design/.site');
const PACKS = join(ROOT, 'app/public/asset-packs');
const CATALOG = join(ROOT, 'app/src/core/game/catalog.ts');
const PROTOCOL = '2025-06-18';
const AGENT = 'агент';
const LOAD_TIMEOUT = 120_000;

// ---------------------------------------------------------------- design.json

function readDoc() {
    const doc = JSON.parse(readFileSync(DOC, 'utf8'));
    doc.frames ??= {};
    doc.changes ??= {};
    doc.comments ??= [];
    doc.scenes ??= [];
    return doc;
}

function writeDoc(doc) {
    doc.updatedAt = new Date().toISOString();
    writeFileSync(DOC, `${JSON.stringify(doc, null, 2)}\n`);
}

function findComment(doc, id) {
    const byNumber = /^#?\d+$/.test(String(id)) ? doc.comments[Number(String(id).replace('#', '')) - 1] : null;
    const comment = byNumber ?? doc.comments.find((c) => c.id === id);
    if (!comment) throw new Error(`No comment „${id}“ (use an id or the number #1, #2…)`);
    return comment;
}

function frameName(doc, id) {
    const scene = id.includes('@') ? doc.scenes.find((s) => s.id === id.split('@')[1]) : null;
    return scene?.name ?? id;
}

// ---------------------------------------------------------------- live design tool (headless)

let browserPage = null;
let server = null;

/** Serve design/.site (asset packs included) on a local port. */
function serveSite() {
    if (server) return Promise.resolve(server.port);
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
    const http = createServer((req, res) => {
        const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
        let file = join(SITE, path);
        if (path.startsWith('/data/')) file = join(DATA, path.slice('/data/'.length)); // always the repo's newest design.json
        if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
        if (!existsSync(file)) return res.writeHead(404).end();
        res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
        createReadStream(file).pipe(res);
    });
    return new Promise((ok) => http.listen(0, '127.0.0.1', () => ok((server = { http, port: http.address().port }).port)));
}

function loadPlaywright() {
    const require = createRequire(import.meta.url);
    for (const id of ['playwright', '/opt/node-tools/node_modules/playwright', '/usr/local/lib/node_modules_global/playwright']) {
        try {
            return require(id);
        } catch {
            /* next */
        }
    }
    throw new Error('Playwright (Node) is not installed: live tools are not available. Once: npm install --no-save --prefix mcp playwright');
}

/** The design tool open in headless Chrome, with `globalThis.design` (design/src/automation.ts). */
async function page() {
    if (browserPage && !browserPage.isClosed()) return browserPage;
    if (!existsSync(join(SITE, 'index.html')) || process.env.CARD_GAMES_REBUILD) execFileSync(process.execPath, [join(ROOT, 'design/build.mjs')], { stdio: 'ignore' });
    const port = await serveSite();
    const { chromium } = loadPlaywright();
    const chrome = [process.env.CHROME, '/usr/bin/google-chrome', '/opt/pw-browsers/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => p && existsSync(p) && statSync(p).isFile());
    const browser = await chromium.launch({ executablePath: chrome, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    browserPage = await context.newPage();
    await browserPage.goto(`http://127.0.0.1:${port}/index.html?page=elements`);
    await browserPage.waitForFunction(() => globalThis.design && !/Зареждам/.test(document.querySelector('.status')?.textContent ?? ''), null, { timeout: LOAD_TIMEOUT });
    return browserPage;
}

async function live(fn, ...args) {
    const p = await page();
    return p.evaluate(fn, args);
}

// ---------------------------------------------------------------- assets

function packs() {
    const index = JSON.parse(readFileSync(join(PACKS, 'index.json'), 'utf8'));
    return { index, manifest: (id) => JSON.parse(readFileSync(join(PACKS, id, 'pack.json'), 'utf8')) };
}

// ---------------------------------------------------------------- tools

const text = (value) => ({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }] });
const image = (dataUrl, caption) => ({ content: [{ type: 'image', data: dataUrl.split(',')[1], mimeType: dataUrl.slice(5, dataUrl.indexOf(';')) }, ...(caption ? [{ type: 'text', text: caption }] : [])] });

const blender = process.env.BLENDER_BIN || 'blender';
const studio = join(ROOT, 'app/.blender');
const BLENDER_TOOLS = {
    blender_status: {
        description: 'Check the local Blender executable and generated Samurai studio files.',
        input: {},
        run() {
            const version = execFileSync(blender, ['--version'], {encoding:'utf8', windowsHide:true}).split('\n')[0].trim();
            return text({version, scene: existsSync(join(studio,'Samurai.blend')), hair:existsSync(join(studio,'chonmage.glb'))});
        },
    },
    blender_samurai_build: {
        description: 'Regenerate app/.blender/Samurai.blend and chonmage.glb from the project. Replaces generated files only.',
        input: {},
        run() {
            execFileSync(process.execPath,[join(ROOT,'app/scripts/blender/build.mjs')],{cwd:ROOT,windowsHide:true,timeout:180000});
            return text({scene:join(studio,'Samurai.blend'),hair:join(studio,'chonmage.glb')});
        },
    },
    blender_samurai_preview: {
        description: 'Render one frame of the generated Samurai studio scene using Cycles CPU.',
        input: {frame:{type:'integer',minimum:1,maximum:377}},
        run({frame=1}) {
            if(!Number.isInteger(frame)||frame<1||frame>377) throw new Error('Invalid frame');
            const prefix=join(studio,'preview');
            execFileSync(blender,['-b','--disable-autoexec',join(studio,'Samurai.blend'),'-o',prefix,'-F','PNG','-f',String(frame)],{windowsHide:true,timeout:180000});
            const data=readFileSync(prefix+String(frame).padStart(4,'0')+'.png').toString('base64');
            return {content:[{type:'image',mimeType:'image/png',data}]};
        },
    },
};
const TOOLS = process.argv.includes('--blender-only') ? BLENDER_TOOLS : {
    ...BLENDER_TOOLS,
    design_overview: {
        description: 'What waits in the design tool: open comments, part changes per frame, scenes. Optionally `git pull` first to get what Martin saved.',
        input: { pull: { type: 'boolean', description: 'git pull --ff-only before reading (default false)' } },
        run({ pull }) {
            let pulled = '';
            if (pull) pulled = execFileSync('git', ['-C', ROOT, 'pull', '--ff-only', 'origin', 'main'], { encoding: 'utf8' }).trim();
            const doc = readDoc();
            const changes = Object.fromEntries(Object.entries(doc.changes).map(([f, c]) => [f, Object.keys(c).length]));
            return text({
                pulled: pulled || undefined,
                updatedAt: doc.updatedAt,
                openComments: doc.comments.filter((c) => c.status === 'open').length,
                comments: doc.comments.length,
                changesPerFrame: changes,
                scenes: doc.scenes.map((s) => ({ id: s.id, frame: `${s.game}@${s.id}`, name: s.name, state: s.state })),
                next: 'list_comments, list_changes, inspect_frame <frame>, screenshot <frame>; then carry the changes into app/src (docs/agents/recipes.md „Apply design changes“)',
            });
        },
    },
    list_comments: {
        description: 'Comments from the design tool with their number (#), frame, target part path, pin position and replies.',
        input: { status: { type: 'string', enum: ['open', 'done', 'all'], description: 'default open' }, frame: { type: 'string', description: 'only this frame, e.g. games/belot' } },
        run({ status = 'open', frame }) {
            const doc = readDoc();
            const list = doc.comments
                .map((c, i) => ({ number: i + 1, ...c, frameName: frameName(doc, c.frame) }))
                .filter((c) => (status === 'all' || c.status === status) && (!frame || c.frame === frame));
            return text(list);
        },
    },
    reply_comment: {
        description: 'Answer a comment (Bulgarian, what was done) and optionally close it. Writes design/data/design.json – commit it.',
        input: { id: { type: 'string', description: 'comment id or number (#2)' }, text: { type: 'string' }, close: { type: 'boolean', description: 'set status done (default true)' } },
        required: ['id', 'text'],
        run({ id, text: reply, close = true }) {
            const doc = readDoc();
            const c = findComment(doc, id);
            const at = new Date().toISOString();
            c.replies = [...(c.replies ?? []), { author: AGENT, text: reply, at }];
            if (close) c.status = 'done';
            c.updatedAt = at;
            writeDoc(doc);
            return text(`#${doc.comments.indexOf(c) + 1} ${close ? 'closed' : 'answered'}`);
        },
    },
    set_comment_status: {
        description: 'Open or close a comment without a reply.',
        input: { id: { type: 'string' }, status: { type: 'string', enum: ['open', 'done'] } },
        required: ['id', 'status'],
        run({ id, status }) {
            const doc = readDoc();
            const c = findComment(doc, id);
            c.status = status;
            c.updatedAt = new Date().toISOString();
            writeDoc(doc);
            return text(`#${doc.comments.indexOf(c) + 1} → ${status}`);
        },
    },
    list_changes: {
        description: 'Part changes Martin made (config partials, positions with where the code put them), per frame and part path.',
        input: { frame: { type: 'string' } },
        run({ frame }) {
            const doc = readDoc();
            const out = Object.entries(doc.changes)
                .filter(([f]) => !frame || f === frame)
                .flatMap(([f, parts]) => Object.entries(parts).map(([path, change]) => ({ frame: f, frameName: frameName(doc, f), path, ...change })));
            return text(out.length ? out : 'No changes.');
        },
    },
    clear_changes: {
        description: 'Remove changes that were carried into the code (one part, or a whole frame).',
        input: { frame: { type: 'string' }, path: { type: 'string', description: 'part path; omit for the whole frame' } },
        required: ['frame'],
        run({ frame, path }) {
            const doc = readDoc();
            if (path) delete doc.changes[frame]?.[path];
            if (!path || !Object.keys(doc.changes[frame] ?? {}).length) delete doc.changes[frame];
            writeDoc(doc);
            return text(`cleared ${frame}${path ? ` ${path}` : ''}`);
        },
    },
    get_scene: {
        description: 'A scene (paused game moment): its state, changes, comments and picture.',
        input: { id: { type: 'string', description: 'scene id (s…) or frame id games/<id>@<scene>' } },
        required: ['id'],
        run({ id }) {
            const doc = readDoc();
            const sceneId = id.includes('@') ? id.split('@')[1] : id;
            const scene = doc.scenes.find((s) => s.id === sceneId);
            if (!scene) throw new Error(`No scene „${id}“`);
            const frame = `${scene.game}@${scene.id}`;
            const info = { ...scene, frame, changes: doc.changes[frame] ?? {}, comments: doc.comments.filter((c) => c.frame === frame) };
            const file = scene.image ? join(DATA, scene.image) : null;
            if (!file || !existsSync(file)) return text(info);
            return image(`data:image/webp;base64,${readFileSync(file).toString('base64')}`, JSON.stringify(info, null, 2));
        },
    },
    list_frames: {
        description: 'Every frame of the design tool: elements, components, games (and scenes), with page and source file. Live (headless browser).',
        input: {},
        async run() {
            return text(await live(() => globalThis.design.frames()));
        },
    },
    inspect_frame: {
        description: 'Live parts tree of a frame (as the real app code builds it): path, label, position in parent, bounds in frame px, full config. Saved changes are applied. Use `path` to get one part (and its children).',
        input: { frame: { type: 'string', description: 'e.g. games/belot, components/hand, elements/button' }, path: { type: 'string', description: 'part path prefix, e.g. ActionBar[2]' }, config: { type: 'boolean', description: 'include config (default true)' } },
        required: ['frame'],
        async run({ frame, path, config = true }) {
            const data = await live(([id]) => globalThis.design.inspect(id), frame);
            data.parts = data.parts.filter((p) => !path || p.path === path || p.path.startsWith(`${path}/`)).map((p) => (config ? p : { ...p, config: undefined }));
            return text(data);
        },
    },
    screenshot: {
        description: 'Picture (PNG) of a frame, or of one part in it, as the design tool shows it now (with saved changes).',
        input: { frame: { type: 'string' }, path: { type: 'string', description: 'part path to crop to' } },
        required: ['frame'],
        async run({ frame, path }) {
            return image(await live(([id, part]) => globalThis.design.capture(id, part), frame, path), `${frame}${path ? ` › ${path}` : ''}`);
        },
    },
    reload_design: {
        description: 'Rebuild the design tool and reload it (after changing app/src or design/src), so live tools show the new code.',
        input: {},
        async run() {
            execFileSync(process.execPath, [join(ROOT, 'design/build.mjs')], { stdio: 'ignore' });
            if (browserPage) {
                await browserPage.reload();
                await browserPage.waitForFunction(() => globalThis.design && !/Зареждам/.test(document.querySelector('.status')?.textContent ?? ''), null, { timeout: LOAD_TIMEOUT });
            }
            return text('rebuilt');
        },
    },
    list_assets: {
        description: 'Asset packs: roles (with their meaning), files per role, theme, and which games use which pack / deck.',
        input: { pack: { type: 'string', description: 'one pack id, e.g. gold; omit for the list' } },
        run({ pack }) {
            const { index, manifest } = packs();
            if (!pack) {
                const games = [...readFileSync(CATALOG, 'utf8').matchAll(/id: '(\w+)'[\s\S]*?defaultPack: '([\w-]+)'[\s\S]*?deck: '([\w-]+)'/g)].map((m) => ({ game: m[1], defaultPack: m[2], deck: m[3] }));
                return text({ packs: index.packs, decks: index.decks, games, roles: index.roles });
            }
            const m = manifest(pack);
            return text({ ...m, folder: `app/public/asset-packs/${pack}/` });
        },
    },
};

// ---------------------------------------------------------------- JSON-RPC over stdio

function toolList() {
    return Object.entries(TOOLS).map(([name, t]) => ({
        name,
        description: t.description,
        inputSchema: { type: 'object', properties: t.input, ...(t.required ? { required: t.required } : {}) },
    }));
}

async function handle(message) {
    const { id, method, params } = message;
    switch (method) {
        case 'initialize':
            return { protocolVersion: params?.protocolVersion ?? PROTOCOL, capabilities: { tools: {} }, serverInfo: { name: 'card-games', version: '1.0.0' } };
        case 'ping':
            return {};
        case 'tools/list':
            return { tools: toolList() };
        case 'tools/call': {
            const tool = Object.hasOwn(TOOLS, params?.name) ? TOOLS[params.name] : undefined;
            if (!tool) throw Object.assign(new Error(`Unknown tool ${params?.name}`), { code: -32602 });
            try {
                return await tool.run(params.arguments ?? {});
            } catch (error) {
                return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true };
            }
        }
        default:
            if (id === undefined) return undefined; // notification
            throw Object.assign(new Error(`Method not found: ${method}`), { code: -32601 });
    }
}

function send(message) {
    process.stdout.write(`${JSON.stringify(message)}\n`);
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
    buffer += chunk;
    let newline;
    while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        let message;
        try {
            message = JSON.parse(line);
        } catch {
            send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
            continue;
        }
        handle(message).then(
            (result) => message.id !== undefined && result !== undefined && send({ jsonrpc: '2.0', id: message.id, result }),
            (error) => message.id !== undefined && send({ jsonrpc: '2.0', id: message.id, error: { code: error.code ?? -32603, message: error.message } }),
        );
    }
});
process.stdin.on('end', () => {
    server?.http.close();
    void browserPage?.context().browser()?.close();
    process.exit(0);
});
