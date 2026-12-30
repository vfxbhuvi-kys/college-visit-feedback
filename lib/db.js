const { Pool } = require('pg');

function createDb(url) {
  if (!url) throw new Error('DATABASE_URL is not set');
  const pool = new Pool({ connectionString: url, max: 3 });
  let ready;
  return {
    async query(text, params) {
      if (/^drop/i.test(text)) { ready = undefined; return pool.query(text); }
      ready ??= pool.query(`create table if not exists feedback (
        id serial primary key,
        ref text unique not null,
        created_at timestamptz not null default now(),
        name text not null,
        department text not null,
        passed_year int not null,
        purpose text not null,
        visits jsonb not null,
        outcome text not null,
        times text not null,
        wait text not null,
        thanks text not null default '',
        comment text not null default '',
        status text not null default 'open',
        reply text not null default ''
      ); alter table feedback enable row level security;
      alter table feedback add column if not exists stars int, add column if not exists ideas jsonb not null default '[]',
        add column if not exists register_no text not null default '';`).catch((e) => { ready = undefined; throw e; });
      await ready;
      return pool.query(text, params);
    },
    end: () => pool.end(),
  };
}
module.exports = { createDb };
