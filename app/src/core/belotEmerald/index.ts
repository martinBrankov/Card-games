import { inviteOpponent } from '../net/tableFriends';
import type { AnyGame } from '../game/launch';
import type { Stage } from '../Stage';
import type { BelotGame, BelotTable } from '../../game/belot/BelotGame';
import type { BelotQuestion } from '../../game/belot/BelotOnline';
import type { Seat, Call } from '../../game/belot/rules';
import { cardCode } from '../../components';
import { card, icon, label, rank, ranks, suit, suits, suitNames, symbol } from './cards';
import template from './table.html?raw';
import css from './table.css?inline';
import './fonts.css';
import { belotColours } from '../cardTable';
import { panoramaOf } from './adventure';
import { inColours } from './sharedTable';
import { emeraldPortraits, loadEmeraldFonts } from '../emeraldPack';

const positions: Seat[] = ['south', 'west', 'north', 'east'];
const bids: Call[] = ['C', 'D', 'H', 'S', 'NT', 'AT'];
const callName = (call: Call) => suitNames[bids.indexOf(call)] ?? ({ PASS: 'Пас', DOUBLE: 'Контра', REDOUBLE: 'Реконтра' } as Record<string, string>)[call];
/** Somebody only watches this table. */
const watched = (table: BelotTable | undefined) => table?.watched !== undefined;
/** The two teams; for a viewer by one player of each. */
const sides = (table: BelotTable | undefined): [string, string] => watched(table) ? [short(table!.names.south), short(table!.names.west)] : ['Ние', 'Те'];
const short = (name: string) => escape(name.length > 8 ? name.slice(0, 7) + '…' : name);
const teamName = (table: BelotTable | undefined, seat: Seat) => sides(table)[table?.team[seat] === 'us' ? 0 : 1];
const pair = (points: BelotTable['points']) => [points.us, points.them];
const order = (code: string) => 'SHDC'.indexOf(suit(code)) * 10 + ranks.indexOf(rank(code));
const escape = (text: string) => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
type Action = [string, () => void, string?];
const tab = (title: string, values: (string | number)[]) =>
    '<div class="tab"><span>' + title + '</span><span>' + values[0] + '</span><span>' + values[1] + '</span></div>';
/** The time of a turn as a ring round the portrait or a bar over the bids: it runs from what is left of it now. */
type Clock = NonNullable<BelotTable['clock']>;
/** When a clock of the table is over: the same one may be drawn again later. */
const ends = new WeakMap<Clock, number>();
const endOf = (clock: Clock) => {
    if (!ends.has(clock)) ends.set(clock, Date.now() + clock.left);
    return ends.get(clock)!;
};
const running = (clock: Clock) => 'style="animation-duration:' + clock.total + 'ms;animation-delay:' + (endOf(clock) - Date.now() - clock.total) + 'ms"';
const secondsLeft = (end: number) => String(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
/** The seconds left, kept up by the table (`[data-end]`). */
const seconds = (clock: Clock) => '<b class="seconds" data-end="' + endOf(clock) + '">' + secondsLeft(endOf(clock)) + '</b>';
const ring = (clock: BelotTable['clock']) => clock ?
    '<svg class="clock" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" pathLength="100" ' + running(clock) + '/></svg>' + seconds(clock) : '';

export function mountEmerald(instance: AnyGame, stage: Stage, share?: ()=>void) {
    const game = instance as BelotGame;
    const play = document.getElementById('play')!;
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    const colours = belotColours();
    const hex = (color: number) => '#' + color.toString(16).padStart(6, '0');
    const [top, middle, bottom] = colours.dialog.map(hex);
    const vars = { light: colours.light, mid: colours.mid, dark: colours.dark, panel: hex(colours.panel), dialog: `${top},${middle} 62%,${bottom}` };
    for (const [key, value] of Object.entries(vars)) host.style.setProperty('--' + key, value);
    root.innerHTML = '<style>' + css + '</style>' + inColours(template, colours);
    // the portraits and fonts come from the emerald asset pack
    void loadEmeraldFonts();
    void emeraldPortraits().then(url => host.style.setProperty('--portraits', 'url("' + url + '")'));
    // the menu's picture, as in the other games' dialogs; without it the spade stays
    const art = new Image();
    art.onload = () => {
        host.style.setProperty('--panorama', 'url("' + new URL(art.src, location.href).href + '")');
        root.querySelector('#modal')!.classList.add('illustrated');
    };
    art.src = panoramaOf('belot');
    const $ = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    const modal = $('#modal') as HTMLDialogElement;
    const panel = $('#panel');
    const mute = document.getElementById('mute')!;
    const full = document.getElementById('fullscreen')!;
    const nav = document.getElementById('play-controls')!;
    const back = document.getElementById('back') as HTMLAnchorElement;
    const signal = new AbortController();
    let state: BelotTable | undefined;
    let rounds: number[][] = [];
    let noticeTimer = 0;
    /** The notice on the table stays until the next table. */
    let held = false;
    let pendingResults = false;
    let advanceOnClose = false;
    /** The online side's question is open: closing it is an answer too. */
    let asking = false;
    const teams = () => tab('Отбор', sides(state));
    const name = (seat: Seat) => seat === 'south' && !watched(state) ? 'Ти' : escape(state?.names[seat] ?? '');
    const contractName = () => {
        const c = state?.contract;
        return c ? callName(c.bid) + (c.multiplier > 1 ? ' ×' + c.multiplier : '') : 'Обявяване';
    };

    /** A short line over the table; `stay`: until the next table. */
    function notice(message: string, stay = false) {
        clearTimeout(noticeTimer);
        $('#notice').textContent = message;
        held = stay;
        if (!stay) noticeTimer = window.setTimeout(() => $('#notice').textContent = '', 1650);
    }
    function answer(value: string) {
        asking = false;
        modal.close();
        game.commands.emit('answer', value);
    }
    function close() {
        if (!modal.open) return;
        if (asking) return answer('back');
        modal.close();
        if (pendingResults) return results();
        if (advanceOnClose && state?.phase === 'handOver') game.commands.emit('act', 'NEXT_HAND');
    }
    function show(title: string, body: string, actions: Action[], handSummary = false) {
        advanceOnClose = handSummary;
        panel.innerHTML = '<button class="close" aria-label="Затвори">' + icon('close') + '</button>' +
            '<svg viewBox="0 0 100 100"><use href="#mark"/></svg><h2>' + title + '</h2>' + body +
            actions.map(([text,,id],i) => '<button data-action="' + i + '" class="' + (i ? '' : 'primary') + '">' +
                (id ? icon(id) : '') + text + '</button>').join('');
        panel.onclick = e => {
            const button = (e.target as Element).closest('button');
            if (!button) return;
            if (button.classList.contains('close')) close();
            else actions[Number(button.dataset.action)][1]();
        };
        if (!modal.open) modal.showModal();
        modal.scrollTop = 0;
    }
    modal.oncancel = e => { e.preventDefault(); close(); };
    modal.onclick = e => { if (e.target === modal) close(); };
    function rules() {
        show('Как се играе', (state?.rules ?? '').split('\n').map(line => '<p>' + escape(line) + '</p>').join(''), [['Назад', menu]]);
    }
    function fullscreen() {
        if (full.hidden) return;
        full.click();
        const tip = document.getElementById('play-tip');
        if (tip?.classList.contains('show')) notice(tip.textContent ?? '');
    }
    function menu() {
        const items: Action[] = [['Продължи', close, 'play']];
        if (!state?.online) items.push(['Нова игра', () => {
            pendingResults = false;
            modal.close();
            rounds = [];
            state = undefined;
            game.commands.emit('restart');
        }, 'renew']);
        else if (state && !watched(state)) items.push(['Напусни масата', () => {
            pendingResults = false;
            modal.close();
            game.commands.emit('leave');
        }]);
        items.push(['Правила', rules, 'rules']);
        if (share) items.push(['Сподели за гледане',()=>{ close(); share(); },'share']);
        if (!full.hidden) items.push([full.title, () => { close(); fullscreen(); }, document.fullscreenElement ? 'shrink' : 'full']);
        items.push(['Към лобито', () => back.click(), 'home']);
        show('Белот', '', items);
    }
    function results() {
        if (!state) return;
        pendingResults = false;
        const end = state.phase === 'matchOver';
        const s = state.score;
        const rows = s ? tab('От карти', pair(s.cards)) + tab('Анонси', pair(s.declarations)) +
            tab('Белот', pair(s.belot)) + tab('Точки', pair(s.gamePoints)) : '';
        const actions: Action[] = [];
        if (end && !watched(state)) actions.push(['Нова игра', () => {
            modal.close();
            rounds = [];
            game.commands.emit('act', 'NEW_MATCH');
        }, 'renew']);
        if (!state.online) actions.push(['Взятки', tricks, 'history']);
        show(end ? (watched(state) ? 'Край на мача' : state.points.us > state.points.them ? 'Победа' : 'Загуба') : 'Край на раздаването',
            teams() + rows + tab('Общо', pair(state.points)) +
            (state.online && !end && !watched(state) ? '<p>Затвори, за да потвърдиш готовност. Раздаваме, когато всички са готови, най-късно след ' + Math.round((state.clock?.total ?? 20000) / 1000) + ' секунди.</p>' : ''),
            actions, !end);
    }
    const done = () => state?.phase === 'matchOver' || state?.phase === 'handOver';
    function tricks() {
        const totals = [0,0];
        const rows = [...(state?.taken ?? [])].reverse().map(t => {
            totals[t.team === 'us' ? 0 : 1] += t.points;
            return '<div class="line">' + t.trick.map(p => '<div class="mini">' + card(cardCode(p.card)) + '</div>').join('') +
                '<span>' + name(t.winner) + '<br><b>' + t.points + ' т.</b></span></div>';
        }).join('');
        show('Взятки', teams() + tab('От карти', totals) + (rows || '<p>Тук ще виждаш картите и точките след всяка завършена взятка.</p>'),
            [done() ? ['Резултати', results] : ['Към масата', close]], state?.phase === 'handOver');
    }
    $('#score').onclick = () => {
        if (!state) return;
        if (done()) return results();
        show('Резултат', teams() + rounds.map((r,i) => tab('Игра ' + (i+1), r)).join('') +
            tab('Общо', pair(state.points)) + '<p>Игра до 151 точки.' + (state.notes.south && !watched(state) ? ' Твоят рейтинг: ' + escape(state.notes.south) + '.' : '') + '</p>', state.online ? [] : [['Взятки', tricks, 'history']]);
    };
    $('#contract').onclick = () => {
        if (!state?.contract) return rules();
        const bidder = state.contract.bidder;
        show(contractName(), '<div class="line">Обявява <b>' + name(bidder) + '</b></div><div class="line">Отбор <b>' +
            teamName(state, bidder) + '</b></div><div class="line">Раздава <b>' + name(state.dealer) + '</b></div>', [['Правила', rules, 'rules']]);
    };
    $('#history').onclick = tricks;
    $('#hint').onclick = () => {
        if (done()) return results();
        if (!state?.playable.length || !state.contract) return notice('Изчакай своя ред');
        const suggested = root.querySelector('.mine.suggest');
        if (suggested) {
            suggested.classList.remove('suggest');
            return notice('');
        }
        game.commands.emit('suggest');
    };
    game.output.on('suggestion').subscribe(pick => {
        if (!pick) return notice('Изчакай своя ред');
        const code = cardCode(pick);
        $('[data-card="' + code + '"]')?.classList.add('suggest');
        notice('Предложение · ' + label(code));
    });
    $('#hand').onclick = e => {
        const code = (e.target as Element).closest('button')?.dataset.card;
        if (!code || !state?.playable.length) return;
        const choice = state.playable.find(c => cardCode(c) === code);
        if (!choice) return notice('Избери от осветените карти');
        notice('');
        game.commands.emit('play', choice);
    };
    $('#bids').onclick = e => {
        const call = (e.target as Element).closest('button')?.dataset.bid as Call | undefined;
        if (call && state?.bids.includes(call)) game.commands.emit('act', call);
    };

    function drawBids(t: BelotTable) {
        const bid = (id: Call, cls = '', body = callName(id)) =>
            '<button data-bid="' + id + '" class="' + cls + '" aria-label="' + callName(id) + '"' +
            (t.bids.includes(id) ? '' : ' disabled') + '>' + body + '</button>';
        const extra = t.bids.filter(id => id === 'DOUBLE' || id === 'REDOUBLE');
        $('main').classList.toggle('counter', !!extra.length);
        const title = t.bids.length ? 'Твоята обява' : t.turn ? name(t.turn) + ' обявява' : 'Раздаване…';
        const time = t.bids.length && t.clock ? '<i class="time" ' + running(t.clock) + '></i>' : '';
        $('#bids').innerHTML = '<strong>' + title + (time ? ' · ' + seconds(t.clock!) : '') + '</strong>' + time + '<div>' +
            suits.map(s => bid(s as Call, 'suit', symbol(s))).join('') + '</div><div>' +
            bid('PASS') + bid('NT') + bid('AT', 'primary') + '</div>' +
            (extra.length ? '<div class="extra">' + extra.map(c => bid(c)).join('') + '</div>' : '');
    }
    /** The question of the online side (bots in the free seats, back after the time ran out); null closes it. */
    function ask(question: BelotQuestion | null) {
        if (question) {
            show(escape(question.title), '<p>' + escape(question.message) + '</p>', question.buttons.map((b): Action => [escape(b.label), () => answer(b.value)]));
            asking = true;
        } else if (asking) {
            asking = false;
            modal.close();
        }
    }
    // Keep portrait nodes mounted across bids, tricks and online updates.
    const seats = positions.map((_, p) => {
        const node = document.createElement('div');
        node.className = 'seat p' + p;
        node.innerHTML = (p ? '<div class="fan"></div>' : '') +
            '<div class="portrait"><div class="face"></div></div>' +
            (p ? '<div class="name"></div>' : '');
        $('#seats').append(node);
        return node;
    });

    function drawSeats(t?: BelotTable) {
        seats.forEach((node, p) => {
            const seat = positions[p];
            const active = t?.turn === seat;
            node.classList.toggle('empty', !t);
            node.classList.toggle('active', active);
            const portrait = node.querySelector('.portrait')!;
            portrait.querySelectorAll('.clock, .seconds').forEach((el) => el.remove());
            if (t && active && t.clock) portrait.insertAdjacentHTML('beforeend', ring(t.clock));
            const dealer = portrait.querySelector('.dealer');
            if (t?.dealer !== seat) dealer?.remove();
            else if (!dealer) portrait.insertAdjacentHTML('beforeend', '<span class="dealer" title="Раздава">Р</span>');
            if (!p) return;
            if (t && location.search.includes('server=') && !location.search.includes('private=')) {
                const face = portrait as HTMLElement;
                face.style.pointerEvents = 'auto';
                face.onclick = () => inviteOpponent(t.names[seat] ?? '');
            }
            const fan = node.querySelector<HTMLElement>('.fan')!;
            const label = node.querySelector<HTMLElement>('.name')!;
            fan.hidden = label.hidden = !t;
            if (!t) return;
            const count = t.counts[seat];
            if (fan.childElementCount !== count) {
                fan.innerHTML = Array.from({length: count}, (_,i) =>
                    '<svg viewBox="0 0 100 144" style="transform:rotate(' + ((i-(count-1)/2)*8) + 'deg)"><use href="#back"/></svg>').join('');
            }
            label.classList.toggle('long', t.names[seat].length > 9);
            label.innerHTML = name(seat) + (t.notes[seat] ? '<small>' + escape(t.notes[seat]) + '</small>' : '');
        });
    }

    /** Online without a table (`clear`): four empty seats and what we wait for; else a line over the table that stays. */
    function standby({ text, clear }: { text: string; clear: boolean }) {
        if (!clear && state) return notice(text, true);
        state = undefined;
        rounds = [];
        if (modal.open && !asking) modal.close();
        notice('');
        $('main').classList.remove('bidding', 'counter');
        $('#bids').hidden = true;
        $('#score').innerHTML = '<span>Ние<b>0</b></span><span>Те<b>0</b></span>';
        $('#contract').innerHTML = '<b>Онлайн</b><small>4 играчи</small>';
        drawSeats();
        $('#center').innerHTML = $('#hand').innerHTML = '';
        $('#status').textContent = text;
    }
    function draw(t: BelotTable) {
        const prev = state;
        const wasDone = done();
        state = t;
        if (held) notice('');
        // Online the next deal comes by itself: the score goes away with it.
        if (t.online && wasDone && !done() && !asking) {
            pendingResults = false;
            modal.close();
        }
        const bidding = !watched(t) && (t.phase === 'bidding' || (t.phase === 'dealing' && !t.contract));
        $('main').classList.toggle('bidding', bidding);
        $('#bids').hidden = !bidding;
        if (bidding) drawBids(t);
        const [ours, theirs] = sides(t);
        $('#score').classList.toggle('people', watched(t));
        $('#score').innerHTML = '<span>' + ours + '<b>' + t.points.us + '</b></span><span>' + theirs + '<b>' + t.points.them + '</b></span>';
        const owner = t.contract?.bidder;
        $('#contract').innerHTML = '<b>' + contractName() + '</b><small>' +
            (owner ? teamName(t, owner) + ' · ' + name(owner) : (t.watched ?? t.hand.length) + ' карти') + '</small>';
        drawSeats(t);
        const collecting = t.collecting;
        // the trick that just left the table flies to whoever took it (the game worked it out: `taken`)
        const left = prev && t.taken.length > prev.taken.length ? t.taken[t.taken.length - 1] : null;
        if (left) {
            const dest = positions.indexOf(left.winner);
            for (const el of root.querySelectorAll<HTMLElement>('.played')) {
                el.style.top = ['87%','42%','12%','42%'][dest];
                el.style.left = ['50%','11%','50%','89%'][dest];
                el.style.opacity = '0';
                el.style.scale = '.4';
                window.setTimeout(() => el.remove(), 350);
            }
        } else {
            $('#center').innerHTML = t.trick.map(({seat,card:c},i) =>
                '<div aria-label="' + name(seat) + ' · ' + label(cardCode(c)) + '" class="played from' + positions.indexOf(seat) +
                (i >= (prev?.trick.length ?? 0) ? ' arrive' : '') + '">' + card(cardCode(c)) + '</div>').join('');
        }
        const hand = t.hand.map(cardCode).sort((a,b) => order(a)-order(b));
        const legal = t.playable.map(cardCode);
        if (t.watched) hand.push(...Array.from({ length: t.watched }, (_, i) => 'back' + i));
        // Keep surviving cards mounted so the fan can glide to its new spacing.
        const fan = $('#hand');
        const nodes = new Map(Array.from(fan.querySelectorAll('button'), el => [el.dataset.card!, el]));
        for (const [code,node] of nodes) if (!hand.includes(code)) node.remove();
        hand.forEach((code,i) => {
            const x = i - (hand.length-1)/2;
            const node = nodes.get(code) ?? document.createElement('button');
            if (!nodes.has(code)) {
                node.dataset.card = code;
                const back = code.startsWith('back');
                node.setAttribute('aria-label', back ? 'Карта' : label(code));
                node.innerHTML = back ? '<svg viewBox="0 0 100 144"><use href="#back"/></svg>' : card(code);
                fan.insertBefore(node,fan.children[i] ?? null);
            }
            node.className = 'mine' + (code.startsWith('back') ? ' back' : '') + (legal.length && !legal.includes(code) ? ' unavailable' : '');
            node.disabled = !legal.length;
            node.style.setProperty('--i', String(x));
            node.style.setProperty('--rise', String(.024*x*x-.115));
        });
        $('#status').textContent = done() ? 'Край на раздаването' : collecting ? (collecting === 'south' && !watched(t) ? 'Взимаш ти' : t.names[collecting] + ' взима') :
            t.turn === 'south' && !watched(t) ? 'Твой ред' : t.turn ? t.names[t.turn] + ' е на ход' : 'Раздаване…';
        // against people nobody looks at the tricks taken or gets advice
        $('#history').hidden = t.online;
        $('#hint').hidden = t.online && !done();
        $('#hint').innerHTML = icon(done() ? 'renew' : 'hint');
        $('#hint').setAttribute('aria-label', done() ? 'Резултати' : 'Подсказка');
        if (done() && !wasDone) {
            if (t.score) rounds.push(pair(t.score.gamePoints));
            else rounds.push(pair(t.points).map((v,i) => v - (prev ? pair(prev.points)[i] : 0)));
            if (modal.open) pendingResults = true;
            else results();
        }
    }

    function syncControls() {
        $('#sound').innerHTML = icon(mute.getAttribute('aria-pressed') === 'true' ? 'sound' : 'mute');
        $('#sound').setAttribute('aria-label', mute.title);
        $('#full').hidden = full.hidden;
        $('#full').innerHTML = icon(document.fullscreenElement ? 'shrink' : 'full');
        $('#full').setAttribute('aria-label', full.title);
    }
    $('#menu').innerHTML = icon('menu');
    $('#menu').onclick = menu;
    $('#full').onclick = fullscreen;
    $('#sound').onclick = () => mute.click();
    $('#history').innerHTML = icon('history');
    $('#hint').innerHTML = icon('hint');
    syncControls();
    const observer = new MutationObserver(syncControls);
    observer.observe(nav, { subtree: true, attributes: true, attributeFilter: ['aria-pressed','title','hidden'] });
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || modal.open || document.fullscreenElement) return;
        e.preventDefault();
        menu();
    }, {signal: signal.signal});
    play.append(host);
    const ticking = window.setInterval(() => {
        for (const el of root.querySelectorAll<HTMLElement>('[data-end]')) el.textContent = secondsLeft(Number(el.dataset.end));
    }, 200);
    // The game sends the table and short notices; its output ends with the game, and so does this table.
    game.output.on('table').subscribe({ next: draw, complete() {
        clearTimeout(noticeTimer);
        clearInterval(ticking);
        observer.disconnect();
        signal.abort();
        host.remove();
        stage.root.renderable = true;
        play.classList.remove('emerald-active');
    }});
    game.output.on('notice').subscribe(text => notice(text));
    game.output.on('standby').subscribe(standby);
    game.output.on('question').subscribe(ask);
    game.commands.emit('present');
    stage.root.renderable = false;
    play.classList.add('emerald-active');
}
