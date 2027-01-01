// Bundles the windows of friends and online tables for test_social.py: the real code, a sign-in that always holds.
import { pathToFileURL, fileURLToPath } from 'node:url';
import { ESBUILD, requireSources, requireTool } from '../app/tools/check/paths.mjs';

requireSources();
const esbuild = await import(pathToFileURL(requireTool(ESBUILD, 'esbuild')).href);
const stub = {
    name: 'stub',
    setup(build) {
        build.onResolve({ filter: /\/supabaseAuth$/ }, () => ({ path: 'auth', namespace: 'stub' }));
        build.onResolve({ filter: /\/elements$/ }, () => ({ path: 'elements', namespace: 'stub' })); // no Pixi here
        build.onResolve({ filter: /\/components$/ }, () => ({ path: 'components', namespace: 'stub' }));
        build.onLoad({ filter: /.*/, namespace: 'stub' }, ({ path }) => ({
            contents: path === 'components' ? 'export class TextPlate {};' : path === 'auth' ? 'export const supabaseAccessToken = async () => "token"; export const supabaseSession = async () => null;' : 'export class Avatar {}; export const turnColour = () => "red";',
        }));
    },
};
await (esbuild.build ?? esbuild.default.build)({
    stdin: {
        contents: `export { watchInvites, privateTable } from './shared/social';
            export { TableShare } from './app/src/core/net/TableShare';
            export { joinTable } from './app/src/core/net/joinTable';
            export { MatchPanel } from './app/src/core/net/MatchPanel';
            export { beforePlay, chooseMode, sharedInvitation } from './app/src/onlinePlay';
            export { bindOpponents, roster, inviteOpponent } from './app/src/core/net/tableFriends';`,
        resolveDir: fileURLToPath(new URL('../', import.meta.url)), loader: 'ts',
    },
    bundle: true, format: 'iife', globalName: 'social', target: 'es2022', logLevel: 'error', plugins: [stub], outfile: process.argv[2],
});
