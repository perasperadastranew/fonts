import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import worker from './worker.mjs';

const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
const burst={limit:async()=>({success:true})};
const env={READ:burst,WRITE:burst,CREATE:burst,DB:{
  prepare:sql=>({bind:(...args)=>({first:async()=>db.prepare(sql).get(...args)})})
}};
const origin='https://fonts.perasperadastra.ru';
const good='a'.repeat(64), other='b'.repeat(64);
async function request(method,path,status,key,body,options={}) {
  const headers={origin,...options};
  if(key)headers.Authorization='Bearer '+key;
  if(body)Object.assign(headers,{'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(JSON.stringify(body)))});
  const result=await worker.fetch(new Request('https://lists.test/lists'+path,{
    headers,method,body:body?JSON.stringify(body):undefined
  }),env);
  assert.equal(result.status,status,method+' '+path+' returned '+result.status);
  const text=await result.text();
  assert.ok(!text.includes(good) && !text.includes('editor_hash'));
  return text?JSON.parse(text):null;
}
const sample={name:'Мой выбор',ids:['prata','inter']};
await request('OPTIONS','',204);
await request('GET','',405);
await request('POST','',403,good,sample,{origin:'https://example.com'});
await request('POST','',403,null,sample);
for (const ids of [[],['prata','prata'],['no-such-font'],['../lists'],[null]])await request('POST','',400,good,{...sample,ids});
await request('POST','',400,good,{...sample,name:'x'.repeat(61)});
const row=await request('POST','',201,good,sample);
assert.match(row.id,/^[a-f0-9]{32}$/);
assert.deepEqual(row,{...sample,version:1,id:row.id});
assert.deepEqual(await request('POST','',200,good,sample),row);
assert.notEqual(db.prepare('SELECT editor_hash FROM collections').get().editor_hash,good);
const path='/'+row.id;
assert.deepEqual(await request('GET',path,200),row);
await request('GET',path+'?v=1',204);
await request('GET',path,403,other);
await request('GET',path,200,good);
const change={name:'Новый заголовок',ids:['xanmono','prata'],version:1};
await request('PUT',path,403,null,change);
await request('PUT',path,403,other,change);
const updated=await request('PUT',path,200,good,change);
assert.deepEqual(updated,{...change,id:row.id,version:2});
await request('PUT',path,409,good,row);
await request('DELETE',path,409,good,row);
await request('DELETE',path,403,other,updated);
assert.deepEqual(await request('GET',path+'?v=1',200),updated);
await request('DELETE',path,204,good,{version:2});
await request('GET',path,404);
env.READ={limit:async()=>({success:false})};
await request('GET',path,429);
console.log('OK: create, retry, public read, versions, editor-only writes, conflicts, deletion and rate limit');
