/**
 * A new version of a server waits for the players: a restart ends the tables, which live only in memory. `update.sh`
 * sends SIGUSR2; the server ends by itself (systemd starts the new files) once nobody has been here for `rounds` checks
 * in a row, `every` ms apart: whoever is between the ticket and the table, or lost the connection for a moment, is not
 * cut off either. `people`: how many are here now; without an answer it asks again later.
 */
export function whenQuiet(people, done, { every = 5000, rounds = 3, log = console.log } = {}) {
    let waiting = false;
    const check = async (quiet, said) => {
        const count = await Promise.resolve().then(people).catch(() => NaN);
        if (count === 0 && ++quiet >= rounds) return done();
        if (count !== 0) quiet = 0;
        if (count > 0 && Date.now() - said > 600_000) {
            log(`a new version waits: ${count} here`);
            said = Date.now();
        }
        setTimeout(check, every, quiet, said);
    };
    return () => {
        if (waiting) return;
        waiting = true;
        log('a new version is here: it starts when nobody plays');
        void check(0, 0);
    };
}
