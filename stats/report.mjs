// node stats/report.mjs /private/path/Report.html
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync, realpathSync, renameSync, writeFileSync} from 'node:fs';
import {basename,dirname,join,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {retention,previousWeek} from './metrics.mjs';
import catalogue from '../catalog.json' with {type:'json'};

const root = realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const read = file=>readFileSync(join(root,file));
const data = file=>read(file).toString('base64');

export function render(rows, now=new Date()) {
  const fonts = {};
  const used = new Set(rows.map(r=>r.item));
  for (const f of catalogue) {
    if (!used.has(f.slug)) continue;
    const score = ([,lo,hi,i]) => (i ? 1000 : 0) + Math.max(lo-400,400-hi,0);
    const face = [...f.faces].sort((a,b)=>score(a)-score(b))[0];
    const file = face && join(root,'web',f.slug,basename(face[0]).replace(/\.[ot]tf$/i,'.woff2'));
    fonts[f.slug] = [f.name, file && existsSync(file) ? pathToFileURL(file).href : ''];
  }
  const payload = JSON.stringify({rows,fonts,now}).replaceAll('<','\\u003c');
  return read('stats/report.template').toString()
    .replace('GOLOS_DATA',data('web/golos-text/GolosText[wght].woff2'))
    .replace('ASTRA_DATA',data('astra-96.png'))
    .replace('RETENTION_FUNCTION',()=>retention.toString())
    .replace('REPORT_PAYLOAD',()=>payload);
}

if (process.argv[1] && realpathSync(process.argv[1])===fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw Error('Укажите путь к личному отчёту вне репозитория.');
  const out = resolve(process.argv[2]);
  if ((realpathSync(dirname(out))+sep).startsWith(root+sep) || !out.endsWith('.html'))
    throw Error('Сохраните HTML вне сайта.');
  const sql = "SELECT day,event,item,n,first_month FROM totals WHERE event!='check' AND day >= date('now','+3 hours','start of month','-2 months') ORDER BY day";
  const raw = execFileSync(join(root,'mcp/node_modules/.bin/wrangler'),
    ['d1','execute','DB','--config','stats/wrangler.toml','--remote','--command',sql,'--json'],
    {cwd:root,encoding:'utf8',maxBuffer:64*1024*1024,env:{...process.env,WRANGLER_SEND_METRICS:'false'}});
  const [query] = JSON.parse(raw);
  if (!query.success || !Array.isArray(query.results)) throw Error('Не удалось получить данные D1.');
  const temp = out+'.'+process.pid+'.tmp';
  const now=new Date();
  writeFileSync(temp,render(query.results,now),{mode:0o600,flag:'wx'});
  renameSync(temp,out);
  if (process.argv.includes('--week')) console.log(JSON.stringify(previousWeek(query.results,now,Object.fromEntries(catalogue.map(f=>[f.slug,f.name]))),null,2));
  console.log('Обновлено',out,'· строк в отчёте',query.results.length);
}
