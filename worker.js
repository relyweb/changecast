// Shared helpers (copied into each worker to keep each repo single-file).
const J = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,authorization' } });
const H = (h) => new Response(h, { headers: { 'content-type': 'text/html;charset=utf-8' } });
const id = (n = 10) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const body = async (r) => (r.headers.get('content-type') || '').includes('json') ? r.json() : Object.fromEntries(await r.formData());
async function owner(env, table, oid, req) {
  const key = (req.headers.get('authorization') || '').replace('Bearer ', '') || new URL(req.url).searchParams.get('key');
  const row = await env.DB.prepare(`SELECT * FROM ${table} WHERE id=? AND key=?`).bind(oid, key).first();
  return row;
}
// ponytail: free-tier quota is a monthly row count; plan flips to 'pro' via the Polar webhook below.
async function polarWebhook(req, env, table) {
  if (new URL(req.url).searchParams.get('secret') !== env.WEBHOOK_SECRET) return J({ error: 'forbidden' }, 403);
  const e = await req.json(); const email = e?.data?.customer?.email || e?.data?.customer_email;
  const plan = /canceled|revoked/.test(e.type) ? 'free' : 'pro';
  if (email) await env.DB.prepare(`UPDATE ${table} SET plan=? WHERE email=?`).bind(plan, email).run();
  return J({ ok: true });
}

const FREE_ENTRIES = 10;
export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname.split('/').filter(Boolean);
    if (req.method === 'OPTIONS') return J({});
    if (p[0] === 'webhook') return polarWebhook(req, env, 'projects');
    if (req.method === 'POST' && u.pathname === '/api/projects') {
      const b = await body(req); if (!/^\S+@\S+$/.test(b.email || '')) return J({ error: 'email required' }, 400);
      const o = { id: id(), key: id(24) };
      await env.DB.prepare('INSERT INTO projects VALUES (?,?,?,?,?,?)').bind(o.id, o.key, b.email, b.name || 'Changelog', 'free', Date.now()).run();
      return J({ ...o, page: `${u.origin}/c/${o.id}`, widget: `<script src="${u.origin}/c/${o.id}/widget.js" defer></script>` });
    }
    if (p[0] !== 'c' || !p[1]) return H(`<h1>ChangeCast</h1><p>Hosted changelog + "What's new" widget. <code>POST /api/projects {email}</code></p>`);
    const pr = await env.DB.prepare('SELECT * FROM projects WHERE id=?').bind(p[1]).first(); if (!pr) return J({ error: 'not found' }, 404);
    if (p[2] === 'entries' && req.method === 'POST') { // also accepts GitHub "release" webhooks
      if (!(await owner(env, 'projects', p[1], req))) return J({ error: 'bad key' }, 401);
      const b = await body(req), rel = b.release;
      const c = await env.DB.prepare('SELECT COUNT(*) n FROM entries WHERE project=?').bind(p[1]).first();
      if (pr.plan === 'free' && c.n >= FREE_ENTRIES) return J({ error: 'Free plan keeps 10 entries. Upgrade: ' + (env.UPGRADE_URL || '') }, 402);
      await env.DB.prepare('INSERT INTO entries (project,title,body,tag,created) VALUES (?,?,?,?,?)').bind(p[1], rel ? rel.name || rel.tag_name : b.title, rel ? rel.body : b.body, b.tag || 'new', Date.now()).run();
      return J({ ok: true });
    }
    const r = await env.DB.prepare('SELECT id,title,body,tag,created FROM entries WHERE project=? ORDER BY id DESC LIMIT 50').bind(p[1]).all();
    if (p[2] === 'feed.json') return J(r.results);
    if (p[2] === 'widget.js') return new Response(`(async()=>{const d=await(await fetch('${u.origin}/c/${p[1]}/feed.json')).json();const seen=+localStorage.cc_seen||0,n=d.filter(e=>e.id>seen).length;
const b=document.createElement('a');b.href='${u.origin}/c/${p[1]}';b.target='_blank';b.textContent="What's new"+(n?' ('+n+')':'');b.style.cssText='position:fixed;bottom:16px;right:16px;background:#111;color:#fff;padding:10px 14px;border-radius:20px;font:14px system-ui;z-index:99999;text-decoration:none';
b.onclick=()=>{localStorage.cc_seen=d[0]?.id||0};document.body.appendChild(b)})();`, { headers: { 'content-type': 'application/javascript', 'access-control-allow-origin': '*' } });
    const badge = pr.plan === 'free' ? `<p style="opacity:.6">Powered by <a href="${env.HOME_URL || u.origin}">ChangeCast</a></p>` : '';
    return H(`<!doctype html><meta name=viewport content="width=device-width"><title>${esc(pr.name)} changelog</title><body style="font:16px/1.6 system-ui;max-width:680px;margin:40px auto;padding:0 16px"><h1>${esc(pr.name)} — changelog</h1>${r.results.map(e => `<article><small>${new Date(e.created).toDateString()} · ${esc(e.tag)}</small><h2>${esc(e.title)}</h2><p style="white-space:pre-wrap">${esc(e.body)}</p></article>`).join('<hr>')}${badge}`);
  }
};
