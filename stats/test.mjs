// node stats/test.mjs (Node 22.13+). In-memory SQLite only.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import worker from './worker.mjs';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
const env = {
  BURST:{limit:async()=>({success:true})},
  DB:{
    prepare:sql=>({bind:(...args)=>()=>db.prepare(sql).run(...args)}),
    batch:async statements=>statements.map(run=>run())
  }
};
async function send(rows,options={}) {
  const body = JSON.stringify(rows);
  const headers = {origin:'https://fonts.perasperadastra.ru','content-length':String(Buffer.byteLength(body)),...options};
  return (await worker.fetch(new Request('https://worker.test/count',{method:'POST',headers,body}),env)).status;
}
const font = ['download','inter'];
assert.equal(await send([font,['downloader','',1],['browser','small',1],['visit','direct']]),204);
assert.equal(await send([font]),204);
assert.equal(await send([font],{origin:'https://example.org'}),403);
assert.equal(await send([font],{'content-length':'9000'}),413);
assert.equal(await send([font],{'content-type':'application/json'}),415);
for (const bad of [[['download','unknown-font']], [['search','secret']], [font,['bad','payload']],
   [font,['browser','small',2]], [['downloader','',1]], [font, ['visit','direct'],['visit','vk']],
   [['font','inter','extra']], Array(13).fill(font), [],{},null]) assert.equal(await send(bad),400);
assert.equal((await worker.fetch(new Request('https://worker.test/count'),env)).status,405);
assert.equal((await worker.fetch(new Request('https://worker.test/report'),env)).status,404);
env.BURST.limit=async()=>({success:false});
assert.equal(await send([font]),429);
assert.deepEqual(Object.values(db.prepare('SELECT sum(n),sum(first_month),count(*) FROM totals').get()),[5,2,4]);
assert.equal(db.prepare("SELECT n FROM totals WHERE event='download' AND item='inter'").get().n,2);
console.log('OK: totals, browser, download, origin, methods, schema, rate limits, atomic validation');
