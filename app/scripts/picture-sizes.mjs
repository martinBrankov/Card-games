/** Width and height in pixels of the pictures of every asset pack, read from the first bytes of the files. */
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** [width, height] of a WebP or PNG file, or null (another format, a broken file). */
export function pictureSize(file) {
    const head = Buffer.alloc(32);
    const fd = openSync(file, 'r');
    try {
        if (readSync(fd, head, 0, 32, 0) < 30) return null;
    } finally {
        closeSync(fd);
    }
    if (head.toString('latin1', 1, 4) === 'PNG') return [head.readUInt32BE(16), head.readUInt32BE(20)];
    if (head.toString('latin1', 0, 4) !== 'RIFF' || head.toString('latin1', 8, 12) !== 'WEBP') return null;
    const kind = head.toString('latin1', 12, 16);
    if (kind === 'VP8X') return [1 + head.readUIntLE(24, 3), 1 + head.readUIntLE(27, 3)];
    if (kind === 'VP8 ') return [head.readUInt16LE(26) & 0x3fff, head.readUInt16LE(28) & 0x3fff];
    if (kind === 'VP8L') {
        const bits = head.readUInt32LE(21);
        return [1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff)];
    }
    return null;
}

/** pack → file → [width, height] for the files the roles of `pack.json` name. */
export function pictureSizes(packs) {
    const sizes = {};
    if (!existsSync(packs)) return sizes;
    for (const pack of readdirSync(packs).sort()) {
        const manifest = join(packs, pack, 'pack.json');
        if (!existsSync(manifest)) continue;
        sizes[pack] = {};
        for (const file of new Set(Object.values(JSON.parse(readFileSync(manifest, 'utf8')).assets ?? {}))) {
            const path = join(packs, pack, file);
            const size = existsSync(path) ? pictureSize(path) : null;
            if (size) sizes[pack][file] = size;
        }
    }
    return sizes;
}
