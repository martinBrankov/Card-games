// One policy service owns the social graph alongside its persistent network registry.
// Only verified site accounts enter here. No browser supplies the acting account or seat count.
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { requireThat } from './http.mjs';

export const variantOf = (game, value) => game === 'tabla' && ['dilbara', 'tapa'].includes(value) ? value : 'classic';

export function socialStore(file, seats, enabled, clock = Date.now) {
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
        CREATE INDEX IF NOT EXISTS inbox ON invites(player,status);
    `);
    const all = (sql, ...args) => db.prepare(sql).all(...args);
    const one = (sql, ...args) => db.prepare(sql).get(...args);
    const run = (sql, ...args) => db.prepare(sql).run(...args);
    const pair = (me, other) => one('SELECT * FROM friends WHERE (sender=? AND recipient=?) OR (recipient=? AND sender=?)', me, other, other, me);
    const normalize = name => name.trim().normalize('NFC').toLowerCase();
    const roomFor = (id, player) => {
        const room = one('SELECT * FROM rooms WHERE id=? AND expires>?', id, clock());
        requireThat(room && (room.owner === player || one("SELECT 1 FROM invites WHERE room=? AND player=? AND status='joined'", id, player)), 403);
        return room;
    };
    const count = id => 1 + one("SELECT COUNT(*) AS n FROM invites WHERE room=? AND status='joined'", id).n;
    const available = (game, name) => !!seats.get(game) && enabled(game, name);
    function request({ id, name }, body) {
        requireThat(typeof id === 'string' && name && typeof name === 'string', 403);
        const now = clock();
        run('INSERT INTO profiles(id,name,lookup,seen) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET seen=excluded.seen, name=excluded.name, lookup=excluded.lookup', id,name,normalize(name),now);
        const { action, player, room, game } = body;
        if (action === 'search') {
            requireThat(typeof body.query === 'string' && body.query.trim().length >= 2 && body.query.length <= 48);
            return all('SELECT id,name FROM profiles WHERE id<>? AND instr(lookup,?)>0 ORDER BY lookup LIMIT 20', id, normalize(body.query))
                .map(p => ({ ...p, known: !!pair(id, p.id) }));
        }
        if (action === 'request') {
            const other = typeof player === 'string' ? one('SELECT id FROM profiles WHERE id=?', player)
                : typeof body.name === 'string' && one('SELECT id FROM profiles WHERE lookup=?', normalize(body.name));
            requireThat(other && other.id !== id, 404);
            requireThat(!pair(id, other.id), 409);
            requireThat(one('SELECT COUNT(*) AS n FROM friends WHERE sender=? AND accepted=0', id).n < 50, 429);
            run('INSERT INTO friends(sender,recipient) VALUES(?,?)', id,other.id);
        } else if (action === 'accept' || action === 'decline') {
            requireThat(typeof player === 'string');
            const change = action === 'accept' ? 'UPDATE friends SET accepted=1' : 'DELETE FROM friends';
            requireThat(run(change+' WHERE sender=? AND recipient=? AND accepted=0',player,id).changes,409);
        } else if (action === 'settings') {
            requireThat(typeof body.inGame === 'boolean');
            run('UPDATE profiles SET in_game=? WHERE id=?', Number(body.inGame),id);
        } else if (action === 'create') {
            requireThat(available(game,name),403);
            run('DELETE FROM rooms WHERE expires<=?',now);
            requireThat(one('SELECT COUNT(*) AS n FROM rooms WHERE owner=?', id).n < 20,429);
            const key = randomUUID();
            run('INSERT INTO rooms VALUES(?,?,?,?,?)',key,id,game,variantOf(game,body.variant),now+7200000);
            return { room:key };
        } else if (action === 'ready' || action === 'leave') {
            requireThat(typeof room === 'string');
            const r = roomFor(room,id);
            requireThat(available(r.game,name),403);
            if (action === 'leave') {
                requireThat(r.owner !== id && count(room)<seats.get(r.game),409);
                run("UPDATE invites SET status='refused' WHERE room=? AND player=?",room,id);
                return {};
            }
            return { here:count(room), seats:seats.get(r.game) };
        } else if (action === 'invite' || action === 'cancel' || action === 'room') {
            requireThat(typeof room === 'string');
            const r = roomFor(room,id);
            requireThat(r.owner === id,403);
            if (action === 'cancel') {
                run('DELETE FROM rooms WHERE id=?',room);
                return {};
            }
            requireThat(available(r.game,name),403);
            if (action === 'invite') {
                requireThat(typeof player === 'string' && pair(id,player)?.accepted,403);
                const target = one('SELECT name FROM profiles WHERE id=?',player);
                requireThat(available(r.game,target.name),403);
                requireThat(count(room)<seats.get(r.game) && !one('SELECT 1 FROM invites WHERE room=? AND player=?',room,player),409);
                run("INSERT INTO invites VALUES(?,?,'pending')",room,player);
            }
            return { members: all('SELECT player,status FROM invites WHERE room=?',room), here:count(room) };
        } else if (action === 'join' || action === 'refuse') {
            requireThat(typeof room === 'string');
            const r = one("SELECT r.* FROM rooms r JOIN invites i ON i.room=r.id WHERE r.id=? AND i.player=? AND i.status='pending' AND expires>?",room,id,now);
            requireThat(r,409);
            if (action === 'join') {
                requireThat(available(r.game,name),403);
                requireThat(count(room)<seats.get(r.game),409);
            }
            run('UPDATE invites SET status=? WHERE room=? AND player=?',action === 'join'?'joined':'refused',room,id);
            if (count(room) >= seats.get(r.game)) run("UPDATE invites SET status='full' WHERE room=? AND status='pending'",room);
            return { game:r.game, variant:r.variant };
        } else requireThat(action === 'sync');
        const inGame = !!one('SELECT in_game FROM profiles WHERE id=?', id).in_game;
        const invites = body.playing && !inGame ? [] : all(`SELECT r.id,r.game,r.variant,p.name FROM invites i
            JOIN rooms r ON r.id=i.room JOIN profiles p ON p.id=r.owner
            WHERE i.player=? AND i.status='pending' AND r.expires>? ORDER BY r.expires`,id,now)
            .filter(r => available(r.game,name));
        const friends = all(`SELECT p.id,p.name,p.seen FROM friends f JOIN profiles p
            ON p.id=CASE WHEN f.sender=? THEN f.recipient ELSE f.sender END
            WHERE (f.sender=? OR f.recipient=?) AND f.accepted=1 ORDER BY p.seen DESC`,id,id,id);
        const requests = all('SELECT p.id,p.name FROM friends f JOIN profiles p ON p.id=f.sender WHERE f.recipient=? AND f.accepted=0',id);
        return { friends, requests, invites, inGame, now, ...(game ? { available:available(game,name) } : {}) };
    }
    function playableRoom(id, player) {
        const room = roomFor(id,player);
        requireThat(count(id) === seats.get(room.game),409);
        return room;
    }
    return { request, roomFor: playableRoom, close: () => db.close() };
}
