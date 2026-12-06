/** „Бесеница“ logic: patterns, hits, misses, win, loss, streak, word choice, the machine, the word lists. Run with `node tools/check/logic.mjs hangman`. */
import { HangmanLogic } from '../../../src/game/hangman/HangmanLogic';
import { DEFAULT_HANGMAN_CONFIG } from '../../../src/game/hangman/config';
import { createContext, guess, newWord } from '../../../src/game/hangman/moves';
import { ALPHABET, isLetter, lettersOf, pattern, pickWord } from '../../../src/game/hangman/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const words = DEFAULT_HANGMAN_CONFIG.words;

check('the alphabet has 30 letters', [...ALPHABET].length === 30);
const all = Object.values(words).flat();
const bad = all.filter((w) => ![...w].every((ch) => isLetter(ch) || ch === ' ' || ch === '-'));
check('every word uses only the 30 letters (and spaces)', bad.length === 0, bad.join(', '));
check('no word twice', new Set(all).size === all.length);
check('7 categories, 20+ words each', Object.keys(words).length === 7 && Object.values(words).every((l) => l.length >= 20), `${all.length} words`);
check('the pattern keeps spaces', pattern('ВЕЛИКО ТЪРНОВО', ['О']).join('') === '_____О ____О_О');
check('letters to guess', lettersOf('БАНИЦА').length === 5);

const ctx = createContext({ words, word: { word: 'КОТКА', category: 'Животни' } });
{
    const hit = guess(ctx, 'к');
    check('a hit (any case) shows the letter everywhere', hit.events[0]?.type === 'hit' && hit.events[0].count === 2 && pattern(hit.context.word, hit.context.guessed).join('') === 'К__К_');
    check('the same letter twice changes nothing', guess(hit.context, 'К').context === hit.context);
    const miss = guess(ctx, 'Я');
    check('a miss counts', miss.events[0]?.type === 'miss' && miss.context.wrong === 1);
    let c = ctx;
    for (const ch of 'КОТА') c = guess(c, ch).context;
    check('all letters → won, the streak grows', c.wins === 1 && c.streak === 1);
    let l = ctx;
    const events: string[] = [];
    for (const ch of 'БВГДЕЖЗ') {
        const step = guess(l, ch);
        l = step.context;
        events.push(...step.events.map((e) => e.type));
    }
    check('7 misses → lost, the streak ends', events.includes('lost') && l.losses === 1 && l.streak === 0 && l.wrong === 7);
    check('no guesses after the end', guess(l, 'К').context === l);
    const next = newWord(c, words, seeded(2));
    check('a new word keeps the score and clears the guesses', next.context.wins === 1 && next.context.guessed.length === 0 && next.context.wrong === 0 && next.context.word !== 'КОТКА');
}
{
    const recent: string[] = [];
    const random = seeded(11);
    for (let i = 0; i < 30; i++) recent.push(pickWord(words, recent, random).word);
    check('30 words in a row without a repeat', new Set(recent).size === 30);
}
{
    const logic = new HangmanLogic();
    const seen: string[] = [];
    for (const type of ['started', 'won', 'lost'] as const) logic.on$(type).subscribe(() => seen.push(type));
    logic.start({ words, word: { word: 'ДЪГА', category: 'Природа' } });
    const tag = () => (['playing', 'won', 'lost'] as const).find((t) => logic.snapshot?.hasTag(t));
    check('starts playing', tag() === 'playing' && seen[0] === 'started');
    for (const ch of 'ДЪГА') logic.send({ type: 'GUESS', letter: ch });
    check('guessing the word → won', tag() === 'won' && seen.includes('won'));
    logic.send({ type: 'NEW_GAME' });
    check('NEW_GAME: another word, playing', tag() === 'playing' && logic.snapshot!.context.word !== 'ДЪГА' && logic.snapshot!.context.wins === 1);
    for (const ch of ALPHABET) if (tag() === 'playing' && !logic.snapshot!.context.word.includes(ch)) logic.send({ type: 'GUESS', letter: ch });
    check('wrong letters → lost', tag() === 'lost');
    logic.stop();
}

if (failures) {
    console.error(`✗ hangman.sim.ts: ${failures} failed`);
    process.exit(1);
}
console.log('✓ hangman.sim.ts: all passed');
