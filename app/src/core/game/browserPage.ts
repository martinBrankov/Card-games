import { Observable, fromEvent, map, share } from 'rxjs';
import type { GameKey, GamePage, GameStorage } from '../../game/base/GameStorage';

/** `localStorage`, never throwing (private browsing, a full disk, no page at all). */
export const browserStorage: GameStorage = {
    get(key) {
        try {
            return globalThis.localStorage?.getItem(key) ?? null;
        } catch {
            return null;
        }
    },
    set(key, value) {
        try {
            if (value === null) globalThis.localStorage?.removeItem(key);
            else globalThis.localStorage?.setItem(key, value);
        } catch {
            // nothing to keep it in
        }
    },
};

/** The browser page as a game sees it (`GamePage`): its address, its visibility, its keys. */
export function browserPage(): GamePage {
    const doc = globalThis.document as Document | undefined;
    const location = globalThis.location as Location | undefined;
    const params = new URLSearchParams(location?.search ?? '');
    const hidden$ = doc ? fromEvent(doc, 'visibilitychange').pipe(map(() => doc.hidden), share()) : new Observable<boolean>();
    const keys$ = doc
        ? fromEvent<KeyboardEvent>(globalThis as unknown as Window, 'keydown').pipe(
            map((e): GameKey => ({
                key: e.key,
                code: e.code,
                repeat: e.repeat,
                modified: e.ctrlKey || e.metaKey || e.altKey,
                handled: () => e.preventDefault(),
            })),
            share(),
        )
        : new Observable<GameKey>();
    return {
        url: location ? `${location.origin}${location.pathname}` : '',
        param: (name) => params.get(name),
        get hidden() {
            return doc?.hidden ?? false;
        },
        hidden$,
        keys$,
        async copy(text) {
            try {
                await globalThis.navigator?.clipboard?.writeText(text);
                return Boolean(globalThis.navigator?.clipboard);
            } catch {
                return false;
            }
        },
    };
}
