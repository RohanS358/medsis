package app.medsis.rules

/** Port of summary in src/shared/summary.ts: everything a doctor asks about, on one page. Every line says where it came from. */
data class Fact(val text: String, val more: String = "", val refs: List<Ref> = emptyList(), /** Only said, in no paper. */ val own: Boolean = false, val urgent: Boolean = false)
data class Asked(val fact: Fact, /** Set when it can be ticked. */ val job: String?, val done: Boolean)
data class Question(val id: String, val text: String, val why: String, val ref: Ref?, val answer: String, val done: Boolean)
data class Contact(val id: Long, val name: String, val relation: String, val phone: String, val shares: Shares, val code: String, val seenAt: String?)
@kotlinx.serialization.Serializable data class Shares(val warnings: Boolean = true, val medicines: Boolean = true, val reminders: Boolean = true, val results: Boolean = true, val visits: Boolean = true, val history: Boolean = true)
class Report(
    val about: List<String>, val papers: String, val allergies: List<Fact>, val attention: List<Fact>, val conditions: List<Fact>, val takes: List<Fact>, val past: List<Fact>, val remedies: List<Fact>,
    val said: List<Fact>, val saidBy: String, val checks: List<Fact>, val family: List<Fact>, val habits: List<Fact>, val advice: List<Asked>, val home: List<Fact>,
)

fun report(r: Record, docs: List<Doc>, entries: List<Entry>, alerts: List<Alert>, episodes: List<Episode>, advice: List<Advice>, closed: Set<String>, today: String): Report {
    val papers = docs.filter { it.personal }.sortedBy { it.date }
    fun String.has(re: String) = Regex(re, I).containsMatchIn(this)
    fun since(t: String) = fromToday(t, today)
    fun ago(d: String) = ago(d, today)
    fun join(vararg x: String?) = x.filter { !it.isNullOrEmpty() }.joinToString(", ")
    class Known(val data: Map<String, String>, val ref: Ref?, val id: Long) { operator fun get(k: String) = data[k] ?: "" }
    val offers = suggest(entries, r, docs)
    fun of(c: String) = offers.filter { it.category == c }.map { Known(it.data, it.ref, 0) } + entries.filter { it.category == c }.map { Known(it.data, it.fromPaper, it.id) }
    fun from(k: Known, text: String, more: String = "") = Fact(text, more, listOf(k.ref ?: Ref("you", text, entryId = k.id)), k.ref == null)
    val passages = papers.asReversed().flatMap { d -> d.sections.flatMap { s -> s.passages.map { Triple(d, s.title, it) } } }
    val who = aboutPatient(docs)
    fun about(title: String, what: String) = title.contains(what, true)
    fun quoted(what: String) = alerts.filter { about(it.title, what) }.flatMap { it.refs }.filter { it.kind == "paper" }

    val troubles = forDoctor(episodes, today).map { g -> val e = g.episodes[0]; Fact(g.what, "${ago(e.at.take(10))}${if (g.episodes.size > 1) ", ${g.episodes.size} times" else ""}. ${story(e)}", quoted(g.what), true, g.urgent) }
    val felt = of("symptom").filter { e -> e["ongoing"] != "No" && troubles.none { about(e["what"], it.text) } }.map { e -> from(e, e["what"], since(join(e["when"], e["strength"].lowercase(), e["note"]))).let { f -> f.copy(refs = f.refs + quoted(f.text), urgent = alerts.any { about(it.title, f.text) && it.level == "urgent" }) } }
    val attention = troubles + felt + alerts.filter { a -> a.level != "note" && (troubles + felt).none { about(a.title, it.text) } }.map { Fact(it.title.replace(Regex("""\byour\b"""), "the"), refs = it.refs, urgent = it.level == "urgent") } +
        r.disagreements.filter { it.id !in closed }.map { Fact(it.title, "${it.a.text} or ${it.b.text}?", listOf(it.a.ref, it.b.ref)) }
    val takes = mutableListOf<Fact>()
    val past = mutableListOf<Fact>()
    for (m in r.medicines) {
        val last = m.events.lastOrNull { it.action != "reported" && it.action != "confirmed" } ?: m.events.last()
        val mg = m.mg?.let { "${num(it)} mg" } ?: ""
        val was = m.oldDoses.lastOrNull()
        if (m.status == "current") takes += Fact("${m.name} ${join(mg, m.how)}", if (was != null) "${if ((m.mg ?: 0.0) > was.mg) "raised" else "lowered"} from ${num(was.mg)} mg ${ago(m.since)}" else "started ${ago(m.since)}", listOf(last.ref))
        else { val why = if (m.status == "stopped") passages.find { it.third.text.contains(m.name, true) && it.third.text.has("side effect") }?.third else null; past += Fact("${m.name}${if (mg.isEmpty()) "" else " $mg"}", "${m.status} ${ago(m.since)}${why?.let { ". \"${it.text}\"" } ?: ""}", listOfNotNull(last.ref, why?.let(::ref))) }
    }
    val judged = papers.lastOrNull { d -> d.sections.any { it.title.has("^(assessment|diagnosis|impression)") } }
    val smoking = passages.find { it.third.text.has("""\b(smok|tobacco)""") }?.third
    val home = listOf("Blood pressure", "Blood sugar", "Weight").mapNotNull { kind -> entries.filter { it.category == "reading" && it.data["kind"] == kind }.sortedBy { it.data["when"] ?: it.createdAt }.lastOrNull()?.let { e -> Fact("$kind ${e.data["value"]}", join(ago((e.data["when"] ?: e.createdAt).take(10)), e.data["note"]), listOf(Ref("you", "$kind ${e.data["value"]}", entryId = e.id)), true) } }
    return Report(
        about = listOf(if (who.age.isEmpty()) "" else "${who.age} years", who.sex, if (who.number.isEmpty()) "" else "Patient no. ${who.number}").filter { it.isNotEmpty() },
        papers = if (papers.isEmpty()) "" else "${papers.size} ${if (papers.size == 1) "paper" else "papers"}, ${human(papers[0].date)}${if (papers.size > 1) " to ${human(papers.last().date)}" else ""}",
        allergies = of("allergy").map { from(it, it["what"] + if (it["reaction"].isEmpty()) "" else " (${it["reaction"].lowercase()})") },
        attention = attention.sortedByDescending { it.urgent }, conditions = of("illness").map { from(it, it["what"], since(join(it["when"], it["note"]))) }, takes = takes, past = past,
        remedies = of("medicine").map { from(it, listOf(it["what"], it["dose"]).filter { x -> x.isNotEmpty() }.joinToString(" "), join(it["often"], if (it["taking"] == "No") "not taking it now" else "")) },
        said = judged?.sections?.filter { it.title.has("^(assessment|diagnosis|impression)") }?.flatMap { it.passages }?.map { Fact(humanise(it.text), refs = listOf(ref(it))) } ?: emptyList(), saidBy = judged?.let { join(it.author.ifEmpty { it.org }, ago(it.date)) } ?: "",
        checks = r.upcoming.filter { it.id != "visit" }.map { u -> val last = Regex("""\blast\b[^.]*?(\d{1,2} [A-Z][a-z]+ \d{4})""", I).find(u.note)?.groupValues?.get(1); Fact(u.title, "${if (last != null) "${since(last)}, next " else if (u.note.has("not been given")) "not given yet, ask " else ""}${if (u.date.length == 10) ago(u.date) else ""}", listOf(u.ref)) },
        family = of("family").map { from(it, "${it["who"].ifEmpty { "Family" }}: ${it["what"]}", it["note"]) },
        habits = listOfNotNull(smoking?.let { Fact(it.text, refs = listOf(ref(it))) }) + of("habit").filter { it.ref == null || it.id > 0 }.map { from(it, it["what"], it["note"]) },
        advice = advice.map { a -> Asked(Fact(a.text.removeSuffix("."), a.more, a.refs, a.own == true), if (a.kind == "job" && (a.done != true || a.own == true)) a.id else null, a.done == true) }, home = home,
    )
}

/** What is known about each day, for the calendar. Only what has a real day is here. The most important first. */
data class DayItem(val kind: String, val title: String, val more: String, val refs: List<Ref> = emptyList())
fun dayItems(r: Record, docs: List<Doc>, entries: List<Entry>, episodes: List<Episode>, own: List<Reminder>): Map<String, List<DayItem>> {
    val days = mutableMapOf<String, MutableList<DayItem>>()
    fun put(day: String, x: DayItem) { if (Regex("""\d{4}-\d{2}-\d{2}""").matches(day)) days.getOrPut(day) { mutableListOf() } += x }
    r.upcoming.find { it.id == "visit" }?.let { put(it.date, DayItem("visit", it.title, "", listOf(it.ref))) }
    for (x in own) if (x.date != "daily") put(x.date, DayItem("own", x.text, clock12(x.time)))
    for (e in episodes) if ("mistake" !in e.answers) put(e.at.take(10), DayItem(if (e.urgent) "urgent" else "felt", e.what, "${clock12(e.at.drop(11))}, you said \"${e.said}\""))
    for (e in entries) if (e.category == "reading") { val t = "${e.data["kind"]} ${e.data["value"]}"; put(e.data["when"] ?: e.createdAt.take(10), DayItem("number", t, listOf("Measured at home", e.data["note"] ?: "").filter { it.isNotEmpty() }.joinToString(". "), listOf(Ref("you", t, entryId = e.id)))) }
    for ((day, t) in r.series.flatMap { s -> s.points.map { it.date to ("${s.label} ${shown(it)} ${s.unit}".trim() to it.ref) } }.groupBy({ it.first }, { it.second })) put(day, DayItem("number", if (t.size == 1) "Test result" else "${t.size} test results", t.joinToString(", ") { it.first }, t.map { it.second }))
    for (d in docs) if (d.personal) put(d.date, DayItem("paper", d.title, d.org, d.sections.flatMap { it.passages }.take(1).map(::ref)))
    val order = listOf("visit", "urgent", "own", "felt", "number", "paper")
    return days.mapValues { (_, l) -> l.sortedBy { order.indexOf(it.kind) } }
}
data class Reminder(val id: Long, val text: String, /** A day, or "daily". */ val date: String, val time: String)

/** What to ask the doctor, worked out from the papers and notes. From questionsFor in src/main/backend.ts. */
fun questionsFor(r: Record, docs: List<Doc>, alerts: List<Alert>, slots: List<DoseSlot>, today: String): List<Question> {
    val out = mutableListOf<Question>()
    fun put(key: String, text: String, why: String, ref: Ref?) { if (out.none { it.id == key }) out += Question(key, text, why, ref, "", false) }
    for (a in alerts) a.ask?.let { put("h:$it", it, "From your history: ${a.title}", a.refs.getOrNull(1) ?: a.refs[0]) }
    for (x in r.listed) put("listed-${x.name}", "Should I be taking ${x.name.lowercase()} ${x.text}?", "A paper of ${human(x.date)} lists it, but none shows a doctor prescribing it", x.ref)
    for (d in r.disagreements) put(d.id, d.ask, d.title, d.a.ref)
    for (s in r.series) if (s.doctorSays?.text?.contains("still above target", true) == true) put("above-${s.key}", "My ${s.label} was still above target. Has the new dose helped?", "The last visit note says so", s.doctorSays.ref)
    fun from(key: String, re: String, q: String, why: String) { docs.passages().lastOrNull { Regex(re, I).containsMatchIn(it.text) }?.let { put(key, q, why, ref(it)) } }
    from("target", "agree a target", "What are my targets for blood sugar, blood pressure and cholesterol?", "Your papers mention targets but never give the numbers")
    from("pneumonia", "Pneumonia vaccine to be discussed", "Should I have the pneumonia vaccine?", "Mentioned in September and November, but not given")
    val visit = r.upcoming.find { it.id == "visit" && it.date >= today }
    val food = slots.find { it.food.isNotEmpty() && it.part == "morning" }
    if (visit != null && fastingHours(visit) != null && food != null) put("fasting:${visit.date}", "Before my fasting blood test, should I wait with my morning ${list(food.food.map { it.substringBefore(' ').lowercase() })}?", "Your papers say not to eat before the test, and to take it with meals. Ask the clinic by phone before that day", visit.ref)
    r.upcoming.find { it.id == "urine" }?.let { put("urine", "Is my yearly urine test for kidneys due now?", it.note, it.ref) }
    return out
}
/** "Nothing to eat for 8 hours before the test": the hours, if the papers name them. */
fun fastingHours(visit: Upcoming): Int? = Regex("""\b(?:not eat|nothing to eat|fast)\b.*?\b(\d{1,2}) hours""", I).find(visit.note)?.groupValues?.get(1)?.toInt()?.takeIf { it in 1..24 }

class Who(val age: String, /** Female, Male, or empty when no paper says. */ val sex: String, val number: String)
/** From the top of the newest paper that says it. "Age: 52 Sex: F", and also "Age/Sex : 61 Y / M". */
fun aboutPatient(docs: List<Doc>): Who {
    val top = docs.filter { it.personal }.sortedBy { it.date }.asReversed().map { d -> d.lines.take(10).joinToString("\n") { it.text } }
    fun find(vararg re: String) = top.firstNotNullOfOrNull { t -> re.firstNotNullOfOrNull { Regex(it, I).find(t)?.groupValues?.get(1) } } ?: ""
    val both = """\bAge\s*/\s*(?:Sex|Gender)\s*:?\s*"""
    val sex = find("""\b(?:Sex|Gender)\s*:?\s*(Female|Male|F|M)\b""", both + """\d{1,3}\s*(?:years?|yrs?|y)?\s*/?\s*(Female|Male|F|M)\b""")
    return Who(find("""\bAge:?\s*(\d{1,3})\b""", both + """(\d{1,3})\s*(?:years?|yrs?|y)?\b"""), if (sex.isEmpty()) "" else if (sex.startsWith("f", true)) "Female" else "Male", find("""\bPatient (?:no|number|id)\.?:?\s*(\S+)"""))
}
