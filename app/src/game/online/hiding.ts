/** A card nobody watching may know: it has a made-up face and is drawn from its back. */
export interface FaceDown {
    hidden?: boolean;
}

/**
 * Hidden cards. A player gets the whole data of the game with every card they may not see replaced by another hidden
 * one: each hand and the deck keep their size, but not what is in them. The replacement (a permutation of the hidden
 * cards) stays the same from view to view, so a face-down card keeps its made-up face until it is really turned.
 */
export interface Hiding {
    /** The key of a card (the default knows `{ rank, suit }` and cards with an `id`), null for anything else. */
    key?(value: any): string | null;
    /** The cards this player sees now: any values that contain them (their hand, the trick, shown hands …). */
    seen(context: any, events: any[]): unknown[];
    /** Fields that look like a card but only name one (the suit and rank asked for): everybody sees them as they are. */
    named?: readonly string[];
}

export const cardKey = (value: any): string | null =>
    typeof value.suit === 'string' && typeof value.rank === 'string' ? (typeof value.id === 'string' ? value.id : value.rank + value.suit) : null;

export class Mask {
    private readonly faces = new Map<string, any>();
    private readonly key: (value: any) => string | null;

    /** `marked`: the hidden cards say that they are (`FaceDown`), for somebody who watches and has no hand of their own. */
    constructor(private readonly hiding: Hiding, private readonly random: () => number, private readonly marked = false) {
        this.key = hiding.key ?? cardKey;
    }

    /**
     * The context and the events without what this player may not know. `others`: the same change as every other player
     * gets it – then only what all of them see stays open (for somebody who watches).
     */
    apply<T extends { context: any; events: any[] }>(view: T, others: readonly { context: any; events: any[] }[] = []): T {
        const all = new Map<string, any>();
        this.collect([view.context, view.events], all);
        const seen = this.seenIn(view);
        for (const theirs of others.map((other) => this.seenIn(other))) for (const key of [...seen.keys()]) if (!theirs.has(key)) seen.delete(key);
        for (const [key, card] of all) if (!this.faces.has(key)) this.faces.set(key, card);
        // what is seen shows its own face; whoever wore that face gets the one it had
        const hidden = [...this.faces.keys()].filter((key) => !seen.has(key));
        for (const [key, card] of seen) {
            const wears = this.faces.get(key);
            if (this.key(wears) === key) continue;
            for (const [other, face] of this.faces) if (this.key(face) === key) this.faces.set(other, wears);
            this.faces.set(key, card);
        }
        // a hidden card with its own face (new here, or turned face down again) swaps with another hidden one
        if (hidden.length > 1) {
            for (const key of hidden) {
                const face = this.faces.get(key);
                if (this.key(face) !== key) continue;
                let other = key;
                while (other === key) other = hidden[Math.floor(this.random() * hidden.length)];
                this.faces.set(key, this.faces.get(other));
                this.faces.set(other, face);
            }
        }
        this.shown = seen;
        return { ...view, context: this.cover(view.context), events: this.cover(view.events) };
    }

    private shown = new Map<string, any>();

    private seenIn({ context, events }: { context: any; events: any[] }): Map<string, any> {
        const seen = new Map<string, any>();
        this.collect(this.hiding.seen(context, events), seen);
        return seen;
    }

    private collect(value: any, into: Map<string, any>): void {
        if (!value || typeof value !== 'object') return;
        const key = Array.isArray(value) ? null : this.key(value);
        if (key !== null) into.set(key, value);
        else for (const [name, inner] of Object.entries(value)) if (!this.hiding.named?.includes(name)) this.collect(inner, into);
    }

    private cover(value: any): any {
        if (!value || typeof value !== 'object') return value;
        if (Array.isArray(value)) return value.map((v) => this.cover(v));
        const key = this.key(value);
        if (key !== null) {
            const face = this.faces.get(key) ?? value;
            return this.marked && !this.shown.has(key) ? { ...face, hidden: true } : face;
        }
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, this.hiding.named?.includes(k) ? v : this.cover(v)]));
    }
}
