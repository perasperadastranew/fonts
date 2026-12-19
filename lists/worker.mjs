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

async function count(request,env,id) {
  if (request.headers.has('Authorization')) return response(400);
  if (request.headers.get('DNT')==='1'||request.headers.get('Sec-GPC')==='1') return response(204);
  if (request.headers.get('Content-Type')?.split(';')[0]!=='text/plain') return response(415);
  const bytes=Number(request.headers.get('Content-Length'));
  if (!Number.isInteger(bytes)||bytes<1||bytes>200) return response(413);
  let value;
  try { value=await request.json() } catch {return response(400)}
  if (!Array.isArray(value)||value.length!==2) return response(400);
  const [kind,item]=value;
  const visit=kind==='open';
  if (visit?!['ever','month','day','repeat'].includes(item):kind!=='zip'||!slugs.has(item)) return response(400);
  const slug=visit?'':item;
  // Validate membership at the time of the download. Never write into a deleted list.
  const row=await env.DB.prepare(`INSERT INTO collection_totals
      (collection_id,day,slug,n,first_day,first_month,first_ever)
    SELECT id,date('now','+3 hours'),?,1,?,?,? FROM collections
    WHERE id=? AND (?='' OR EXISTS (SELECT 1 FROM json_each(collections.slugs) WHERE value=?))
    ON CONFLICT(collection_id,day,slug) DO UPDATE SET
      n=n+1,first_day=first_day+excluded.first_day,
      first_month=first_month+excluded.first_month,first_ever=first_ever+excluded.first_ever
    RETURNING n`).bind(slug,Number(visit&&item!=='repeat'),Number(visit&&(item==='ever'||item==='month')),
      Number(visit&&item==='ever'),id,slug,slug).first();
  return response(row?204:404);
}

async function stats(env,id,editor,period) {
  const end=new Date(Date.now()+10800000);
  const day=d=>d.toISOString().slice(0,10);
  const today=day(end),yesterday=day(new Date(+end-86400000));
  const windows=new Map([
    ['all',['0000-01-01',today,'first_ever']],
    ['month',[today.slice(0,7)+'-01',today,'first_month']],
    ['today',[today,today,'first_day']],
    ['yesterday',[yesterday,yesterday,'first_day']]
  ]);
  if(!windows.has(period))return response(400);
  const [from,to,measure]=windows.get(period);
  const allowed=await env.DB.prepare('SELECT id FROM collections WHERE id=? AND editor_hash=?').bind(id,editor).first();
  if(!allowed)return response(403);
  const {results}=await env.DB.prepare(`SELECT slug,sum(n) AS total,sum(${measure}) AS audience
    FROM collection_totals WHERE collection_id=? AND day BETWEEN ? AND ?
    GROUP BY slug ORDER BY total DESC,slug`).bind(id,from,to).all();
  const opens=results.find(row=>!row.slug);
  const fonts=results.filter(row=>row.slug).map(row=>({slug:row.slug,n:row.total}));
  return response(200,{period,visitors:opens?.audience||0,opens:opens?.total||0,fonts});
}

async function handle(request,env) {
  const url = new URL(request.url);
  const match = /^\/lists(?:\/([0-9a-f]{32})(?:\/(events|stats))?)?$/.exec(url.pathname);
  if (!match) return response(404);
  if (request.headers.get('Origin')!==site) return response(403);
  const [,id,action] = match, method = request.method;
  if (method==='OPTIONS') return response(204);
  const methods=action==='stats'?['GET']:action==='events'||!id?['POST']:['GET','PUT','DELETE'];
  if (!methods.includes(method)) return response(405);
  const auth = request.headers.get('Authorization');
  const limit = action==='events' ? env.EVENTS : !id ? env.CREATE : method==='GET' && !auth ? env.READ : env.WRITE;
  if (!(await limit.limit({key:request.headers.get('CF-Connecting-IP') || 'unknown'})).success) return response(429);
  if (action==='events')return count(request,env,id);
  // A public read returns only the current revision. An authenticated read verifies an editor code.
  let editor;
  if (action==='stats'||method!=='GET'||auth!==null) {
    if (!/^Bearer [0-9a-f]{64}$/.test(auth)) return response(403);
    editor=await digest(auth.slice(7));
  }
  if (action==='stats')return stats(env,id,editor,url.searchParams.get('period')||'all');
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
