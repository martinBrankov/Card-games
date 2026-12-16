import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createAuth } from './service.mjs';

const data = new URL('./.local/', import.meta.url);
mkdirSync(data, { recursive: true, mode: 0o700 });
const file = process.env.LOBBY_DB || fileURLToPath(new URL('accounts.sqlite', data));
const origin = process.env.LOBBY_ORIGIN || 'http://127.0.0.1:8080';
const port = Number(process.env.LOBBY_PORT || 9150);
createAuth({ file, origin }).listen(port, '127.0.0.1', () => console.log('Lobby auth listening on loopback', port));
