import pg from 'pg';
import { readFileSync } from 'node:fs';
const [name, schema, action] = process.argv.slice(2);
if (!['finance', 'casino'].includes(name) || !/^test_[a-f0-9]{16}$/.test(schema)) throw Error('Invalid test schema');
const config = JSON.parse(readFileSync('.local/' + name + '.json'));
const client = new pg.Client(config);
await client.connect();
try {
    if (action === 'create') await client.query('CREATE SCHEMA ' + schema);
    else if (action === 'drop') await client.query('DROP SCHEMA ' + schema + ' CASCADE');
} finally {
    await client.end();
}
