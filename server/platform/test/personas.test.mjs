// Bot-players (server/platform/bots): the crowd, the day plans, thinking times, ratings and the roster's rules.
// node --test server/platform/test/personas.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CORE_GAMES, NAME_RULE, makePersona, nameFor, nameKey, seeded } from '../bots/personas.mjs';
import { dayOf, planDay, sittingAt } from '../bots/schedule.mjs';
import { belotThink, chessComplexity, chessThink, chooseLikePerson } from '../bots/think.mjs';
import { expected, rate } from '../bots/rating.mjs';
import { Roster } from '../bots/roster.mjs';
import { playersStore } from '../players-store.mjs';
import { emailFor } from '../account-email.mjs';
import { SlowDown, createAccount } from '../bots/accounts.mjs';

const crowd = (n, seed = 'test') => Array.from({ length: n }, (_, i) => makePersona(seed, i));

test('personas: 2–3 games, a favourite, a core game, skills that differ, valid unique names', () => {
    const personas = crowd(500);
    const taken = new Set();
    let differs = 0;
    for (const p of personas) {
        assert.ok(p.games.length >= 2 && p.games.length <= 3);
        assert.equal(new Set(p.games.map((g) => g.id)).size, p.games.length);
        assert.ok(p.games.some((g) => CORE_GAMES.includes(g.id)));
        assert.ok(Math.abs(p.games.reduce((s, g) => s + g.weight, 0) - 1) < 1e-9);
        assert.ok(p.games[0].weight >= 0.55 && p.games.slice(1).every((g) => g.weight < p.games[0].weight));
        assert.ok(p.minutes >= 60 && p.minutes <= 240 && p.maxThink >= 15000 && p.maxThink <= 20000);
        const skills = p.games.map((g) => g.skill);
        if (Math.max(...skills) - Math.min(...skills) >= 0.1) differs++;
        const name = nameFor('test', p, (n) => !taken.has(nameKey(n)));
        assert.match(name, NAME_RULE);
        taken.add(nameKey(name));
    }
    assert.equal(taken.size, 500);
    assert.ok(differs > 250, 'most are better at one game than another: ' + differs);
    assert.deepEqual(makePersona('test', 7), personas[7], 'the same seed makes the same persona');
    const scripts = [...taken].filter((n) => /\p{Script=Cyrillic}/u.test(n)).length;
    assert.ok(scripts > 100 && scripts < 400, 'Cyrillic and Latin names: ' + scripts);
});

test('day plans: 1–4 hours in at most four sittings, never fewer than the floor online, clock changes included', () => {
    const personas = crowd(500);
    for (const date of ['2026-12-21T10:00:00Z', '2027-03-28T10:00:00Z', '2027-10-31T10:00:00Z']) {
        const plan = planDay(personas, Date.parse(date), { floor: 40 });
        assert.ok(plan.low >= 40, plan.day.key + ' low ' + plan.low);
        for (const p of personas) {
            const sittings = plan.sittings.get(p.key);
            const minutes = sittings.reduce((sum, [s, e]) => sum + (e - s) / 60000, 0);
            assert.ok(minutes >= 55 && minutes <= 245, p.key + ' ' + minutes);
            assert.ok(sittings.length >= 1 && sittings.length <= 4);
            for (let i = 1; i < sittings.length; i++) assert.ok(sittings[i][0] > sittings[i - 1][1], 'no overlap');
        }
        let online = 0;
        const moment = plan.day.start + 3.5 * 3600_000; // 03:30 Sofia
        for (const p of personas) if (sittingAt(plan, p.key, moment)) online++;
        assert.equal(online, plan.count(moment));
        assert.ok(online >= 40);
    }
    assert.equal((dayOf(Date.parse('2027-03-28T10:00:00Z')).end - dayOf(Date.parse('2027-03-28T10:00:00Z')).start) / 3600_000, 23);
    assert.equal(dayOf(Date.parse('2026-12-21T22:30:00Z')).key, '2026-12-22', 'Sofia is two hours ahead in winter');
});

test('thinking: at once when forced, longer when hard, never past 20 s, quick on a short clock', () => {
    const random = seeded('think');
    const persona = makePersona('test', 3);
    const easy = { legal: 20, captures: 0, close: 1, spread: 400, fullmove: 15, clock: 60000 };
    const hard = { legal: 40, captures: 5, check: true, close: 4, spread: 10, fullmove: 20, clock: 60000 };
    assert.ok(chessComplexity(hard) > chessComplexity(easy) + 0.3);
    const average = (m) => {
        let sum = 0;
        for (let i = 0; i < 400; i++) {
            const t = chessThink(m, persona, random);
            assert.ok(t >= 300 && t <= Math.min(persona.maxThink, 20000), String(t));
            sum += t;
        }
        return sum / 400;
    };
    assert.ok(average({ ...easy, legal: 1 }) < 1400);
    assert.ok(average(hard) > average(easy) * 2, 'hard positions take longer');
    assert.ok(average({ ...hard, clock: 8000 }) < 1600, 'a move whose minute is nearly gone is played fast');
    for (let i = 0; i < 200; i++) assert.ok(chessThink({ ...hard, clock: 12000 }, persona, random) <= 9000, 'a few seconds to spare');
    assert.ok(average({ ...hard, fullmove: 2, check: false }) < 2700, 'the opening goes from memory');
    for (let i = 0; i < 200; i++) assert.ok(belotThink({ options: 1 }, persona, random) <= 1400);
    for (let i = 0; i < 200; i++) assert.ok(belotThink({ options: 8, leads: true }, persona, random) <= 12000);
});

test('skill: strong players find the best move, weak ones miss it more often', () => {
    const ranked = [{ score: 120 }, { score: 40 }, { score: 0 }, { score: -60 }, { score: -300 }, { score: -900 }];
    const share = (skill) => {
        const random = seeded('skill' + skill);
        let best = 0;
        for (let i = 0; i < 2000; i++) if (chooseLikePerson(ranked, skill, random) === ranked[0]) best++;
        return best / 2000;
    };
    assert.ok(share(0.95) > 0.9);
    assert.ok(share(0.1) < share(0.95) - 0.25);
    const mate = [{ score: 99990 }, ...ranked];
    assert.equal(chooseLikePerson(mate, 0.3, () => 0.99), mate[0]);
});

test('ratings: Elo for two players and for teams', () => {
    assert.ok(Math.abs(expected(1500, 1500) - 0.5) < 1e-9);
    const [[a], [b]] = rate([[{ rating: 1500, games: 100 }], [{ rating: 1500, games: 100 }]], 1);
    assert.deepEqual([a, b], [10, -10]);
    const [[newcomer], [old]] = rate([[{ rating: 1200, games: 0 }], [{ rating: 1200, games: 100 }]], 0);
    assert.deepEqual([newcomer, old], [-20, 10]);
    const teams = rate([[{ rating: 1400, games: 50 }, { rating: 1600, games: 50 }], [{ rating: 1500, games: 50 }, { rating: 1500, games: 50 }]], 0.5);
    assert.deepEqual(teams, [[0, 0], [0, 0]]);
});

test('roster: seated at one table at a time, online by the plan, people rated with personas', async () => {
    let clock = Date.parse('2026-12-21T18:30:00Z'); // 20:30 in Sofia
    const store = await playersStore({ sqlite: ':memory:' });
    const taken = new Set();
    const accounts = async (name) => {
        if (taken.size === 0) {
            taken.add(name);
            return { taken: true }; // the first name is somebody's already
        }
        return { id: crypto.randomUUID() };
    };
    const roster = new Roster({ store, seed: 'test', count: 60, floor: 10, now: () => clock, random: seeded('roster'), accounts,
        log: { log() {}, error() {} } });
    roster.createAccount = (name) => accounts(name); // no waiting between sign-ups here
    await roster.start();
    await roster.making;
    assert.equal(roster.bots.size, 60);
    assert.ok(![...roster.bots.values()].some((b) => taken.has(b.name)), 'a taken name is not used');
    roster.tick();
    const online = [...roster.bots.values()].filter((b) => b.online);
    assert.equal(online.length, roster.today.count(clock));
    assert.ok(online.length >= 10);

    // One table at a time: a seated persona is nobody else's, in no game.
    const seated = new Set();
    for (let i = 0; i < 30; i++) {
        for (const p of roster.seat(i % 2 ? 'chess' : 'belot', 1)) {
            assert.ok(!seated.has(p.id));
            seated.add(p.id);
        }
    }
    assert.ok(seated.size >= 2);
    for (const id of seated) assert.equal(roster.bots.get(id).busy.kind, 'person');
    assert.ok(roster.seat('chess', 1000).length === 0, 'all or none');

    // Background games: some start, they end with new ratings, and never take a seated persona.
    const before = Object.fromEntries([...roster.bots.values()].map((b) => [b.id, JSON.stringify(b.ratings)]));
    for (let i = 0; i < 300; i++) {
        clock += 5000;
        if (i % 24 === 0) for (const id of seated) roster.touch(id); // the game servers' keep-alive (every 2 minutes)
        roster.tick();
        for (const id of seated) assert.equal(roster.bots.get(id).busy?.kind, 'person');
    }
    assert.ok([...roster.bots.values()].some((b) => JSON.stringify(b.ratings) !== before[b.id]), 'ratings moved');
    await roster.flush();
    const saved = await store.bots();
    assert.ok(saved.some((row) => JSON.stringify(row.ratings) !== before[row.id]));

    // A person plays a persona: both rated, the person kept with their account id.
    const [persona] = [...seated];
    const human = { operator: 'gamuko', player: '3b0a6a8e-0f43-4d73-9a52-1f2b3c4d5e6f', name: 'Martin' };
    const start = (await roster.player({ ...human, external: human.player, game: 'chess' })).rating;
    assert.equal(start, 1200);
    const personaRating = roster.bots.get(persona).ratings.chess?.rating ?? 1200;
    const [{ rating: mine }, { rating: theirs }] = await roster.outcome('chess', { won: [human], lost: [{ operator: '', player: persona }], drew: [] });
    assert.ok(mine > start && theirs < personaRating + 1);
    const row = await store.find('gamuko', human.player);
    assert.equal(row.id, human.player);
    assert.equal(row.ratings.chess.rating, mine);
    assert.equal(row.bot, false);
    // the record: a loss for leaving, counts without a rating where a guest played, every quit once
    const friend = { operator: 'gamuko', player: '4b0a6a8e-0f43-4d73-9a52-1f2b3c4d5e6f', name: 'Friend' };
    const [left] = await roster.outcome('ludo', { won: [], lost: [human], drew: [], against: [friend] });
    assert.deepEqual([left.losses, left.rating < 1200], [1, true]);
    const [beaten] = await roster.outcome('ludo', { won: [], lost: [friend], drew: [], rated: false });
    assert.deepEqual([beaten.losses, beaten.rating], [1, 1200], 'against a guest the rating stays');
    await Promise.all([roster.quit('ludo', human, 'leave'), roster.quit('ludo', human, 'drop'), roster.quit('ludo', human, 'drop')]);
    const { record } = await roster.player({ ...human, external: human.player, game: 'ludo' });
    assert.deepEqual([record.wins, record.losses, record.leaves, record.drops], [0, 1, 1, 2]);
    assert.equal((await roster.player({ ...human, external: human.player, game: 'chess' })).record.leaves, 0, 'for this game only');
    const listed = await roster.list({ filter: 'people' });
    assert.deepEqual(listed.rows.map((r) => r.name).sort(), ['Friend', 'Martin'], 'both seen in the same millisecond: any order');
    assert.equal((await roster.list({ filter: 'bots' })).total, 60);
    assert.ok((await roster.list({ filter: 'all' })).rows.some((r) => r.bot), 'the mark is in the list for the admins');

    // Released: free again; past its sitting it goes offline.
    roster.release(persona);
    assert.equal(roster.bots.get(persona).busy, null);
    clock += 12 * 3600_000;
    roster.tick();
    for (const bot of roster.bots.values()) if (!bot.busy) assert.equal(bot.online, !!sittingAt(roster.today, bot.persona.key, clock));
    await store.close();
});

test('roster: at a game outside its profile a persona sits like at any other, then goes back to its own games', async () => {
    const store = await playersStore({ sqlite: ':memory:' });
    const clock = Date.parse('2026-12-21T18:30:00Z');
    const roster = new Roster({ store, seed: 'test', count: 60, floor: 20, live: ['chess', 'belot', 'tabla', 'curling'], now: () => clock,
        random: seeded('tables'), log: { log() {}, error() {} } });
    await roster.start();
    await roster.making;
    roster.tick();
    const seated = roster.seat('curling', 3);
    assert.equal(new Set(seated.map((p) => p.id)).size, 3);
    for (const { id } of seated) {
        const bot = roster.bots.get(id);
        assert.deepEqual([bot.busy.kind, bot.game], ['person', 'curling']);
        roster.touch(id, 'curling');
        roster.release(id);
        assert.equal(bot.busy, null);
        assert.ok(bot.persona.games.some((g) => g.id === bot.game));
        assert.equal(bot.ratings.curling, undefined, 'no rating at a game without ratings');
    }
    await store.close();
});

test('accounts: a sign-up like the lobby makes, a taken name, too many sign-ups, the session closed', async () => {
    const project = { url: 'https://example.supabase.co', key: 'publishable' };
    const calls = [];
    const answer = (status, body) => ({ ok: status < 300, status, json: async () => body });
    const fake = (replies) => async (url, init) => {
        calls.push({ url, body: init.body ? JSON.parse(init.body) : null, auth: init.headers.authorization });
        return replies.shift();
    };
    const made = await createAccount('Gogata_83', { project, fetch: fake([answer(200, { access_token: 't', user: { id: 'u-1' } }), answer(204, {})]) });
    assert.deepEqual(made, { id: 'u-1' });
    assert.equal(calls[0].url, project.url + '/auth/v1/signup');
    assert.equal(calls[0].body.email, emailFor('gogata_83 '), 'the same e-mail as the lobby makes for the name');
    assert.equal(calls[0].body.data.name, 'Gogata_83');
    assert.ok(calls[0].body.password.length >= 30);
    assert.equal(calls[1].url, project.url + '/auth/v1/logout?scope=local');
    assert.equal(calls[1].auth, 'Bearer t');
    assert.deepEqual(await createAccount('Taken', { project, fetch: fake([answer(422, { error_code: 'user_already_exists' })]) }), { taken: true });
    await assert.rejects(createAccount('Busy', { project, fetch: fake([answer(429, {})]) }), SlowDown);
    await assert.rejects(createAccount('Weak', { project, fetch: fake([answer(422, { error_code: 'weak_password' })]) }), /422/);
    // The lobby's rule (shared/supabaseAuth.ts): p + the first 16 bytes of sha256 of the lower-case NFC name.
    assert.match(emailFor('Мария_Варна'), /^p[0-9a-f]{32}@players\.gamuko\.com$/);
});
