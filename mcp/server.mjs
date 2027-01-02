#!/usr/bin/env node
/**
 * MCP server of the Card Games repo (stdio, JSON-RPC 2.0, no dependencies), registered for Claude Code in /.mcp.json:
 *   - asset packs: roles, files, which game uses which pack
 *   - the Samurai scene in Blender (writes generated files only)
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PACKS = join(ROOT, 'app/public/asset-packs');
const CATALOG = join(ROOT, 'app/src/core/game/catalog.ts');
const PROTOCOL = '2025-06-18';

// ---------------------------------------------------------------- assets

function packs() {
    const index = JSON.parse(readFileSync(join(PACKS, 'index.json'), 'utf8'));
    return { index, manifest: (id) => JSON.parse(readFileSync(join(PACKS, id, 'pack.json'), 'utf8')) };
}

// ---------------------------------------------------------------- tools

const text = (value) => ({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }] });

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
process.stdin.on('end', () => process.exit(0));
