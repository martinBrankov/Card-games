/**
 * Reads and writes one file of the repo through the GitHub contents API, with a token the
 * user enters once (kept in this browser's localStorage, never in the repo).
 */

export const REPO = 'martinBrankov/Card-games';
export const BRANCH = 'main';
export const DOC_PATH = 'design/data/design.json';

const TOKEN_KEY = 'design.githubToken';
const API = `https://api.github.com/repos/${REPO}/contents/`;

export interface RemoteFile {
    text: string;
    sha: string;
}

export class ConflictError extends Error {}

export function getToken(): string | null {
    try {
        return localStorage.getItem(TOKEN_KEY);
    } catch {
        return null;
    }
}

export function setToken(token: string | null): void {
    try {
        if (token) localStorage.setItem(TOKEN_KEY, token.trim());
        else localStorage.removeItem(TOKEN_KEY);
    } catch {
        /* private mode: the token lives only for this page */
    }
}

function headers(token: string): HeadersInit {
    return { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
}

/** The file on `main` now; null when it doesn't exist yet. */
export async function readFile(token: string, path = DOC_PATH): Promise<RemoteFile | null> {
    const response = await fetch(`${API}${path}?ref=${BRANCH}&t=${Date.now()}`, { headers: headers(token), cache: 'no-store' });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(await problem(response));
    const body = (await response.json()) as { content: string; sha: string };
    return { text: fromBase64(body.content), sha: body.sha };
}

/** Commit `text` as the new file. `sha` = the version it replaces (null for a new file). */
export async function writeFile(token: string, text: string, sha: string | null, message: string, path = DOC_PATH): Promise<string> {
    const response = await fetch(`${API}${path}`, {
        method: 'PUT',
        headers: { ...headers(token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, content: toBase64(text), branch: BRANCH, ...(sha ? { sha } : {}) }),
    });
    if (response.status === 409 || response.status === 422) throw new ConflictError(await problem(response));
    if (!response.ok) throw new Error(await problem(response));
    const body = (await response.json()) as { content: { sha: string } };
    return body.content.sha;
}

/** Commit a binary file (e.g. a scene picture) given as base64; replaces it when it exists. */
export async function writeBinary(token: string, path: string, base64: string, message: string): Promise<void> {
    const head = await fetch(`${API}${path}?ref=${BRANCH}&t=${Date.now()}`, { headers: headers(token), cache: 'no-store' });
    const sha = head.ok ? ((await head.json()) as { sha: string }).sha : null;
    const response = await fetch(`${API}${path}`, {
        method: 'PUT',
        headers: { ...headers(token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, content: base64, branch: BRANCH, ...(sha ? { sha } : {}) }),
    });
    if (!response.ok) throw new Error(await problem(response));
}

/** A binary file of the repo as a data URL (for pictures not deployed yet); null when missing. */
export async function readDataUrl(token: string, path: string, mime: string): Promise<string | null> {
    const response = await fetch(`${API}${path}?ref=${BRANCH}&t=${Date.now()}`, { headers: headers(token), cache: 'no-store' });
    if (!response.ok) return null;
    const body = (await response.json()) as { content: string };
    return `data:${mime};base64,${body.content.replace(/\s/g, '')}`;
}

async function problem(response: Response): Promise<string> {
    const text = await response.text().catch(() => '');
    if (response.status === 401) return 'Токенът не е валиден (401).';
    if (response.status === 403 || response.status === 404) return `Няма достъп до ${REPO} (${response.status}). Токенът трябва да има право Contents: Read and write.`;
    return `GitHub ${response.status}: ${text.slice(0, 200)}`;
}

function toBase64(text: string): string {
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary);
}

function fromBase64(base64: string): string {
    const binary = atob(base64.replace(/\s/g, ''));
    return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}
