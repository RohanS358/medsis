"""Builds docs/audit/report.html from findings.json and the screenshots. Run: python3 docs/audit/report.py"""
import base64, html, io, json, pathlib
from PIL import Image
D = pathlib.Path(__file__).parent; d = json.loads((D/'findings.json').read_text()); F, fixed = d['findings'], set(d['fixed'])
e = lambda s: html.escape(str(s))
def img(name, alt):
    p = D/'shots'/(name + '.png')
    if not p.exists(): return ''
    im = Image.open(p).convert('RGB'); im.thumbnail((1100, 1100)); b = io.BytesIO(); im.save(b, 'JPEG', quality=80)
    return f'<img alt="{e(alt)}" src="data:image/jpeg;base64,{base64.b64encode(b.getvalue()).decode()}">'
first = {k: m - sum(f['pts'] for f in F if f['area'] == k) for k, m in d['max'].items()}
now = {k: m - sum(h['pts'] for h in d.get('held', []) if h['area'] == k) - sum(f['pts'] for f in F if f['area'] == k and f['id'] not in fixed) for k, m in d['max'].items()}
names = {'Technical': 'Technical ability', 'Creativity': 'Creativity', 'Effort': 'Effort and depth', 'Care': 'Care for the patient'}
bars = ''.join(f'<div class="bar"><b>{names[k]}</b><i><u style="width:{now[k]/m*100}%"></u></i><strong>{now[k]} / {m}</strong></div>' for k, m in d['max'].items())
def card(f):
    ok = f['id'] in fixed; s = f['shot']
    before = s[1:] if s.startswith('@') else 'before-' + s; after = 'after-' + s.lstrip('@')
    pics = ''
    if s:
        a, b = img(before, 'Before: ' + f['title']), img(after, 'After the fix') if ok else ''
        pics = f'<div class="pics{" two" if b else ""}"><figure>{a}<figcaption>{"Before" if b else "In the app"}</figcaption></figure>{"<figure>"+b+"<figcaption>After</figcaption></figure>" if b else ""}</div>'
    return f'''<article id="{f['id']}"><header><span class="sev {f['sev'].lower()}">{f['sev']}</span><h3>{e(f['title'])}</h3><span class="state">{"Fixed" if ok else "Open"}, {f['pts']} {"point" if f['pts']==1 else "points"} in {names[f['area']]}</span></header>
<p>{e(f['what'])}</p><p><b>Fix.</b> {e(f['fix'])}</p>{"<p><b>Checked again.</b> "+e(f["proof"])+"</p>" if ok and f.get("proof") else ""}<p class="where">{" ".join(f"<code>{e(w)}</code>" for w in f['where'])}</p>{pics}</article>'''
body = (D/'body.html').read_text()
for k, v in {'ROUND': d['round'], 'DATE': d['date'], 'TOTAL': sum(now.values()), 'FIRST': sum(first.values()), 'BARS': bars, 'OPEN': len(F)-len(fixed), 'COUNT': len(F), 'CARDS': ''.join(map(card, F)), 'VERDICT': e(d.get('verdict','')), 'HELD': ''.join(f"<li><b>{h['pts']} in {names[h['area']]}.</b> {e(h['why'])}</li>" for h in d.get('held', [])), 'ONE': '<div class="pics two">' + ''.join(f'<figure>{img(n, t)}<figcaption>{t}</figcaption></figure>' for n, t in (('one-welcome', 'One way in'), ('one-family', 'One family list'), ('one-summary', 'A relative, as a summary'))) + '</div>'}.items(): body = body.replace('{{'+k+'}}', str(v))
(D/'report.html').write_text(body); print('score', sum(now.values()), 'of 100;', len(F)-len(fixed), 'open;', round(len(body)/1e6, 1), 'MB')
