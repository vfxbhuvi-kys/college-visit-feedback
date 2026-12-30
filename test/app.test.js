const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

process.env.ADMIN_PASSWORD = 'test-password';
const { createHandler } = require('../lib/app');
const { createDb } = require('../lib/db');

let server, base, db, cookie;
const good = {
  name: 'Asha K', registerNo: ' 20bc 1234 ', department: 'Computer Science', passedYear: 2023, purpose: 'Marksheet',
  visits: [{ office: 'Exam cell', rating: 'bad', problems: ['Long queue', 'made up'] }, { office: 'Accounts', rating: 'good', problems: ['Long queue'] }],
  times: '3+', wait: 'over 2 hours', thanks: 'Mrs. Latha, office',
  outcome: 'partly', comment: '=HYPERLINK("x")', stars: '4', ideas: ['Faster processing', 'made up'],
};
const call = (path, body, headers = {}, method) => fetch(base + path, {
  method: method || (body ? 'POST' : 'GET'),
  headers: { 'content-type': 'application/json', ...headers },
  body: body && JSON.stringify(body),
});

test.before(async () => {
  db = createDb(process.env.DATABASE_URL);
  await db.query('drop table if exists feedback');
  server = http.createServer(createHandler(db));
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { server.close(); await db.end(); });

test('rejects missing compulsory details', async () => {
  for (const key of ['name', 'registerNo', 'department', 'passedYear', 'purpose', 'visits', 'outcome', 'times', 'wait', 'stars', 'ideas', 'comment']) {
    const res = await call('/api/feedback', { ...good, [key]: key === 'visits' ? [] : '' });
    assert.strictEqual(res.status, 400, key);
  }
  for (const purpose of ['Other', 'Other:  ']) {
    assert.strictEqual((await call('/api/feedback', { ...good, purpose })).status, 400, purpose);
  }
  assert.strictEqual((await call('/api/feedback', { ...good, thanks: '', purpose: 'Staff name left empty' })).status, 201, 'staff name is optional');
  await db.query('delete from feedback');
  const noReason = await call('/api/feedback', { ...good, visits: [{ office: 'Exam cell', rating: 'okay' }] });
  assert.strictEqual(noReason.status, 400, 'problem');
});

let ref;
test('saves feedback and gives a reference number', async () => {
  const res = await call('/api/feedback', good);
  assert.strictEqual(res.status, 201);
  ref = (await res.json()).ref;
  assert.match(ref, /^[A-Z2-9]{8}$/);
});

test('vice principal pages need login', async () => {
  for (const p of ['/api/admin/feedback', '/api/admin/report.csv']) {
    assert.strictEqual((await call(p)).status, 401, p);
  }
  assert.strictEqual((await call('/api/admin/login', { password: 'wrong' })).status, 401);
  assert.strictEqual((await call('/api/admin/feedback', null, { cookie: 'vp=9999999999999.abc' })).status, 401);
});

test('login, list, filter and download', async () => {
  const res = await call('/api/admin/login', { password: 'test-password' });
  assert.strictEqual(res.status, 200);
  cookie = res.headers.get('set-cookie').split(';')[0];
  const { rows } = await (await call('/api/admin/feedback', null, { cookie })).json();
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].name, 'Asha K');
  assert.deepStrictEqual([rows[0].times, rows[0].wait, rows[0].thanks], ['3+', 'over 2 hours', 'Mrs. Latha, office']);
  assert.strictEqual(rows[0].register_no, '20BC1234');
  assert.deepStrictEqual([rows[0].stars, rows[0].ideas], [4, ['Faster processing']]);
  const none = await (await call('/api/admin/feedback?from=2000-01-01&to=2000-01-02', null, { cookie })).json();
  assert.strictEqual(none.rows.length, 0);
  assert.deepStrictEqual(rows[0].visits.map((v) => v.problems), [['Long queue'], []]);
  const csv = await (await call('/api/admin/report.csv', null, { cookie })).text();
  assert.ok(csv.includes('Asha K') && csv.includes('Exam cell: bad (Long queue)'));
  assert.ok(csv.includes('"3+","over 2 hours"') && csv.includes('Mrs. Latha'));
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`), 'formula is neutralised');
});

test('student sees the reply but no personal details', async () => {
  const { rows } = await (await call('/api/admin/feedback', null, { cookie })).json();
  const res = await call(`/api/admin/feedback/${rows[0].id}`, { status: 'solved', reply: 'Collect on Monday' }, { cookie });
  assert.strictEqual(res.status, 200);
  const status = await (await call(`/api/status?ref=${ref}`)).json();
  assert.deepStrictEqual(Object.keys(status).sort(), ['date', 'reply', 'status']);
  assert.strictEqual(status.reply, 'Collect on Monday');
  assert.strictEqual((await call('/api/status?ref=ZZZZZZZZ')).status, 404);
});

test('QR code points at this website', async () => {
  const res = await call('/api/qr');
  assert.match(res.headers.get('content-type'), /svg/);
});

test('logout clears the login cookie', async () => {
  const res = await call('/api/admin/logout', {});
  assert.strictEqual(res.status, 200);
  assert.match(res.headers.get('set-cookie'), /^vp=;.*Max-Age=0/);
});
