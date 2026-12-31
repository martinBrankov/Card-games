import { CHOICE_MS } from './meeting';

/** One player whose time ran out, while the others say whether they get more. */
interface Question {
    late: string;
    name: string;
    people: string[];
    /** Who has not answered yet: people and bot-players. */
    asked: Set<string>;
    until: number;
    timers: ReturnType<typeof setTimeout>[];
    done(yes: boolean): void;
}

/** What a bot-player decides, and when: like a person, not at once and not always the same. */
const GUEST_YES = 0.5;
const GUEST_MS = [2_000, 9_000];

/**
 * The time of a move ran out: before the player loses, everybody else who plays is asked whether they get the same time
 * once more. All have to agree; one refusal, or no answer in `CHOICE_MS`, and the player loses. It may happen again and
 * again. The table stands still meanwhile (the server of the game sees to it).
 *
 * To the players: `match:late` (`{ name, own, ms }`: the question, or for the late one that the others are asked),
 * `match:more` (`{ name, own, yes }`: the answer). From a player: `match:more` (`{ yes }`).
 */
export class MoreTime<Table> {
    private readonly questions = new Map<Table, Question>();

    constructor(
        private readonly tell: (id: string, type: string, payload: unknown) => void,
        private readonly pace = 1,
        private readonly random: () => number = Math.random
    ) {}

    /** `guests`: bot-players without a connection of their own. False: there is nobody to ask, the time is simply over. */
    ask(table: Table, late: { id: string; name: string }, people: string[], done: (yes: boolean) => void, guests: string[] = []): boolean {
        if (this.questions.has(table)) return true;
        if (!people.length && !guests.length) return false;
        const ms = CHOICE_MS * this.pace;
        const question: Question = {
            late: late.id, name: late.name, people, asked: new Set([...people, ...guests]), until: Date.now() + ms, done,
            timers: [setTimeout(() => this.settle(table, false), ms)],
        };
        this.questions.set(table, question);
        const [soon, slow] = GUEST_MS;
        for (const id of guests)
            question.timers.push(setTimeout(() => this.answer(table, id, this.random() < GUEST_YES), (soon + this.random() * (slow - soon)) * this.pace));
        for (const id of [late.id, ...people]) this.remind(table, id);
        return true;
    }

    /** The player whose time ran out at this table; undefined: nobody is asked about anybody. */
    late(table: Table): string | undefined {
        return this.questions.get(table)?.late;
    }

    answer(table: Table, id: string, yes: boolean): void {
        const question = this.questions.get(table);
        if (!question?.asked.delete(id)) return;
        if (!yes) this.settle(table, false);
        else if (!question.asked.size) this.settle(table, true);
    }

    /** The question once more, for a page that opened anew. */
    remind(table: Table, id: string): void {
        const question = this.questions.get(table);
        const own = question?.late === id;
        if (!question || (!own && !question.asked.has(id))) return;
        this.tell(id, 'match:late', { name: question.name, own, ms: Math.max(0, question.until - Date.now()) });
    }

    /** Nobody has to answer any more: somebody left and the game is decided, or the table is gone. */
    cancel(table: Table): void {
        this.close(table, false);
    }

    dispose(): void {
        for (const { timers } of this.questions.values()) timers.forEach(clearTimeout);
        this.questions.clear();
    }

    private settle(table: Table, yes: boolean): void {
        this.close(table, yes)?.done(yes);
    }

    private close(table: Table, yes: boolean): Question | undefined {
        const question = this.questions.get(table);
        if (!question) return;
        question.timers.forEach(clearTimeout);
        this.questions.delete(table);
        for (const id of new Set([question.late, ...question.people])) this.tell(id, 'match:more', { name: question.name, own: id === question.late, yes });
        return question;
    }
}
