import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const defaultDbPath = process.env.VERCEL
  ? '/tmp/mandilens.db'
  : path.resolve(__dirname, '../../data/mandilens.db');
const dbPath = process.env.DB_PATH
  ? path.resolve(__dirname, '..', process.env.DB_PATH)
  : defaultDbPath;

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const rawDb = new DatabaseSync(dbPath);
rawDb.exec('PRAGMA journal_mode = WAL;');
rawDb.exec('PRAGMA foreign_keys = ON;');

function normalizeParams(params) {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p;
  });
}

let txDepth = 0;

const db = {
  prepare(sql) {
    const stmt = rawDb.prepare(sql);
    return {
      get(...params) {
        const row = stmt.get(...normalizeParams(params));
        return row ? { ...row } : undefined;
      },
      all(...params) {
        return stmt.all(...normalizeParams(params)).map((r) => ({ ...r }));
      },
      run(...params) {
        const info = stmt.run(...normalizeParams(params));
        return {
          changes: Number(info.changes),
          lastInsertRowid: Number(info.lastInsertRowid),
        };
      },
    };
  },
  exec(sql) {
    return rawDb.exec(sql);
  },
  pragma(pragmaStr) {
    return rawDb.exec(`PRAGMA ${pragmaStr};`);
  },
  transaction(fn) {
    return (...args) => {
      const savepoint = `sp_${txDepth}`;
      if (txDepth === 0) {
        rawDb.exec('BEGIN IMMEDIATE;');
      } else {
        rawDb.exec(`SAVEPOINT ${savepoint};`);
      }
      txDepth += 1;
      try {
        const result = fn(...args);
        txDepth -= 1;
        if (txDepth === 0) {
          rawDb.exec('COMMIT;');
        } else {
          rawDb.exec(`RELEASE SAVEPOINT ${savepoint};`);
        }
        return result;
      } catch (err) {
        txDepth -= 1;
        try {
          if (txDepth === 0) {
            rawDb.exec('ROLLBACK;');
          } else {
            rawDb.exec(`ROLLBACK TO SAVEPOINT ${savepoint};`);
          }
        } catch {
          // ignore rollback error
        }
        throw err;
      }
    };
  },
};

export function initializeDatabase() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schemaSql);

  const migrationsDir = path.join(__dirname, 'migrations');
  if (fs.existsSync(migrationsDir)) {
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const checkStmt = db.prepare('SELECT 1 FROM schema_migrations WHERE version = ?');
    const insertStmt = db.prepare('INSERT INTO schema_migrations (version) VALUES (?)');

    for (const file of files) {
      const existing = checkStmt.get(file);
      if (!existing) {
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        const runMigration = db.transaction(() => {
          db.exec(sql);
          insertStmt.run(file);
        });
        runMigration();
      }
    }
  }
}

export default db;
