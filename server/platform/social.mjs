// One policy service owns the social graph alongside its persistent network registry.
// Only verified accounts have profiles. Anonymous seats live only as long as their room. No browser supplies the acting account or seat count.
import { isGuest } from './guests.mjs';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { requireThat } from './http.mjs';

export const variantOf = (game, value) => game === 'tabla' && ['dilbara', 'tapa'].includes(value) ? value : 'classic';

/** Who sits at a private table asks every 4 s; without a sign for this long they are away and hold no seat. */
const HERE_MS = 30000;
/** The host leaves the page to send the link, and a phone stops a page that is not on the screen: their table waits this long. */
const HOST_MS = 300000;
/** A bot-player answers like a person: a request for friendship or an invitation after a while (ms, from–to). */
const FRIEND_MS = [15000, 120000],
    INVITE_MS = [8000, 25000];
/** The chance that a bot-player with this many friends accepts one more: a lonely one nearly always does. */
export const friendChance = (friends) => friends === 0 ? 0.9 : Math.max(0.2, 0.6 - 0.08 * friends);

/** `seats`: places per game; `fewest`: the games that also start with fewer, and with how many. */
export function socialStore(file, seats, enabled, clock = Date.now, random = Math.random, fewest = new Map()) {
    const db = new DatabaseSync(file);
    db.exec(`
        PRAGMA journal_mode=WAL;
        PRAGMA foreign_keys=ON;
        CREATE TABLE IF NOT EXISTS profiles (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, lookup TEXT NOT NULL UNIQUE,
            seen INTEGER NOT NULL, in_game INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS friends (
            sender TEXT REFERENCES profiles(id), recipient TEXT REFERENCES profiles(id),
            accepted INTEGER DEFAULT 0, PRIMARY KEY(sender,recipient), CHECK(sender<>recipient)
        );
        CREATE INDEX IF NOT EXISTS incoming ON friends(recipient);
        CREATE TABLE IF NOT EXISTS rooms (
            id TEXT PRIMARY KEY, owner TEXT REFERENCES profiles(id), game TEXT, variant TEXT, expires INTEGER
        );
        CREATE TABLE IF NOT EXISTS invites (
            room TEXT REFERENCES rooms(id) ON DELETE CASCADE, player TEXT REFERENCES profiles(id),
            status TEXT NOT NULL, PRIMARY KEY(room,player)
        );
        CREATE TABLE IF NOT EXISTS room_links (
            code TEXT PRIMARY KEY, room TEXT UNIQUE REFERENCES rooms(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS guest_seats (
            room TEXT REFERENCES rooms(id) ON DELETE CASCADE, player TEXT NOT NULL, seen INTEGER NOT NULL, name TEXT NOT NULL,
            PRIMARY KEY(room,player)
        );
        CREATE INDEX IF NOT EXISTS inbox ON invites(player,status);
    `);
    // Columns that came after the first release.
    for (const [table, column] of [['profiles', 'bot'], ['friends', 'answer'], ['invites', 'answer'], ['invites', 'seen'], ['rooms', 'seen'], ['rooms', 'started'], ['rooms','manual'], ['rooms','bots'], ['rooms','players']])
        if (!db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column))
            db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} INTEGER NOT NULL DEFAULT 0`);
    const all = (sql, ...args) => db.prepare(sql).all(...args);
    const one = (sql, ...args) => db.prepare(sql).get(...args);
    const run = (sql, ...args) => db.prepare(sql).run(...args);
    const pair = (me, other) => one('SELECT * FROM friends WHERE (sender=? AND recipient=?) OR (recipient=? AND sender=?)', me, other, other, me);
    const normalize = name => name.trim().normalize('NFC').toLowerCase();
    const roomFor = (id, player) => {
        const room = one('SELECT * FROM rooms WHERE id=? AND expires>?', id, clock());
        if (room?.manual && !room.started && !hosted(room)) {
            run('DELETE FROM rooms WHERE id=?',id);
            requireThat(false,403);
        }
        requireThat(room && (room.owner === player || one('SELECT 1 FROM guest_seats WHERE room=? AND player=?',id,player) || one("SELECT 1 FROM invites WHERE room=? AND player=? AND status='joined'", id, player)), 403);
        return room;
    };
    const fresh = seen => seen > clock() - HERE_MS;
    /** The table's host is there, or (a table they start themselves) only away for a little. */
    const hosted = room => room.seen > clock() - (room.manual ? HOST_MS : HERE_MS);
    /** Seats that are taken: the host's own and the guests who are still there. */
    const taken = id => 1 + one('SELECT bots FROM rooms WHERE id=?',id).bots + one("SELECT COUNT(*) AS n FROM invites WHERE room=? AND status='joined' AND seen>?", id, clock() - HERE_MS).n
        + one('SELECT COUNT(*) AS n FROM guest_seats WHERE room=? AND seen>?', id, clock() - HERE_MS).n;
    const fewestOf = game => fewest.get(game) ?? seats.get(game);
    /** How many are at the table now. The host may start with `fewest`; the others' seats stay empty (`players`). A full table starts: from then on it is the same people's, whoever asks last. */
    function present(room, start = false) {
        const size = seats.get(room.game);
        const { seen, started, players } = one('SELECT seen,started,players FROM rooms WHERE id=?', room.id);
        if (started) return players || size;
        const here = taken(room.id) - (fresh(seen) ? 0 : 1);
        if (start) requireThat(here >= fewestOf(room.game),409);
        if (start || (here === size && !room.manual)) {
            run('DELETE FROM guest_seats WHERE room=? AND seen<=?',room.id,clock()-HERE_MS);
            run('UPDATE rooms SET started=1,players=? WHERE id=?', here, room.id);
            run("UPDATE invites SET status='full' WHERE room=? AND (status='pending' OR status='joined' AND seen<=?)", room.id, clock() - HERE_MS);
        }
        return here;
    }
    const between = ([from, to]) => Math.round(from + random() * (to - from));
    /**
     * Writes a profile. An account made again with an old name has a new id: the old profile gives the name up and is
     * not found by a search any more (':' is in no name). A bot-player never takes a person's name.
     */
    function profile(id, name, seen, bot) {
        let lookup = normalize(name);
        if (bot && one('SELECT 1 FROM profiles WHERE lookup=? AND id<>?', lookup, id)) lookup = ':' + id;
        run("UPDATE profiles SET lookup=':'||id WHERE lookup=? AND id<>?", lookup, id);
        run('INSERT INTO profiles(id,name,lookup,seen,bot) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET seen=max(seen,excluded.seen), name=excluded.name, lookup=excluded.lookup', id, name, lookup, seen, bot);
    }
    /** The answers of the bot-players whose time has come. */
    function answers() {
        const now = clock();
        for (const { sender, recipient } of all('SELECT sender,recipient FROM friends WHERE accepted=0 AND answer>0 AND answer<=?', now)) {
            const { n } = one('SELECT COUNT(*) AS n FROM friends WHERE accepted=1 AND (sender=? OR recipient=?)', recipient, recipient);
            run((random() < friendChance(n) ? 'UPDATE friends SET accepted=1' : 'DELETE FROM friends') + ' WHERE sender=? AND recipient=?', sender, recipient);
        }
        // Private tables have no bots: a bot-player is always busy.
        run("UPDATE invites SET status='refused' WHERE status='pending' AND answer>0 AND answer<=?", now);
    }
    const available = (game, name) => !!seats.get(game) && enabled(game, name);
    function request({ id, name }, body) {
        requireThat(typeof id === 'string' && name && typeof name === 'string', 403);
        const now = clock();
        const { action, player, room, game } = body;
        const guest = isGuest(id);
        if (guest) requireThat(['linkStatus','joinLink','ready','leave'].includes(action),403);
        else {
            profile(id,name,now,0);
            answers();
        }
        if (action === 'joinLink' || action === 'linkStatus') {
            requireThat(typeof body.code === 'string' && body.code.length === 36);
            const r = one(`SELECT r.* FROM room_links l JOIN rooms r ON r.id=l.room
                WHERE l.code=? AND r.expires>? AND r.game=?`,body.code,now,game);
            requireThat(r && !r.started && hosted(r),410);
            requireThat(available(game,guest ? undefined : name),403);
            if (action === 'linkStatus') return {open:true};
            requireThat(r.owner !== id,403);
            const mine = guest ? one('SELECT seen FROM guest_seats WHERE room=? AND player=?',r.id,id)
                : one("SELECT seen FROM invites WHERE room=? AND player=? AND status='joined'",r.id,id);
            requireThat((mine && fresh(mine.seen)) || taken(r.id)<seats.get(game),409);
            if (guest) {
                const display = typeof body.display === 'string' ? body.display.trim().normalize('NFC') : '';
                requireThat(/[\p{L}\p{N}\p{P}\p{S}]/u.test(display) && display.length <= 24 && !/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(display));
                run('INSERT OR REPLACE INTO guest_seats(room,player,seen,name) VALUES(?,?,?,?)',r.id,id,now,display);
            }
            else run(`INSERT INTO invites(room,player,status,seen) VALUES(?,?,'joined',?)
                ON CONFLICT(room,player) DO UPDATE SET status='joined',seen=excluded.seen,answer=0`,r.id,id,now);
            present(r);
            return {room:r.id,variant:r.variant};
        }
        if (action === 'search') {
            requireThat(typeof body.query === 'string' && body.query.trim().length >= 2 && body.query.length <= 48);
            return all('SELECT id,name FROM profiles WHERE id<>? AND instr(lookup,?)>0 AND substr(lookup,1,1)<>char(58) ORDER BY lookup LIMIT 20', id, normalize(body.query))
                .map(p => ({ ...p, known: !!pair(id, p.id) }));
        }
        if (action === 'request') {
            const other = typeof player === 'string' && one('SELECT id,bot FROM profiles WHERE id=?', player);
            requireThat(other && other.id !== id, 404);
            requireThat(!pair(id, other.id), 409);
            requireThat(one('SELECT COUNT(*) AS n FROM friends WHERE sender=? AND accepted=0', id).n < 50, 429);
            run('INSERT INTO friends(sender,recipient,answer) VALUES(?,?,?)', id,other.id,other.bot ? now + between(FRIEND_MS) : 0);
        } else if (action === 'accept' || action === 'decline') {
            requireThat(typeof player === 'string');
            const change = action === 'accept' ? 'UPDATE friends SET accepted=1' : 'DELETE FROM friends';
            requireThat(run(change+' WHERE sender=? AND recipient=? AND accepted=0',player,id).changes,409);
        } else if (action === 'settings') {
            requireThat(typeof body.inGame === 'boolean');
            run('UPDATE profiles SET in_game=? WHERE id=?', Number(body.inGame),id);
        } else if (action === 'create') {
            requireThat(available(game,name),403);
            run('DELETE FROM rooms WHERE expires<=? OR (owner=? AND started=0 AND seen<=?-CASE manual WHEN 1 THEN ? ELSE ? END)',now,id,now,HOST_MS,HERE_MS);
            requireThat(one('SELECT COUNT(*) AS n FROM rooms WHERE owner=?', id).n < 20,429);
            const key = randomUUID();
            run('INSERT INTO rooms(id,owner,game,variant,expires,seen,manual) VALUES(?,?,?,?,?,?,?)',key,id,game,variantOf(game,body.variant),now+7200000,now,Number(body.manual === true));
            const code = randomUUID();
            run('INSERT INTO room_links(code,room) VALUES(?,?)',code,key);
            return { room:key, code };
        } else if (action === 'ready' || action === 'leave') {
            requireThat(typeof room === 'string');
            const r = roomFor(room,id);
            if (action === 'leave') {
                requireThat(r.owner !== id && !r.started,409);
                if (guest) run('DELETE FROM guest_seats WHERE room=? AND player=?',room,id);
                else run("UPDATE invites SET status='refused' WHERE room=? AND player=?",room,id);
                return {};
            }
            requireThat(available(r.game,guest ? undefined : name),403);
            if (guest && !r.started) {
                const mine = one('SELECT seen FROM guest_seats WHERE room=? AND player=?',room,id);
                requireThat(fresh(mine.seen) || taken(room)<seats.get(r.game),403);
                run('UPDATE guest_seats SET seen=? WHERE room=? AND player=?',now,room,id);
            } else if (r.owner !== id && !r.started) {
                const mine = one('SELECT seen FROM invites WHERE room=? AND player=?',room,id);
                if (!fresh(mine.seen) && taken(room) >= seats.get(r.game)) {
                    run("UPDATE invites SET status='full' WHERE room=? AND player=?",room,id);
                    requireThat(false,403);
                }
                run('UPDATE invites SET seen=? WHERE room=? AND player=?',now,room,id);
            }
            const here = present(r);
            return { here, seats:seats.get(r.game), min:fewestOf(r.game), started:r.manual ? !!r.started : here === seats.get(r.game), bots:r.bots };
        } else if (['invite','cancel','room','addBot','removeBot','start'].includes(action)) {
            requireThat(typeof room === 'string');
            const r = roomFor(room,id);
            requireThat(r.owner === id,403);
            if (action === 'cancel') {
                requireThat(!r.started || !r.manual,409);
                run('DELETE FROM rooms WHERE id=?',room);
                return {};
            }
            requireThat(available(r.game,name),403);
            run('UPDATE rooms SET seen=? WHERE id=?',now,room);
            if (action === 'addBot' || action === 'removeBot') {
                requireThat(r.manual && !r.started,409);
                const add = action === 'addBot';
                requireThat(add ? taken(room)<seats.get(r.game) : r.bots>0,409);
                run('UPDATE rooms SET bots=bots+? WHERE id=?',add ? 1 : -1,room);
                return {};
            }
            if (action === 'start') {
                requireThat(r.manual,409);
                present(r,true);
                return {started:true};
            }
            if (action === 'invite') {
                requireThat(typeof player === 'string' && pair(id,player)?.accepted,403);
                const target = one('SELECT name,bot FROM profiles WHERE id=?',player);
                requireThat(available(r.game,target.name),403);
                requireThat(!r.started && taken(room)<seats.get(r.game) && !one('SELECT 1 FROM invites WHERE room=? AND player=?',room,player),409);
                run("INSERT INTO invites(room,player,status,answer) VALUES(?,?,'pending',?)",room,player,target.bot ? now + between(INVITE_MS) : 0);
            }
            const roster = all(`SELECT p.name,0 AS guest FROM invites i JOIN profiles p ON p.id=i.player
                WHERE i.room=? AND i.status='joined' AND (i.seen>? OR ?)
                UNION ALL SELECT name,1 FROM guest_seats WHERE room=? AND (seen>? OR ?)`,
                room,now-HERE_MS,r.started,room,now-HERE_MS,r.started);
            return { members: all('SELECT player,status FROM invites WHERE room=?',room), here:present(r),
                roster, bots:r.bots, manual:!!r.manual, started:!!r.started, seats:seats.get(r.game), min:fewestOf(r.game) };
        } else if (action === 'join' || action === 'refuse') {
            requireThat(typeof room === 'string');
            const r = one("SELECT r.* FROM rooms r JOIN invites i ON i.room=r.id WHERE r.id=? AND i.player=? AND i.status='pending' AND expires>?",room,id,now);
            requireThat(r,409);
            if (action === 'join') {
                requireThat(available(r.game,name),403);
                requireThat(hosted(r) && !r.started && taken(room)<seats.get(r.game),409);
            }
            run('UPDATE invites SET status=?, seen=? WHERE room=? AND player=?',action === 'join'?'joined':'refused',now,room,id);
            present(r);
            return { game:r.game, variant:r.variant };
        } else requireThat(action === 'sync');
        const inGame = !!one('SELECT in_game FROM profiles WHERE id=?', id).in_game;
        const invites = body.playing && !inGame ? [] : all(`SELECT r.id,r.game,r.variant,p.name FROM invites i
            JOIN rooms r ON r.id=i.room JOIN profiles p ON p.id=r.owner
            WHERE i.player=? AND i.status='pending' AND r.expires>? AND r.seen>?-CASE r.manual WHEN 1 THEN ? ELSE ? END ORDER BY r.expires DESC`,id,now,now,HOST_MS,HERE_MS)
            .filter(r => available(r.game,name));
        const friends = all(`SELECT p.id,p.name,p.seen FROM friends f JOIN profiles p
            ON p.id=CASE WHEN f.sender=? THEN f.recipient ELSE f.sender END
            WHERE (f.sender=? OR f.recipient=?) AND f.accepted=1 ORDER BY p.seen DESC`,id,id,id);
        const requests = all('SELECT p.id,p.name FROM friends f JOIN profiles p ON p.id=f.sender WHERE f.recipient=? AND f.accepted=0',id);
        return { friends, requests, invites, inGame, now, ...(game ? { available:available(game,name) } : {}) };
    }
    function playableRoom(id, player) {
        const room = roomFor(id,player);
        requireThat(room.manual ? room.started : present(room) >= seats.get(room.game),409);
        if (isGuest(player)) room.display = one('SELECT name FROM guest_seats WHERE room=? AND player=?',id,player).name;
        return room;
    }
    return {
        request,
        available,
        roomFor: playableRoom,
        ownedRoom(id,player) {
            requireThat(typeof id === 'string');
            const r = roomFor(id,player);
            requireThat(r.owner === player,403);
            return r;
        },
        known: id => !!one('SELECT 1 FROM profiles WHERE id=?', id),
        /** A bot-player somebody met at a table: a profile like any other, whose answers are given here. */
        addBot: ({ id, name }) => profile(id, name, clock(), 1),
        /** The bot-players among a player's friends whose presence is older than `ms`. */
        botFriends: (id, ms = 20000) => all(`SELECT p.id FROM friends f JOIN profiles p ON p.id=CASE WHEN f.sender=? THEN f.recipient ELSE f.sender END
            WHERE (f.sender=? OR f.recipient=?) AND f.accepted=1 AND p.bot=1 AND p.seen<=?`, id, id, id, clock() - ms).map(p => p.id),
        seen: ids => ids.forEach(id => run('UPDATE profiles SET seen=? WHERE id=?', clock(), id)),
        close: () => db.close(),
    };
}
