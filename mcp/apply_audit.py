"""Apply the reviewed conditions to both public catalogues. Run from any directory."""
from pathlib import Path
import json,re

HERE=Path(__file__).resolve().parent
def sync():
    rules=json.loads((HERE/'audit.json').read_text())
    path=HERE/'fonts.json'
    data=json.loads(path.read_text())
    data['fonts']+=data.pop('restricted',[])
    assert set(rules)<=set(f['slug'] for f in data['fonts'])
    for f in data['fonts']:
        s=f['slug']
        if s in {'avdira','gogoia','zvezda-nhzdn'}: f['license_status']='unclear'
        if s not in rules: continue
        a=rules[s]
        status={'open':'open','conditions':'author','commercial':'author'}.get(a['use'],'unclear')
        sharing={'no':'Раздача файла ограничена.','yes':'Передача возможна на условиях лицензии.','unknown':'Право на повторную раздачу файла не подтверждено.','conflict':'Условия расходятся. Выдача архива приостановлена.'}[a['share']]
        f.update(license=a['license'],license_status=status,source=a['url'],terms=' '.join((a['evidence'],a['note'],sharing)),review=a)
    # Legacy Workers always construct a public ZIP link for every entry in fonts.
    def restrict(f):
        limited = f.get('review',{}).get('share') in ('no','conflict')
        external = f['license_status']=='author' and (f['source'] or '').startswith('https://www.1001fonts.com/')
        return limited or external or f.get('author_download')
    all_fonts=data['fonts']
    data['restricted']=[f for f in all_fonts if restrict(f)]
    data['fonts']=[f for f in all_fonts if not restrict(f)]
    assert len({f['slug'] for f in all_fonts})==data['meta']['count']
    path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
    page=HERE.parent/'index.html'
    html=page.read_text()
    encoded=json.dumps(rules,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
    html,n=re.subn(r'^const licenseReview=.*$',lambda m:'const licenseReview='+encoded+';',html,flags=re.M)
    assert n==1
    page.write_text(html)
if __name__=='__main__':sync()
