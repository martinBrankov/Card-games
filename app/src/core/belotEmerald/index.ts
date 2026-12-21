import type { AnyGame } from '../game/launch';
import type { Stage } from '../Stage';
import type { BelotGame, BelotTable } from '../../game/belot/BelotGame';
import { teamOf, trickPoints, winningPlay, type Seat, type Call, type Play } from '../../game/belot/rules';
import { chooseCard } from '../../game/belot/bot';
import { cardCode } from '../../components';
import { card, icon, label, rank, ranks, suit, suits, suitNames, symbol } from './cards';
import template from './table.html?raw';
import css from './table.css?inline';
import './fonts.css';
import portraits from './players.png';

const faces = new Image();
faces.src = portraits;

const positions: Seat[] = ['south', 'west', 'north', 'east'];
const bids: Call[] = ['C', 'D', 'H', 'S', 'NT', 'AT'];
const callName = (call: Call) => suitNames[bids.indexOf(call)] ?? ({ PASS: 'Пас', DOUBLE: 'Контра', REDOUBLE: 'Реконтра' } as Record<string, string>)[call];
const team = (seat: Seat) => teamOf(seat) === 'us' ? 'Ние' : 'Те';
const pair = (points: BelotTable['points']) => [points.us, points.them];
const order = (code: string) => 'SHDC'.indexOf(suit(code)) * 10 + ranks.indexOf(rank(code));
const escape = (text: string) => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
type Action = [string, () => void, string?];
type Taken = { trick: Play[]; winner: Seat; points: number };
const tab = (title: string, values: (string | number)[]) =>
    '<div class="tab"><span>' + title + '</span><span>' + values[0] + '</span><span>' + values[1] + '</span></div>';
const teams = tab('Отбор', ['Ние', 'Те']);

export function mountEmerald(instance: AnyGame, stage: Stage) {
    const game = instance as BelotGame;
    const play = document.getElementById('play')!;
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<style>' + css + '</style>' + template;
    const $ = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    const modal = $('#modal') as HTMLDialogElement;
    const panel = $('#panel');
    const mute = document.getElementById('mute')!;
    const full = document.getElementById('fullscreen')!;
    const nav = document.getElementById('play-controls')!;
    const back = document.getElementById('back') as HTMLAnchorElement;
    const signal = new AbortController();
    let state: BelotTable | undefined;
    let history: Taken[] = [];
    let rounds: number[][] = [];
    let noticeTimer = 0;
    let pendingResults = false;
    const name = (seat: Seat) => seat === 'south' ? 'Ти' : escape(state?.names[seat] ?? '');
    const contractName = () => {
        const c = state?.contract;
        return c ? callName(c.bid) + (c.multiplier > 1 ? ' ×' + c.multiplier : '') : 'Обявяване';
    };

    function notice(message: string) {
        clearTimeout(noticeTimer);
        $('#notice').textContent = message;
        noticeTimer = window.setTimeout(() => $('#notice').textContent = '', 1650);
    }
    function close() {
        modal.close();
        if (pendingResults) results();
    }
    function show(title: string, body: string, actions: Action[]) {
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
        show('Как се играе', game.tableRules.split('\n').map(line => '<p>' + escape(line) + '</p>').join(''), [['Назад', menu]]);
    }
    function fullscreen() {
        if (full.hidden) return;
        full.click();
        const tip = document.getElementById('play-tip');
        if (tip?.classList.contains('show')) notice(tip.textContent ?? '');
    }
    function menu() {
        const items: Action[] = [['Продължи', close, 'play']];
        if (!game.online) items.push(['Нова игра', () => {
            pendingResults = false;
            modal.close();
            history = [];
            rounds = [];
            state = undefined;
            game.commands.emit('restart');
        }, 'renew']);
        items.push(['Правила', rules, 'rules']);
        if (!full.hidden) items.push([full.title, () => { close(); fullscreen(); }, document.fullscreenElement ? 'shrink' : 'full']);
        items.push(['Към лобито', () => back.click()]);
        show('Белот', '', items);
    }
    function results() {
        if (!state) return;
        pendingResults = false;
        const end = state.phase === 'matchOver';
        const s = state.score;
        const rows = s ? tab('От карти', pair(s.cards)) + tab('Анонси', pair(s.declarations)) +
            tab('Белот', pair(s.belot)) + tab('Точки', pair(s.gamePoints)) : '';
        show(end ? (state.points.us > state.points.them ? 'Победа' : 'Загуба') : 'Край на раздаването',
            teams + rows + tab('Общо', pair(state.points)), [
            [end ? 'Нова игра' : 'Следващо раздаване', () => {
                modal.close();
                if (end) rounds = [];
                game.tableAction(end ? 'NEW_MATCH' : 'NEXT_HAND');
            }, 'renew'], ['Взятки', tricks, 'history'],
        ]);
    }
    const done = () => state?.phase === 'matchOver' || state?.phase === 'handOver';
    function tricks() {
        const totals = [0,0];
        const rows = [...history].reverse().map(t => {
            totals[teamOf(t.winner) === 'us' ? 0 : 1] += t.points;
            return '<div class="line">' + t.trick.map(p => '<div class="mini">' + card(cardCode(p.card)) + '</div>').join('') +
                '<span>' + name(t.winner) + '<br><b>' + t.points + ' т.</b></span></div>';
        }).join('');
        show('Взятки', teams + tab('От карти', totals) + (rows || '<p>Тук ще виждаш картите и точките след всяка завършена взятка.</p>'),
            [done() ? ['Резултати', results] : ['Към масата', close]]);
    }
    $('#score').onclick = () => {
        if (!state) return;
        if (done()) return results();
        show('Резултат', teams + rounds.map((r,i) => tab('Игра ' + (i+1), r)).join('') +
            tab('Общо', pair(state.points)) + '<p>Игра до 151 точки.</p>', [['Взятки', tricks, 'history']]);
    };
    $('#contract').onclick = () => {
        if (!state?.contract) return rules();
        const bidder = state.contract.bidder;
        show(contractName(), '<div class="line">Обявява <b>' + name(bidder) + '</b></div><div class="line">Отбор <b>' +
            team(bidder) + '</b></div><div class="line">Раздава <b>' + name(state.dealer) + '</b></div>', [['Правила', rules, 'rules']]);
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
        const pick = chooseCard({ ...state, contract: state.contract, seat: 'south', legal: state.playable });
        const code = cardCode(pick);
        $('[data-card="' + code + '"]')?.classList.add('suggest');
        notice('Предложение · ' + label(code));
    };
    $('#hand').onclick = e => {
        const code = (e.target as Element).closest('button')?.dataset.card;
        if (!code || !state?.playable.length) return;
        const choice = state.playable.find(c => cardCode(c) === code);
        if (!choice) return notice('Избери от осветените карти');
        notice('');
        game.playFromTable(choice);
    };
    $('#bids').onclick = e => {
        const call = (e.target as Element).closest('button')?.dataset.bid as Call | undefined;
        if (call && state?.bids.includes(call)) game.tableAction(call);
    };

    function drawBids(t: BelotTable) {
        const bid = (id: Call, cls = '', body = callName(id)) =>
            '<button data-bid="' + id + '" class="' + cls + '" aria-label="' + callName(id) + '"' +
            (t.bids.includes(id) ? '' : ' disabled') + '>' + body + '</button>';
        const extra = t.bids.filter(id => id === 'DOUBLE' || id === 'REDOUBLE');
        $('main').classList.toggle('counter', !!extra.length);
        const title = t.bids.length ? 'Твоята обява' : t.turn ? name(t.turn) + ' обявява' : 'Раздаване…';
        $('#bids').innerHTML = '<strong>' + title + '</strong><div>' +
            suits.map(s => bid(s as Call, 'suit', symbol(s))).join('') + '</div><div>' +
            bid('PASS') + bid('NT') + bid('AT', 'primary') + '</div>' +
            (extra.length ? '<div class="extra">' + extra.map(c => bid(c)).join('') + '</div>' : '');
    }
    function draw(t: BelotTable) {
        const prev = state;
        const wasDone = done();
        state = t;
        const bidding = t.phase === 'bidding' || (t.phase === 'dealing' && !t.contract);
        if (bidding) history = [];
        $('main').classList.toggle('bidding', bidding);
        $('#bids').hidden = !bidding;
        if (bidding) drawBids(t);
        $('#score').innerHTML = '<span>Ние<b>' + t.points.us + '</b></span><span>Те<b>' + t.points.them + '</b></span>';
        const owner = t.contract?.bidder;
        $('#contract').innerHTML = '<b>' + contractName() + '</b><small>' +
            (owner ? team(owner) + ' · ' + name(owner) : t.hand.length + ' карти') + '</small>';
        $('#seats').innerHTML = positions.map((seat,p) => {
            const count = t.counts[seat];
            const fan = p ? '<div class="fan">' + Array.from({length: count}, (_,i) =>
                '<svg viewBox="0 0 100 144" style="transform:rotate(' + ((i-(count-1)/2)*8) + 'deg)"><use href="#back"/></svg>').join('') + '</div>' : '';
            return '<div class="seat p' + p + (t.turn === seat ? ' active' : '') + '">' + fan +
                '<div class="portrait"><div class="face"></div>' + (t.dealer === seat ? '<span class="dealer" title="Раздава">Р</span>' : '') +
                '</div>' + (p ? '<div class="name">' + name(seat) + '</div>' : '') + '</div>';
        }).join('');
        const collecting = t.trick.length === 4 && t.contract ? winningPlay(t.trick, t.contract).seat : null;
        if (prev?.trick.length === 4 && prev.contract && !t.trick.length && !bidding) {
            const winner = winningPlay(prev.trick, prev.contract).seat;
            const points = trickPoints(prev.trick.map(p => p.card), prev.contract) + (history.length === 7 ? 10 : 0);
            history.push({ trick: prev.trick, winner, points });
            const dest = positions.indexOf(winner);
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
        // Keep surviving cards mounted so the fan can glide to its new spacing.
        const fan = $('#hand');
        const nodes = new Map(Array.from(fan.querySelectorAll('button'), el => [el.dataset.card!, el]));
        for (const [code,node] of nodes) if (!hand.includes(code)) node.remove();
        hand.forEach((code,i) => {
            const x = i - (hand.length-1)/2;
            const node = nodes.get(code) ?? document.createElement('button');
            if (!nodes.has(code)) {
                node.dataset.card = code;
                node.setAttribute('aria-label', label(code));
                node.innerHTML = card(code);
                fan.insertBefore(node,fan.children[i] ?? null);
            }
            node.className = 'mine' + (legal.length && !legal.includes(code) ? ' unavailable' : '');
            node.disabled = !legal.length;
            node.style.setProperty('--i', String(x));
            node.style.setProperty('--rise', String(.024*x*x-.115));
        });
        $('#status').textContent = done() ? 'Край на раздаването' : collecting ? (collecting === 'south' ? 'Взимаш ти' : t.names[collecting] + ' взима') :
            t.turn === 'south' ? 'Твой ред' : t.turn ? t.names[t.turn] + ' е на ход' : 'Раздаване…';
        $('#hint').innerHTML = icon(done() ? 'renew' : 'hint');
        $('#hint').setAttribute('aria-label', done() ? 'Резултати' : 'Подсказка');
        if (game.online && t.lastCall) notice(t.names[t.lastCall.seat] + ' · ' + callName(t.lastCall.call));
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
    $('#status').textContent = 'Търсене на играчи…';
    game.attachTable({ draw, notice, destroy() {
        clearTimeout(noticeTimer);
        observer.disconnect();
        signal.abort();
        host.remove();
        stage.root.renderable = true;
        play.classList.remove('emerald-active');
    }});
    stage.root.renderable = false;
    play.classList.add('emerald-active');
}
