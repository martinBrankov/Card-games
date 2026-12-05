import { writeFileSync } from 'node:fs';
/**
 * Smoke test of the MCP server: starts it like Claude Code does (stdio), lists the tools and
 * calls the read-only ones, a live one included (headless browser).
 *
 *   node mcp/check.mjs                          (after node design/build.mjs)
 *   node mcp/check.mjs <tool> '<json args>'     call one tool, e.g. list_comments '{"status":"all"}'
 */
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const server = spawn(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'server.mjs')], { stdio: ['pipe', 'pipe', 'inherit'] });
const waiting = new Map();
let buffer = '';
let next = 1;
server.stdout.setEncoding('utf8');
server.stdout.on('data', (chunk) => {
    buffer += chunk;
    for (let i; (i = buffer.indexOf('\n')) >= 0; ) {
        const message = JSON.parse(buffer.slice(0, i));
        buffer = buffer.slice(i + 1);
        waiting.get(message.id)?.(message);
    }
});
const call = (method, params) =>
    new Promise((resolve, reject) => {
        const id = next++;
        waiting.set(id, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
        server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });
const tool = async (name, args = {}) => {
    const result = await call('tools/call', { name, arguments: args });
    if (result.isError) throw new Error(`${name}: ${result.content[0].text}`);
    return result.content;
};

const args = process.argv.slice(2);
if (args.length) {
    // node mcp/check.mjs <tool> '<json args>' – call one tool and print it (for sessions without MCP)
    try {
        await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'cli', version: '1' } });
        const content = await tool(args[0], args[1] ? JSON.parse(args[1]) : {});
        for (const part of content) {
            if (part.type === 'image' && process.env.SAVE_IMAGE) writeFileSync(process.env.SAVE_IMAGE, Buffer.from(part.data, 'base64'));
            console.log(part.type === 'text' ? part.text : `[${part.type} ${part.mimeType}, ${part.data.length} base64 chars${process.env.SAVE_IMAGE ? ` → ${process.env.SAVE_IMAGE}` : ''}]`);
        }
    } catch (error) {
        console.error(`✗ ${error.message}`);
        process.exitCode = 1;
    } finally {
        server.stdin.end();
    }
} else try {
    const init = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'check', version: '1' } });
    server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
    const { tools } = await call('tools/list');
    console.log(`✓ ${init.serverInfo.name}: ${tools.length} tools (${tools.map((t) => t.name).join(', ')})`);
    JSON.parse((await tool('design_overview'))[0].text);
    JSON.parse((await tool('list_comments', { status: 'all' }))[0].text);
    JSON.parse((await tool('list_assets', { pack: 'gold' }))[0].text);
    const frame = JSON.parse((await tool('inspect_frame', { frame: 'games/belot', config: false }))[0].text);
    if (!frame.parts.length) throw new Error('inspect_frame: no parts');
    const shot = await tool('screenshot', { frame: 'elements/button' });
    if (shot[0].type !== 'image' || shot[0].data.length < 1000) throw new Error('screenshot: no picture');
    console.log(`✓ mcp: overview, comments, assets, inspect (${frame.parts.length} parts in Белот), screenshot`);
} catch (error) {
    console.error(`✗ mcp: ${error.message}`);
    process.exitCode = 1;
} finally {
    server.stdin.end();
}
