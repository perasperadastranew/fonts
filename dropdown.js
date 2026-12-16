// One popup for the site. Native selects keep their values and change handlers.
(()=>{
 let current=null,serial=0;
 function close(refocus=false){
  if(!current)return;
  const {trigger,panel,events}=current;
  current=null;events.abort();panel.remove();
  trigger.setAttribute('aria-expanded','false');
  trigger.removeAttribute('aria-activedescendant');
  trigger.removeAttribute('aria-controls');
  if(refocus)trigger.focus({preventScroll:true});
 }
 function open(select,trigger,firstKey){
  if(current?.trigger===trigger){close();return}
  close();
  const panel=document.createElement('div'),menu=document.createElement('div');
  const label=trigger.getAttribute('aria-label'),id='choices-'+(++serial);
  panel.className='af-popup';
  menu.id=trigger.id==='so'?'sort-options':id;
  menu.setAttribute('role','listbox');menu.setAttribute('aria-label',label);
  const items=Array.from(select.options);
  const search=items.length>16?document.createElement('input'):null;
  if(search){
   search.type='search';search.placeholder=select.id==='shr'?'Найти шрифт':'Поиск по списку';
   search.setAttribute('aria-label',search.placeholder);
   search.setAttribute('role','combobox');search.setAttribute('aria-autocomplete','list');
   search.setAttribute('aria-controls',menu.id);search.setAttribute('aria-expanded','true');
   panel.append(search);
  }
  panel.append(menu);document.body.append(panel);
  const events=new AbortController(),opts={signal:events.signal};
  current={trigger,panel,events};
  trigger.setAttribute('aria-expanded','true');trigger.setAttribute('aria-controls',menu.id);
  let rows=[],cursor=-1;
  function point(index){
   rows[cursor]?.classList.remove('pointed');
   if(!rows.length){cursor=-1;(search||trigger).removeAttribute('aria-activedescendant');return}
   cursor=(index+rows.length)%rows.length;
   const row=rows[cursor];row.classList.add('pointed');
   (search||trigger).setAttribute('aria-activedescendant',row.id);
   const y=row.offsetTop;
   if(y<menu.scrollTop)menu.scrollTop=y;
   if(y+row.offsetHeight>menu.scrollTop+menu.clientHeight)menu.scrollTop=y+row.offsetHeight-menu.clientHeight;
  }
  function position(){
   if(!trigger.isConnected){close();return}
   const r=trigger.getBoundingClientRect(),vp=window.visualViewport;
   const top=(vp?.offsetTop||0),height=vp?.height||innerHeight;
   if(r.bottom<top||r.top>top+height){close();return}
   const width=Math.min(innerWidth-24,Math.max(r.width,search?312:220));
   const above=r.top-top-12-(document.querySelector('.hd')?.offsetHeight||0);
   const below=height+top-r.bottom-14;
   const up=below<Math.min(300,menu.scrollHeight+14+(search?50:0))&&above>below;
   const room=Math.max(0,up?above:below);
   Object.assign(panel.style,{width:width+'px',left:Math.max(12,Math.min(innerWidth-12-width,r.right-width))+'px',
    maxHeight:Math.min(408,Math.max(142,room),height-24)+'px'});
   const y=up?r.top-6-panel.offsetHeight:r.bottom+6;
   panel.style.top=Math.max(top+8,Math.min(y,top+height-panel.offsetHeight-8))+'px';
  }
  function fill(){
   rows=[];cursor=-1;menu.replaceChildren();menu.scrollTop=0;
   const q=search?.value.trim().toLowerCase()||'';
   let group=null,selected=0;
   const fragment=document.createDocumentFragment();
   for(const option of items){
    if(option.disabled||option.hidden||!option.label.toLowerCase().includes(q))continue;
    if(option.parentElement.tagName==='OPTGROUP'&&option.parentElement!==group){
     group=option.parentElement;
     const heading=document.createElement('div');heading.className='af-group';heading.textContent=group.label;
     fragment.append(heading);
    }
    const row=document.createElement('div');row.setAttribute('role','option');
    row.id=id+'-'+option.index;row.dataset.index=option.index;
    row.setAttribute('aria-selected',String(option.selected));row.textContent=option.label;
    if(option.selected)selected=rows.length;
    rows.push(row);fragment.append(row);
   }
   if(!rows.length){const empty=document.createElement('div');empty.className='af-group';empty.textContent='Ничего не найдено';fragment.append(empty)}
   menu.append(fragment);position();point(selected);
  }
  function choose(row){
   if(!row)return;
   close(true);
   const index=Number(row.dataset.index);
   if(select.selectedIndex===index)return;
   select.selectedIndex=index;
   select.dispatchEvent(new Event('input',{bubbles:true}));
   select.dispatchEvent(new Event('change',{bubbles:true}));
   trigger.querySelector('span').textContent=select.selectedOptions[0]?.label||label;
  }
  function keys(e){
   if(e.isComposing)return;
   if(e.key==='Tab'){close(true);return}
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);return}
   if(e.key==='Enter'||(e.key===' '&&!search)){e.preventDefault();choose(rows[cursor]);return}
   if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
   if(search&&['Home','End'].includes(e.key))return;
   e.preventDefault();point(e.key==='Home'?0:e.key==='End'?rows.length-1:cursor+(e.key==='ArrowDown'?1:-1));
  }
  menu.onmousedown=e=>e.preventDefault();
  menu.onclick=e=>choose(e.target.closest('[role=option]'));
  menu.onpointermove=e=>{if(e.pointerType==='mouse'&&e.target.matches('[role=option]')&&rows[cursor]!==e.target)point(rows.indexOf(e.target))};
  document.addEventListener('keydown',keys,{...opts,capture:true});
  const outside=e=>{if(!panel.contains(e.target)&&!trigger.contains(e.target))close()};
  document.addEventListener('pointerdown',outside,{...opts,capture:true});
  document.addEventListener('focusin',outside,opts);
  window.addEventListener('hashchange',()=>close(),opts);
  window.addEventListener('resize',position,opts);
  window.visualViewport?.addEventListener('resize',position,opts);
  document.addEventListener('scroll',e=>{if(!panel.contains(e.target))position()},{...opts,capture:true});
  if(search)search.oninput=fill;
  fill();(search||trigger).focus({preventScroll:true});
  if(firstKey&&!search)keys(firstKey);
 }
 window.upgradeChoices=(root=document)=>{
  if(current&&!current.trigger.isConnected)close();
  root.querySelectorAll('select:not([multiple]):not([data-af])').forEach(select=>{
   const trigger=document.createElement('button');
   trigger.type='button';trigger.className='af-trigger';
   const label=select.getAttribute('aria-label')||select.labels?.[0]?.textContent||'Начертание';
   trigger.setAttribute('role','combobox');trigger.setAttribute('aria-label',label);
   trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-haspopup','listbox');
   trigger.id=select.dataset.trigger||'af-'+(select.id||++serial);
   trigger.innerHTML='<span></span><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
   trigger.querySelector('span').textContent=select.selectedOptions[0]?.label||label;
   trigger.disabled=select.disabled;select.after(trigger);
   for(const el of Array.from(select.labels||[]))el.htmlFor=trigger.id;
   select.dataset.af='1';select.hidden=true;
   trigger.onclick=()=>open(select,trigger);
   trigger.onkeydown=e=>{
    if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)&&!e.defaultPrevented){
     e.preventDefault();open(select,trigger,e);
    }
   };
  });
 };
})();
