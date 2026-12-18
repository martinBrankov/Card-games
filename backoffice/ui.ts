/** DOM helpers of the backoffice: elements, buttons, form fields, the one dialog and the status toast. */

export const modal = document.getElementById('modal') as HTMLDialogElement;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
}

export function button(label: string, action: () => void, css = '') {
    const node = el('button', label, css);
    node.type = 'button';
    node.onclick = action;
    return node;
}

export function field(title: string, input: HTMLElement) {
    const label = el('label', title);
    label.append(input);
    return label;
}

/** A form in the dialog; `apply` runs on submit (after the browser's own validation), then it closes. `extra` goes before „Отказ“. */
export function form(title: string, fields: HTMLElement[], apply: () => void, action = 'Запази', extra: HTMLElement[] = []) {
    const editor = el('form');
    const actions = el('div', '', 'actions');
    const submit = el('button', action, 'primary');
    actions.append(...extra, button('Отказ', () => modal.close()), submit);
    editor.append(el('h2', title), ...fields, actions);
    editor.onsubmit = event => {
        event.preventDefault();
        apply();
        modal.close();
    };
    modal.replaceChildren(editor);
    modal.showModal();
}

let toastTimer = 0;
/** A short message at the bottom of the screen for 6 s. */
export function notify(message: string) {
    const output = document.querySelector('output')!;
    clearTimeout(toastTimer);
    output.textContent = message;
    toastTimer = window.setTimeout(() => { output.textContent = ''; }, 6000);
}
