const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
let cur = null, list = [], busy = false;
async function api(action, data = {}) {
  let r;
  try { r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Parsa': '1' }, body: JSON.stringify({ action, ...data }) }); }
  catch { throw new Error('ارتباط با سرور برقرار نشد. اینترنت را بررسی کنید.'); }
  const d = await r.json().catch(() => ({ error: 'پاسخ سرور نامعتبر بود.' }));
  if (r.status === 401 && action !== 'login') show(false);
  if (!r.ok) throw new Error(d.error);
  return d;
}
const run = fn => async e => { e?.preventDefault(); try { await fn(e); } catch (x) { alert(x.message); } };
const show = on => { $('#app').hidden = !on; $('#login').hidden = on; if (!on) document.querySelectorAll('dialog').forEach(d => d.close()); };
const status = () => $('#status').textContent = navigator.onLine ? '🟢 متصل' : '🔴 آفلاین';
onoffline = ononline = status; status();
async function start() {
  const { user, model } = await api('me');
  show(true); cur = null; $('#adminBtn').hidden = user.role !== 'admin';
  $('#who').textContent = `${user.name} | مدل: ${model} | نسخهٔ ۱٫۰`;
  await refresh(); render();
}
async function refresh() { list = (await api('list')).list; drawList(); }
function drawList() {
  const q = $('#search').value.trim();
  $('#list').replaceChildren(...list.filter(c => c.title.includes(q)).map(c => el('li', {},
    el('button', { textContent: c.title, onclick: run(async () => { cur = await api('get', { id: c.id }); $('#app').classList.remove('open'); render(); }) }),
    el('button', { textContent: '✎', title: 'تغییر نام', onclick: run(async () => { const title = prompt('عنوان جدید', c.title); if (title) { await api('rename', { id: c.id, title }); await refresh(); } }) }),
    el('button', { textContent: '✕', title: 'حذف', onclick: run(async () => { if (!confirm('حذف شود؟')) return; await api('delete', { id: c.id }); if (cur?.id === c.id) { cur = null; render(); } await refresh(); }) }))));
}
const copy = (text, label) => el('button', { type: 'button', textContent: label, onclick: run(async e => { await navigator.clipboard.writeText(text); e.target.textContent = 'کپی شد'; }) });
function bubble(m, i) {
  const n = el('div', { className: 'm ' + m.role, dir: 'auto' });
  if (m.role === 'user') n.textContent = m.content;
  else {
    n.innerHTML = DOMPurify.sanitize(marked.parse(m.content), { FORBID_TAGS: ['img', 'style', 'form'] });
    n.querySelectorAll('pre').forEach(p => p.before(copy(p.innerText, 'کپی کد')));
  }
  const bar = el('small', {}, new Date(m.at).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }), copy(m.content, 'کپی'));
  if (m.role === 'user') bar.append(el('button', { textContent: 'ویرایش', onclick: () => { const t = prompt('ویرایش پیام', m.content); if (t) send(t, i); } }));
  else bar.append(el('button', { textContent: 'بازتولید', onclick: () => send(cur.messages[i - 1].content, i - 1) }));
  n.append(bar); return n;
}
const cards = { 'کمک درسی': 'می‌خواهم در یک درس کمکم کنی. اول بپرس کدام درس و کدام مبحث.', 'حل مسئلهٔ ریاضی': 'در حل یک مسئلهٔ ریاضی قدم‌به‌قدم کمکم کن.', 'نوشتن تحقیق': 'برای نوشتن یک تحقیق کمکم کن. اول موضوع را بپرس.', 'برنامه‌نویسی': 'می‌خواهم برنامه‌نویسی تمرین کنم. از کجا شروع کنیم؟', 'ترجمه': 'می‌خواهم متنی را ترجمه کنی.', 'سؤال عمومی': 'یک سؤال عمومی دارم.' };
function render() {
  const box = $('#msgs');
  if (!cur) box.replaceChildren(el('div', { className: 'hello' }, el('h2', { textContent: 'سلام! به PARSA AI خوش اومدی.' }), el('p', { textContent: 'من دستیار هوشمند تو هستم. هر سؤالی داری بپرس تا با هم حلش کنیم!' }),
    el('div', { className: 'cards' }, ...Object.entries(cards).map(([k, v]) => el('button', { textContent: k, onclick: () => send(v) })))));
  else box.replaceChildren(...cur.messages.map(bubble));
  box.scrollTop = box.scrollHeight;
}
async function send(text, cut) {
  text = text.trim(); if (!text || busy) return;
  busy = true; $('#send').disabled = true;
  const box = $('#msgs'), wait = el('div', { className: 'm', textContent: 'در حال فکر کردن…' });
  box.append(wait); box.scrollTop = box.scrollHeight;
  const id = cur?.id;
  try {
    const c = await api('chat', { id, text, cut });
    if (cur?.id === id) { cur = c; render(); }
    if ($('#text').value.trim() === text) $('#text').value = '';
    await refresh();
  } catch (e) {
    wait.textContent = e.message + ' ';
    wait.append(el('button', { textContent: 'تلاش مجدد', onclick: () => { wait.remove(); send(text, cut); } }));
  } finally { busy = false; $('#send').disabled = false; }
}
$('#cf').onsubmit = e => { e.preventDefault(); send($('#text').value); };
$('#text').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#cf').requestSubmit(); } };
$('#clear').onclick = () => $('#text').value = '';
$('#new').onclick = () => { cur = null; $('#app').classList.remove('open'); render(); };
$('#menu').onclick = () => $('#app').classList.toggle(innerWidth > 700 ? 'closed' : 'open');
$('#search').oninput = drawList;
$('#lf').onsubmit = run(async e => { const f = e.target; await api('login', Object.fromEntries(new FormData(f))); f.reset(); await start(); });
$('#out').onclick = run(async () => { await api('logout'); location.reload(); });
$('#setBtn').onclick = () => $('#set').showModal();
document.querySelectorAll('.close').forEach(b => b.onclick = () => b.closest('dialog').close());
$('#pf').onsubmit = run(async e => { const f = e.target; await api('password', Object.fromEntries(new FormData(f))); f.reset(); alert('رمز تغییر کرد.'); });
let prefs = {}; try { prefs = JSON.parse(localStorage.prefs || '{}'); } catch {}
function apply() {
  const r = document.documentElement;
  r.classList.toggle('light', !!prefs.light); r.classList.toggle('still', !!prefs.still); r.style.fontSize = (prefs.size || 16) + 'px';
  $('#light').checked = !!prefs.light; $('#still').checked = !!prefs.still; $('#size').value = prefs.size || 16;
}
$('#set').oninput = e => { if (['light', 'still', 'size'].includes(e.target.id)) { prefs[e.target.id] = e.target.type === 'range' ? +e.target.value : e.target.checked; try { localStorage.prefs = JSON.stringify(prefs); } catch {} apply(); } };
apply();
async function panel() {
  const { users, cfg, api: code } = await api('admin');
  $('#health').textContent = `سرور: فعال | اتصال API: ${code === 200 ? 'برقرار' : 'خطا ' + code}`;
  $('#cfg').model.value = cfg.model; $('#cfg').limit.value = cfg.limit;
  const act = (label, a, name) => el('button', { textContent: label, onclick: run(async () => {
    const extra = {};
    if (a === 'reset' && !(extra.pass = prompt('رمز جدید'))) return;
    if (a === 'removeUser' && !confirm('کاربر و مکالماتش حذف شوند؟')) return;
    await api(a, { name, ...extra }); await panel(); }) });
  $('#users').replaceChildren(...users.map(u => el('p', {}, `${u.name} (${{ admin: 'مدیر', teacher: 'معلم', user: 'کاربر' }[u.role]}) مکالمات: ${u.chats} ${u.off ? '[غیرفعال] ' : ''}`,
    ...(u.role === 'admin' ? [] : [act(u.off ? 'فعال‌سازی' : 'غیرفعال', 'toggle', u.name), act('رمز جدید', 'reset', u.name), act('حذف', 'removeUser', u.name)]))));
}
$('#adminBtn').onclick = run(async () => { await panel(); $('#admin').showModal(); });
$('#cfg').onsubmit = run(async e => { await api('config', Object.fromEntries(new FormData(e.target))); await panel(); });
$('#add').onsubmit = run(async e => { const f = e.target; await api('addUser', Object.fromEntries(new FormData(f))); f.reset(); await panel(); });
start().catch(() => show(false));
