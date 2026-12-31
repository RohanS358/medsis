import font from './fonts/RethinkSans.ttf?inline'

/** The summary as it stands on screen, on white paper: the same picture and lines, with everything unfolded. Opened charts and buttons stay behind. */
export function onePage(sheet: HTMLElement) {
  const copy = sheet.cloneNode(true) as HTMLElement
  copy.querySelectorAll('.deeper, .on-screen, .to svg, summary svg').forEach(x => x.remove())
  copy.querySelectorAll('details').forEach(x => { x.open = true })
  return `<!doctype html><meta charset="utf-8"><title>Health summary</title><style>
@font-face{font-family:'Rethink Sans';src:url(${font});font-weight:400 800}*{box-sizing:border-box;margin:0;padding:0}body{font:9.5pt/1.27 'Rethink Sans',system-ui,'Noto Sans Devanagari',sans-serif;color:#111}
button{all:unset}ul{list-style:none}ol{padding-left:14pt;columns:2;column-gap:20pt}ol li{break-inside:avoid;padding:1pt 0}b{font-weight:600}em{font-style:normal;color:#333}small,.none{color:#444;font-size:8pt}
header{display:flex;justify-content:space-between;gap:16pt;border-bottom:1.2pt solid #195a5f;padding-bottom:4pt}header h2{font-size:17pt;line-height:1.2;border:0;margin:0;color:#111}header>p{text-align:right;font-size:8.5pt}
h2,summary{font-size:10.5pt;font-weight:600;color:#195a5f;border-bottom:.5pt solid #bbb;margin:7pt 0 2pt;list-style:none}h3{font-size:8.5pt;color:#444;margin-top:3pt}
.fact{display:flex;gap:5pt;align-items:center;padding:1pt 0}.pic{display:flex;flex:none;gap:1pt;color:#195a5f}.pic svg{width:12pt;height:12pt}.takes{display:grid;flex:none;gap:1pt;min-width:54pt}.take{display:flex;align-items:center;gap:5pt;font-size:8pt;font-weight:600;color:#195a5f}.sign{position:relative;display:block;width:13pt;height:13pt}.sign>svg{width:13pt;height:13pt;display:block}.sign[class*=is-]>svg{fill:currentColor}.plate{position:absolute;right:-3pt;bottom:-2pt;width:8pt;height:8pt;border-radius:50%;background:#fff;border:.6pt solid #195a5f;display:flex;align-items:center;justify-content:center}.plate svg{width:5.5pt;height:5.5pt}.urgent,.urgent .pic{color:#a42528}
.first{display:flex;align-items:center;gap:7pt;margin-top:6pt;padding:3pt 7pt;border:1pt solid #888;border-radius:3pt}.first.is-red{border-color:#a42528;color:#a42528}.first svg{width:14pt;height:14pt}.first ul{display:flex;gap:10pt}
.body-map{display:grid;grid-template-columns:1fr 100pt 1fr;height:172pt;margin-top:6pt}.body-map ul{display:grid;grid-auto-rows:1fr;align-items:center}.left{text-align:right;justify-items:end}.spot{display:block;padding:0 5pt}.spot>*{display:block}.spot .val{font-size:12pt}.spot span{font-size:8pt;color:#444}.figure-map{width:100pt;height:172pt}
.figure-map{stroke-linecap:round;stroke-linejoin:round}.skin{fill:#e4eceb;stroke:none}.limb{fill:none;stroke:#e4eceb}.lines{fill:none;stroke:#bacdcd;stroke-width:.9}.hair{fill:#8caeb0}.is-plain{--ink:#195a5f}.is-good{--ink:#006c10}.is-out{--ink:#a42528}.edge,.edge .limb{fill:none;stroke:var(--ink)}.organ path{fill:none;stroke:var(--ink)}.organ .fill{fill:var(--ink)}.organ :is(.cut,.halo){stroke:#e4eceb}.organ .soft{stroke:color-mix(in srgb,var(--ink),#e4eceb)}.organ .area{fill:color-mix(in srgb,var(--ink),#e4eceb);stroke:none}.organ .deep{stroke:color-mix(in srgb,var(--ink),#000 35%)}.lead{fill:none;stroke:#999;stroke-width:1}
.flag{font-size:8.5pt}.flag i{font-style:normal;margin-right:2pt}.is-good.flag{color:#006c10}.is-out.flag,.is-critical.flag{color:#a42528}
.halves{display:grid;grid-template-columns:1fr 1fr;column-gap:20pt}section{break-inside:avoid}
table{width:100%;border-collapse:collapse;font-size:8.5pt}th,td{text-align:left;font-weight:400;padding:.6pt 6pt .6pt 0;border-bottom:.4pt solid #ddd;vertical-align:middle}thead th{font-size:7.5pt;color:#444}
.spark{display:block;width:46pt;height:12pt}.spark polyline{fill:none;stroke:#195a5f;stroke-width:1.6}.spark circle{fill:#195a5f}.from{margin-top:6pt;font-size:7.5pt;color:#444}</style>${copy.outerHTML}`
}
