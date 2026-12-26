const json = (d, status = 200, h = {}) => new Response(JSON.stringify(d), {status, headers: {"content-type":"application/json; charset=utf-8", "cache-control":"no-store", ...h}});
const enc = new TextEncoder();
async function sign(env, text) {
  const key = await crypto.subtle.importKey("raw", enc.encode(env.SESSION_SECRET + env.ADMIN_PASSWORD), {name:"HMAC", hash:"SHA-256"}, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text)))].map(b => b.toString(16).padStart(2,"0")).join("");
}
const same = (a, b) => a.length === b.length && [...a].reduce((n, c, i) => n | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;
async function isAdmin(req, env) {
  const m = (req.headers.get("cookie") || "").match(/(?:^|; )session=(\d+)\.([a-f0-9]+)/);
  return !!m && +m[1] > Date.now() && same(m[2], await sign(env, m[1]));
}
const cookie = (v, age) => ({"set-cookie": `session=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`});
const row = r => ({...JSON.parse(r.data), id:r.id, title:r.title, cat:r.cat, status:r.status, date:r.date, image:r.image || ""});

export async function onRequest({request: req, env}) {
  if (!env.DB || (env.ADMIN_PASSWORD || "").length < 12 || (env.SESSION_SECRET || "").length < 32)
    return json({error:"সেটআপ অসম্পূর্ণ: DB, ADMIN_PASSWORD (১২+ অক্ষর) ও SESSION_SECRET (৩২+ অক্ষর) পরীক্ষা করুন।"}, 500);
  const url = new URL(req.url), path = url.pathname.slice(5), method = req.method;
  if (method !== "GET" && req.headers.get("origin") !== url.origin) return json({error:"অনুরোধ অনুমোদিত নয়"}, 403);

  if (path === "login" && method === "POST") {
    const ip = req.headers.get("cf-connecting-ip") || "local", since = Date.now() - 9e5;
    await env.DB.prepare("DELETE FROM attempts WHERE at < ?").bind(since).run();
    // আগে চেষ্টা লিখে তারপর গোনা হয়
    await env.DB.prepare("INSERT INTO attempts VALUES(?,?)").bind(ip, Date.now()).run();
    const {n} = await env.DB.prepare("SELECT COUNT(*) n FROM attempts WHERE ip = ?").bind(ip).first();
    if (n > 5) return json({error:"অনেকবার চেষ্টা হয়েছে। ১৫ মিনিট পরে আবার চেষ্টা করুন।"}, 429);
    const {password = ""} = await req.json().catch(() => ({}));
    if (!same(await sign(env, "pw:" + password), await sign(env, "pw:" + env.ADMIN_PASSWORD))) return json({error:"পাসওয়ার্ড ভুল"}, 401);
    await env.DB.prepare("DELETE FROM attempts WHERE ip = ?").bind(ip).run();
    const exp = String(Date.now() + 288e5);
    return json({ok:true}, 200, cookie(exp + "." + await sign(env, exp), 28800));
  }
  if (path === "logout" && method === "POST") return json({ok:true}, 200, cookie("", 0));

  const admin = await isAdmin(req, env);
  if (path === "me") return json({admin});
  if (path !== "posts") return json({error:"পাওয়া যায়নি"}, 404);
  const id = url.searchParams.get("id");

  if (method === "GET") {
    const where = [], args = [];
    if (!(admin && url.searchParams.has("all"))) where.push("status = 'published'");
    if (id) { where.push("id = ?"); args.push(id); }
    const cols = id ? "*" : "id,title,cat,status,date,data";
    const {results} = await env.DB.prepare(`SELECT ${cols} FROM posts ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY date DESC, rowid DESC`).bind(...args).all();
    return json({posts: results.map(row)});
  }
  if (!admin) return json({error:"আবার লগইন করুন"}, 401);
  if (method === "DELETE" && id) {
    await env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(id).run();
    return json({ok:true});
  }
  if (method === "POST") {
    const p = await req.json().catch(() => null);
    if (!p || !String(p.title || "").trim() || !p.cat || !/^\d{4}-\d\d-\d\d$/.test(p.date)) return json({error:"শিরোনাম, ক্যাটাগরি ও তারিখ দিন"}, 400);
    if ([p.source, p.pdf].some(u => u && !/^https?:\/\//i.test(u))) return json({error:"লিংক https:// দিয়ে শুরু হতে হবে"}, 400);
    const image = String(p.image || "");
    if (image && (!image.startsWith("data:image/jpeg;base64,") || image.length > 900000)) return json({error:"ছবিটি খুব বড় বা সঠিক নয়"}, 400);
    const data = {};
    for (const k of ["sub","org","post","grade","examDate","deadline","body","source","pdf"]) data[k] = String(p[k] || "");
    data.featured = !!p.featured;
    const newId = p.id || crypto.randomUUID();
    await env.DB.prepare("INSERT INTO posts VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,cat=excluded.cat,status=excluded.status,date=excluded.date,data=excluded.data,image=excluded.image")
      .bind(newId, p.title.trim(), p.cat, p.status === "published" ? "published" : "draft", p.date, JSON.stringify(data), image).run();
    return json({ok:true, id:newId});
  }
  return json({error:"অনুমোদিত নয়"}, 405);
}
