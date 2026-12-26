import crypto from 'node:crypto';
const E = process.env;
async function db(...cmd) {
  const r = await fetch(E.KV_REST_API_URL || E.UPSTASH_REDIS_REST_URL, { method: 'POST',
    headers: { Authorization: `Bearer ${E.KV_REST_API_TOKEN || E.UPSTASH_REDIS_REST_TOKEN}` }, body: JSON.stringify(cmd) });
  const d = await r.json(); if (d.error) throw new Error(d.error); return d.result;
}
const getJ = async (...c) => JSON.parse(await db(...c) || 'null');
const fail = (status, msg) => { throw Object.assign(new Error(msg), { status }); };
const hash = (p, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(p, salt, 64).toString('hex');
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const sign = s => crypto.createHmac('sha256', E.SESSION_SECRET).update(s).digest('base64url');
const okName = n => /^[a-z0-9_]{3,24}$/.test(n) || fail(400, 'نام کاربری باید ۳ تا ۲۴ حرف انگلیسی، عدد یا _ باشد.');
const okPass = p => (typeof p === 'string' && p.length >= 10 && p.length <= 100) || fail(400, 'رمز باید حداقل ۱۰ نویسه باشد.');
const save = u => db('SET', 'u:' + u.name, JSON.stringify(u));
async function limit(key, max, sec) {
  const n = await db('INCR', key); if (n === 1) await db('EXPIRE', key, sec);
  if (n > max) fail(429, 'تعداد درخواست‌ها زیاد شده؛ کمی بعد دوباره تلاش کنید.');
}
function cookie(res, u) {
  const body = u ? Buffer.from(JSON.stringify({ n: u.name, v: u.v, x: Date.now() + 6048e5 })).toString('base64url') : '';
  res.setHeader('Set-Cookie', `s=${u ? body + '.' + sign(body) : ''}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${u ? 604800 : 0}`);
}
async function auth(req) {
  const [body, sig] = (/(?:^|; )s=([^;]+)/.exec(req.headers.cookie || '')?.[1] || '').split('.');
  if (!sig || !same(sig, sign(body))) fail(401, 'لطفاً وارد شوید.');
  const s = JSON.parse(Buffer.from(body, 'base64url'));
  const u = await getJ('GET', 'u:' + s.n);
  if (!u || u.off || u.v !== s.v || s.x < Date.now()) fail(401, 'نشست شما پایان یافته است.');
  return u;
}
const config = async () => ({ model: E.OPENAI_MODEL || 'gpt-6-luna', limit: 30, ...(await getJ('GET', 'cfg')) });
const pub = u => ({ name: u.name, role: u.role, off: !!u.off });

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!E.SESSION_SECRET || E.SESSION_SECRET.length < 32) fail(500, 'SESSION_SECRET تنظیم نشده یا کوتاه است.');
    if (req.method !== 'POST' || req.headers['x-parsa'] !== '1') fail(403, 'درخواست غیرمجاز');
    const b = req.body || {}, a = b.action;
    if (a === 'login') {
      const name = String(b.name || '').toLowerCase(), pass = String(b.pass || '').slice(0, 100);
      await limit('rl:ip:' + String(req.headers['x-forwarded-for']).split(',')[0], 20, 900);
      okName(name); await limit('rl:login:' + name, 8, 900);
      let u = await getJ('GET', 'u:' + name);
      if (!u && name === E.ADMIN_USERNAME && E.ADMIN_PASSWORD?.length >= 10 && same(sign(pass), sign(E.ADMIN_PASSWORD))) {
        u = { name, role: 'admin', pass: hash(pass), v: 1 }; await save(u); await db('SADD', 'users', name);
      }
      if (!u || u.off || !same(hash(pass, u.pass.split(':')[0]), u.pass)) fail(401, 'نام کاربری یا رمز نادرست است.');
      cookie(res, u); return res.json({ user: pub(u) });
    }
    if (a === 'logout') { cookie(res); return res.json({}); }
    const me = await auth(req), key = 'c:' + me.name;
    const id = String(b.id || '');
    const conv = async () => (await getJ('HGET', key, id)) || fail(404, 'مکالمه پیدا نشد.');
    const put = c => db('HSET', key, c.id, JSON.stringify(c));
    if (a === 'me') return res.json({ user: pub(me), model: (await config()).model });
    if (a === 'list') {
      const all = (await db('HVALS', key)).map(x => JSON.parse(x)).sort((x, y) => y.at - x.at);
      return res.json({ list: all.map(({ id, title }) => ({ id, title })) });
    }
    if (a === 'get') return res.json(await conv());
    if (a === 'rename') { const c = await conv(); c.title = String(b.title || '').slice(0, 60) || c.title; await put(c); return res.json({}); }
    if (a === 'delete') { await db('HDEL', key, id); return res.json({}); }
    if (a === 'chat') {
      const text = String(b.text || '').trim();
      if (!text || text.length > 8000) fail(400, 'پیام باید بین ۱ تا ۸۰۰۰ نویسه باشد.');
      const cfg = await config(); await limit('rl:chat:' + me.name, cfg.limit, 3600);
      const c = id ? await conv() : { id: crypto.randomUUID(), title: text.slice(0, 40), messages: [] };
      if (!id && await db('HLEN', key) >= 100) fail(400, 'ابتدا چند مکالمهٔ قدیمی را حذف کنید.');
      if (Number.isInteger(b.cut) && b.cut >= 0) c.messages = c.messages.slice(0, b.cut);
      c.messages.push({ role: 'user', content: text, at: Date.now() });
      const r = await fetch('https://api.openai.com/v1/responses', { method: 'POST',
        headers: { Authorization: `Bearer ${E.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: cfg.model, store: false, max_output_tokens: 4000,
          instructions: 'تو PARSA AI هستی، دستیار فارسی‌زبان برای یادگیری و کارهای روزمره. کاربران ممکن است دانش‌آموز باشند؛ محتوا مناسب سن باشد. دقیق و روشن پاسخ بده و اگر مطمئن نیستی بگو.',
          input: c.messages.slice(-20).map(({ role, content }) => ({ role, content })) }) });
      const d = await r.json();
      const out = (d.output || []).flatMap(o => o.content || []).filter(p => p.type === 'output_text').map(p => p.text).join('');
      if (!r.ok || !out) { console.error(r.status, d.error?.message); fail(502, `پاسخی از سرویس هوش مصنوعی دریافت نشد (کد ${r.status}).`); }
      c.messages.push({ role: 'assistant', content: out, at: Date.now() }); c.at = Date.now();
      await put(c); return res.json(c);
    }
    if (a === 'password') {
      okPass(b.pass); await limit('rl:pw:' + me.name, 5, 900);
      if (!same(hash(String(b.old || ''), me.pass.split(':')[0]), me.pass)) fail(400, 'رمز فعلی نادرست است.');
      me.pass = hash(b.pass); me.v++; await save(me); cookie(res, me); return res.json({});
    }
    if (me.role !== 'admin') fail(403, 'فقط مدیر اصلی دسترسی دارد.');
    if (a === 'admin') {
      const users = [];
      for (const n of await db('SMEMBERS', 'users')) users.push({ ...pub(await getJ('GET', 'u:' + n)), chats: await db('HLEN', 'c:' + n) });
      const cfg = await config();
      const api = await fetch('https://api.openai.com/v1/models/' + encodeURIComponent(cfg.model), { headers: { Authorization: `Bearer ${E.OPENAI_API_KEY}` } }).then(r => r.status, () => 0);
      return res.json({ users, cfg, api });
    }
    if (a === 'config') {
      const model = String(b.model || ''), n = Number(b.limit);
      if (!/^[\w.-]{2,60}$/.test(model) || !(n >= 1 && n <= 500)) fail(400, 'مدل یا محدودیت نامعتبر است.');
      await db('SET', 'cfg', JSON.stringify({ model, limit: n })); return res.json({});
    }
    const name = String(b.name || '').toLowerCase(); okName(name);
    let u = await getJ('GET', 'u:' + name);
    if (a === 'addUser') {
      if (u) fail(400, 'این نام کاربری وجود دارد.'); okPass(b.pass);
      await save({ name, role: b.role === 'teacher' ? 'teacher' : 'user', pass: hash(b.pass), v: 1 });
      await db('SADD', 'users', name); return res.json({});
    }
    if (!u || u.role === 'admin') fail(400, 'این عملیات ممکن نیست.');
    if (a === 'toggle') { u.off = !u.off; u.v++; await save(u); }
    else if (a === 'reset') { okPass(b.pass); u.pass = hash(b.pass); u.v++; await save(u); }
    else if (a === 'removeUser') { await db('DEL', 'u:' + name, 'c:' + name); await db('SREM', 'users', name); }
    else fail(404, 'عملیات ناشناخته');
    res.json({});
  } catch (e) {
    if (!e.status) console.error(e);
    res.status(e.status || 500).json({ error: e.status ? e.message : 'خطای سرور؛ تنظیمات پایگاه داده را بررسی کنید.' });
  }
}
