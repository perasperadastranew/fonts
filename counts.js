// Только счётчики. Не отправляем URL, текст полей, файлы и идентификаторы посетителей.
(() => {
  const endpoint = 'https://pada-fonts-count.perasperagram.workers.dev/count';
  const site = 'https://fonts.perasperadastra.ru';
  const queued = window.astraEvents || [];
  window.astraEvents = {push() {}};
  if (location.origin !== site || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;

  const key = 'astra_counts_v1';
  let memory = {};
  function source() {
    try {
      const params = new URLSearchParams(location.search);
      if (params.get('tg') === '1' || window.Telegram?.WebApp?.initData) return 'telegram';
      const tag = params.get('utm_source')?.toLowerCase();
      const host = document.referrer && new URL(document.referrer).hostname;
      if (!tag && (!host || host === location.hostname)) return 'direct';
      const name = tag || host.replace(/^www\./,'');
      if (/^(tg|telegram|telegram\.me|t\.me|.*\.telegram\.org)$/.test(name)) return 'telegram';
      if (/^(vk|vk\.ru|vk\.com|m\.vk\.com)$/.test(name)) return 'vk';
      if (/^(yt|youtube|youtube\.com|youtu\.be|m\.youtube\.com)$/.test(name)) return 'youtube';
      if (/^(ig|instagram|instagram\.com|l\.instagram\.com)$/.test(name)) return 'instagram';
      if (/^(ya|zen|yandex|ya\.ru|(?:.*\.)?yandex\.[a-z]+)$/.test(name)) return 'yandex';
      if (/^(google|(?:.*\.)?google\.[a-z.]+)$/.test(name)) return 'google';
    } catch {}
    return 'other';
  }

  const moscow = now => new Date(now + 10800000).toISOString().slice(0,10);
  const params = new URLSearchParams(location.search);
  const channel = source();
  const code = params.get('utm_campaign') || '';
  const campaign = /^af-20\d{6}-\d{2}$/.test(code) ? channel+'/'+code : '';
  let landing = true, lastView;
  const sharedEntry = location.hash.startsWith('#/collection?');
  const periodStart = day => moscow(Date.parse(day)-((new Date(day).getUTCDay()+6)%7)*86400000);

  function record([event,item]) {
    if (!item || typeof item !== 'string') return;
    if (event === 'page' || event === 'font') {
      const view = event + '/' + item;
      if (lastView === view && item !== 'collection') return;
      lastView = view;
    }
    const now = Date.now(), day = moscow(now), month = day.slice(0,7);
    let state = memory;
    try { state = JSON.parse(localStorage.getItem(key)) || memory } catch {}
    const rows = [[event,item]];
    const week = periodStart(day);
    const fresh = !state.seen;
    const audience = fresh?'new':(!state.measured&&state.seen===day?'legacy':'return');
    if (!state.first) state.first = fresh ? day : 'legacy';
    if (state.seen !== day) {
      rows.push(['browser',innerWidth <= 900 ? 'small' : 'large',Number(state.seen?.slice(0,7) !== month)]);
      state.seen = day;
    }
    // Отдельное начало измерений у v2. Старые визиты не приписываем новым когортам.
    if (state.measured !== day) {
      const firstMonth = Number(state.measured?.slice(0,7) !== month);
      rows.push(['audience',audience,firstMonth]);
      if (state.week !== week) rows.push(['week',audience]);
      state.week = week;
      const age = (Date.parse(day)-Date.parse(state.first))/86400000;
      if ([1,7,30].includes(age)) rows.push(['retained','d'+age]);
      state.measured = day;
      state.viewed = [];
    }
    if (!state.at || now - state.at >= 1800000 || (landing && campaign && state.campaign !== campaign)) {
      state.channel = channel;
      state.campaign = campaign;
      state.converted = false;
      state.fromCollection = false;
      rows.push(['visit',channel]);
      if (campaign) rows.push(['campaign',campaign]);
    }
    if (landing && sharedEntry && event==='page' && item==='collection') {
      rows.push(['shared','entry']);
      state.fromCollection = true;
    }
    landing = false;
    state.at = now;
    if (event === 'font' || event === 'quick') {
      if (!state.viewed.length) {
        rows.push(['stage','view',Number(state.openMonth !== month)]);
        state.openMonth = month;
      }
      if (!state.viewed.includes(item)) state.viewed.push(item);
    }
    if (event === 'download') {
      if (state.got !== day) {
        rows.push(['downloader','',Number(state.got?.slice(0,7) !== month)]);
        state.got = day;
      }
      if (state.zipWeek !== week) {
        rows.push(['week_download','']);
        state.zipWeek = week;
      }
      if (state.viewed.includes(item) && state.completed !== day) {
        rows.push(['stage','zip',Number(state.completed?.slice(0,7) !== month)]);
        state.completed = day;
      }
      if (state.fromCollection) {
        rows.push(['shared','zip']);
        state.fromCollection = false;
      }
      if (!state.converted && state.channel) {
        rows.push(['visit_zip',state.channel]);
        if (state.campaign) rows.push(['campaign_zip',state.campaign]);
        state.converted = true;
      }
    }
    memory = state;
    try { localStorage.setItem(key,JSON.stringify(state)) } catch {}
    // Без повторов при сетевой ошибке — исходный POST мог дойти.
    fetch(endpoint,{method:'POST',body:JSON.stringify(rows),keepalive:true,
      credentials:'omit',referrerPolicy:'no-referrer'}).catch(()=>{});
  }
  function count(row) { try { record(row) } catch {} }
  window.astraEvents = {push:count};
  queued.forEach(count);

  if (location.pathname.startsWith('/mcp/')) {
    count(['page','mcp']);
    document.addEventListener('click',e=>{
      if (e.target.closest('[data-copy="#mcpUrl"]')) count(['mcp','copy']);
    });
    return;
  }
  const filters = [
    ['[data-set]','collection'],['.cnav [data-c],.chip[data-c],[data-route]','class'],
    ['.cnav [data-f],.chip[data-f]','features'],['[data-pu]','purpose'],['[data-mo]','mood']
  ];
  document.addEventListener('click',e=>{
    const set = e.target.closest('[data-set]');
    if (set && !set.classList.contains('on')) count(['collection_filter',set.dataset.set]);
    for (const [selector,type] of filters) {
      if (e.target.closest(selector)) {count(['filter',type]);break}
    }
    if (e.target.closest('#astraPanel .alink')) count(['astra','follow']);
    if (e.target.closest('.astra-tip .go')) count(['astra','hint']);
  },true);
  document.addEventListener('change',e=>{
    const el = e.target;
    if (el.matches('#catalogLicense,#lic')) count(['filter','license']);
    if (el.matches('#catalogLicense')) count(['license',el.value || 'all']);
    if (el.matches('#catalogSort')) count(['filter','sort']);
    if (el.matches('[data-cr]')) count(['filter','shape']);
  },true);

  // Один поиск за серию нажатий. В примерке — одно событие на фокус.
  const tried = new WeakSet();
  let timer, pending;
  function finish() {
    clearTimeout(timer);
    if (pending) {
      count(['search',pending.where]);
      if (pending.empty) count(['zero',pending.missing]);
    }
    pending = null;
  }
  document.addEventListener('input',e=>{
    const el = e.target;
    if (el.matches('#q,#qsq')) {
      clearTimeout(timer);
      const query = el.value.trim().toLowerCase().replace(/[\s_-]/g,'');
      const quick = el.id === 'qsq';
      const filtered = !quick && (document.querySelector('#catalogLicense,#lic')?.value ||
        document.querySelector('.cnav .on:not([data-c="all"]),#cshx:not([hidden])'));
      const known = ['druk','drukwide','suisseintl','sfpro','bebas','pragmatica','cygre','medeo','helvetica','futura','gotham','garamond'];
      pending = query ? {where:quick?'quick':'catalog',
        empty:!document.querySelector(quick?'#qsr a':'#grid .card,#g .c'),
        missing:filtered?'filtered':known.includes(query)?query:'other'} : null;
      timer = setTimeout(finish,700);
    }
    if (el.matches('#ph,#qt,#sph,#tout,#hph') && !tried.has(el)) {
      tried.add(el);
      count(['try',el.id==='qt'?'quick':el.matches('#ph,#hph')?'catalog':'font']);
    }
  }); // к этому моменту каталог уже обновил выдачу
  document.addEventListener('focusout',e=>{
    tried.delete(e.target);
    if (e.target.matches('#q,#qsq')) finish();
  },true);
  addEventListener('pagehide',finish);
})();
