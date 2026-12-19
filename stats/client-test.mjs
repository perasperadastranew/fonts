import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const code = readFileSync(new URL('../counts.js',import.meta.url),'utf8');

let clock=Date.parse('2026-12-30T20:56Z');
const store=new Map();
const sent=[];
function load(navigator={},tags='') {
  const window={astraEvents:[['page','catalog']]};
  runInNewContext(code,{
    window,navigator,URL,URLSearchParams,innerWidth:390,addEventListener(){},
    location:new URL('https://fonts.perasperadastra.ru/?utm_source=tg&secret=test'+tags),
    document:{addEventListener(){},referrer:''},
    localStorage:{setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)},
    Date:class extends Date {static now(){return clock}},
    fetch:(url,params)=>{
      assert.equal(params.credentials,'omit');
      assert.equal(params.referrerPolicy,'no-referrer');
      assert.ok(!params.body.includes('secret'));
      sent.push(...JSON.parse(params.body)); return Promise.resolve();
    }
  });
  return (...row)=>window.astraEvents.push(row);
}
const count=(event)=>sent.filter(([e])=>event===e).length;
let post=load();
post('page','catalog');
post('download','inter');
post('download','inter');
post=load();
assert.equal(count('page'),2);
assert.equal(count('download'),2);
assert.equal(count('downloader'),1);
assert.deepEqual(sent.filter(([e])=>e==='visit'),[['visit','telegram']]);
clock+=5*60000; // следующий день по Москве, тот же визит
post('download','prata');
assert.equal(count('visit'),1);
clock+=31*60000;
post('font','prata');
assert.equal(count('visit'),2);
clock+=86400000;
post('download','inter');
for (const name of ['browser','downloader']) {
  assert.deepEqual(sent.filter(([e])=>e===name).map(r=>r[2]),[1,0,1]);
}
const size=sent.length;
load({globalPrivacyControl:true})('download','inter');
load({doNotTrack:'1'})('font','inter');
assert.equal(sent.length,size);
console.log('OK: views, visits, downloads, Moscow day and month boundaries, privacy preferences');

store.clear();sent.length=0;
const start=Date.parse('2026-11-29T11:00Z');
clock=start;
const tags='&utm_campaign=af-20261129-01';
post=load({},tags);
post('quick','inter');
post('font','inter');
post('download','prata');
assert.equal(count('stage'),1);
post('download','inter');post('download','inter');
post=load({},tags);
assert.deepEqual(sent.filter(([e])=>e==='stage'),[['stage','view',1],['stage','zip',1]]);
assert.equal(count('campaign'),1);
assert.deepEqual(sent.filter(([e])=>e==='campaign_zip'),[['campaign_zip','telegram/af-20261129-01']]);
assert.equal(count('visit_zip'),1);
for(const age of [1,2,7,30]) {
  clock=start+age*86400000;
  post=load();
  post('download','inter'); // вчерашний просмотр не попадает в сегодняшнюю воронку
  post=load();
}
assert.deepEqual(sent.filter(([e])=>e==='retained'),[['retained','d1'],['retained','d7'],['retained','d30']]);
assert.deepEqual(sent.filter(([e])=>e==='audience').map(r=>r.slice(1)),[['new',1],['return',0],['return',1],['return',0],['return',0]]);
assert.equal(count('stage'),2);
assert.equal(count('week_download'),3);
assert.equal(count('week'),3);
load({},'&utm_campaign=secret');
assert.equal(count('campaign'),1);
store.set('astra_counts_v1',JSON.stringify({seen:'2026-11-29'}));
sent.length=0;load();
assert.equal(count('retained'),0);
assert.deepEqual(sent.find(([e])=>e==='audience'),['audience','return',1]);
console.log('OK: day 1/7/30, calendar weeks, campaigns, same-font conversion and pre-update visitor');
