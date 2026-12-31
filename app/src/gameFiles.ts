import { download, gameNeeds, megabytes, NATIVE_APP } from '../../shared/appFiles';
import { setupPopup } from '../../shared/social';

/** From here on the player is asked first (mobile data). */
const ASK_BYTES = 10e6;

/** One window over the loader with a text and buttons; resolves with the pressed one. */
function choose(name: string, text: string, buttons: string[], lobby: URL, retryOnline = false): Promise<string> {
    const { dialog, content, button, note } = setupPopup(name, 'СВАЛЯНЕ');
    dialog.oncancel = (e) => e.preventDefault();
    note.textContent = text;
    return new Promise((resolve) => {
        const answer = (choice: string) => {
            removeEventListener('online', again);
            dialog.close();
            resolve(choice);
        };
        const again = () => answer(buttons[0]);
        if (retryOnline) addEventListener('online', again);
        content.append(note, ...buttons.map((label, i) => button(label, () => answer(label), !i)), button('Към лобито', () => location.assign(lobby)));
    });
}

/** In the mobile app: the pictures of a game that is not inside it, before its first start. On the site nothing. */
export async function gameFiles(id: string, name: string, lobby: URL): Promise<void> {
    if (!NATIVE_APP) return;
    const loader = [...(document.getElementById('game-loader')?.childNodes ?? [])].reverse().find((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
    const loading = loader?.textContent ?? '';
    for (let asked = false; ; ) {
        const need = await gameNeeds(id, true);
        if (!need.missing.length) break;
        const size = megabytes(need.bytes);
        if (!need.room) {
            await choose(name, `На телефона няма място. Освободи поне ${size}.`, ['Опитай пак'], lobby);
            continue;
        }
        if (!navigator.onLine) {
            await choose(name, `За първото пускане на играта е нужен достъп до интернет (${size}). После се играе и без него.`, ['Опитай пак'], lobby, true);
            continue;
        }
        if (!asked && need.bytes >= ASK_BYTES) await choose(name, `Играта ще свали ${size}. Само първия път.`, ['Свали'], lobby);
        asked = true;
        try {
            await download(need, (bytes) => {
                if (loader) loader.textContent = `Сваляне ${Math.round(bytes / 1e6)} / ${size}`;
            });
        } catch {
            await choose(name, 'Свалянето прекъсна. Провери интернета и опитай пак.', ['Опитай пак'], lobby, true);
        }
    }
    if (loader) loader.textContent = loading;
}
