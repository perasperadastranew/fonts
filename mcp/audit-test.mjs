import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import worker from './src/index.js';
const raw=readFileSync(new URL('./fonts.json',import.meta.url));
const data=JSON.parse(raw);
assert.equal(data.fonts.length+data.restricted.length,data.meta.count);
const rules=JSON.parse(readFileSync(new URL('./audit.json',import.meta.url)));
assert.equal(data.restricted.length,61);
assert.equal(rules.versus.share,'conflict');
assert.equal(rules.topor.use,'open');
for(const slug of ['gogol','pastry-chef-cyrillic','tovari-sans']) {
  assert.equal(rules[slug].use,'commercial');
  assert.ok(['no','conflict'].includes(rules[slug].share));
}
assert.deepEqual(new Set(data.restricted.map(f=>f.slug)),new Set([...data.fonts,...data.restricted]
  .filter(f=>f.author_download || ['no','conflict'].includes(rules[f.slug]?.share)).map(f=>f.slug)));
data.fonts.push(...data.restricted);
global.fetch=async()=>new Response(raw);
let count=0,held=0;
for(const f of data.fonts.filter(f=>f.review || f.author_download || f.source?.startsWith('https://www.1001fonts.com/') && f.license_status==='author')){
 const stop=!!f.author_download||!f.review||['no','conflict'].includes(f.review.share);
 if(stop)held++;
 for(const name of ['get_font','get_font_css','get_download']){
  const body=JSON.stringify({id:42,jsonrpc:'2.0',method:'tools/call',params:{name,arguments:{font:f.slug}}});
  const response=await worker.fetch(new Request('https://test.invalid/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body}),{});
  const {result}=await response.json();const text=result.content[0].text;
  assert.ok(!result.isError && !text.includes('по описанию в посте'),f.slug+' '+name);
  if(stop)assert.doesNotMatch(text,/raw\.githubusercontent\.com|\/web\/|\.zip\b/,f.slug+' '+name);
  else if(name==='get_download')assert.ok(text.includes('/files/'+f.slug+'.zip'),f.slug);
  count++;
 }
}
assert.equal(Object.keys(rules).length,289);
assert.deepEqual(Object.fromEntries(data.fonts.filter(f=>f.review).map(f=>[f.slug,f.review])),rules);
console.log({count,held});
