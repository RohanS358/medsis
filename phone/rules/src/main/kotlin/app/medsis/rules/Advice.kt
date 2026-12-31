package app.medsis.rules

/** Port of readAdvice in src/main/advice.ts: what a doctor asked for, sorted by rules. The words stay the doctor's. */
private val SECTION = Regex("""^(advice|recommend|instructions?|plan\b|lifestyle|what to do)""", I)
/** Tells something, but asks for nothing: "Metformin can upset the stomach in the first weeks." */
internal val ONLY_TELLS = Regex("""^(?!(?:you|she|he|patient|please)\b)(?:[\w-]+ ){1,3}(can|may|might|often|usually|sometimes|is|are|was|should (ease|settle|improve|go|get better|clear))\b""", I)
private val ELSEWHERE = Regex("""^(next (visit|appointment|review)|follow[- ]?up|review|return in|come back|seek help|get medical help|(seen|signed|written|given|reported|discharged|prescribed) by)\b""", I)
private val JOB = Regex("""^(please )?(return .*\b(strips?|medicines?|tablets?)\b|(book|arrange|schedule|collect)\b|(get|have|ask .* about) .*\b(screening|check|test|scan|x-?ray|vaccine|appointment)\b)""", I)
private val REPORT = Regex("""^(?:report|tell (?:the clinic|your doctor|us) about|tell (?:the clinic|your doctor|us) if you have) (?:any )?(.+?)(?: that .*| which .*)?\.?$""", I)
class HabitKind(val id: String, val icon: String, re: String, val ask: String) { val re = Regex(re, I) }
val HABITS = listOf(
    HabitKind("walk", "feet", """\bwalk(?!.*barefoot)|\bexercis""", "Did you walk a little today?"),
    HabitKind("sugar", "leaf", """\bsugar|\bsweet""", "Did you go easy on sugar today?"),
    HabitKind("salt", "meal2", """\bsalt""", "Did you go easy on salt today?"),
    HabitKind("feet", "see", """\b(check|look at|inspect)\b.*\bfeet\b""", "Did you look at your feet today?"),
    HabitKind("greens", "meal1", """\bvegetables?\b""", "Did you eat vegetables today?"),
    HabitKind("smoke", "wind", """\bsmok|tobacco""", "Was today without smoking?"),
    HabitKind("drink", "water", """\balcohol""", "Was today without alcohol?"),
)
private val SMALL = "please book arrange schedule collect get have ask return the a an your any all and or of for to about once when fully recovered clinic yearly annual next in at with repeat".split(' ').toSet()
private fun words(t: String) = t.lowercase().split(Regex("[^a-z]+")).filter { it.isNotEmpty() && it !in SMALL }
/** Only the half of the sentence that is about this. */
private fun part(t: String, about: Regex) = t.removeSuffix(".").split(Regex(" and (?=now |walks |takes |has )")).filter { about.containsMatchIn(it) }.singleOrNull() ?: t

fun readAdvice(r: Record, docs: List<Doc>, today: String, answers: Map<String, Answer>): List<Advice> {
    val mine = docs.filter { it.personal }.sortedBy { it.date }
    fun of(d: Doc) = d.sections.flatMap { it.passages }
    fun String.has(re: String) = Regex(re, I).containsMatchIn(this)
    val changed = r.medicines.flatMap { m -> m.events.filter { it.action in listOf("started", "changed", "stopped") }.map { it.date } }.maxOrNull() ?: ""
    val out = mutableListOf<Advice>()
    // The newest paper on the same matter counts.
    fun put(a: Advice, same: (Advice) -> Boolean) { val i = out.indexOfFirst { it.kind == a.kind && same(it) }; if (i >= 0) out.removeAt(i); out += a }
    for (d in mine) {
        val later = mine.filter { it.date > d.date }
        val illness = d.sections.find { it.title == "Diagnosis" }?.passages?.firstOrNull()?.text?.removeSuffix(".")?.lowercase()
        val recovered = !illness.isNullOrEmpty() && later.any { x -> of(x).any { it.text.has("recovered from") && illness in it.text.lowercase() } }
        for (s in d.sections.filter { SECTION.containsMatchIn(it.title) }) for ((i, p) in s.passages.withIndex()) {
            val t = p.text
            val base = Advice("${d.id}-${p.lines[0]}-$i", "other", t.replaceFirst(Regex("^please ", I), ""), d.author.ifEmpty { d.org }, d.date, "doctor", "", listOf(ref(p)))
            if (t.has("; [^;:]+: ") || ELSEWHERE.containsMatchIn(t) || ONLY_TELLS.containsMatchIn(t) || t.has("""\d\s*(mg|mcg|ml)\b""")) continue
            if (JOB.containsMatchIn(t)) {
                val need = words(t.replaceFirst(Regex("""\bonce fully recovered\b""", I), ""))
                fun hasAll(x: String) = need.all { x.has("""\b$it""") }
                val strips = t.has("^(please )?return")
                // Finished when a later paper shows it: a report with that name, or a line that says it was given. "Recommended" is not "done".
                val proof = if (strips) null else later.firstNotNullOfOrNull { x ->
                    if (hasAll(x.title)) x.sections.find { it.title.has("^result") }?.passages?.firstOrNull() ?: of(x).firstOrNull()
                    else of(x).find { hasAll(it.text) && it.text.has("""\b(given|done|completed)\b""") && !it.text.has("""\bnot\b|recommend""") }
                }
                val ticked = answers["q:job:${base.id}"]
                val byHer = ticked?.answer == "done"
                val more = if (proof != null) "Done. Paper of ${human(mine.first { it.id == proof.docId }.date)}" else if (byHer) "Done, ${human(ticked.at.take(10), false)}" else "Not done yet"
                put(base.copy(kind = "job", icon = if (strips) "pill" else if (t.has("eye")) "see" else if (t.has("vaccin")) "needle" else "calendar", strips = strips, done = proof != null || byHer, more = more, own = byHer && proof == null, refs = if (proof != null) base.refs + ref(proof) else base.refs)) { words(it.text) == need }
                continue
            }
            if (recovered) continue // advice for an illness that is over
            val what = REPORT.find(t)?.groupValues?.get(1)
            if (what != null) {
                val said = answers.filter { (k, a) -> k.startsWith("q:report:${what.lowercase()}:") && a.answer in listOf("no", "yes") && a.at.take(10) >= d.date }.values.maxByOrNull { it.at }
                put(base.copy(kind = "report", icon = "talk", what = what, more = if (said != null) "${if (said.answer == "no") "None" else "Yes"}, on ${human(said.at.take(10), false)}" else "", own = said != null)) { it.what.equals(what, true) }
                continue
            }
            if (t.has("""^(contact|see|call|phone) the clinic\b""")) {
                // "Contact the clinic if it does not" is about the sentence before it, and over once a later paper says that is gone.
                val before = if (t.has("""\bif it (does not|lasts)""")) s.passages.getOrNull(i - 1) else null
                val about = if (before != null) words(before.text).filter { it.length > 4 } else emptyList()
                if (before != null && later.any { x -> of(x).any { q -> q.text.has("""^no\b""") && about.any { it in q.text.lowercase() } } }) continue
                put(base.copy(text = if (before != null) "${before.text} $t" else t, icon = "phone", refs = if (before != null) listOf(base.refs[0].copy(lines = before.lines + p.lines, quote = "${before.text} $t")) else base.refs)) { it.text == t }
                continue
            }
            if (t.has("""^bring\b""")) { put(base.copy(kind = "visit", icon = "pill")) { t.has("medicine|strip|tablet") }; continue }
            if (t.has("""^(keep|continue|go on)\b.*\b(medicines?|tablets?)\b""") && d.date < changed) continue // the tablets have changed since
            if (t.has("""\b(at first|first (few )?(days|weeks)|for (a few|the next few) (days|weeks))\b""") && d.date.isNotEmpty() && daysBetween(d.date, today) > 60) continue
            val named = r.medicines.filter { t.contains(it.name, true) }
            if (named.isNotEmpty() && named.none { it.status == "current" }) continue
            val habit = HABITS.find { it.re.containsMatchIn(t) }
            if (habit != null) {
                val now = later.asReversed().firstNotNullOfOrNull { x -> x.sections.filter { it.title.has("^(social )?history$") }.flatMap { it.passages }.find { habit.re.containsMatchIn(it.text) && it.text.has("""\b(walks?|takes?|cut|stopped|now|no longer|drinks?|eats?)\b""") }?.let { it to x } }
                val kept = now?.let { (y, x) -> "${human(x.date.take(7))}: \"${part(y.text, habit.re)}\"" }
                val told = said(habit.id, answers, today)
                put(base.copy(kind = "habit", habit = habit.id, kept = kept, icon = habit.icon, more = told.ifEmpty { kept ?: "" }, own = told.isNotEmpty(), refs = if (now != null) base.refs + ref(now.first) else base.refs)) { it.habit == habit.id }
            } else put(base) { it.text == t }
        }
    }
    fun order(a: Advice) = if (a.done == true) 9 else listOf("job", "report", "visit", "other", "habit").indexOf(a.kind)
    return out.sortedWith(compareBy<Advice> { order(it) }.thenByDescending { it.date })
}
/** What was answered lately, for the doctor. Counted, never judged, and only once there is enough to say something. */
private fun said(habit: String, answers: Map<String, Answer>, today: String): String {
    val lately = answers.filter { (k, a) -> k.startsWith("habit:$habit:") && a.answer in listOf("yes", "no") && daysBetween(a.at.take(10), today) < 30 }.values
    return if (lately.size < 3) "" else "Yes on ${lately.count { it.answer == "yes" }} of the ${lately.size} days asked"
}
