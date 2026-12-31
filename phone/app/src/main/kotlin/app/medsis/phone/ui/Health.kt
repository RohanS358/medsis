package app.medsis.phone.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import app.medsis.rules.*

/** `start`: a tab, or a part of "About me" to open at once. */
@Composable fun Health(start: String) {
    var tab by rememberSaveable(start) { mutableStateOf(when (start) { "numbers", "papers", "me" -> start; "adding" -> "numbers"; else -> "me" }) }
    Tabs(listOf("me" to "About me", "numbers" to "Numbers", "papers" to "Papers"), tab, { tab = it }) { when (it) { "numbers" -> Numbers(start == "adding"); "papers" -> Papers(); else -> AboutMe(start) } }
}

// ---------- About me ----------
/** Who this is, what the papers say and what was told, in one place. A picture for each part; a tap opens it; a line opens the paper it came from. */
@Composable private fun AboutMe(start: String) {
    val sh = LocalShell.current
    val now = sh.now
    val r = now.report
    var open by rememberSaveable(start) { mutableStateOf(if (start == "me") "" else start) }
    var edit by rememberSaveable { mutableStateOf("") } // "allergy" to add, "allergy:5" to change
    Big("Download report", Modifier.fillMaxWidth(), Icons.download, onClick = sh.print)
    Panel { Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) { Avatar(now.name, 56.dp); Column(Modifier.weight(1f)) { Head(now.name); if (r.about.isNotEmpty()) Small(r.about.take(2).joinToString(", ")) } } }
    Panel(back = if (r.allergies.isEmpty()) colours.raised else colours.redWash) { if (r.allergies.isEmpty()) RowLine("No allergy recorded", icon = Icons.alert); for (a in r.allergies) RowLine("Allergy: ${a.text}", icon = Icons.alert, tint = colours.red, back = colours.redWash, said = a.own) { sh.source(a.refs) } }
    val urgent = now.alerts.filter { it.level != "note" }
    if (urgent.isNotEmpty()) Panel(back = if (urgent[0].level == "urgent") colours.redWash else colours.amberWash) { Head("Things to check"); for (a in urgent) Fold(a.title) { Small(a.body); Quiet("Where this comes from") { sh.source(a.refs) } } }
    val troubles = forDoctor(now.episodes, now.today)
    /** `write`: what can be added here. Its own lines are shown apart, so that they can be changed. */
    class Part(val id: String, val title: String, val facts: List<Fact>, val icon: ImageVector, val write: String? = null, val count: Int = facts.size)
    fun papers(l: List<Fact>) = l.filter { !it.own }
    val parts = listOf(Part("attention", "Attention", r.attention, Icons.alert), Part("takes", "Medicines", r.takes + papers(r.remedies), Icons.pill, "medicine"), Part("illness", "Illnesses", papers(r.conditions), Icons.unwell, "illness"),
        Part("said", "Doctor said", r.said.map { it.copy(text = "“${it.text}”") }, Icons.doctor), Part("asked", "To do", emptyList(), Icons.check, count = r.advice.count { !it.done }), Part("ask", "To ask", emptyList(), Icons.person, count = now.questions.count { !it.done }),
        Part("checks", "Checks", r.checks, Icons.needle), Part("allergy", "Allergies", papers(r.allergies), Icons.leaf, "allergy"), Part("felt", "How I feel", emptyList(), Icons.bad, "symptom", troubles.size),
        Part("home", "At home", emptyList(), Icons.chart, "reading"), Part("family", "Family", papers(r.family), Icons.people, "family"), Part("habits", "Habits", papers(r.habits), Icons.walk, "habit")).filter { it.count > 0 || it.write != null || it.id == "ask" }
    fun mine(c: String?) = now.entries.filter { it.category == c }
    for (row in parts.chunked(3)) {
        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { for (p in row) { val red = p.id == "attention"; Picture(p.title, Modifier.weight(1f), open == p.id, count = p.count + mine(p.write).size, go = { edit = ""; open = if (open == p.id) "" else p.id }) { Pic(p.icon, if (red) colours.red else colours.main, if (red) colours.redWash else colours.wash, 44.dp) } }; repeat(3 - row.size) { Spacer(Modifier.weight(1f)) } }
        Shown(row.find { it.id == open }, { it.id }) { p -> when (p.id) {
            "asked" -> Panel { for (a in r.advice) RowLine(a.fact.text, a.fact.more, if (a.done) Icons.check else Icons.doctor, if (a.done) colours.cared else colours.main, end = { if (a.job != null) Round(if (a.done) Icons.cross else Icons.check, if (a.done) "Not done" else "Done", !a.done, 44.dp) { sh.m.job(a.job!!, !a.done) } }) { sh.source(a.fact.refs) } }
            "ask" -> Questions()
            else -> Panel {
                if (p.id == "felt") for (g in troubles) Fold("${g.what}: ${g.often.lowercase()}") { for (e in g.episodes) RowLine("${human(e.at.take(10), false)}, ${clock12(e.at.drop(11))}", story(e), end = { Press(Icons.bin, "Remove ${g.what}") { sh.m.mistake(e.id) } }) }
                for (f in p.facts) RowLine(f.text, f.more, if (f.urgent) Icons.alert else null, colours.red, colours.redWash, f.own) { sh.source(f.refs) }
                if (p.id == "said") Small(r.saidBy)
                p.write?.let { c ->
                    for (e in mine(c)) key(e.id) { Swap(edit == "$c:${e.id}", gap = 0.dp) { now -> if (now) EntryForm(c, e) { edit = "" } else RowLine(line(e.category, e.data), said = true, end = { Row { Press(Icons.pencil, "Change") { edit = "$c:${e.id}" }; Press(Icons.bin, "Remove") { sh.m.deleteEntry(e.id) } } }) } }
                    Swap(edit == c, gap = 0.dp) { now -> if (now) EntryForm(c, null) { edit = "" } else Big("Add", Modifier.fillMaxWidth(), Icons.plus, main = false) { edit = c } }
                }
                if (p.id == "takes" && r.past.isNotEmpty()) Fold("Not any more: ${r.past.size}") { for (f in r.past) RowLine(f.text, f.more) { sh.source(f.refs) } }
            }
        } }
    }
    Small("Please check against the original papers.", colours.ink3)
}
@Composable fun Questions() {
    val sh = LocalShell.current
    var text by rememberSaveable { mutableStateOf("") }
    var all by rememberSaveable { mutableStateOf(false) }
    var open by rememberSaveable { mutableStateOf("") }
    Panel {
        for (q in if (all) sh.now.questions else sh.now.questions.take(3)) {
            Tick(q.text, q.answer.ifEmpty { q.why }, q.done, Icons.doctor) { sh.m.question(q.copy(done = it)); if (it) open = q.id }
            Swap(open == q.id, gap = 10.dp) { now ->
                if (now) { var a by rememberSaveable(q.id) { mutableStateOf(q.answer) }; Field("What did the doctor say?", a) { a = it }; Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Big("Save", Modifier.weight(1f)) { sh.m.question(q.copy(answer = a)); open = "" }; Big("Remove", Modifier.weight(1f), main = false) { sh.m.question(q, true); open = "" } } }
                else Quiet(if (q.answer.isEmpty()) "Write down the answer" else "Change") { open = q.id }
            }
        }
        if (sh.now.questions.size > 3) Quiet(if (all) "Show fewer" else "Show all ${sh.now.questions.size}") { all = !all }
        Field("Write a question", text) { text = it }
        if (text.isNotBlank()) Big("Add", Modifier.fillMaxWidth(), Icons.plus) { sh.m.ask(text); text = "" }
    }
}

// ---------- Numbers ----------
@Composable fun Flag(m: Mark?) { if (m != null) { val odd = m.`is` != "Inside"; Text(if (!odd) "✓ In range" else (if (m.`is` == "Higher") "↑" else "↓").repeat(if (m.critical) 2 else 1) + " " + cap((if (m.critical) "Critical, " else "") + if (m.`is` == "Higher") "above range" else "below range"), style = Type.smallStrong, color = if (odd) colours.red else colours.cared) } }
@Composable private fun Numbers(add: Boolean = false) {
    val sh = LocalShell.current
    var adding by rememberSaveable(add) { mutableStateOf(add) }
    Swap(adding, gap = 0.dp) { now -> if (now) Panel { EntryForm("reading", null) { adding = false } } else Big("Add my own number", Modifier.fillMaxWidth(), Icons.plus) { adding = true } }
    DaysPanel()
    val (main, other) = sh.now.record.series.partition { it.key in listOf("hba1c", "bp", "ldl", "weight") }
    if (sh.now.record.series.isEmpty()) Panel { Head("No results yet"); Small("Add a laboratory report, and I read the numbers from it.") }
    for (s in main) Panel {
        val a = s.points.first()
        val b = s.points.last()
        Small(s.label); Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(6.dp)) { Text(shown(b), style = Type.big, color = colours.ink); Small(s.unit); Flag(mark(s)) }
        if (a !== b) Small("${cap(moved(a, b))} ${shown(a)}, ${ago(a.date, sh.now.today)}")
        val home = sh.now.entries.filter { it.category == "reading" && it.data["kind"] == (if (s.key == "bp") "Blood pressure" else if (s.key == "weight") "Weight" else "-") }.mapNotNull { e -> (e.data["value"] ?: "").split('/').mapNotNull { it.toDoubleOrNull() }.takeIf { it.isNotEmpty() }?.let { v -> Point(e.data["when"] ?: e.createdAt.take(10), v[0], v.getOrNull(1), "", Ref("you", "", entryId = e.id)) } }
        Plot(s, home, sh.now.today)
        if (home.isNotEmpty()) Small("Filled: from your papers. Rings: measured by you.")
        s.doctorSays?.let { RowLine("“${it.text}”", "The doctor, ${human(it.date)}", Icons.doctor) { sh.source(listOf(it.ref)) } }
        Quiet("Show the paper") { sh.source(listOf(b.ref)) }
    }
    if (other.isNotEmpty()) Panel { Fold("Other tests: ${other.size}") { for (s in other) { val b = s.points.last(); RowLine("${s.label}: ${shown(b)} ${s.unit}", "${ago(b.date, sh.now.today)}${if (s.range.isEmpty()) "" else ". Laboratory's range: ${s.range}"}", end = { Flag(mark(s)) }) { sh.source(listOf(b.ref)) } }; Small("Two arrows: past a general alert limit used by laboratories, not from your papers.") } }
}
@Composable internal fun Plot(s: Series, home: List<Point>, today: String) {
    val c = colours
    val text = rememberTextMeasurer()
    val all = s.points + home
    val start = all.minOf { it.date }
    val span = daysBetween(start, maxOf(today, all.maxOf { it.date })).coerceAtLeast(1)
    val values = all.flatMap { listOfNotNull(it.value, it.value2) }
    val low = values.min()
    val high = values.max().let { if (it == low) it + 1 else it }
    Canvas(Modifier.fillMaxWidth().height(130.dp).clearAndSetSemantics { contentDescription = tr(s.points.joinToString { "${shown(it)} on ${human(it.date)}" }) }) {
        val pad = 22.dp.toPx()
        fun at(p: Point, v: Double) = Offset(pad + (daysBetween(start, p.date).toFloat() / span) * (size.width - 2 * pad), pad + ((high - v) / (high - low)).toFloat() * (size.height - 2 * pad))
        drawLine(c.line, Offset(0f, size.height - 2), Offset(size.width, size.height - 2), 2f)
        for (pick in listOf<(Point) -> Double?>({ it.value }, { it.value2 })) {
            s.points.zipWithNext { a, b -> val x = pick(a); val y = pick(b); if (x != null && y != null) drawLine(c.main, at(a, x), at(b, y), 2.5.dp.toPx(), StrokeCap.Round) }
            for (p in s.points) pick(p)?.let { drawCircle(c.main, 4.5.dp.toPx(), at(p, it)) }
            for (p in home) pick(p)?.let { drawCircle(c.coral, 5.dp.toPx(), at(p, it), style = androidx.compose.ui.graphics.drawscope.Stroke(2.dp.toPx())) }
            for (p in listOf(s.points.first(), s.points.last()).distinct()) pick(p)?.let { v -> val t = text.measure(num(v), Type.small.copy(color = c.ink2)); val o = at(p, v); drawText(t, topLeft = Offset((o.x - t.size.width / 2).coerceIn(0f, size.width - t.size.width), o.y - t.size.height - 5.dp.toPx())) }
        }
    }
}

// ---------- Papers ----------
private val KIND = listOf(Regex("visit note", I_) to "Doctor visit", Regex("laboratory", I_) to "Blood test", Regex("prescription", I_) to "Prescription", Regex("leaflet", I_) to "Leaflet", Regex("discharge", I_) to "Hospital stay", Regex("eye", I_) to "Eye check", Regex("vaccination", I_) to "Vaccine")
private val I_ get() = RegexOption.IGNORE_CASE
private fun kind(d: Doc) = KIND.find { it.first.containsMatchIn(d.title) }?.second ?: d.title
@Composable private fun Papers() {
    val sh = LocalShell.current
    var open by rememberSaveable { mutableStateOf("") }
    val scroll = LocalScroll.current
    LaunchedEffect(open) { if (open.isNotEmpty()) scroll?.animateScrollTo(0) }
    Pages(sh.now.docs.find { it.id == open }?.id ?: "", { it.isNotEmpty() }) { id ->
    val d = sh.now.docs.find { it.id == id }
    if (d != null) {
        Quiet("‹ All papers") { open = "" }
        Panel {
            Head(kind(d)); Small(listOf(if (d.date.isEmpty()) "No date I am sure of" else human(d.date), d.author.ifEmpty { d.org }).filter { it.isNotEmpty() }.joinToString(", "))
            Big("See the paper", Modifier.fillMaxWidth(), Icons.file) { sh.source(listOf(Ref("paper", "", d.id))) }
        }
        val advice = Regex("advice|plan|recommend|^rx$|medication|follow|next|medicine|continue|come back|food|activity|foot", I_)
        for ((title, list) in listOf((if (d.personal) "What to do" else "Tips") to d.sections.filter { advice.containsMatchIn(it.title) && !it.title.contains("as told by", true) }, (if (d.personal) "What it found" else "What it explains") to d.sections.filter { !advice.containsMatchIn(it.title) || it.title.contains("as told by", true) })) {
            if (list.any { it.passages.isNotEmpty() }) Panel { Head(title); for (s in list) if (s.passages.isNotEmpty()) Fold(s.title) { for (p in s.passages) RowLine(humanise(p.text).replace("; ", ", ")) { sh.source(listOf(ref(p))) } } }
        }
        Sure("Remove this paper", "Remove it? What came only from this paper goes with it.", "Remove") { sh.m.removePaper(d.id); open = "" }
    } else if (id.isEmpty()) {
    Big("Upload a document", Modifier.fillMaxWidth(), Icons.paper, onClick = sh.upload)
    if (sh.now.docs.isNotEmpty()) Panel { for (x in sh.now.docs.asReversed()) RowLine(kind(x), if (x.date.isEmpty()) "No date" else human(x.date), when (kind(x)) { "Doctor visit" -> Icons.doctor; "Blood test" -> Icons.chart; "Prescription" -> Icons.pill; "Eye check" -> Icons.eye; "Vaccine" -> Icons.needle; "Hospital stay" -> Icons.unwell; else -> Icons.file }) { open = x.id } }
    } }
}

// ---------- what can be written down ----------
class What(val id: String, val title: String, val icon: ImageVector, val fields: List<Triple<String, String, List<String>>>)
val WHATS = listOf(
    What("medicine", "Other remedies", Icons.leaf, listOf(Triple("what", "Name, also herbs and teas", emptyList()), Triple("dose", "Strength", emptyList()), Triple("often", "How often", emptyList()), Triple("taking", "Do you take it now?", listOf("Yes", "No")))),
    What("allergy", "Allergies", Icons.alert, listOf(Triple("what", "Allergic to", emptyList()), Triple("reaction", "What happens", emptyList()))),
    What("symptom", "How I feel", Icons.unwell, listOf(Triple("what", "What do you feel?", emptyList()), Triple("when", "Since when", emptyList()), Triple("strength", "How bad", listOf("Mild", "Medium", "Bad")), Triple("ongoing", "Still there?", listOf("Yes", "No")), Triple("note", "Anything else", emptyList()))),
    What("reading", "Home numbers", Icons.chart, listOf(Triple("kind", "What", listOf("Blood pressure", "Blood sugar", "Weight")), Triple("value", "Number", emptyList()), Triple("when", "Date", emptyList()), Triple("note", "Note", emptyList()))),
    What("illness", "Past illness", Icons.bad, listOf(Triple("what", "What was it?", emptyList()), Triple("when", "When", emptyList()), Triple("note", "Anything else", emptyList()))),
    What("family", "Family illness", Icons.people, listOf(Triple("who", "Who", emptyList()), Triple("what", "What did they have?", emptyList()), Triple("note", "Anything else", emptyList()))),
    What("habit", "Habits", Icons.walk, listOf(Triple("what", "Habit", emptyList()), Triple("note", "Anything else", emptyList()))),
)
@Composable fun EntryForm(category: String, e: Entry?, close: () -> Unit) {
    val sh = LocalShell.current
    val w = WHATS.first { it.id == category }
    val d = remember(category, e?.id) { mutableStateMapOf<String, String>().apply { for ((k, _, o) in w.fields) put(k, e?.data?.get(k) ?: if (k == "strength") "" else if (o.isNotEmpty()) o[0] else if (k == "when" && category == "reading") sh.now.today else "") } }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        for ((k, label, options) in w.fields) {
            val v = d[k] ?: ""
            if (options.isNotEmpty()) { Small(label); Choice(options.map { it to it }, v) { d[k] = it } }
            else if (category == "reading" && k == "when") DayPick(v, sh.now.today, true) { d[k] = it }
            else Field(label, v, hint = if (k == "value") when (d["kind"]) { "Blood pressure" -> "126/78"; "Weight" -> "67 (kg)"; else -> "131 (mg/dL)" } else "", number = k == "value" && d["kind"] != "Blood pressure") { d[k] = it }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Big("Save", Modifier.weight(1f)) { val x = sh.m.entry(e?.id, category, d.toMap()); if (x.isEmpty()) { sh.say("Saved"); close() } else if (x == DARK_WORDS) sh.sheet("talk") else sh.say(x) }; Big("Cancel", Modifier.weight(1f), main = false, onClick = close) }
    }
}
