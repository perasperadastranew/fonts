// Подборка целиком живёт во фрагменте ссылки. В журнале сохраняется только этот снимок.
const sharedFonts=(function collections() {
 const key='astra_collections_v1', prefix='#/collection?', site='https://fonts.perasperadastra.ru/';
 const titleOf=name=>String(name||'').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,60)||'Подборка шрифтов';
 const caption=n=>`${n} ${n%10===1&&n%100!==11?'шрифт':n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?'шрифта':'шрифтов'}`;
 const encode=(name,ids)=>prefix+'fonts='+ids.join(',')+'&'+new URLSearchParams({name:titleOf(name)});
 function decode(hash) {
   if(typeof hash!=='string'||!hash.startsWith(prefix)||hash.length>2100) return null;
   const args=new URLSearchParams(hash.slice(prefix.length));
   const ids=[...new Set((args.get('fonts')||'').split(',').filter(Boolean))];
   if(!ids.length||ids.some(id=>!/^[a-z0-9._-]{1,70}$/.test(id)))return null;
   const name=titleOf(args.get('name')),all=new Map(FONTS.map(f=>[f[7],f]));
   const fonts=ids.map(id=>all.get(id)).filter(Boolean);
   return {name,ids,fonts,hash:encode(name,ids)};
 }
 function stored() {
   const items=lsGet(key,[]);
   return Array.isArray(items)?items.map(decode).filter(Boolean):[];
 }
 function save(hashes) {
   lsSet(key,hashes);
   const ok=JSON.stringify(lsGet(key,null))===JSON.stringify(hashes);
   if(!ok)toast('Не удалось сохранить в браузере. Скопируйте ссылку.');
   return ok;
 }
 function keep(hash){return save([hash,...stored().map(x=>x.hash).filter(h=>h!==hash)])}
 const back='<a class="backb" href="#/journal">← В журнал</a>';
 const create='<a class="pill dark" href="#/collect">＋ Создать подборку</a>';
 function journal(){
   document.title='Бортовой журнал · Астра Фонт';
   const list=stored(), fav=FONTS.filter(f=>isFav(f[0]));
   app.innerHTML=`<div class="wrap library">
    <div class="lib-head"><h1>Бортовой журнал</h1>${create}</div>
    <p>Подборки и избранное сохраняются в этом браузере. В приложении избранное можно отправить себе в бота.</p>
    ${list.length?`<h2>Мои подборки</h2><div class="lib-saved">${list.map((x,i)=>`<div><a href="${esc(x.hash)}"><b>${esc(x.name)} ↗</b><small>${caption(x.fonts.length)}</small></a><button type="button" aria-label="Убрать из журнала «${esc(x.name)}»" data-remove="${i}">×</button></div>`).join('')}</div>`:''}
    <h2>Избранное <span>${fav.length}</span></h2>
    ${fav.length?'<div class="grid" id="grid"></div>':'<div class="lib-blank"><p>Отмечайте шрифты звёздочкой, чтобы вернуться к ним здесь.</p><a class="pill soft" href="#/">К каталогу →</a></div>'}
   </div>`;
   if(fav.length)renderGrid(fav);
   app.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{
     const x=list[+b.dataset.remove];
     if(confirm(`Убрать «${x.name}» из журнала? У тех, кто получил ссылку, она продолжит работать.`)
       &&save(stored().filter(item=>item.hash!==x.hash).map(item=>item.hash)))journal();
   });
 }
 function build(seed) {
   document.title='Создать подборку · Астра Фонт';
   const picked=new Set(seed?.fonts.map(f=>f[7])||[]);
   const map=new Map(FONTS.map(f=>[f[7],f]));
   const fav=FONTS.filter(f=>isFav(f[0]));
   let favorites=!!fav.length&&!seed, limit=20;
   app.innerHTML=`<div class="wrap library">${back}
    <h1>${seed?'Копия подборки':'Новая подборка'}</h1>
    <div class="lib-layout">
     <section class="lib-edit">
      <label for="libTitle">Название</label>
      <input id="libTitle" maxlength="60" placeholder="Например, для титров" autocomplete="off">
      <div class="lib-line"><b id="libTotal" aria-live="polite"></b><button type="button" id="libToggle" class="lib-link" aria-expanded="false">Показать</button></div>
      <div id="libPicked"></div>
      <p>По ссылке будут видны название и выбранные шрифты. Состав останется таким, как при создании.</p>
      <p id="libLimit" role="status"></p><button class="pill dark" id="libCreate" type="button" disabled>Создать подборку</button>
     </section>
     <section class="lib-choose">
      <div class="lib-tabs"><button type="button" class="pill" id="libAll">Все шрифты</button>
      <button type="button" class="pill" id="libFav">★ Избранное · ${fav.length}</button>
      <button type="button" class="lib-link" id="libAllFav">Выбрать все</button></div>
      <input type="search" aria-label="Найти шрифт" id="libQuery" placeholder="Название или автор" autocomplete="off">
      <div id="libOptions"></div><button type="button" class="pill soft" id="libMore">Показать ещё</button>
     </section>
     <button id="libJump" class="pill dark" type="button" hidden></button>
    </div></div>`;
   const name=$('#libTitle'), q=$('#libQuery'), chosen=$('#libPicked'), options=$('#libOptions'), submit=$('#libCreate');
   if(seed)name.value=seed.name;
   const hash=()=>encode(name.value,[...picked]);
   const available=()=>{
     const text=q.value.toLowerCase().trim();
     return (favorites?fav:FONTS).filter(f=>!text||[f[0],f[11]].some(x=>x?.toLowerCase().includes(text)));
   };
   const jump=$('#libJump');
   const visible=new IntersectionObserver(([entry])=>{
     if(!submit.isConnected){visible.disconnect();return}
     jump.hidden=entry.isIntersecting||entry.boundingClientRect.top>0;
   },{rootMargin:'-64px 0px 0px'});
   visible.observe(submit);
   jump.onclick=()=>{
     if(!chosen.classList.contains('expanded'))$('#libToggle').click();
     $('.lib-edit').scrollIntoView({block:'start'});
   };
   function size(){
     const long=(site+hash()).length>2000;
     $('#libLimit').textContent=long?'Ссылка слишком длинная. Сократите название или уберите несколько шрифтов.':'';
     submit.disabled=!picked.size||long;
   }
   function sync(){
     size();
     $('#libTotal').textContent='Выбрано · '+picked.size;
     $('#libToggle').hidden=!picked.size;
     jump.textContent=picked.size?'К выбору · '+picked.size+' ↑':'К началу ↑';
     const ids=[...picked];
     chosen.innerHTML=ids.map((id,i)=>{
       const n=esc(map.get(id)[0]);
       return `<div><span>${n}</span><button aria-label="Выше · ${n}" data-pos="${i}" data-move="-1" ${i?'':'disabled'}>↑</button><button aria-label="Ниже · ${n}" data-pos="${i}" data-move="1" ${i===ids.length-1?'disabled':''}>↓</button><button aria-label="Убрать · ${n}" data-pos="${i}" data-move="0">×</button></div>`;
     }).join('');
     options.querySelectorAll('button').forEach(b=>{
       const on=picked.has(b.dataset.id);
       b.setAttribute('aria-pressed',String(on));
       b.lastElementChild.textContent=on?'✓':'＋';
     });
   }
   function draw(){
     const a=available();
     $('#libMore').hidden=a.length<=limit;
     $('#libAllFav').hidden=!favorites||!a.length;
     $('#libAll').className='pill '+(favorites?'soft':'dark');
     $('#libFav').className='pill '+(favorites?'dark':'soft');
     $('#libAll').setAttribute('aria-pressed',String(!favorites));
     $('#libFav').setAttribute('aria-pressed',String(favorites));
     options.innerHTML=a.length?a.slice(0,limit).map(f=>
       `<button type="button" data-id="${f[7]}"><span aria-hidden="true">Аа</span><strong>${esc(f[0])}<small>${esc(f[1])}</small></strong><i aria-hidden="true"></i></button>`).join(''):
       `<p>${favorites&&!fav.length?'В избранном пока пусто. Перейдите во «Все шрифты».':'Ничего не найдено'}</p>`;
     options.querySelectorAll('button').forEach(b=>{
       const f=map.get(b.dataset.id), sample=b.firstElementChild;
       sample.style.fontFamily=fam(f);sample.style.fontWeight=baseW(f);
       loadFont(f,baseW(f)).then(()=>{
         while(sample.isConnected&&sample.scrollWidth>sample.clientWidth+1&&parseFloat(getComputedStyle(sample).fontSize)>12)sample.style.fontSize=(parseFloat(getComputedStyle(sample).fontSize)-1)+'px';
       }).catch(()=>{});
     });
     sync();
   }
   options.onclick=e=>{
     const id=e.target.closest('button')?.dataset.id;
     if(!id)return;
     if(picked.has(id))picked.delete(id);else picked.add(id);
     sync();
   };
   chosen.onclick=e=>{
     const b=e.target.closest('button');if(!b)return;
     const i=+b.dataset.pos,delta=+b.dataset.move,arr=[...picked];
     const [id]=arr.splice(i,1);
     if(delta)arr.splice(i+delta,0,id);
     picked.clear();arr.forEach(id=>picked.add(id));sync();
     chosen.querySelector(`[data-pos="${Math.min(i+delta,arr.length-1)}"][data-move="${delta}"]:not(:disabled)`)?.focus({preventScroll:true});
   };
   $('#libToggle').onclick=e=>{
     const on=chosen.classList.toggle('expanded');
     e.currentTarget.textContent=on?'Скрыть':'Показать';e.currentTarget.setAttribute('aria-expanded',String(on));
   };
   $('#libMore').onclick=()=>{limit+=20;draw()};
   $('#libAllFav').onclick=()=>{available().forEach(f=>picked.add(f[7]));sync()};
   $('#libAll').onclick=()=>{favorites=false;limit=20;draw()};
   $('#libFav').onclick=()=>{favorites=true;limit=20;draw()};
   q.oninput=()=>{limit=20;draw()};
   name.oninput=size;
   submit.onclick=()=>{
     if(!picked.size||submit.disabled)return;
     const h=hash();
     keep(h);countEvent('shared','create');location.hash=h;
   };
   draw();
 }
 function show(h){
   const info=decode(h);
   if(!info?.fonts.length){
     document.title='Подборка недоступна · Астра Фонт';
     app.innerHTML=`<div class="wrap library"><h1>Подборка недоступна</h1><p>Проверьте, скопирована ли ссылка целиком.</p><a class="backb" href="#/">← В каталог</a></div>`;return;
   }
   const {name,ids,fonts,hash}=info;
   const saved=stored().some(x=>x.hash===hash);
   document.title=name+' · Астра Фонт';
   app.innerHTML=`<div class="wrap library">
    <a class="backb" href="#/">← В каталог</a>
    <div class="lib-line lib-caption">Подборка · ${caption(fonts.length)}</div>
    <div class="lib-head"><h1 dir="auto">${esc(name)}</h1>
    <div class="lib-actions"><button type="button" class="pill dark" id="libCopy">Скопировать ссылку</button>
    <button type="button" class="pill soft" id="libSave">${saved?'В журнале ↗':'Сохранить в журнал'}</button>
    <button type="button" class="pill soft" id="libClone">Создать копию</button></div></div>
    <input id="libURL" aria-label="Ссылка на подборку" readonly hidden>
    ${ids.length>fonts.length?'<p>Часть шрифтов больше недоступна в каталоге.</p>':''}
    <div class="grid" id="grid"></div></div>`;
   renderGrid(fonts);
   const url=site+hash;
   $('#libCopy').onclick=async()=>{
     const input=$('#libURL');
     try{
       await navigator.clipboard.writeText(url);
       countEvent('shared','copy');toast('Ссылка скопирована');
     }catch{
       input.hidden=false;input.value=url;input.select();toast('Скопируйте выделенную ссылку');
     }
   };
   let kept=saved;
   $('#libSave').onclick=e=>{
     if(kept){location.hash='#/journal';return}
     if(keep(hash)){
       kept=true;e.currentTarget.textContent='В журнале ↗';countEvent('shared','save');toast('Подборка сохранена');
     }
   };
   $('#libClone').onclick=()=>{location.hash=hash.replace(prefix,'#/collect?')};
 }
 return {journal,show,editor:h=>build(decode(h.replace('#/collect?',prefix)))};
})();
