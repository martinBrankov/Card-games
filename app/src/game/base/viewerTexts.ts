/**
 * A game speaks to „you“: the player at the bottom. Somebody who watches sees the same game from that player's side, so
 * its short lines are said about them: „Твой ход“ → „Ход на Иво“, „Печелиш мача!“ → „Иво печели мача!“. Advice what
 * to do goes away. Pure text work: the games know nothing about it.
 */
const word = (pattern: string, flags = 'giu') => new RegExp(`(?<![\\p{L}])(?:${pattern})(?![\\p{L}])`, flags);

const ORDERS =
    'избери|докосни|хвърли|сложи|изтегли|посочи|премести|завърти|натисни|плъзни|плъзгай|играй|тегли|пусни|дръпни|прицели|вземи|постави|обяви|подай|отговори|влачи';
const ORDER_FIRST = new RegExp(`^(?:${ORDERS})(?![\\p{L}])`, 'iu');
const ORDER_AFTER = new RegExp(`\\s*[–·:-]\\s*(?:${ORDERS}|или)(?![\\p{L}]).*$`, 'iu');
/** „печелиш“ → „печели“; not the nouns that end alike. */
const NOUNS = new Set(['мариаш', 'ваш', 'наш', 'гараж']);
const VERB = /(?<![\p{L}])(\p{L}{2,}?)([аяие])ш(?![\p{L}])/giu;

/** What the page says instead of a line of the game; `name`: the player at the bottom, `NAME`: the same in capitals. */
export function forViewer(text: string, name: string, NAME = name.toUpperCase()): string {
    if (!/\p{L}/u.test(text)) return text;
    if (/^(?:ти|вие)$/iu.test(text)) return text === text.toUpperCase() ? NAME : name;
    if (/^твой (?:ход|ред|удар)(?!\p{L})/iu.test(text) || ORDER_FIRST.test(text)) return `Ход на ${name}`;
    if (/^твой сервис/iu.test(text)) return `Сервис на ${name}`;
    if (/^победа!?$/iu.test(text)) return `${name} печели!`;
    if (/^загуба!?$/iu.test(text)) return `${name} губи`;
    let said = text
        .replace(word('ние|вие'), name)
        .replace(word('те(?= \\{)'), (they) => (they === 'Те' ? 'Другите' : 'другите'))
        .replace(ORDER_AFTER, '')
        .replace(/^победа! /iu, `${name} печели! `)
        .replace(/ – победа!$/iu, ` – ${name} печели!`)
        .replace(/ – загуба$/iu, ` – ${name} губи`)
        .replace(/^твоят флот$/iu, `Флотът на ${name}`)
        .replace(/^твоята ръка /iu, `Ръката на ${name} `)
        .replace(/ е (?:твой|твоя|твое)(?!\p{L})/giu, ` е за ${name}`)
        .replace(/ са твои(?!\p{L})/giu, ` са за ${name}`)
        .replace(/твоите победи/giu, `победи на ${name}`)
        .replace(/ те улучи/giu, ` улучи ${name}`)
        .replace(/ ти даде мат/giu, ` даде мат на ${name}`)
        .replace(/ хода ти(?!\p{L})/giu, ` хода на ${name}`)
        .replace(word('теб'), name);
    const spoken = said.replace(VERB, (whole, stem: string, vowel: string) => (NOUNS.has(whole.toLowerCase()) ? whole : stem + vowel));
    // a verb first and nobody named: the player does it
    const subject = spoken !== said && !word('ти').test(said) && /^\p{Lu}/u.test(said) && firstChanged(said, spoken);
    said = spoken.replace(word('ти'), name);
    return subject ? `${name} ${said[0].toLowerCase()}${said.slice(1)}` : said;
}

const firstChanged = (a: string, b: string) => a.split(/[^\p{L}]/u)[0] !== b.split(/[^\p{L}]/u)[0];
