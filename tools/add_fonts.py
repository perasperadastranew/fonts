#!/usr/bin/env python3
"""Добавить новые шрифты в библиотеку без пересборки всего сайта.

    python3 tools/add_fonts.py spec.json [--zips DIR]

spec.json — список шрифтов: name, cls, author, source, files (пути к ttf/otf), lic (пути к лицензиям), license.
Делает: web/<slug>/*.woff2, запись в FONTS (по алфавиту), MET (пропорции), FEAT (читаемость, настроение),
«похожие» в page.json, запись в catalog.json и zip-архивы для ветки files (их потом залить tools/upload_zip.py).
После — python3 tools/check.py, mcp/build_data.py, tools/build_match.py.
"""
import glob, hashlib, io, json, os, re, shutil, subprocess, sys, tempfile, zipfile, datetime
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = os.path.join(ROOT, 'index.html')
UNI = 'U+0020-007E,U+00A0-00FF,U+0152-0153,U+0301,U+0400-045F,U+0490-0491,U+2000-206F,U+20AC,U+20BD,U+2116,U+2122,U+2190-2199'
TR = dict(zip('абвгдеёжзийклмнопрстуфхцчшщъыьэюя', ['a','b','v','g','d','e','e','zh','z','i','y','k','l','m','n','o','p','r','s','t','u','f','kh','ts','ch','sh','sch','','y','','e','yu','ya']))


def slug(n):
    s = ''.join(TR.get(c, c) for c in n.lower())
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def js_span(s, name):
    i = s.index('const ' + name + '=') + len('const ' + name + '=')
    d = 0; q = None; j = i
    while True:
        c = s[j]
        if q:
            if c == '\\': j += 2; continue
            if c == q: q = None
        elif c in '"\'': q = c
        elif c in '[{': d += 1
        elif c in ']}':
            d -= 1
            if d == 0: return i, j + 1
        j += 1


def face_info(p):
    t = TTFont(p, lazy=True)
    nm = t['name']; sf = (nm.getDebugName(17) or nm.getDebugName(2) or '')
    it = bool(t['OS/2'].fsSelection & 1) or bool(re.search(r'italic|oblique', sf + os.path.basename(p), re.I))
    w = t['OS/2'].usWeightClass; w = w if w >= 100 else 400
    if 'fvar' in t:
        ax = [a for a in t['fvar'].axes if a.axisTag == 'wght']
        if ax: return [os.path.basename(p), int(ax[0].minValue), int(ax[0].maxValue), it], True
    return [os.path.basename(p), w, w, it], 'fvar' in t


def has_rfn(spec):
    # «with Reserved Font Name …» пишут в строке копирайта; само слово есть и в тексте OFL, поэтому ищем только так
    t = ' '.join(open(p, errors='ignore').read(1500) for p in spec['lic'] if os.path.exists(p))
    for p in spec['files'][:1]:
        try: t += ' ' + (TTFont(p, lazy=True)['name'].getDebugName(0) or '')
        except Exception: pass
    return bool(re.search(r'with\s+(the\s+)?reserved\s+font\s+names?', t, re.I))


def make_web(spec, sl, rfn):
    out = os.path.join(ROOT, 'web', sl); os.makedirs(out, exist_ok=True)
    for p in spec['files']:
        dst = os.path.join(out, re.sub(r'\.(ttf|otf)$', '.woff2', os.path.basename(p), flags=re.I))
        full_small = rfn and os.path.getsize(p) < 900_000
        if full_small:  # OFL с зарезервированным именем: отдаём файл без изменений, только сжатие woff2
            t = TTFont(p); t.flavor = 'woff2'; t.save(dst); continue
        subprocess.run(['pyftsubset', p, '--unicodes=' + UNI, '--flavor=woff2', '--layout-features=*', '--name-IDs=*',
                        '--notdef-outline', '--output-file=' + dst], check=True, capture_output=True)
        if rfn:  # урезанная версия — другое имя внутри, как требует OFL
            t = TTFont(dst)
            for r in t['name'].names:
                if r.nameID in (1, 4, 16, 18, 21): r.string = str(r) + ' Web'
                elif r.nameID == 6: r.string = str(r).replace(' ', '') + '-Web'
                elif r.nameID == 3: r.string = str(r) + ';web-subset'
            t.save(dst)


def make_zip(spec, sl, zdir):
    n = spec['name']; today = datetime.date.today().isoformat()
    buf = io.BytesIO(); z = zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED)
    for p in spec['files']: z.write(p, f'{n}/{os.path.basename(p)}')
    lic = []
    for p in spec['lic']:
        b = os.path.basename(p); b = b if re.search(r'\.(txt|md)$', b, re.I) else b + '.txt'
        z.write(p, f'{n}/{b}'); lic.append(b)
    z.writestr(f'{n}/SOURCE.txt', f"Шрифт: {n}\nСкачано: {today} с {spec['source']}\nАвтор: {spec['author']}\n")
    z.writestr(f'{n}/ПРОЧТИ.txt', f"{n}\nАвтор: {spec['author']}\nЛицензия: {spec['license']}\nИсточник: {spec['source']}\n\nСкачано из библиотеки шрифтов школы Perasperadastra: https://fonts.perasperadastra.ru/#/font/{sl}\nУсловия использования — в файле лицензии рядом.\n")
    z.close(); open(os.path.join(zdir, sl + '.zip'), 'wb').write(buf.getvalue())
    return lic


# ---------- замеры (как в build/metrics.py и build/features.py)
def _ink(F, txt, S=200):
    im = Image.new('L', (S * len(txt) + 200, int(S * 1.8)), 0); ImageDraw.Draw(im).text((50, int(S * .3)), txt, font=F, fill=255)
    return np.array(im) > 128


def met_raw(path):
    F = ImageFont.truetype(path, 200)
    H = _ink(F, 'Н'); ys = np.where(H.any(1))[0]; capH = ys.max() - ys.min() + 1
    X = _ink(F, 'х'); y2 = np.where(X.any(1))[0]; xh = (y2.max() - y2.min() + 1) / capH
    gw = 0
    for ch in 'НОМЕР':
        G = _ink(F, ch); gx = np.where(G.any(0))[0]; gw += (gx.max() - gx.min() + 1) if len(gx) else 0
    W = _ink(F, 'НОМЕР'); xs = np.where(W.any(0))[0]; y3 = np.where(W.any(1))[0]
    dn = W[y3.min():y3.max() + 1, xs.min():xs.max() + 1].mean()
    O = _ink(F, 'О'); r = np.where(O.any(1))[0]; c = np.where(O.any(0))[0]
    def runs(v):
        v = v.astype(int); d = np.diff(np.r_[0, v, 0]); s = np.where(d == 1)[0]; e = np.where(d == -1)[0]; return (e - s) if len(s) else np.array([1])
    side = runs(O[(r.min() + r.max()) // 2, :]).max(); tb = runs(O[:, (c.min() + c.max()) // 2]).min()
    return {'xH': xh, 'wid': gw / capH, 'dens': dn, 'con': side / max(tb, 1)}


CH = 'аеосрнмкдилвтАОНКРСЖБДЯ'
def feat_raw(path, S=160):
    F = ImageFont.truetype(path, S)
    def g(ch):
        im = Image.new('L', (S * 2, S * 2), 0); ImageDraw.Draw(im).text((S // 2, S // 3), ch, font=F, fill=255); return np.array(im) > 127
    H = g('Н'); ys = np.where(H.any(1))[0]; cap = ys.max() - ys.min() + 1; base = ys.max()
    vec = []
    for ch in CH:
        a = g(ch); xs = np.where(a.any(0))[0]; cx = (xs.min() + xs.max()) // 2
        y0 = int(base - cap * 1.25); y1 = int(base + cap * .35); x0 = int(cx - cap * .9); x1 = int(cx + cap * .9)
        crop = Image.fromarray((a[max(0, y0):y1, max(0, x0):x1] * 255).astype('uint8')).resize((14, 14), Image.BILINEAR)
        vec.append(np.asarray(crop, dtype=np.float32).ravel() / 255)
    v = np.concatenate(vec); v -= v.mean(); n = np.linalg.norm(v); v = v / n if n else v
    c = g('с'); cy = np.where(c.any(1))[0]; cxs = np.where(c.any(0))[0]
    right = c[cy.min():cy.max() + 1, cxs.max() - max(2, (cxs.max() - cxs.min()) // 6):cxs.max() + 1]
    o = g('О'); oy = np.where(o.any(1))[0]; ox = np.where(o.any(0))[0]; box = o[oy.min():oy.max() + 1, ox.min():ox.max() + 1]
    filled = np.maximum.accumulate(box, 1) & np.maximum.accumulate(box[:, ::-1], 1)[:, ::-1]
    return v, 1 - right.any(1).mean(), filled.mean()


def regular(faces):
    up = [x for x in faces if not x[3]] or faces
    return min(up, key=lambda x: 0 if x[1] <= 400 <= x[2] else abs((x[1] + x[2]) / 2 - 400))


def main():
    spec = json.load(open(sys.argv[1]))
    zdir = sys.argv[sys.argv.index('--zips') + 1] if '--zips' in sys.argv else '/tmp/newzips'
    os.makedirs(zdir, exist_ok=True)
    s = open(IDX, encoding='utf-8').read()
    a, b = js_span(s, 'FONTS'); FONTS = json.loads(s[a:b])
    have = {f[0] for f in FONTS}; slugs = {f[7] for f in FONTS}
    cat = json.load(open(os.path.join(ROOT, 'catalog.json')))
    new = []
    for sp in spec:
        if sp['name'] in have: print('уже есть:', sp['name']); continue
        sl = slug(sp['name'])
        while sl in slugs: sl += '-2'
        slugs.add(sl)
        faces = []; vf = False
        for p in sp['files']:
            fi, v = face_info(p); faces.append(fi); vf = vf or v
        rfn = has_rfn(sp)
        make_web(sp, sl, rfn)
        licf = make_zip(sp, sl, zdir)
        ws = sorted({x[1] for x in faces} | {x[2] for x in faces})
        it = any(x[3] for x in faces)
        multi = 1 if (len({x[1] for x in faces}) > 1 or any(x[1] != x[2] for x in faces)) else 0
        entry = [sp['name'], sp['cls'], multi, min(ws), max(ws), len(faces), 1 if it else 0, sl, [x + [1] for x in faces], licf, sp['license'], sp['author'], sp['source']]
        FONTS.append(entry)
        cat.append({'name': sp['name'], 'slug': sl, 'author': sp['author'], 'class': sp['cls'], 'license': sp['license'], 'styles': len(faces),
                    'faces': faces, 'variable': vf, 'italic': it, 'weights': sorted({x[1] for x in faces}), 'files': [x[0] for x in faces],
                    'license_files': licf, 'source': sp['source'], 'expert': None, 'cyrillic': 'ru', 'copyright': ''})
        new.append(entry); print('добавлен:', sp['name'], sl, len(faces), 'RFN' if rfn else '')
    FONTS.sort(key=lambda f: f[0].lower())
    s = s[:a] + json.dumps(FONTS, ensure_ascii=False, separators=(',', ':')) + s[b:]
    cat.sort(key=lambda x: x['name'].lower())
    json.dump(cat, open(os.path.join(ROOT, 'catalog.json'), 'w'), ensure_ascii=False, indent=1); open(os.path.join(ROOT, 'catalog.json'), 'a').write('\n')

    # ---------- MET и FEAT: калибровка по уже размеченным шрифтам
    a, b = js_span(s, 'MET'); MET = json.loads(s[a:b])
    fa, fb = js_span(s, 'FEAT'); FEAT = json.loads(s[fa:fb])
    def wpath(f):
        r = regular(f[8]); return os.path.join(ROOT, 'web', f[7], re.sub(r'\.(ttf|otf)$', '.woff2', r[0], flags=re.I))
    raw, vecs, AP, SQ = {}, {}, {}, {}
    for f in FONTS:
        p = wpath(f)
        if not os.path.exists(p): continue
        try:
            if f in new or f[0] in MET: raw[f[0]] = met_raw(p)
            v, ap, sq = feat_raw(p); vecs[f[0]] = v; AP[f[0]] = ap; SQ[f[0]] = sq
        except Exception as e:
            if f in new: print('замер не вышел:', f[0], e)
    fit = {}
    for k in ('xH', 'wid', 'dens', 'con'):
        A = np.array([(raw[n][k], MET[n][k]) for n in MET if n in raw])
        fit[k] = np.polyfit(A[:, 0], A[:, 1], 1)
    for f in new:
        if f[0] in raw: MET[f[0]] = {k: round(float(fit[k][0] * raw[f[0]][k] + fit[k][1]), 3) for k in fit}
    def pct(d):
        v = sorted(d.values()); return {k: round(100 * np.searchsorted(v, x) / max(1, len(v) - 1)) for k, x in d.items()}
    apP, sqP = pct(AP), pct(SQ)
    mp = {k: {m: round(100 * np.searchsorted(sorted(x[m] for x in MET.values()), MET[k][m]) / (len(MET) - 1)) for m in ('xH', 'wid', 'dens', 'con')} for k in MET}
    names = list(vecs); V = np.stack([vecs[n] for n in names]); idx = {n: i for i, n in enumerate(names)}
    page = json.load(open(os.path.join(ROOT, 'page.json')))
    for f in new:
        n, c = f[0], f[1]
        if n not in idx: continue
        sim = V @ V[idx[n]]; order = np.argsort(-sim)
        page['sim'][n] = [names[j] for j in order[1:40] if sim[j] < .995 and names[j] != n][:6]
        p = mp.get(n, {'xH': 50, 'wid': 50, 'dens': 50, 'con': 50})
        rd = .32 * p['xH'] + .28 * apP[n] + .2 * (100 - abs(p['con'] - 35) * 1.4) + .1 * (100 - abs(p['dens'] - 45) * 1.6) + .1 * (100 - abs(p['wid'] - 50) * 1.6)
        if c in ('Рукописный', 'Акцидентный'): rd *= .55
        if MET.get(n, {}).get('xH', 0) > .9: rd *= .4
        m = []
        if c in ('Гротеск', 'Моно') and p['con'] < 60 and 20 <= p['dens'] <= 80 and sqP[n] < 85: m.append('strict')
        if p['con'] >= 75 and c in ('Антиква', 'Рукописный') and p['dens'] < 75: m.append('elegant')
        if c in ('Гротеск', 'Акцидентный', 'Рукописный') and sqP[n] <= 50 and p['xH'] >= 45 and p['con'] < 55 and 25 <= p['dens'] <= 85: m.append('friendly')
        if p['dens'] >= 85 or (p['wid'] >= 80 and p['dens'] >= 65): m.append('bold')
        if sqP[n] >= 85 or (c == 'Моно' and sqP[n] >= 60): m.append('tech')
        if c == 'Рукописный': m.append('hand')
        FEAT[n] = {'rd': int(max(0, min(100, rd))), 'ap': apP[n], 'sq': sqP[n], 'mood': m}
    a, b = js_span(s, 'MET'); s = s[:a] + json.dumps(MET, ensure_ascii=False, separators=(',', ':')) + s[b:]
    a, b = js_span(s, 'FEAT'); s = s[:a] + json.dumps(FEAT, ensure_ascii=False, separators=(',', ':')) + s[b:]
    raw_p = open(os.path.join(ROOT, 'page.json')).read()
    open(os.path.join(ROOT, 'page.json'), 'w').write(json.dumps(page, ensure_ascii=('\\u' in raw_p[:3000]), separators=(',', ':')) + ('\n' if raw_p.endswith('\n') else ''))
    v = hashlib.md5(open(os.path.join(ROOT, 'page.json'), 'rb').read()).hexdigest()[:8]
    s = re.sub(r"const PAGEV='[^']*'", "const PAGEV='" + v + "'", s)
    open(IDX, 'w', encoding='utf-8').write(s)
    print('готово:', len(new), 'шрифтов; архивы в', zdir)


if __name__ == '__main__':
    main()
