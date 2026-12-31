package app.medsis.phone

import app.medsis.rules.*

/** The Summary on paper, for a doctor. Everything typed or read from a paper is escaped. */
fun sheet(now: Now): String = english(now).let { s -> if (!Nepali.on) s else Regex("(?<=</style>).*", RegexOption.DOT_MATCHES_ALL).replace(s) { body -> Regex("(?<=>)[^<>]*[A-Za-z][^<>]*(?=<)").replace(body.value) { tr(it.value.replace("&amp;", "&")).replace("&", "&amp;") } } }
private fun english(now: Now): String {
    fun e(s: String) = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    val r = now.report
    fun part(title: String, l: List<Fact>) = if (l.isEmpty()) "" else "<h2>$title</h2><ul>${l.joinToString("") { "<li><b>${e(it.text)}</b> ${e(it.more)}${if (it.own) " <i>said by patient</i>" else ""}</li>" }}</ul>"
    val rows = now.record.series.joinToString("") { s -> val a = s.points.first(); val b = s.points.last(); val m = mark(s); "<tr><td>${e(s.label)}</td><td>${if (a === b) "" else "${shown(a)} (${human(a.date)})"}</td><td><b>${shown(b)}</b> ${e(s.unit)} (${human(b.date)})</td><td>${e(s.range)}</td><td>${if (m == null) "" else if (m.`is` == "Inside") "In range" else m.`is`}</td></tr>" }
    return """<!doctype html><meta charset="utf-8"><style>body{font:11pt sans-serif;color:#102e30}h1{margin:0;font-size:18pt}h2{font-size:12pt;margin:10pt 0 2pt;color:#195a5f}ul{margin:0;padding-left:14pt}table{border-collapse:collapse;width:100%;font-size:9.5pt}td,th{border-bottom:1px solid #ccc;text-align:left;padding:3pt}.a{background:#fbe9e9;padding:6pt}</style>
<h1>${e(now.name)}</h1><p>${e(r.about.joinToString(" · "))}<br>${human(now.today)}. Times are counted from this day.</p>
<div class="a"><b>Allergy:</b> ${if (r.allergies.isEmpty()) "None recorded. Please ask." else r.allergies.joinToString(", ") { e(it.text) }}</div>
${part("Needs attention", r.attention)}${part("Conditions", r.conditions)}${part("Takes now", r.takes + r.remedies)}${part("Stopped", r.past)}${part("The doctor said", r.said)}${part("Checks and vaccines", r.checks)}${part("What the doctor asked", r.advice.map { it.fact })}${part("Family illness", r.family)}${part("Habits", r.habits)}${part("Measured at home", r.home)}
${if (rows.isEmpty()) "" else "<h2>Numbers</h2><table><tr><th>Test</th><th>First</th><th>Latest</th><th>Laboratory's range</th><th>Now</th></tr>$rows</table>"}
${if (now.questions.all { it.done }) "" else "<h2>Questions to ask</h2><ol>${now.questions.filter { !it.done }.joinToString("") { "<li>${e(it.text)}</li>" }}</ol>"}
<p><small>${if (r.papers.isEmpty()) "" else "From ${e(r.papers)}. "}Put together by Medsis from the patient's own papers and notes. Ranges are the laboratory's, not personal targets. Please check against the originals.</small></p>"""
}
