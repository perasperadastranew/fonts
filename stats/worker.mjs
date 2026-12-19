import catalogue from '../catalog.json' with {type:'json'};

const origin = 'https://fonts.perasperadastra.ru';
const fonts = new Set(catalogue.map(row => row.slug));
const fontEvents = new Set([
  'font','quick','download','fallback','author','favorite','unfavorite',
  'compare','telegram','cover','shuffle','similar'
]);
const items = new Map([
  ['browser',['small','large']],
  ['downloader',['']],
  ['visit',['direct','telegram','vk','youtube','instagram','yandex','google','other']],
  ['page',['catalog','journal','compare','shape','review','pairs','find','swipe','brief','mcp','legacy']],
  ['filter',['class','license','collection','features','shape','sort','purpose','mood']],
  ['search',['catalog','quick']],
  ['image',['match','empty','error']],
  ['astra',['open','more','follow','hint']],
  ['try',['catalog','font','quick']],
  ['mcp',['copy']]
]);

const increment = `INSERT INTO totals(day,event,item,n,first_month)
  VALUES(?,?,?,1,?) ON CONFLICT(day,event,item)
  DO UPDATE SET n=n+1,first_month=first_month+excluded.first_month`;

function allowed(row) {
  if (!Array.isArray(row)) return false;
  const [event,item,first] = row;
  if (event === 'browser' || event === 'downloader') {
    if (row.length !== 3 || (first !== 0 && first !== 1)) return false;
  } else if (row.length !== 2) return false;
  return fontEvents.has(event) ? fonts.has(item) : items.get(event)?.includes(item);
}

const headers = {'Access-Control-Allow-Origin':origin, 'Cache-Control':'no-store'};
const end = status => new Response(null,{status,headers});

export default {
  async fetch(req,env) {
    const url = new URL(req.url);
    if (url.pathname !== '/count' || url.search) return end(404);
    if (req.method !== 'POST') return end(405);
    if (req.headers.get('Origin') !== origin) return end(403);
    if (req.headers.get('Content-Type')?.split(';')[0] !== 'text/plain') return end(415);
    // Browser fetch() with a string body always supplies the byte length.
    const length = Number(req.headers.get('content-length'));
    if (!Number.isInteger(length) || length < 1 || length > 2048) return end(413);
    let rows;
    try { rows = await req.json() } catch { return end(400) }
    if (!Array.isArray(rows) || !rows.length || rows.length > 12 || !rows.every(allowed)) return end(400);
    if (rows.some(([e])=>e==='downloader') && !rows.some(([e])=>e==='download')) return end(400);
    for (const kind of ['browser','visit','downloader']) {
      if (rows.filter(([e])=>e===kind).length > 1) return end(400);
    }
    // Ограничитель Cloudflare. Адрес не передаётся в D1.
    const {success} = await env.BURST.limit({key:req.headers.get('CF-Connecting-IP') || 'unknown'});
    if (!success) return end(429);
    const day = new Date(Date.now()+10800000).toISOString().slice(0,10); // МСК
    try {
      await env.DB.batch(rows.map(([event,item,first=0])=>
        env.DB.prepare(increment).bind(day,event,item,first)
      ));
      return end(204);
    } catch { return end(503) }
  }
};
