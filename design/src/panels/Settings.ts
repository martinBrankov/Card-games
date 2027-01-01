import type { DesignStore } from '../model/DesignStore';
import { BRANCH, DOC_PATH, REPO, getToken, setToken } from '../model/github';
import { h, toast } from './dom';

const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new';

/** Settings dialog: GitHub token (to save into the repo), the changes as text for the agent, drop unsaved edits. */
export function openSettings(store: DesignStore, reason?: string): void {
    const token = h('input', { type: 'password', placeholder: 'github_pat_…', autocomplete: 'off', value: getToken() ?? '' });
    const close = () => dialog.remove();
    const dialog: HTMLDivElement = h(
        'div',
        { class: 'dialog-back', onclick: (e) => e.target === dialog && close() },
        h(
            'div',
            { class: 'dialog' },
            h('h3', {}, 'Настройки'),
            reason ? h('p', { class: 'warn' }, reason) : null,
            h('label', { class: 'block' }, 'GitHub токен', token),
            h(
                'p',
                { class: 'small muted' },
                'Записът прави commit на ',
                h('code', {}, DOC_PATH),
                ` в ${REPO} (${BRANCH}). Направи fine-grained токен: Repository access → само Card-games, Permissions → Contents: Read and write. `,
                h('a', { href: TOKEN_URL, target: '_blank', rel: 'noopener' }, 'Създай токен ↗'),
                ' Токенът стои само в този браузър.',
            ),
            h('button', { class: 'wide', onclick: () => void copyForAgent(store, dialog) }, '📋 Копирай промените за агента (за чата)'),
            h('p', { class: 'small muted' }, `Данните са от: ${store.source === 'github' ? 'GitHub (пресни)' : 'сайта (може да са с няколко минути по-стари)'}`),
            h(
                'div',
                { class: 'row-buttons' },
                h(
                    'button',
                    {
                        class: 'primary',
                        onclick: () => {
                            const changed = (token.value.trim() || null) !== getToken();
                            setToken(token.value.trim() || null);
                            close();
                            if (changed) {
                                // after the reload the tool connects and saves what is waiting (main.ts)
                                try {
                                    sessionStorage.setItem('design.saveAfterReload', '1');
                                } catch {
                                    /* then the user presses „Запази“ */
                                }
                                location.reload();
                            }
                        },
                    },
                    'Запази',
                ),
                h('button', { onclick: close }, 'Отказ'),
                store.isDirty
                    ? h('button', { class: 'danger', onclick: () => confirm('Да върна ли всичко както е в репото? Незаписаните премествания и промени ще се изгубят.') && (store.discard(), close(), location.reload()) }, '↺ Върни всичко (незаписаното)')
                    : null,
            ),
        ),
    );
    document.body.append(dialog);
}

/**
 * Every change and scene (without pictures), unsaved ones too, as text to paste in the chat with the agent:
 * a way to hand the work over without a GitHub token.
 */
async function copyForAgent(store: DesignStore, dialog: HTMLElement): Promise<void> {
    const { frames, changes, scenes } = store.current;
    const withoutPictures = scenes.map(({ imageData: _picture, ...scene }) => scene);
    const text = `Промени от дизайн тула (design.json):\n${JSON.stringify({ version: 1, frames, changes, scenes: withoutPictures })}`;
    try {
        await navigator.clipboard.writeText(text);
        toast('Копирано. Постави го в чата с агента.');
    } catch {
        const area = h('textarea', { rows: 8, readonly: true });
        area.value = text;
        dialog.firstElementChild?.append(h('p', { class: 'small' }, 'Копирай текста ръчно (задръж → Избери всичко → Копирай):'), area);
        area.select();
    }
}
