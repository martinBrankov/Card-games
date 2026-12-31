import { setupPopup } from '../../../../shared/social';

export interface PanelButton {
    text: string;
    primary?: boolean;
    /** The question stays open: only this button is spent. */
    stays?: boolean;
    /** Not yet: there are not enough players. */
    disabled?: boolean;
    work(): void;
}

export interface QuestionLook {
    /** Closed by this name only (`close(name)`); a question of the same name that is open changes in place. */
    name?: string;
    busy?: boolean;
    content?: HTMLElement[];
    /** The time to answer, shown in the last line; then the question goes away. */
    ms?: number;
    countdown?(seconds: number): string;
}

/** Shared multiplayer questions and non-blocking table notices. */
export class TablePanel {
    private dialog: HTMLDialogElement | null = null;
    private card?: HTMLElement;
    private name = '';
    private status?: HTMLElement;
    private clock?: ReturnType<typeof setInterval>;
    /** One place for the lines of every panel of the page. */
    private readonly notes = document.querySelector('.table-notes') ?? document.createElement('div');
    private readonly lines = new Map<string, { node: HTMLElement; timer?: ReturnType<typeof setTimeout> }>();

    constructor() {
        this.notes.className = 'table-notes';
        this.notes.setAttribute('role', 'status');
        document.body.append(this.notes);
    }

    ask(title: string, text: string, buttons: PanelButton[], look: QuestionLook = {}): void {
        if (!this.dialog || !look.name || look.name !== this.name) this.open(title);
        this.name = look.name ?? '';
        clearInterval(this.clock);
        const dialog = this.dialog!;
        const card = this.card!;
        card.replaceChildren();
        this.say('');
        dialog.querySelector('h2')!.textContent = title;
        if (text) {
            const message = document.createElement('p');
            message.textContent = text;
            card.append(message);
        }
        if (look.content?.length) {
            const roster = document.createElement('div');
            roster.className = 'match-roster';
            roster.append(...look.content);
            card.append(roster);
        }
        if (look.busy) {
            const spinner = document.createElement('div');
            spinner.className = 'table-spinner';
            card.append(spinner);
        }
        for (const { text: label, primary, stays, disabled, work } of buttons) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = primary ? 'mode-choice gold' : 'mode-choice';
            button.textContent = label;
            button.disabled = Boolean(disabled);
            button.onclick = () => {
                if (stays) button.disabled = true;
                else if (this.dialog === dialog) this.close();
                work();
            };
            card.append(button);
        }
        if (look.ms !== undefined) {
            const end = Date.now() + look.ms;
            const clock = document.createElement('p');
            clock.className = 'match-clock';
            const step = () => {
                const left = Math.ceil((end - Date.now()) / 1000);
                if (left <= 0 && this.dialog === dialog) return this.close();
                clock.textContent = look.countdown?.(left) ?? String(left);
            };
            step();
            this.clock = setInterval(step, 250);
            card.append(clock);
        }
    }

    private open(title: string): void {
        this.close();
        const { dialog, content, note } = setupPopup(title, 'МУЛТИПЛЕЪР');
        dialog.classList.add('table-question');
        // Only a server event, timeout or explicit answer can dismiss this question.
        dialog.oncancel = event => event.preventDefault();
        dialog.querySelector('.setup-panel')!.classList.add('mode-card');
        note.className = 'mode-note';
        this.status = note;
        this.card = content;
        this.dialog = dialog;
    }

    /** One line in the open question. */
    say(text: string): void {
        if (this.status) this.status.textContent = text;
    }

    /** `name`: only that question. */
    close(name?: string): void {
        if (name !== undefined && name !== this.name) return;
        clearInterval(this.clock);
        this.dialog?.close();
        this.dialog?.remove();
        this.status = undefined;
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

    /** A note with the seconds left. */
    countdown(text: string, ms: number, slot: string): void {
        const end = Date.now() + ms;
        const step = () => {
            const left = Math.ceil((end - Date.now()) / 1000);
            if (left <= 0) return this.note(null, slot);
            this.note(`${text} ${left} сек.`, slot);
            this.lines.get(slot)!.timer = setTimeout(step, 1000);
        };
        this.note(null, slot);
        step();
    }

    destroy(): void {
        this.close();
        for (const slot of [...this.lines.keys()]) this.note(null, slot);
        if (!this.notes.childElementCount) this.notes.remove();
    }
}
