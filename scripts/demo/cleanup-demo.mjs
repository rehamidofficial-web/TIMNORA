import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const statePath = path.join(here, '.demo-state.json');

function arg(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function readState() {
  try {
    return JSON.parse(fs.readFileSync(statePath, 'utf8'));
  } catch {
    return null;
  }
}

function readEnvDatabaseUrl() {
  const envPath = path.join(root, '.env');
  const text = fs.readFileSync(envPath, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^DATABASE_URL=(.*)$/);
    if (match) return match[1].trim().replace(/^['"]|['"]$/g, '');
  }
  throw new Error('DATABASE_URL tidak ditemukan di file environment utama.');
}

const DRY_RUN_COUNTS = [
  ['agent_reports',
    'SELECT COUNT(*) FROM agent_reports ar JOIN agents a ON ar.agent_id=a.id JOIN offices o ON a.office_id=o.id JOIN workspaces w ON o.workspace_id=w.id JOIN users u ON w.owner_id=u.id WHERE u.email=$1'],
  ['agent_activities',
    'SELECT COUNT(*) FROM agent_activities aa JOIN agents a ON aa.agent_id=a.id JOIN offices o ON a.office_id=o.id JOIN workspaces w ON o.workspace_id=w.id JOIN users u ON w.owner_id=u.id WHERE u.email=$1'],
  ['agent_connections',
    'SELECT COUNT(*) FROM agent_connections ac JOIN agents a ON ac.agent_id=a.id JOIN offices o ON a.office_id=o.id JOIN workspaces w ON o.workspace_id=w.id JOIN users u ON w.owner_id=u.id WHERE u.email=$1'],
  ['agents',
    'SELECT COUNT(*) FROM agents a JOIN offices o ON a.office_id=o.id JOIN workspaces w ON o.workspace_id=w.id JOIN users u ON w.owner_id=u.id WHERE u.email=$1'],
  ['office_rooms',
    'SELECT COUNT(*) FROM office_rooms r JOIN offices o ON r.office_id=o.id JOIN workspaces w ON o.workspace_id=w.id JOIN users u ON w.owner_id=u.id WHERE u.email=$1'],
  ['offices',
    'SELECT COUNT(*) FROM offices o JOIN workspaces w ON o.workspace_id=w.id JOIN users u ON w.owner_id=u.id WHERE u.email=$1'],
  ['workspaces',
    'SELECT COUNT(*) FROM workspaces w JOIN users u ON w.owner_id=u.id WHERE u.email=$1'],
  ['users',
    'SELECT COUNT(*) FROM users u WHERE u.email=$1'],
];

async function printDryRunCounts(client, email) {
  for (const [table, sql] of DRY_RUN_COUNTS) {
    const result = await client.query(sql, [email]);
    console.log(`${table}=${result.rows[0].count}`);
  }
  console.log('Dry-run: tidak ada data yang dihapus. Tambahkan --yes untuk menghapus.');
}

async function main() {
  const state = readState();
  const email = arg('email') ?? state?.email;
  if (!email) throw new Error('Email demo tidak diketahui. Gunakan --email atau jalankan seed.');
  if (typeof email !== 'string' || !/^[^@\s]+@example\.test$/i.test(email)) {
    throw new Error('Email cleanup harus berakhiran @example.test.');
  }

  console.log(`Akan menghapus data milik akun demo: ${email}`);

  const require = createRequire(import.meta.url);
  const pg = require(path.join(root, 'server/node_modules/pg'));
  const pool = new pg.Pool({ connectionString: readEnvDatabaseUrl() });
  const client = await pool.connect();
  if (!process.argv.includes('--yes')) {
    try {
      await printDryRunCounts(client, email);
    } finally {
      client.release();
      await pool.end();
    }
    return;
  }

  try {
    await client.query('BEGIN');
    const counts = {};
    async function del(table, sql) {
      const result = await client.query(sql, [email]);
      counts[table] = result.rowCount ?? 0;
    }

    await del('agent_reports',
      'DELETE FROM agent_reports ar USING agents a, offices o, workspaces w, users u WHERE ar.agent_id=a.id AND a.office_id=o.id AND o.workspace_id=w.id AND w.owner_id=u.id AND u.email=$1');
    await del('agent_activities',
      'DELETE FROM agent_activities aa USING agents a, offices o, workspaces w, users u WHERE aa.agent_id=a.id AND a.office_id=o.id AND o.workspace_id=w.id AND w.owner_id=u.id AND u.email=$1');
    await del('agent_connections',
      'DELETE FROM agent_connections ac USING agents a, offices o, workspaces w, users u WHERE ac.agent_id=a.id AND a.office_id=o.id AND o.workspace_id=w.id AND w.owner_id=u.id AND u.email=$1');
    await del('agents',
      'DELETE FROM agents a USING offices o, workspaces w, users u WHERE a.office_id=o.id AND o.workspace_id=w.id AND w.owner_id=u.id AND u.email=$1');
    await del('office_rooms',
      'DELETE FROM office_rooms r USING offices o, workspaces w, users u WHERE r.office_id=o.id AND o.workspace_id=w.id AND w.owner_id=u.id AND u.email=$1');
    await del('offices',
      'DELETE FROM offices o USING workspaces w, users u WHERE o.workspace_id=w.id AND w.owner_id=u.id AND u.email=$1');
    await del('workspaces',
      'DELETE FROM workspaces w USING users u WHERE w.owner_id=u.id AND u.email=$1');
    await del('users',
      'DELETE FROM users u WHERE u.email=$1');

    const check = await client.query(
      'SELECT (SELECT COUNT(*) FROM users u WHERE u.email=$1) AS users_left, (SELECT COUNT(*) FROM workspaces w JOIN users u ON u.id=w.owner_id WHERE u.email=$1) AS ws_left',
      [email],
    );
    if (check.rows[0].users_left !== '0' && check.rows[0].users_left !== 0) {
      throw new Error('Verifikasi cleanup pengguna gagal.');
    }
    if (check.rows[0].ws_left !== '0' && check.rows[0].ws_left !== 0) {
      throw new Error('Verifikasi cleanup workspace gagal.');
    }
    await client.query('COMMIT');
    for (const table of ['agent_reports', 'agent_activities', 'agent_connections', 'agents', 'office_rooms', 'offices', 'workspaces', 'users']) {
      console.log(`${table}=${counts[table] ?? 0}`);
    }
    console.log('users_left=0 ws_left=0');
    if (fs.existsSync(statePath)) fs.unlinkSync(statePath);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.log(`GAGAL ${error instanceof Error ? error.message : 'cleanup gagal'}`);
  process.exitCode = 1;
});
