const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
$('college').textContent = CONFIG.college;

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
// A number that runs up from zero.
function count(n) {
  const node = el('b', {}, String(still ? n : 0));
  let start;
  const step = (now) => {
    start ??= now;
    const part = Math.min((now - start) / 800, 1);
    node.textContent = Math.round(n * part);
    if (part < 1) requestAnimationFrame(step);
  };
  if (!still) requestAnimationFrame(step);
  return node;
}

// Requests the Vice Principal has opened stay open when the list is redrawn.
const opened = new Set();

async function load() {
  const q = new URLSearchParams(['from', 'to'].map((k) => [k, $(k).value]).filter(([, v]) => v));
  const res = await fetch(`/api/admin/feedback?${q}`);
  $('login').hidden = res.status !== 401;
  $('dash').hidden = !res.ok;
  if (res.status === 401) return;
  if (!res.ok) { $('login').hidden = false; $('error').textContent = 'Could not load feedback. Try again.'; return; }
  const { rows } = await res.json();
  $('download').href = `/api/admin/report.csv?${q}`;
  $('period').textContent = `Report period: ${$('from').value || 'start'} to ${$('to').value || 'today'}`;
  const notDone = rows.filter((r) => r.outcome !== 'yes' && r.status !== 'solved').length;
  $('summary').textContent = rows.length
    ? ''
    : 'No feedback for these dates yet.';

  $('stats').replaceChildren(...[
    ['Received', rows.length],
    ['Need follow-up', notDone],
    ['Came 3 times or more', rows.filter((r) => r.times === '3+').length],
    ['Waited over 2 hours', rows.filter((r) => r.wait === 'over 2 hours').length],
    ['Gave 4 or 5 stars', rows.filter((r) => r.stars >= 4).length],
  ].map(([label, n]) => el('div', {}, count(n), el('span', {}, label))));
  const thanked = rows.filter((r) => r.thanks).map((r) => el('li', {}, el('b', {}, r.thanks), `, thanked by ${r.name}`));
  $('thanked').replaceChildren(...(thanked.length ? thanked : [el('li', {}, 'No one has been thanked for these dates yet.')]));

  const problems = {};
  for (const r of rows) for (const v of r.visits) for (const p of v.problems || []) problems[`${p} at ${v.office}`] = (problems[`${p} at ${v.office}`] || 0) + 1;
  const top = Object.entries(problems).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, n]) => el('li', {}, el('b', {}, name), `: ${n}`));
  $('problems').replaceChildren(...(top.length ? top : [el('li', {}, 'No problems reported for these dates.')]));

  const ideas = {};
  for (const r of rows) for (const i of r.ideas || []) ideas[i] = (ideas[i] || 0) + 1;
  const wanted = Object.entries(ideas).sort((a, b) => b[1] - a[1]).map(([name, n]) => el('li', {}, el('b', {}, name), `: ${n}`));
  $('wanted').replaceChildren(...(wanted.length ? wanted : [el('li', {}, 'No ideas received for these dates.')]));

  const offices = {};
  for (const r of rows) for (const v of r.visits) (offices[v.office] ??= { good: 0, okay: 0, bad: 0 })[v.rating]++;
  $('offices').replaceChildren(...Object.entries(offices).sort((a, b) => b[1].bad - a[1].bad).map(([name, c]) => {
    const total = c.good + c.okay + c.bad;
    const track = el('div', { className: 'track', role: 'img', ariaLabel: `${c.good} good, ${c.okay} okay, ${c.bad} bad` },
      ...['good', 'okay', 'bad'].map((k) => { const i = el('i', { className: k }); i.style.width = `${(c[k] / total) * 100}%`; return i; }));
    return el('div', { className: 'office' }, el('span', {}, name), track, el('span', { className: 'tag bad' }, `${c.bad} of ${total} bad`));
  }));

  $('list').replaceChildren(...rows.map((r, i) => { const card = entry(r); card.style.setProperty('--i', Math.min(i, 8)); return card; }));
}

function entry(r) {
  const reply = el('input', { value: r.reply, maxLength: 500, placeholder: 'Reply the student will see', ariaLabel: `Reply to ${r.name}` });
  const solved = r.status === 'solved';
  const note = el('span', { role: 'status' });
  const save = async (status) => {
    const res = await fetch(`/api/admin/feedback/${r.id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status, reply: reply.value }) });
    if (res.ok || res.status === 401) load(); else note.textContent = ' Not saved. Try again.';
  };
  const worst = ['bad', 'okay', 'good'].find((k) => r.visits.some((v) => v.rating === k));
  const card = el('details', { className: `sheet entry ${solved ? 'solved' : 'open'}`, open: opened.has(r.id) },
    el('summary', {},
      el('span', {}, el('b', {}, `${{ bad: '😞', okay: '😐', good: '😀' }[worst]} ${r.name}`), el('small', {}, `${r.purpose}, ${new Date(r.created_at).toLocaleDateString('en-IN')}`)),
      el('span', { className: `pill ${solved ? 'good' : 'okay'}` }, solved ? 'Solved' : 'Open')),
    el('p', {}, `${r.register_no ? `Register no. ${r.register_no}. ` : ''}${r.department}, passed out ${r.passed_year}`),
    el('p', {}, `${new Date(r.created_at).toLocaleString('en-IN')}. Came for: ${r.purpose}. Work done: ${r.outcome}. Ref ${r.ref}.`),
    el('p', {}, ...r.visits.map((v) => el('span', { className: `tag ${v.rating}` }, `${v.office}: ${v.rating}${v.problems?.length ? ` (${v.problems.join(', ')})` : ''}. `))),
    el('p', {}, `Times came: ${r.times}. Waited: ${r.wait}.`),
    r.stars ? el('p', {}, `Overall: ${r.stars} of 5 stars`) : '',
    r.ideas?.length ? el('p', {}, `Wants: ${r.ideas.join(', ')}`) : '',
    r.thanks ? el('p', {}, `Thanked: ${r.thanks}`) : '',
    r.comment ? el('p', {}, `“${r.comment}”`) : '',
    el('p', {}, solved ? 'Solved.' : 'Open.', r.reply ? ` Reply: ${r.reply}` : ''),
    el('div', { className: 'bar noprint' }, el('div', {}, reply),
      el('button', { className: 'quiet', onclick: () => save(r.status) }, 'Save reply'),
      el('button', { onclick: () => save(solved ? 'open' : 'solved') }, solved ? 'Reopen' : 'Mark as solved')),
    note);
  card.addEventListener('toggle', () => (card.open ? opened.add(r.id) : opened.delete(r.id)));
  return card;
}

$('logout').addEventListener('click', async () => {
  const res = await fetch('/api/admin/logout', { method: 'POST' }).catch(() => null);
  if (!res?.ok) { $('summary').textContent = 'Could not log out. Check your internet and try again.'; return; }
  location.reload(); // drops the students' details from the screen
});
$('all').addEventListener('click', () => {
  const open = $('all').getAttribute('aria-pressed') !== 'true';
  for (const d of document.querySelectorAll('#dash details')) d.open = open;
  $('all').setAttribute('aria-pressed', open);
  $('all').textContent = open ? 'Close all' : 'Open all';
});
// The PDF shows everything, then the page goes back to how it was.
let closed = [];
addEventListener('beforeprint', () => {
  closed = [...document.querySelectorAll('#dash details:not([open])')];
  for (const d of closed) d.open = true;
});
addEventListener('afterprint', () => { for (const d of closed) d.open = false; });

$('login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: $('password').value }) });
  if (!res.ok) {
    $('error').textContent = (await res.json()).error;
    $('login').classList.remove('shake');
    void $('login').offsetWidth; // restart the animation on every wrong try
    $('login').classList.add('shake');
    return;
  }
  $('password').value = $('error').textContent = '';
  load();
});
$('peek').addEventListener('click', () => {
  const show = $('password').type === 'password';
  $('password').type = show ? 'text' : 'password';
  $('peek').textContent = show ? 'Hide' : 'Show';
  $('peek').setAttribute('aria-pressed', show);
});
for (const tab of document.querySelectorAll('[data-show]')) {
  tab.addEventListener('click', () => {
    for (const other of document.querySelectorAll('[data-show]')) other.setAttribute('aria-pressed', other === tab);
    $('list').dataset.only = tab.dataset.show;
  });
}
$('filter').addEventListener('submit', (e) => { e.preventDefault(); load(); });
load();
