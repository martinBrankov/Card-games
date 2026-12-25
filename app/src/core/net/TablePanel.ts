export interface PanelButton {
    text: string;
    primary?: boolean;
    work(): void;
}

/**
 * What the page says over a game at a table of the server: a question with buttons (`.mode-dialog`, as „Как ще
 * играеш?“) and one-line notes that do not stop the game. Plain DOM: it is there before the game's own scene.
 */
export class TablePanel {
    private dialog: HTMLElement | null = null;
    private readonly notes = document.createElement('div');
    private readonly lines = new Map<string, { node: HTMLElement; timer?: ReturnType<typeof setTimeout> }>();

    constructor() {
        this.notes.className = 'table-notes';
        this.notes.setAttribute('role', 'status');
        document.body.append(this.notes);
    }

    ask(title: string, text: string, buttons: PanelButton[], busy = false): void {
        this.close();
        const dialog = document.createElement('div');
        dialog.className = 'mode-dialog';
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-label', title);
        const card = document.createElement('div');
        card.className = 'mode-card';
        const heading = document.createElement('h1');
        heading.textContent = title;
        const message = document.createElement('p');
        message.textContent = text;
        card.append(heading, message);
        if (busy) {
            const spinner = document.createElement('div');
            spinner.className = 'table-spinner';
            card.append(spinner);
        }
        for (const { text: label, primary, work } of buttons) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = primary ? 'mode-choice primary' : 'mode-choice';
            button.textContent = label;
            button.onclick = () => {
                if (this.dialog === dialog) this.close();
                work();
            };
            card.append(button);
        }
        dialog.append(card);
        document.body.append(dialog);
        this.dialog = dialog;
    }

    close(): void {
        this.dialog?.remove();
        this.dialog = null;
    }

    /** One line at the top (one per `slot`); null takes it away. */
    note(text: string | null, slot: string, ms?: number): void {
        const old = this.lines.get(slot);
        clearTimeout(old?.timer);
        if (text === null) {
            old?.node.remove();
            this.lines.delete(slot);
            return;
        }
        const node = old?.node ?? this.notes.appendChild(document.createElement('div'));
        node.textContent = text;
        this.lines.set(slot, { node, timer: ms ? setTimeout(() => this.note(null, slot), ms) : undefined });
    }

    /** A note with the seconds left, shown in the last `from` ms. */
    countdown(text: string, ms: number, slot: string, from = ms): void {
        const end = Date.now() + ms;
        const step = () => {
            const left = Math.ceil((end - Date.now()) / 1000);
            if (left <= 0) return this.note(null, slot);
            this.note(`${text} ${left} сек.`, slot);
            this.lines.get(slot)!.timer = setTimeout(step, 1000);
        };
        this.note(null, slot);
        if (ms <= from) return step();
        // a line that is not there yet still has its timer
        const node = document.createElement('div');
        this.lines.set(slot, { node, timer: setTimeout(() => (this.notes.append(node), step()), ms - from) });
    }

    destroy(): void {
        this.close();
        for (const slot of [...this.lines.keys()]) this.note(null, slot);
        this.notes.remove();
    }
}
