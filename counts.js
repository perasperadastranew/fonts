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
  let lastView;
  function record([event,item]) {
    if (!item || typeof item !== 'string') return;
    if (event === 'page' || event === 'font') {
      const view = event + '/' + item;
      if (lastView === view) return;
      lastView = view;
    }
    const now = Date.now(), day = moscow(now), month = day.slice(0,7);
    let state = memory;
    try { state = JSON.parse(localStorage.getItem(key)) || memory } catch {}
    const rows = [[event,item]];
    if (state.seen !== day) {
      rows.push(['browser',innerWidth <= 900 ? 'small' : 'large',Number(state.seen?.slice(0,7) !== month)]);
      state.seen = day;
    }
    if (!state.at || now - state.at >= 1800000) rows.push(['visit',source()]);
    state.at = now;
    if (event === 'download' && state.got !== day) {
      rows.push(['downloader','',Number(state.got?.slice(0,7) !== month)]);
      state.got = day;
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
    for (const [selector,type] of filters) {
      if (e.target.closest(selector)) {count(['filter',type]);break}
    }
    if (e.target.closest('#astraPanel .alink')) count(['astra','follow']);
    if (e.target.closest('.astra-tip .go')) count(['astra','hint']);
  },true);
  document.addEventListener('change',e=>{
    const el = e.target;
    if (el.matches('#catalogLicense,#lic')) count(['filter','license']);
    if (el.matches('#catalogSort')) count(['filter','sort']);
    if (el.matches('[data-cr]')) count(['filter','shape']);
  },true);

  // Один поиск за серию нажатий. В примерке — одно событие на фокус.
  const tried = new WeakSet();
  let timer, pending;
  function finish() {
    clearTimeout(timer);
    if (pending) count(['search',pending]);
    pending = null;
  }
  document.addEventListener('input',e=>{
    const el = e.target;
    if (el.matches('#q,#qsq')) {
      clearTimeout(timer);
      pending = el.value.trim() ? (el.id === 'q' ? 'catalog' : 'quick') : null;
      timer = setTimeout(finish,700);
    }
    if (el.matches('#ph,#qt,#sph,#tout,#hph') && !tried.has(el)) {
      tried.add(el);
      count(['try',el.id==='qt'?'quick':el.matches('#ph,#hph')?'catalog':'font']);
    }
  },true);
  document.addEventListener('focusout',e=>{
    tried.delete(e.target);
    if (e.target.matches('#q,#qsq')) finish();
  },true);
  addEventListener('pagehide',finish);
})();
