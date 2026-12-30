const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const chip = (type, name, value, label, cls, face = '') => el('label', {}, el('input', { type, name, value }), el('span', { className: cls || '' }, face ? el('i', { ariaHidden: 'true' }, face.trim()) : '', words(label)));

// Language: the page keeps English values, only what the student reads changes.
let lang = 'en';
const t = (s) => (lang === 'ta' && TAMIL[s]) || s;
const words = (s) => { const n = el('span', {}, t(s)); n.dataset.i18n = s; return n; };
function setLanguage(next) {
  lang = next;
  document.documentElement.lang = lang;
  for (const n of document.querySelectorAll('[data-i18n]')) {
    n.dataset.i18n ||= n.textContent;
    n.textContent = t(n.dataset.i18n);
  }
  $('lang').textContent = lang === 'ta' ? 'English' : 'தமிழ்';
  $('lang').lang = lang === 'ta' ? 'en' : 'ta';
  $('error').textContent = $('result').textContent = '';
  try { localStorage.setItem('lang', lang); } catch {}
}
$('lang').addEventListener('click', () => setLanguage(lang === 'ta' ? 'en' : 'ta'));

$('college').textContent = CONFIG.college;
$('place').textContent = CONFIG.place || '';
const option = (text, value = text) => {
  const node = new Option(text, value);
  node.dataset.i18n = text;
  return node;
};
$('department').append(option('Select an option', ''),
  ...CONFIG.departments.map(({ group, code, courses }) => el('optgroup', { label: group }, ...courses.map((c) => option(`${c} - ${code}`)))),
  option('Other'));
$('purpose').append(option('Select an option', ''), ...CONFIG.purposes.map((p) => option(p)));
// "Other" purpose: a box opens for the student to type it.
let otherPurpose = '';
function showTyped() {
  $('typed').hidden = !($('purpose').value === 'Other' && otherPurpose);
  $('typed-text').textContent = otherPurpose;
}
function askPurpose() {
  $('other-text').value = otherPurpose;
  $('other').returnValue = ''; // so closing with Esc does not count as Save
  $('other').showModal();
  $('other-text').focus();
}
$('purpose').addEventListener('change', () => { if ($('purpose').value === 'Other') askPurpose(); showTyped(); });
$('edit-purpose').addEventListener('click', askPurpose);
$('other').addEventListener('close', () => {
  if ($('other').returnValue === 'save') otherPurpose = $('other-text').value.trim();
  if (!otherPurpose) $('purpose').value = '';
  showTyped();
  $('form').dispatchEvent(new Event('change')); // recount, and clear the guide if this was it
});
const purposeGiven = () => $('purpose').value && ($('purpose').value !== 'Other' || otherPurpose);
$('passedYear').max = new Date().getFullYear();
const PROBLEMS = ['Long queue', 'Staff not available', 'Asked to come again', 'No clear information', 'Extra documents asked', 'Rude behaviour', 'Other problem'];
const IDEAS = ['Apply for certificates online', 'Faster processing', 'One counter for everything', 'Clear list of documents', 'Better signboards', 'Seats and drinking water', 'Nothing, all was good'];
const ICONS = { 'College office': '🏛️', 'Exam cell': '📝', 'Accounts': '💳', 'My department (HOD)': '🎓', 'Library': '📚', "Principal's office": '🖋️' };
$('offices').append(...CONFIG.offices.map((o) => chip('checkbox', 'office', o, o, '', ICONS[o] || '🏢')));

$('ideas').append(...IDEAS.map((i) => chip('checkbox', 'idea', i, i)));

$('offices').addEventListener('change', (e) => {
  const { value, checked } = e.target;
  const i = CONFIG.offices.indexOf(value);
  if (!checked) { $(`stop${i}`).remove(); return grade(); }
  const faces = [['good', '😀 ', 'Good'], ['okay', '😐 ', 'Average'], ['bad', '😞 ', 'Poor']].map(([v, face, label]) => chip('radio', `rate${i}`, v, label, v, face));
  const stop = el('li', { id: `stop${i}` }, el('b', {}, words(value)), el('div', { className: 'chips', role: 'group', ariaLabel: value }, ...faces));
  const tags = el('div', { className: 'problems', hidden: true }, el('p', {}, words('Please select the difficulties you faced')),
    el('div', { className: 'chips' }, ...PROBLEMS.map((p) => chip('checkbox', `problem${i}`, p, p))));
  stop.append(tags);
  stop.addEventListener('change', (ev) => { if (ev.target.type === 'radio') tags.hidden = ev.target.value === 'good'; });
  stop.dataset.office = value;
  stop.addEventListener('change', grade);
  $('route').append(stop);
  grade();
});

// The college's result on its own marksheet, shown once every office has a grade.
function grade() {
  const stops = [...$('route').children];
  $('marksheet').hidden = !stops.length;
  const marks = stops.map((s) => s.querySelector('input[type=radio]:checked')?.value);
  const result = !stops.length || marks.includes(undefined) ? ''
    : marks.includes('bad') ? 'Overall result: Needs improvement'
    : marks.includes('okay') ? 'Overall result: Satisfactory' : 'Overall result: Excellent';
  $('grade').replaceChildren(...(result ? [words(result)] : []));
  $('grade').className = `result ${marks.includes('bad') ? 'bad' : 'good'}`;
}

// The student's answers, written up as a marksheet for the college.
function report() {
  const form = $('form');
  const picked = (name) => {
    const span = form.querySelector(`input[name=${name}]:checked`)?.nextElementSibling;
    return span ? words(span.dataset.i18n || span.textContent) : '';
  };
  const marks = [...$('route').children].map((s) => [s.dataset.office, s.querySelector('input[type=radio]:checked')?.value]).filter(([, m]) => m);
  $('report').hidden = !marks.length;
  const stars = Number(form.querySelector('input[name=stars]:checked')?.value || 0);
  const row = (label, value, cls = '') => el('tr', {}, el('th', { scope: 'row' }, words(label)), el('td', { className: cls }, value));
  $('who').textContent = [$('name').value.trim(), $('registerNo').value.trim().toUpperCase(), $('department').value].filter(Boolean).join(', ');
  $('rows').replaceChildren(
    ...marks.map(([office, m]) => row(office, words({ good: 'Good', okay: 'Average', bad: 'Poor' }[m]), m)),
    ...[['Number of visits', picked('times')], ['Waiting time', picked('wait')], ['Work completed', picked('outcome')]].filter(([, v]) => v).map(([k, v]) => row(k, v)),
    ...(stars ? [row('Overall', '★'.repeat(stars) + '☆'.repeat(5 - stars), 'gold')] : []),
  );
}

// How much of the form is filled: the thirteen things that are compulsory.
function progress() {
  const form = $('form');
  const stops = [...$('route').children];
  const done = [
    ...['name', 'registerNo', 'department', 'passedYear'].map((id) => $(id).value.trim()),
    purposeGiven(),
    stops.length && stops.every((s) => {
      const mark = s.querySelector('input[type=radio]:checked')?.value;
      return mark === 'good' || (mark && s.querySelector('input[type=checkbox]:checked'));
    }),
    ...['thanks-to', 'comment'].map((id) => $(id).value.trim()),
    form.querySelector('input[name=stars]:checked'),
    $('ideas').querySelector('input:checked'),
    ...['times', 'wait', 'outcome'].map((n) => form.querySelector(`input[name=${n}]:checked`)),
  ].filter(Boolean).length;
  report();
  $('meter').value = done;
  if ($('count').textContent !== `${done}/13`) $('count').textContent = `${done}/13`;
}
for (const type of ['input', 'change']) $('form').addEventListener(type, progress);
$('offices').addEventListener('change', progress);
// "Nothing" and the other ideas cancel each other.
$('ideas').addEventListener('change', (e) => {
  const nothing = (box) => box.value === 'Nothing, all was good';
  if (e.target.checked) for (const box of $('ideas').querySelectorAll('input')) if (nothing(box) !== nothing(e.target)) box.checked = false;
  progress();
});

// Speaking the comment, only on browsers that can do it.
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Speech) {
  $('speak').hidden = false;
  $('speak').addEventListener('click', () => {
    const listener = new Speech();
    listener.lang = lang === 'ta' ? 'ta-IN' : 'en-IN';
    listener.onresult = (e) => { $('comment').value = `${$('comment').value} ${e.results[0][0].transcript}`.trim().slice(0, 1000); progress(); };
    listener.onend = () => { $('speak').disabled = false; };
    listener.onerror = () => { $('error').textContent = t('Voice input was not recognised. Please type instead.'); };
    $('speak').disabled = true;
    listener.start();
  });
}

async function request(url, body) {
  const res = await fetch(url, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}
const message = (e) => (e instanceof TypeError || e instanceof SyntaxError ? t('Unable to reach the college server. Please check your internet connection and try again.') : t(e.message));

// The first compulsory answer still missing, in the order it appears on the page.
function firstMissing() {
  const form = $('form');
  const filled = (id) => () => $(id).value.trim();
  const picked = (name) => () => form.querySelector(`input[name=${name}]:checked`);
  const group = (name) => () => form.querySelector(`input[name=${name}]`).closest('.chips');
  const year = () => { const y = Number($('passedYear').value); return Number.isInteger(y) && y >= 1970 && y <= new Date().getFullYear(); };
  const checks = [
    [filled('name'), () => $('name'), 'Please enter your full name.'],
    [filled('registerNo'), () => $('registerNo'), 'Please enter your register number.'],
    [filled('department'), () => $('department'), 'Please select your course.'],
    [year, () => $('passedYear'), 'Please enter your year of completion.'],
    [filled('purpose'), () => $('purpose'), 'Please select the purpose of your visit.'],
    [purposeGiven, () => $('purpose'), 'Please type the purpose of your visit.'],
    [() => $('route').children.length, () => $('offices'), 'Please select the offices you visited and rate each one.'],
    ...[...$('route').children].flatMap((stop) => {
      const mark = () => stop.querySelector('input[type=radio]:checked')?.value;
      return [
        [mark, () => stop, 'Please rate your visit to', stop.dataset.office],
        [() => mark() === 'good' || stop.querySelector('input[type=checkbox]:checked'), () => stop.querySelector('.problems'), 'Please select the difficulty faced at each office rated Average or Poor.'],
      ];
    }),
    [picked('times'), group('times'), 'Please state the number of visits made.'],
    [picked('wait'), group('wait'), 'Please state your waiting time.'],
    [picked('outcome'), group('outcome'), 'Please state whether your work was completed.'],
    [picked('stars'), group('stars'), 'Please give your visit a star rating.'],
    [() => $('ideas').querySelector('input:checked'), () => $('ideas'), 'Please select at least one suggested improvement.'],
    [filled('thanks-to'), () => $('thanks-to'), 'Please name the staff member who assisted you, or write No one.'],
    [filled('comment'), () => $('comment'), 'Please describe your experience in the last box.'],
  ];
  const found = checks.find(([done]) => !done());
  if (!found) return null;
  const [done, where, text, office] = found;
  return { done, node: where(), text, office };
}

// Takes the student to the skipped answer and says what is needed, right there.
let guide = null;
function clearGuide() {
  guide?.node.classList.remove('missing');
  guide?.note.remove();
  guide = null;
}
function showGuide({ done, node, text, office }) {
  clearGuide();
  const note = el('p', { className: 'why', role: 'alert' }, words(text), office ? el('span', {}, ' ', words(office)) : '');
  node.classList.add('missing');
  node.before(note);
  guide = { done, node, note };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  note.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  (node.matches('input, select, textarea') ? node : node.querySelector('input'))?.focus({ preventScroll: true });
}
for (const type of ['input', 'change']) $('form').addEventListener(type, () => { if (guide?.done()) clearGuide(); });

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const stops = [...$('route').children];
  data.visits = stops.map((s) => ({ office: s.dataset.office, rating: s.querySelector('input[type=radio]:checked')?.value,
    problems: [...s.querySelectorAll('input[type=checkbox]:checked')].map((c) => c.value) }));
  if (data.purpose === 'Other') data.purpose = `Other: ${otherPurpose}`;
  data.ideas = [...$('ideas').querySelectorAll('input:checked')].map((c) => c.value);
  clearGuide();
  $('error').textContent = '';
  const missing = firstMissing();
  if (missing) return showGuide(missing);
  const button = e.target.querySelector('button.wideButton');
  button.disabled = true;
  $('error').textContent = '';
  try {
    const { ref } = await request('/api/feedback', data);
    $('ref').textContent = ref;
    $('today').textContent = new Date().toLocaleDateString('en-IN');
    e.target.hidden = true;
    $('thanks').insertBefore($('report'), $('thanks').lastElementChild); // their copy, under the reference number
    $('progress').hidden = true;
    $('thanks').hidden = false;
    $('thanks').focus();
    $('code').value = ref;
  } catch (err) {
    $('error').textContent = message(err);
  }
  button.disabled = false;
});

$('check').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const s = await request(`/api/status?ref=${encodeURIComponent($('code').value.trim())}`);
    $('result').textContent = `${s.status === 'solved' ? t('Resolved.') : t('Pending.')} ${s.reply || t('No reply has been received yet.')}`;
  } catch (err) {
    $('result').textContent = message(err);
  }
});

try { if (localStorage.getItem('lang') === 'ta') setLanguage('ta'); } catch {}
