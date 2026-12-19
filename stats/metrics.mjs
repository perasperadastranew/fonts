// Все даты передаются как YYYY-MM-DD по Москве. Дни со сдвигом считаем в UTC.
export function retention(rows,from,to,today) {
  return [1,7,30].map(days=>{
    const shift=day=>new Date(Date.parse(day)+days*86400000).toISOString().slice(0,10);
    const cohorts=new Map();
    for(const r of rows) {
      if (r.event==='audience' && r.item==='new' && r.day>=from && r.day<=to && shift(r.day)<today)
        cohorts.set(shift(r.day),r.n);
    }
    const base=[...cohorts.values()].reduce((s,n)=>s+n,0);
    const returned=rows.reduce((s,r)=>s+(r.event==='retained'&&r.item==='d'+days&&cohorts.has(r.day)?r.n:0),0);
    return {days,base,returned};
  });
}

export function previousWeek(rows,now,fonts) {
  const ms=Date.parse(now)+10800000;
  const monday=ms-((new Date(ms).getUTCDay()+6)%7)*86400000;
  const date=d=>new Date(monday+d*86400000).toISOString().slice(0,10);
  const today=new Date(ms).toISOString().slice(0,10);
  function weekly(first,last) {
    const current=rows.filter(r=>r.day>=first&&r.day<=last);
    const total=(key,item)=>current.reduce((n,r)=>n+(r.event===key&&(!item||r.item===item)?r.n:0),0);
    function top(key) {
      const byItem=new Map();
      for(const row of current)if(row.event===key)byItem.set(row.item,(byItem.get(row.item)||0)+row.n);
      return [...byItem].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([v,n])=>[key==='download'?fonts[v]||v:v,n]);
    }
    return {first,last,measuredDays:new Set(current.filter(r=>r.event==='week'||r.event==='audience').map(r=>r.day)).size,
      browsers:total('week'),returning:total('week','return'),visits:total('visit'),downloaders:total('week_download'),downloads:total('download'),
      top:top('download'),sources:top('visit'),campaigns:top('campaign'),campaignDownloads:top('campaign_zip'),
      searches:total('search'),zero:total('zero'),sets:top('collection_filter'),licenses:top('license'),shared:top('shared'),
      mcp:total('mcp_call')-total('mcp_call','initialize'),errors:total('mcp_error'),fallback:total('fallback')};
  }
  // Наблюдавшиеся на прошлой неделе возвраты для трёх разных недель первого визита.
  const returns=[1,7,30].map((days,i)=>({from:date(-7-days),to:date(-1-days),
    ...retention(rows,date(-7-days),date(-1-days),today)[i]}));
  return {lastWeek:weekly(date(-7),date(-1)),before:weekly(date(-14),date(-8)),returns};
}
