import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../collections.js',import.meta.url),'utf8');
const site='https://fonts.perasperadastra.ru/';
const first='a'.repeat(32), second='b'.repeat(32);
const font=['Metabola (Жук)'];font[7]='metabola-zhuk';
const hash=id=>'#/collection?id='+id;
const saved=new Map(),events=[];

function browser(navigator={}){
  const location=new URL(site+hash(first));
  const history={state:null,replaceState(data,title,url){this.state=data;location.hash=url}};
  const app=runInNewContext(source+'\nsharedFonts',{
    location,navigator,history,Map,URLSearchParams,AbortController,
    lsGet:(name,fallback)=>saved.get(name)??fallback,
    lsSet:(name,data)=>saved.set(name,data),
    fetch:(url,params)=>{
      assert.equal(params.credentials,'omit');
      assert.equal(params.referrerPolicy,'no-referrer');
      assert.equal(params.headers,undefined);
      assert.equal(params.method,'POST');
      events.push([url.split('/').at(-2),...JSON.parse(params.body)]);
      return Promise.resolve();
    }
  });
  return {app,location,history};
}
const {app,location,history}=browser();
let target;
app.tagLink({setAttribute:(name,value)=>{assert.equal(name,'href');target=value}},font);
assert.equal(target,'#/font/metabola-zhuk?from='+first);
const quick=app.download(font);
location.hash=target;
assert.equal(app.fontRef(),first);
assert.equal(location.hash,'#/font/metabola-zhuk');
app.download(font)();
location.hash='#/font/prata';
assert.equal(app.fontRef(),null);
assert.equal(app.download(font),undefined);
location.hash=hash(second);
quick(); // A request started in the first list completed while viewing another.
app.download(font)();
assert.deepEqual(events,[[first,'zip',font[7]],[first,'zip',font[7]],[second,'zip',font[7]]]);
location.hash='#/collection?fonts=prata';
assert.equal(app.download(font),undefined);
history.state=null;
location.hash='#/font/metabola-zhuk';
assert.equal(app.download(font),undefined);
assert.equal(browser({doNotTrack:'1'}).app.download(font),undefined);
assert.equal(browser({globalPrivacyControl:true}).app.download(font),undefined);
saved.set('astra_editor_'+first,'c'.repeat(64));
assert.equal(browser().app.download(font),undefined);
console.log('OK: relative card links, Cyrillic name, attributed ZIPs, delayed completion, privacy and editor exclusion');
