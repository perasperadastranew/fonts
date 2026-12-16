import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import worker from './src/index.js';
const raw=readFileSync(new URL('./fonts.json',import.meta.url));
const data=JSON.parse(raw);
assert.equal(data.fonts.length+data.restricted.length,data.meta.count);
assert.equal(data.restricted.length,54);
data.fonts.push(...data.restricted);
global.fetch=async()=>new Response(raw);
let count=0,held=0;
for(const f of data.fonts.filter(f=>f.review || f.author_download || f.source?.startsWith('https://www.1001fonts.com/') && f.license_status==='author')){
 const stop=!f.review||['no','conflict'].includes(f.review.share);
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
assert.equal(data.fonts.filter(f=>f.review).length,155);
console.log({count,held});
