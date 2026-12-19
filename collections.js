// Старые ссылки содержат снимок. В новых публичных ссылках только ID подборки.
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

 const api='https://pada-fonts-lists.perasperagram.workers.dev/lists';
 const liveHash=id=>prefix+'id='+id;
 const validId=id=>typeof id==='string' && /^[a-f0-9]{32}$/.test(id);
 const idFrom=hash=>/^#\/collection\?id=([0-9a-f]{32})$/.exec(hash)?.[1];
 const memory=new Map();
 const privateKey=id=>'astra_editor_'+id;
 const infoKey=id=>'astra_list_'+id;
 const access=id=>memory.get(id)||lsGet(privateKey(id),null);
 const hasAccess=id=>/^[0-9a-f]{64}$/.test(access(id));
 function remember(id,secret){
   memory.set(id,secret);
   lsSet(privateKey(id),secret);
   return lsGet(privateKey(id),null)===secret;
 }
 function token(){
   const bytes=crypto.getRandomValues(new Uint8Array(32));
   return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 }
 let current;
 function leave(){current?.abort()}
 function start(){leave();current=new AbortController();return current.signal}
 async function request(id,{secret,method='GET',body,version,signal}={}){
   if(id&&!validId(id))throw new Error('Invalid collection');
   const headers={};
   if(secret)headers.Authorization='Bearer '+secret;
   if(body)headers['Content-Type']='application/json';
   const task=new AbortController(),cancel=()=>task.abort();
   if(signal?.aborted)cancel();
   signal?.addEventListener('abort',cancel,{once:true});
   const timer=setTimeout(cancel,12000);
   try{
     const res=await fetch(api+(id?'/'+id:'')+(version?'?v='+version:''),{
       method,headers,body:JSON.stringify(body),credentials:'omit',cache:'no-store',
       referrerPolicy:'no-referrer',redirect:'error',signal:task.signal
     });
     if(!res.ok)throw Object.assign(new Error('Collection request failed'),{status:res.status});
     if(res.status===204)return null;
     const data=await res.json();
     if(!validId(data.id)||(id&&id!==data.id)||!Array.isArray(data.ids)||!Number.isSafeInteger(data.version))throw new Error('Invalid response');
     const byId=new Map(FONTS.map(f=>[f[7],f]));
     return {...data,name:titleOf(data.name),hash:liveHash(data.id),fonts:data.ids.map(slug=>byId.get(slug)).filter(Boolean)};
   }finally{
     clearTimeout(timer);
     signal?.removeEventListener('abort',cancel);
   }
 }
 function failure(e) {
   return ({
     400:'Проверьте название и состав подборки. Возможно, каталог изменился.',
     403:'Проверьте код редактора и ссылку на подборку.',
     404:'Эта подборка больше недоступна.',
     409:'Подборку уже изменили в другой вкладке. Ваши правки остались здесь.',
     429:'Слишком много запросов. Повторите через минуту.'
   })[e.status]||'Не удалось связаться с сервером. Проверьте соединение и попробуйте ещё раз.';
 }
 function cache(info){
   if(info.id)lsSet(infoKey(info.id),{name:info.name,count:info.ids.length,version:info.version});
 }
 function stored() {
   const items=lsGet(key,[]);
   if(!Array.isArray(items))return [];
   return items.map(hash=>{
     const id=idFrom(hash);
     if(!id)return decode(hash);
     const meta=lsGet(infoKey(id),{});
     return {id,hash,name:titleOf(meta?.name),count:meta?.count,version:meta?.version};
   }).filter(Boolean);
 }
 function save(hashes) {
   lsSet(key,hashes);
   const ok=JSON.stringify(lsGet(key,null))===JSON.stringify(hashes);
   if(!ok)toast('Не удалось сохранить в браузере. Скопируйте ссылку.');
   return ok;
 }
 function keep(info){
   cache(info);
   return save([info.hash,...stored().map(x=>x.hash).filter(h=>h!==info.hash)]);
 }
 function remove(info){
   try{if(info.id)localStorage.removeItem(infoKey(info.id))}catch{}
   return save(stored().filter(item=>item.hash!==info.hash).map(item=>item.hash));
 }
 const back='<a class="backb" href="#/journal">← В журнал</a>';
 const create='<a class="pill dark" href="#/collect">＋ Создать подборку</a>';
 function journal(){
   const signal=start();
   document.title='Бортовой журнал · Астра Фонт';
   const list=stored(), fav=FONTS.filter(f=>isFav(f[0]));
   const label=x=>x.id?(hasAccess(x.id)?'Вы редактор':'По ссылке'):'Снимок';
   app.innerHTML=`<div class="wrap library">
    <div class="lib-head"><h1>Бортовой журнал</h1>${create}</div>
    <div class="lib-line lib-intro"><p>В этом браузере сохранены ссылки на подборки и избранные шрифты.</p>
    <button class="lib-link" id="libRestore" type="button">Ввести код редактора</button></div>
    ${list.length?`<h2>Мои подборки</h2><div class="lib-saved">${list.map((x,i)=>`<div>
      <a href="${esc(x.hash)}"><b dir="auto">${esc(x.name)} ↗</b><small>${caption(x.id?x.count||0:x.fonts.length)} · ${label(x)}</small></a>
      <button type="button" aria-label="Убрать из журнала «${esc(x.name)}»" data-remove="${i}">×</button></div>`).join('')}</div>`:''}
    <h2>Избранное <span>${fav.length}</span></h2>
    ${fav.length?'<div class="grid" id="grid"></div>':'<div class="lib-blank"><p>Отмечайте шрифты звёздочкой, чтобы вернуться к ним здесь.</p><a class="pill soft" href="#/">К каталогу →</a></div>'}
   </div>`;
   if(fav.length)renderGrid(fav);
   $('#libRestore').onclick=()=>accessPanel(null,signal);
   const io=new IntersectionObserver(entries=>{
     for(const entry of entries){
       if(!entry.isIntersecting)continue;
       const link=entry.target;
       io.unobserve(link);
       const x=list[+link.nextElementSibling.dataset.remove];
       request(x.id,{version:x.version,signal}).then(row=>{
         if(signal.aborted||!row)return;
         cache(row);
         link.querySelector('b').textContent=row.name+' ↗';
         link.querySelector('small').textContent=caption(row.ids.length)+' · '+label(x);
       }).catch(e=>{if(!signal.aborted&&e.status===404)link.querySelector('small').textContent='Подборка недоступна'});
     }
   });
   signal.addEventListener('abort',()=>io.disconnect(),{once:true});
   app.querySelectorAll('[data-remove]').forEach(b=>{
     const x=list[+b.dataset.remove];
     if(x.id)io.observe(b.previousElementSibling);
     b.onclick=()=>{
       const hint=x.id&&hasAccess(x.id)?' Сохраните ссылку или код редактора, чтобы вернуться к ней.':'';
       if(confirm(`Убрать «${titleOf(lsGet(infoKey(x.id),{})?.name||x.name)}» из журнала? Ссылка продолжит работать.`+hint)&&remove(x))journal();
     };
   });
 }
 function accessPanel(info,signal){
   const owner=info&&hasAccess(info.id);
   const dialog=document.createElement('dialog');
   dialog.className='lib-access';
   dialog.setAttribute('aria-labelledby','libAccessTitle');
   dialog.innerHTML=`<button type="button" id="libClose" aria-label="Закрыть">×</button>
     <h2 id="libAccessTitle">Код редактора</h2>
     <p>${owner?'Для правок на другом устройстве сохраните код и введите его в журнале ★. Кто знает код, может менять или удалить подборку.':'Вставьте личный код из раздела «Код редактора» на устройстве, где вы создали подборку.'}</p>
     <form><input type="password" id="libCode" autocomplete="off" spellcheck="false" maxlength="110" ${owner?'readonly':'required placeholder="Вставьте код"'} aria-label="Код редактора">
     <button type="submit" class="pill dark">${owner?'Скопировать код':'Получить доступ'}</button></form>
     <p role="status" id="libMsg"></p>
     ${owner?'<button class="lib-link" type="button" id="libDelete">Удалить подборку для всех</button>':''}`;
   app.querySelector('.library').append(dialog);
   const input=dialog.querySelector('input'),status=dialog.querySelector('[role=status]'),form=dialog.querySelector('form');
   if(owner)input.value=info.id+'.'+access(info.id);
   $('#libClose').onclick=()=>dialog.close();
   dialog.onclose=()=>dialog.remove();
   dialog.showModal();
   form.onsubmit=async e=>{
     e.preventDefault();
     if(owner){
       try{await navigator.clipboard.writeText(input.value);status.textContent='Код скопирован. Храните его отдельно от публичной ссылки.'}
       catch{input.type='text';input.select();status.textContent='Скопируйте выделенный код.'}
       return;
     }
     const code=/^([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(input.value.trim());
     if(!code||(info&&info.id!==code[1])){status.textContent='Проверьте, что код скопирован целиком и относится к этой подборке.';return}
     const [,id,secret]=code;
     const submit=form.querySelector('button');
     submit.disabled=true;
     try{
       const row=await request(id,{secret,signal});
       if(signal.aborted||!dialog.open)return;
       remember(id,secret);keep(row);dialog.close();
       if(location.hash===row.hash)show(row.hash);
       else location.hash=row.hash;
       toast('Теперь можно редактировать подборку');
     }catch(e){status.textContent=failure(e)}
     finally{submit.disabled=false}
   };
   if(owner)$('#libDelete').onclick=async e=>{
     if(!confirm('Удалить подборку «'+info.name+'» для всех? Ссылка перестанет работать. Вернуть подборку будет нельзя.'))return;
     const button=e.currentTarget;
     button.disabled=true;
     try {
       await request(info.id,{secret:access(info.id),method:'DELETE',body:{version:info.version}});
       remove(info);memory.delete(info.id);
       try{localStorage.removeItem(privateKey(info.id))}catch{}
       if(!signal.aborted){dialog.close();location.hash='#/journal';toast('Подборка удалена')}
     }catch(e){
       status.textContent=e.status===409?'Подборка изменилась. Откройте её заново перед удалением.':failure(e);
       button.disabled=false;
     }
   };
 }
 function build(seed,editing,signal) {
   document.title=(editing?'Редактировать':'Создать')+' подборку · Астра Фонт';
   const picked=new Set(seed?.fonts.map(f=>f[7])||[]);
   const map=new Map(FONTS.map(f=>[f[7],f]));
   const fav=FONTS.filter(f=>isFav(f[0]));
   let favorites=!!fav.length&&!seed, limit=20;
   app.innerHTML=`<div class="wrap library">${editing?`<a class="backb" href="${seed.hash}">← К подборке</a>`:back}
    <h1>${editing?'Редактировать подборку':seed?'Копия подборки':'Новая подборка'}</h1>
    <div class="lib-layout">
     <section class="lib-edit">
      <label for="libTitle">Название</label>
      <input id="libTitle" maxlength="60" placeholder="Например, для титров" autocomplete="off">
      <div class="lib-line"><b id="libTotal" aria-live="polite"></b><button type="button" id="libToggle" class="lib-link" aria-expanded="false">Показать</button></div>
      <div id="libPicked"></div>
      <p>${editing?'После сохранения все увидят изменения по прежней ссылке.':'Любой, у кого есть ссылка, увидит название и шрифты. Вы сможете менять их позже.'}</p>
      ${editing?`<div id="libConflict" hidden><a class="pill soft" href="${seed.hash}">Открыть новую версию</a><button type="button" class="lib-link" id="libSaveAs">Сохранить мои правки отдельно</button></div>`:''}
      <p id="libLimit" role="status"></p><button class="pill dark" id="libCreate" type="button" disabled>${editing?'Сохранить изменения':'Создать подборку'}</button>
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
   signal.addEventListener('abort',()=>visible.disconnect(),{once:true});
   jump.onclick=()=>{
     if(!chosen.classList.contains('expanded'))$('#libToggle').click();
     $('.lib-edit').scrollIntoView({block:'start'});
   };
   function size(){
     $('#libLimit').textContent='';
     submit.disabled=!picked.size;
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
   if(editing&&picked.size)$('#libToggle').click();

   let creatingKey;
   async function publish(asCopy=false){
     if(!picked.size||submit.disabled||submit.closest('.lib-layout').inert)return;
     const update=editing&&!asCopy;
     const secret=update?access(seed.id):(creatingKey||=token());
     const body={name:titleOf(name.value),ids:[...picked]};
     if(update)body.version=seed.version;
     const label=submit.textContent;
     const layout=submit.closest('.lib-layout');
     layout.inert=true;
     submit.textContent='Сохраняем…';
     try{
       const row=await request(update?seed.id:null,{method:update?'PUT':'POST',secret,body});
       remember(row.id,secret);
       keep(row);
       if(!update)countEvent('shared','create');
       if(signal.aborted)return;
       location.hash=row.hash;
       toast(update?'Подборка обновлена':'Подборка создана');
     }catch(e){
       if(signal.aborted)return;
       $('#libLimit').textContent=failure(e);
       if(e.status===409){
         if(update)$('#libConflict').hidden=false;
         else creatingKey=null;
       }
     }finally{
       layout.inert=false;
       submit.textContent=label;
     }
   }
   submit.onclick=()=>publish();
   if(editing)$('#libSaveAs').onclick=()=>publish(true);
   draw();
 }

 function pending(){
   document.title='Подборка · Астра Фонт';
   app.innerHTML='<div class="wrap library"><p role="status">Загружаем подборку…</p></div>';
 }
 function unavailable(e){
   document.title='Подборка недоступна · Астра Фонт';
   app.innerHTML=`<div class="wrap library"><h1>Подборка недоступна</h1>
   <p>${e?failure(e):'Проверьте, скопирована ли ссылка целиком.'}</p>
   ${e&&e.status!==404?'<button class="pill dark" id="libRetry">Повторить</button>':''} <a class="pill soft" href="#/journal">В журнал</a></div>`;
   const retry=$('#libRetry');if(retry)retry.onclick=()=>route();
 }
 async function editor(hash){
   const signal=start();
   if(hash==='#/collect'){build(null,false,signal);return}
   const params=new URLSearchParams(hash.slice(hash.indexOf('?')+1));
   const id=params.get('edit')||params.get('copy');
   if(!id){
     const seed=decode(hash.replace('#/collect?',prefix));
     if(seed?.fonts.length)build(seed,false,signal);else unavailable();
     return;
   }
   if(!validId(id)){unavailable();return}
   const editing=params.has('edit');
   if(editing&&!hasAccess(id)){location.replace(liveHash(id));return}
   pending();
   try{
     const row=await request(id,{secret:editing?access(id):null,signal});
     if(!signal.aborted)build(row,editing,signal);
   }catch(e){if(!signal.aborted)unavailable(e)}
 }
 async function show(h){
   const signal=start();
   const id=idFrom(h);
   let info;
   if(id){
     pending();
     try{info=await request(id,{signal})}
     catch(e){if(!signal.aborted)unavailable(e);return}
     if(signal.aborted)return;
   }else{
     info=decode(h);
     if(!info?.fonts.length){unavailable();return}
   }
   const hash=info.hash;
   const owner=id&&hasAccess(id);
   let kept=stored().some(x=>x.hash===hash);
   const privateMode=owner&&lsGet(privateKey(id),null)!==access(id);
   app.innerHTML=`<div class="wrap library">
    <div class="lib-line lib-navigation"><a class="backb" href="#/">← В каталог</a>
      ${id?`<button class="lib-link" id="libAccess">${owner?'Код редактора':'Ввести код редактора'}</button>`:''}
    </div>
    <div class="lib-line lib-caption" id="libCaption"></div>
    <div class="lib-head"><h1 dir="auto" id="libName"></h1>
    <div class="lib-actions"><button type="button" class="pill dark" id="libCopy">Скопировать ссылку</button>
    ${owner?'<button type="button" class="pill soft" id="libEdit">Редактировать</button>':''}
    <button type="button" class="pill soft" id="libSave">${kept?'В журнале ↗':'Сохранить в журнал'}</button>
    <button type="button" class="pill soft" id="libClone">${id?'Создать копию':'Создать обновляемую'}</button></div></div>
    <input id="libURL" aria-label="Ссылка на подборку" readonly hidden>
    ${!id?'<p>Это снимок. Чтобы вносить правки, создайте обновляемую подборку и один раз разошлите новую ссылку.</p>':''}
    ${owner?`<p class="lib-notice">${privateMode?'Браузер не сохранил доступ. Скопируйте код редактора до закрытия страницы.':'Ссылка для читателей останется прежней. Сохраните код редактора для доступа с другого устройства.'}</p>`:''}
    <p id="libUnavailable" hidden>Часть шрифтов больше недоступна в каталоге.</p>
    <p id="libOffline" role="status" hidden>Не удалось проверить обновления. Показана последняя загруженная версия.</p>
    <div class="grid" id="grid"></div></div>`;
   const paint=()=>{
     if(kept)cache(info);
     document.title=info.name+' · Астра Фонт';
     $('#libName').textContent=info.name;
     $('#libCaption').textContent=(id?'Подборка':'Снимок')+' · '+caption(info.fonts.length)+(id?(owner?' · Вы редактор':' · Автообновление'):'');
     $('#libUnavailable').hidden=info.ids.length===info.fonts.length;
     if(info.fonts.length)renderGrid(info.fonts);
     else $('#grid').replaceChildren();
   };
   paint();
   $('#libCopy').onclick=async()=>{
     const input=$('#libURL'),url=site+hash;
     try{
       await navigator.clipboard.writeText(url);
       countEvent('shared','copy');toast('Ссылка скопирована');
     }catch{
       input.hidden=false;input.value=url;input.select();toast('Скопируйте выделенную ссылку');
     }
   };
   $('#libSave').onclick=e=>{
     if(kept){location.hash='#/journal';return}
     if(keep(info)){
       kept=true;e.currentTarget.textContent='В журнале ↗';countEvent('shared','save');toast('Подборка сохранена');
     }
   };
   $('#libClone').onclick=()=>{location.hash=id?'#/collect?copy='+id:hash.replace(prefix,'#/collect?')};
   if(!id)return;
   if(owner)$('#libEdit').onclick=()=>{location.hash='#/collect?edit='+id};
   $('#libAccess').onclick=()=>accessPanel(info,signal);
   let busy=false;
   async function refresh(){
     if(busy||document.hidden||signal.aborted)return;
     busy=true;
     try{
       const next=await request(id,{version:info.version,signal});
       if(signal.aborted)return;
       $('#libOffline').hidden=true;
       if(next&&next.version>info.version){
         info=next;paint();toast('Подборка обновлена');
       }
     }catch(e){
       if(signal.aborted)return;
       if(e.status===404){leave();unavailable(e);return}
       $('#libOffline').hidden=false;
     }finally{busy=false}
   }
   const timer=setInterval(refresh,15000);
   document.addEventListener('visibilitychange',refresh,{signal});
   window.addEventListener('pageshow',refresh,{signal});
   window.addEventListener('online',refresh,{signal});
   signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
 }
 return {journal,show,editor,leave};
})();
