const crypto = require('node:crypto');
const QRCode = require('qrcode');

const OUTCOMES = ['yes', 'partly', 'no'];
const RATINGS = ['good', 'okay', 'bad'];
const TIMES = ['1', '2', '3+'];
const WAITS = ['under 30 minutes', '30 minutes to 2 hours', 'over 2 hours'];
const PROBLEMS = ['Long queue', 'Staff not available', 'Asked to come again', 'No clear information', 'Extra documents asked', 'Rude behaviour', 'Other problem'];
const IDEAS = ['Apply for certificates online', 'Faster processing', 'One counter for everything', 'Clear list of documents', 'Better signboards', 'Seats and drinking water', 'Nothing, all was good'];
const SESSION_MS = 8 * 3600 * 1000;

// The poster's QR code: round dots and soft corner eyes in college purple, with a clear
// middle for the emblem. Error level H lets phones read it although the middle is covered.
function qrSvg(url) {
  const { size, data } = QRCode.create(url, { errorCorrectionLevel: 'H' }).modules;
  const corner = [[0, 0], [size - 7, 0], [0, size - 7]];
  const mid = size / 2;
  const clear = size * 0.13; // radius left empty for the emblem
  let dots = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inEye = corner.some(([cx, cy]) => x >= cx && x < cx + 7 && y >= cy && y < cy + 7);
      if (!data[y * size + x] || inEye || Math.hypot(x + 0.5 - mid, y + 0.5 - mid) < clear) continue;
      dots += `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.5"/>`;
    }
  }
  const eyes = corner.map(([x, y]) => `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" fill="none" stroke="#3b1573" stroke-width="1"/>`
    + `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="0.8" fill="#6d28d9"/>`).join('');
  const box = size + 4; // quiet white margin of two dots on every side
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${box} ${box}">`
    + `<rect x="-2" y="-2" width="${box}" height="${box}" fill="#fff"/>`
    + `<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${size}" y2="${size}"><stop stop-color="#6d28d9"/><stop offset="1" stop-color="#1a0d33"/></linearGradient>`
    + `<g fill="url(#g)">${dots}</g>${eyes}</svg>`;
}

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function validate(b) {
  const f = {
    registerNo: text(b.registerNo, 30).replace(/\s+/g, '').toUpperCase(),
    name: text(b.name, 80), department: text(b.department, 80),
    passedYear: Number(b.passedYear), purpose: text(b.purpose, 120),
    outcome: b.outcome, times: b.times, wait: b.wait, thanks: text(b.thanks, 100), comment: text(b.comment, 1000),
    stars: [1, 2, 3, 4, 5].includes(Number(b.stars)) ? Number(b.stars) : null,
    ideas: Array.isArray(b.ideas) ? IDEAS.filter((i) => b.ideas.includes(i)) : [],
    visits: (Array.isArray(b.visits) ? b.visits : []).slice(0, 12)
      .map((v) => ({ office: text(v?.office, 60), rating: v?.rating,
        problems: v?.rating !== 'good' && Array.isArray(v?.problems) ? PROBLEMS.filter((p) => v.problems.includes(p)) : [] }))
      .filter((v) => v.office && RATINGS.includes(v.rating)),
  };
  if (!f.name) return { error: 'Please enter your full name.' };
  if (!/^[A-Z0-9/-]{3,20}$/.test(f.registerNo)) return { error: 'Please enter your register number.' };
  if (!f.department) return { error: 'Please select your course.' };
  if (!Number.isInteger(f.passedYear) || f.passedYear < 1970 || f.passedYear > new Date().getFullYear()) return { error: 'Please enter your year of completion.' };
  if (!f.purpose) return { error: 'Please select the purpose of your visit.' };
  if (/^Other:?$/.test(f.purpose)) return { error: 'Please type the purpose of your visit.' };
  if (!f.visits.length) return { error: 'Please select the offices you visited and rate each one.' };
  if (f.visits.some((v) => v.rating !== 'good' && !v.problems.length)) return { error: 'Please select the difficulty faced at each office rated Average or Poor.' };
  if (!OUTCOMES.includes(f.outcome)) return { error: 'Please state whether your work was completed.' };
  if (!TIMES.includes(f.times)) return { error: 'Please state the number of visits made.' };
  if (!WAITS.includes(f.wait)) return { error: 'Please state your waiting time.' };
  if (!f.stars) return { error: 'Please give your visit a star rating.' };
  if (!f.ideas.length) return { error: 'Please select at least one suggested improvement.' };
  if (!f.thanks) return { error: 'Please name the staff member who assisted you, or write No one.' };
  if (!f.comment) return { error: 'Please describe your experience in the last box.' };
  return { f };
}

function newRef() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 8 }, () => abc[crypto.randomInt(abc.length)]).join('');
}

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const sign = (exp) => crypto.createHmac('sha256', process.env.ADMIN_PASSWORD).update(exp).digest('hex');
function loggedIn(req) {
  if (!process.env.ADMIN_PASSWORD) return false;
  const [exp, mac] = (/(?:^|;\s*)vp=([^;]+)/.exec(req.headers.cookie || '')?.[1] || '').split('.');
  return Boolean(mac) && Number(exp) > Date.now() && crypto.timingSafeEqual(sha(mac), sha(sign(exp)));
}

async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body; // Vercel pre-parses
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 20000) throw new SyntaxError('too large');
  }
  return JSON.parse(raw || '{}');
}

function send(res, code, data, headers = {}) {
  const isText = typeof data === 'string';
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
  res.end(isText ? data : JSON.stringify(data));
}

// Dates are read as Indian time, so "today" means the college's today.
function range(url) {
  const day = (k) => (/^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get(k) || '') ? url.searchParams.get(k) : null);
  return [day('from'), day('to')];
}
const listSql = `select * from feedback
  where ($1::date is null or (created_at at time zone 'Asia/Kolkata')::date >= $1::date)
    and ($2::date is null or (created_at at time zone 'Asia/Kolkata')::date <= $2::date)
  order by created_at desc`;

function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop Excel running typed text as a formula
  return `"${s.replace(/"/g, '""')}"`;
}

function createHandler(db) {
  let failed = [];
  return async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      const path = url.searchParams.has('route') ? `/api/${url.searchParams.get('route')}` : url.pathname;
      const route = `${req.method} ${path}`;

      if (route === 'POST /api/feedback') {
        const { f, error } = validate(await readBody(req) || {});
        if (error) return send(res, 400, { error });
        const ref = newRef();
        await db.query(`insert into feedback (ref,name,department,passed_year,purpose,visits,outcome,comment,times,wait,thanks,stars,ideas,register_no)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [ref, f.name, f.department, f.passedYear, f.purpose, JSON.stringify(f.visits), f.outcome, f.comment, f.times, f.wait, f.thanks, f.stars, JSON.stringify(f.ideas), f.registerNo]);
        return send(res, 201, { ref });
      }
      if (route === 'GET /api/status') {
        const { rows } = await db.query('select created_at, status, reply from feedback where ref=$1',
          [text(url.searchParams.get('ref'), 8).toUpperCase()]);
        if (!rows[0]) return send(res, 404, { error: 'No feedback was found with that reference number.' });
        return send(res, 200, { date: rows[0].created_at, status: rows[0].status, reply: rows[0].reply });
      }
      if (route === 'GET /api/qr') {
        const host = req.headers['x-forwarded-host'] || req.headers.host;
        const proto = req.headers['x-forwarded-proto'] || 'http';
        const svg = qrSvg(process.env.SITE_URL || `${proto}://${host}/`);
        return send(res, 200, svg, { 'content-type': 'image/svg+xml' });
      }
      if (route === 'POST /api/admin/login') {
        failed = failed.filter((t) => t > Date.now() - 60000);
        if (failed.length >= 5) return send(res, 429, { error: 'Too many tries. Wait one minute.' });
        const { password } = await readBody(req) || {};
        const real = process.env.ADMIN_PASSWORD;
        if (!real || !crypto.timingSafeEqual(sha(password), sha(real))) {
          failed.push(Date.now());
          return send(res, 401, { error: 'Wrong password.' });
        }
        const exp = String(Date.now() + SESSION_MS);
        const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
        return send(res, 200, { ok: true }, { 'set-cookie': `vp=${exp}.${sign(exp)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${secure}` });
      }

      if (route === 'POST /api/admin/logout') {
        return send(res, 200, { ok: true }, { 'set-cookie': 'vp=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
      }

      if (path.startsWith('/api/admin/')) {
        if (!loggedIn(req)) return send(res, 401, { error: 'Log in first.' });
        if (route === 'GET /api/admin/feedback') {
          return send(res, 200, { rows: (await db.query(listSql, range(url))).rows });
        }
        if (route === 'GET /api/admin/report.csv') {
          const { rows } = await db.query(listSql, range(url));
          const head = ['Reference', 'Date', 'Full name', 'Department', 'Passed year', 'Work', 'Offices visited', 'Work completed', 'Number of visits', 'Waiting time', 'Staff thanked', 'Comment', 'Status', 'Reply', 'Stars', 'Ideas', 'Register number'];
          const lines = rows.map((r) => [r.ref, r.created_at.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }), r.name, r.department,
            r.passed_year, r.purpose, r.visits.map((v) => `${v.office}: ${v.rating}${v.problems?.length ? ` (${v.problems.join(', ')})` : ''}`).join('; '), r.outcome, r.times, r.wait, r.thanks, r.comment, r.status, r.reply, r.stars, (r.ideas || []).join(', '), r.register_no]);
          return send(res, 200, '\ufeff' + [head, ...lines].map((l) => l.map(csvCell).join(',')).join('\r\n'),
            { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="feedback-report.csv"' });
        }
        const id = /^POST \/api\/admin\/feedback\/(\d{1,9})$/.exec(route)?.[1];
        if (id) {
          const b = await readBody(req) || {};
          const r = await db.query('update feedback set status=$2, reply=$3 where id=$1',
            [id, b.status === 'solved' ? 'solved' : 'open', text(b.reply, 500)]);
          return r.rowCount ? send(res, 200, { ok: true }) : send(res, 404, { error: 'Not found.' });
        }
      }
      return send(res, 404, { error: 'Not found.' });
    } catch (e) {
      if (e instanceof SyntaxError) return send(res, 400, { error: 'The request could not be read.' });
      console.error(e);
      return send(res, 500, { error: 'Something went wrong on our side. Kindly try again.' });
    }
  };
}
module.exports = { createHandler };
