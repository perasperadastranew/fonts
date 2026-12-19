import catalog from '../catalog.json' with {type:'json'};

const slugs = new Set(catalog.map(f=>f.slug));
const site = 'https://fonts.perasperadastra.ru';
const headers = {
  'Access-Control-Allow-Origin':site,
  'Access-Control-Allow-Methods':'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':'Authorization, Content-Type',
  'Access-Control-Max-Age':'3600',
  'X-Content-Type-Options':'nosniff',
  'Cache-Control':'private, no-store'
};
const response = (status, data) => data
  ? Response.json(data,{status,headers}) : new Response(null,{status,headers});
const fields = 'id, name, slugs, version';
const expose = (row, status=200) => response(status,{
  id:row.id, name:row.name, ids:JSON.parse(row.slugs), version:row.version
});
async function digest(key) {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
async function handle(request,env) {
  const url = new URL(request.url);
  const match = /^\/lists(?:\/([0-9a-f]{32}))?$/.exec(url.pathname);
  if (!match) return response(404);
  if (request.headers.get('Origin')!==site) return response(403);
  const id = match[1], method = request.method;
  if (method==='OPTIONS') return response(204);
  if (!(id ? ['GET','PUT','DELETE'] : ['POST']).includes(method)) return response(405);
  const auth = request.headers.get('Authorization');
  const limit = !id ? env.CREATE : method==='GET' && !auth ? env.READ : env.WRITE;
  if (!(await limit.limit({key:request.headers.get('CF-Connecting-IP') || 'unknown'})).success) return response(429);
  // A public read returns only the current revision. An authenticated read verifies an editor code.
  let editor;
  if (method!=='GET'||auth!==null) {
    if (!/^Bearer [0-9a-f]{64}$/.test(auth)) return response(403);
    editor=await digest(auth.slice(7));
  }
  const query=(sql,...args)=>env.DB.prepare(sql).bind(...args).first();
  if (method==='GET') {
    const row=editor
      ? await query('SELECT '+fields+' FROM collections WHERE id=? AND editor_hash=?',id,editor)
      : await query('SELECT '+fields+' FROM collections WHERE id=?',id);
    if (!row) return response(editor?403:404);
    return !editor && url.searchParams.get('v')===String(row.version) ? response(204) : expose(row);
  }
  if (request.headers.get('Content-Type')?.split(';')[0]!=='application/json') return response(415);
  const size=Number(request.headers.get('Content-Length'));
  if (!Number.isInteger(size)||size<=0||size>32768) return response(413);
  let body;
  try { body=await request.json() } catch {return response(400)}
  const version=body?.version;
  if (id && (!Number.isSafeInteger(version)||version<1)) return response(400);
  if (method==='DELETE') {
    const removed=await query('DELETE FROM collections WHERE id=? AND editor_hash=? AND version=? RETURNING id',id,editor,version);
    if (removed) return response(204);
  } else {
    const name=typeof body?.name==='string' && body.name.trim();
    const ids=body?.ids;
    if (!name || name.length>60 || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(name) ||
      !Array.isArray(ids) || !ids.length || ids.length>slugs.size ||
      new Set(ids).size!==ids.length || !ids.every(s=>slugs.has(s))) return response(400);
    const packed=JSON.stringify(ids);
    if (!id) {
      // Only a server-generated ID can be created. A retried POST uses the same private token.
      const added=await query('INSERT INTO collections(id,editor_hash,name,slugs) VALUES(?,?,?,?) ON CONFLICT(editor_hash) DO NOTHING RETURNING '+fields,
        crypto.randomUUID().replaceAll('-',''),editor,name,packed);
      if (added) return expose(added,201);
      const old=await query('SELECT '+fields+' FROM collections WHERE editor_hash=?',editor);
      return old && old.name===name && old.slugs===packed ? expose(old) : response(409);
    }
    const updated=await query('UPDATE collections SET name=?, slugs=?, version=version+1, updated_at=CURRENT_TIMESTAMP WHERE id=? AND editor_hash=? AND version=? RETURNING '+fields,
      name,packed,id,editor,version);
    if (updated) return expose(updated);
  }
  // Optimistic concurrency. A stale copy must never overwrite a later save.
  const current=await query('SELECT version FROM collections WHERE id=? AND editor_hash=?',id,editor);
  return response(current?409:403);
}
export default {
  async fetch(request,env) {
    try {return await handle(request,env)} catch {return response(503)}
  }
};
