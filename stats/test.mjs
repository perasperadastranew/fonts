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
for (const bad of [[['campaign','telegram/secret'],['visit','telegram']], [['zero','private']],
  [['mcp_call','get_font']], [['shared','title']], [['stage','zip',1]], [['retained','d1']],
  [['collection_filter','secret']], [['license','secret']]])assert.equal(await send(bad),400);
env.BURST.limit=async()=>({success:false});
assert.equal(await send([font]),429);
assert.deepEqual(Object.values(db.prepare('SELECT sum(n),sum(first_month),count(*) FROM totals').get()),[5,2,4]);
assert.equal(db.prepare("SELECT n FROM totals WHERE event='download' AND item='inter'").get().n,2);
console.log('OK: totals, browser, download, origin, methods, schema, rate limits, atomic validation');

env.BURST.limit=async()=>({success:true});
assert.equal(await send([['audience','new',1],['week','new'],['visit','telegram'],['campaign','telegram/af-20261219-01']]),204);
assert.equal(await send([['audience','return',0],['retained','d7']]),204);
assert.equal(await send([['download','inter'],['stage','zip',1],['visit_zip','telegram'],['campaign_zip','telegram/af-20261219-01']]),204);
assert.equal(await send([['shared','entry'],['license','commercial'],['collection_filter','druk'],['zero','other']]),204);

import {retention,previousWeek} from './metrics.mjs';
const first='2026-11-29';
const testRows=[[first,'audience','new',10],['2026-11-30','retained','d1',6],['2026-12-06','retained','d7',4],
 ['2026-12-29','retained','d30',2],['2026-11-30','week','return',6],['2026-12-01','week','new',3],
 ['2026-12-02','browser','small',8],['2026-12-07','week','new',22],['2026-12-06','download','inter',2]]
 .map(([day,event,item,n])=>({day,event,item,n}));
const cohort=asOf=>retention(testRows,first,first,asOf).map(r=>[r.returned,r.base]);
assert.deepEqual(cohort('2026-12-06'),[[6,10],[0,0],[0,0]]);
assert.deepEqual(cohort('2026-12-30'),[[6,10],[4,10],[2,10]]);
const summary=previousWeek(testRows,'2026-12-06T22:00:00Z',{inter:'Inter'});
assert.equal(summary.lastWeek.browsers,9);
assert.deepEqual(summary.lastWeek.top,[['Inter',2]]);
assert.equal(summary.returns[1].returned,4);
console.log('OK: weekly unique audience and completed retention windows across months');

import mcp from '../mcp/src/index.js';
global.fetch=async()=>new Response(readFileSync(new URL('../mcp/fonts.json',import.meta.url)));
const messages=['initialize','list_filters','list_filters','secret','notifications/initialized'].map((name,i)=>({
 jsonrpc:'2.0',id:i,method:i===0||i===4?name:'tools/call',params:{name,arguments:{test:'secret'}}
}));
const mcpRequest=headers=>new Request('https://worker.test/mcp',{method:'POST',headers,body:JSON.stringify(messages)});
const tasks=[],ctx={waitUntil:t=>tasks.push(t)};
const reply=await mcp.fetch(mcpRequest(),{STATS:env.DB},ctx);
assert.equal(reply.status,200);
await Promise.all(tasks);
const counts=()=>db.prepare("SELECT item,n FROM totals WHERE event='mcp_call' ORDER BY item").all().map(row=>Object.values(row));
assert.deepEqual(counts(),[['initialize',1],['list_filters',2]]);
await mcp.fetch(mcpRequest({DNT:'1'}),{STATS:env.DB},ctx);
assert.equal(tasks.length,1);
assert.equal((await mcp.fetch(mcpRequest(),{STATS:{}},ctx)).status,200);
await Promise.all(tasks);
assert.deepEqual(counts(),[['initialize',1],['list_filters',2]]);
console.log('OK: MCP batches, no arbitrary argument values, opt-out and unavailable statistics');

const check = mcpRequest();
await mcp.fetch(new Request(check.url+'?check=1',check),{STATS:env.DB},ctx);
await Promise.all(tasks);
assert.deepEqual(counts(),[['initialize',1],['list_filters',2]]);
assert.equal(db.prepare("SELECT n FROM totals WHERE event='check' AND item='list_filters'").get().n,2);
assert.equal(await send([['check','site']]),204);
