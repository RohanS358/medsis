package app.medsis.rules

import kotlinx.serialization.Serializable

/** Port of src/main/history.ts: compares what was typed with what the papers say. */
@Serializable data class Entry(val id: Long, val category: String, val data: Map<String, String>, val createdAt: String, val updatedAt: String, val fromPaper: Ref? = null)
@Serializable data class Alert(val id: String, val level: String, val title: String, val body: String, val refs: List<Ref>, val ask: String? = null, val emergency: Boolean? = null)
@Serializable data class Suggestion(val category: String, val data: Map<String, String>, val ref: Ref)
@Serializable data class StripResult(val id: Long = 0, val typed: String, val verdict: String, val name: String, val guessed: Boolean, val title: String, val body: String, val refs: List<Ref>)
private fun String.has(re: String) = Regex(re, I).containsMatchIn(this)
private fun bracket(s: String) = if (s.isEmpty()) "" else " ($s)"
fun list(x: List<String>) = if (x.size > 1) x.dropLast(1).joinToString(", ") + " and " + x.last() else x.firstOrNull() ?: ""

private fun distance(a: String, b: String): Int {
    val row = IntArray(b.length + 1) { it }
    for ((i, ca) in a.withIndex()) { var diag = row[0]; row[0] = i + 1; for ((j, cb) in b.withIndex()) { val next = minOf(diag + (if (ca != cb) 1 else 0), row[j] + 1, row[j + 1] + 1); diag = row[j + 1]; row[j + 1] = next } }
    return row[b.length]
}
/** The one name within a small spelling distance, or null if nothing or more than one is as close. As in core/src/lib.rs. */
fun closest(word: String, names: List<String>): String? {
    val w = word.lowercase()
    if (w.length < 4) return null
    val scored = names.map { distance(w, it.lowercase()) to it }.sortedWith(compareBy({ it.first }, { it.second }))
    val best = scored.firstOrNull() ?: return null
    return if (best.first > (if (w.length >= 8) 2 else 1) || scored.getOrNull(1)?.first == best.first) null else best.second
}
class Hit(val med: Medicine, val guessed: Boolean)
fun findMedicine(text: String, meds: List<Medicine>): Hit? {
    for (word in text.split(Regex("[^A-Za-z]+")).filter { it.isNotEmpty() }) {
        meds.find { it.name.equals(word, true) }?.let { return Hit(it, false) }
        closest(word, meds.map { it.name })?.let { n -> return Hit(meds.first { it.name == n }, true) }
    }
    return null
}
private fun mgOf(s: String) = Regex("""(\d+(?:\.\d+)?)\s*(?:mg|$)""", I).find(s)?.groupValues?.get(1)?.toDoubleOrNull()
private fun times(s: String) = if (s.has("twice|two times|2 times|2x|morning and (night|evening)")) "twice" else if (s.has("once|one time|1 time|1x")) "once" else null
private fun dose(m: Medicine) = dose(m.mg, m.how)
private fun lastDecision(m: Medicine) = m.events.last { it.action != "reported" }.ref
private fun decidedRef(m: Medicine) = m.events.last { it.action !in listOf("reported", "confirmed") }.ref
private fun small(s: String) = s.take(1).lowercase() + s.drop(1)

/** One line for an entry, in the person's own words. */
fun line(category: String, d: Map<String, String>): String {
    fun g(k: String) = d[k] ?: ""
    fun join(vararg x: String) = x.filter { it.isNotEmpty() }.joinToString(", ")
    fun p(s: String, f: (String) -> String) = if (s.isEmpty()) "" else f(s)
    return when (category) {
        "medicine" -> join(listOf(g("what"), g("dose")).filter { it.isNotEmpty() }.joinToString(" "), g("often").lowercase(), if (g("taking") == "No") "not taking it now" else "", g("note"))
        "allergy" -> join(g("what"), g("reaction"))
        "family" -> join("${g("who").ifEmpty { "Family" }}: ${g("what")}", g("note"))
        "symptom" -> join(g("what"), p(g("when")) { "since $it" }, g("strength").lowercase(), if (g("ongoing") == "No") "now gone" else "", g("note"))
        "reading" -> join("${g("kind")} ${g("value")}", p(g("when")) { human(it) }, g("note"))
        else -> join(g("what"), g("when"), g("note"))
    }
}

fun findAlerts(entries: List<Entry>, r: Record, docs: List<Doc>): List<Alert> {
    val passages = docs.passages()
    val out = mutableListOf<Alert>()
    val penicillin = r.allergies.find { it.name.contains("penicillin", true) }
    for (e in entries) {
        val mine = Ref("you", line(e.category, e.data), entryId = e.id)
        fun add(level: String, title: String, body: String, refs: List<Ref> = emptyList(), ask: String? = null, emergency: Boolean? = null) { out += Alert("${e.id}-${out.size}", level, title, body, listOf(mine) + refs, ask, emergency) }
        fun g(k: String) = e.data[k] ?: ""
        val what = g("what").trim()
        when (e.category) {
            "medicine" -> {
                val family = penicillinIn(what)
                if (family != null && penicillin != null) { add("urgent", "$family and your penicillin allergy", "You wrote that you take $family. It is in the penicillin family, and your papers say you are allergic to penicillin${bracket(penicillin.reaction)}. Speak to a doctor or pharmacist before you take any more.", listOf(penicillin.ref), "I wrote down $family, but I am allergic to penicillin. Is it safe for me?"); continue }
                val taking = g("taking") != "No"
                val hit = findMedicine(what, r.medicines)
                if (hit == null) { if (taking) add("check", "$what is not in your papers", "Your doctor may not know you take it. Mention it at your next visit, or ask a pharmacist whether it goes with your other medicines. I can't judge that.", ask = "I also take $what${bracket(g("dose"))}. Does it go with my other medicines?"); continue }
                val m = hit.med
                val name = m.name.lowercase()
                if (m.status == "stopped" && taking) add("urgent", "You wrote that you take $name, but it was stopped", "${m.events.last().by} stopped it on ${human(m.since)}. Please call the clinic or a pharmacist today to check.", listOf(decidedRef(m)), "I was still taking $name after it was stopped. Does that matter?")
                else if (m.status == "finished" && taking) add("check", "${m.name} was a short course", "Your papers say: ${dose(m)}. That was in ${human(m.since.take(7))}. Ask the clinic or a pharmacist if you still have some.", listOf(decidedRef(m)))
                else if (m.status == "current" && !taking) add("check", "You wrote that you no longer take $name", "Your papers say to continue it: ${dose(m)}. Talk to the clinic before leaving it out.", listOf(lastDecision(m)), "I have not been taking $name. What should I do?")
                else if (m.status == "current") {
                    val mg = mgOf(g("dose"))
                    val often = times(g("often"))
                    if ((mg != null && mg != m.mg) || (often != null && times(m.how) != null && often != times(m.how))) add("check", "Your $name doesn't match your papers", "You wrote ${listOf(mg?.let { "${num(it)} mg" } ?: "", g("often").lowercase()).filter { it.isNotEmpty() }.joinToString(", ")}. Your papers say ${dose(m)}. Check with the clinic or a pharmacist which one is right before changing anything.", listOf(decidedRef(m), lastDecision(m)),
                        "I have been taking $name ${listOf(g("dose"), g("often").lowercase()).filter { it.isNotEmpty() }.joinToString(" ")}, but my papers say ${dose(m)}. Which is right?")
                }
            }
            "allergy" -> if (what.isNotEmpty()) {
                if (what.has("""^(no|none|nothing|nil)\b""")) for (a in r.allergies) add("urgent", "Your papers list an allergy to ${a.name.lowercase()}", "You wrote \"$what\", but your papers record ${a.name.lowercase()}${bracket(a.reaction)}. Until a doctor tells you otherwise, keep telling people about it.", listOf(a.ref))
                else if (r.allergies.none { what.contains(it.name, true) } && penicillinIn(what) == null) add("check", "Your allergy to $what is not in your papers", "Every paper that lists allergies names only ${r.allergies.joinToString(", ") { it.name.lowercase() }.ifEmpty { "none" }}. Ask the clinic to add this one.", r.allergies.map { it.ref }, "Please add my allergy to $what${bracket(g("reaction"))} to my record.")
            }
            "symptom" -> if (g("ongoing") != "No") {
                val said = what + if (g("when").isNotEmpty()) ", since ${g("when").replaceFirst(Regex("^since ", I), "")}" else ""
                val signs = symptomsIn("$what ${g("note")}", r.watches, passages)
                val watch = signs.firstNotNullOfOrNull { it.watch }
                val report = watch != null && watch.text.has("""\b(report|tell the clinic|contact the clinic|see the clinic)\b""")
                val ask = "Something I feel: ${small(said)}. What could it be?"
                if (watch == null && (isDanger(what) || signs.firstOrNull()?.urgent == true)) add("urgent", "Get help about: $what", "This can be serious. If it is happening now, please get medical help. This is general safety advice, not from your papers.", ask = ask, emergency = true)
                else if (watch != null) add(if (watch.urgent) "urgent" else "check", if (watch.urgent) "Get help about: $what" else if (report) "$what: your papers say to report this" else "$what: your papers mention this", "\"${watch.text}\"${if (watch.urgent) " If this is happening now, please get medical help. Don't wait for your next visit." else if (report) " Please phone the clinic rather than waiting for your visit." else ""}", listOf(watch.ref), ask, watch.urgent)
                else if (what.isNotEmpty()) add("note", "New for your doctor", "Your papers don't say anything about this, so I can't tell you what it means. I've added it to your questions.", ask = ask)
            }
            "habit" -> {
                val said = "$what ${g("note")}"
                fun say(p: Passage?) { if (p != null) add("note", "This is different from your papers", "Your papers say: \"${p.text}\" If things have changed, tell your doctor.", listOf(ref(p)), "Things have changed since my last visit: $what${if (g("note").isEmpty()) "" else ", ${g("note")}"}. Does it matter?") }
                if (!said.has("""\b(no|not|don'?t|never|stopped|without|quit)\b""")) {
                    if (said.has("smok|cigar|alcohol|drink(ing)? (beer|raksi|wine)|raksi|beer")) say(passages.lastOrNull { it.text.has("smoke|alcohol") })
                    if (said.has("sweet tea|sugar in|tea with sugar|sugary")) say(passages.lastOrNull { p -> p.text.has("tea without sugar") && docs.find { it.id == p.docId }?.personal == true })
                }
            }
            "illness" -> if (what.isNotEmpty()) {
                val known = passages.any { Regex("Assessment|Diagnosis|Other conditions").containsMatchIn(it.section) && overlap(what, it.text) }
                val none = passages.find { it.text.has("No previous long-term illness") }
                if (!known && none != null) add("check", "$what is not in your papers", "February's visit note says \"${none.text}\" Your doctor may not know about it.", listOf(ref(none)), "I had $what${bracket(g("when"))} in the past. Is it on my record?")
            }
            "family" -> if (what.isNotEmpty()) {
                val lines = passages.filter { it.section.has("family history") }
                if (lines.isNotEmpty() && lines.none { overlap(what, it.text) && overlap(g("who"), it.text) }) add("note", "${g("who").ifEmpty { "Family" }}: $what is not in your papers", "Family illnesses can matter to your doctor. I've added it to your questions.", ask = "Family illness to tell you about: ${if (g("who").isEmpty()) "" else "my ${g("who").lowercase()}, "}${small(what)}. Does it matter for me?")
            }
            "reading" -> readingAlert(e.data, r, docs)?.let { add(it.level, it.title, it.body, it.refs, it.ask, it.emergency) }
        }
    }
    return out.sortedBy { listOf("urgent", "check", "note").indexOf(it.level) }
}
/** A meter may show either unit, and it may not be said which. No one measures 34 mmol/L, or less than 34 mg/dL, and can still write it down. */
private fun inMg(value: Double, unit: String = "") = if (unit.has("mmol") || (!unit.has("mg") && value < 34)) value * 18 else value
/** A number measured at home, beside the ones in the papers. Where a common limit is used instead, it says that it is general. */
fun readingAlert(d: Map<String, String>, r: Record, docs: List<Doc>): Alert? {
    val passages = docs.filter { it.personal }.passages()
    val silent = "Your papers don't say at what number to call"
    val general = "That is general safety advice, not from your papers."
    val said = d["value"] ?: ""
    fun alert(level: String, title: String, body: String, refs: List<Ref>, ask: String, emergency: Boolean? = null) = Alert("", level, title, body, refs, ask, emergency)
    if (d["kind"] == "Blood pressure") {
        val (hi, lo) = said.split('/').map { it.toDoubleOrNull() ?: 0.0 }.let { it[0] to (it.getOrNull(1) ?: 0.0) }
        if (hi == 0.0 || lo == 0.0) return null
        val top = r.series.find { it.key == "bp" }?.points?.maxByOrNull { it.value }
        val ask = "I measured $said at home. At what reading should I call you?"
        if (hi >= 180 || lo >= 120) return alert("urgent", "$said is very high", "Please phone the clinic now. If your chest hurts, your head hurts badly, or it is hard to see or speak, call the ambulance. $general${if (top != null) " The highest in your papers is ${shown(top)}, on ${human(top.date)}, and they don't say at what number to call." else ""}", listOfNotNull(top?.ref), ask, true)
        if (hi < 90 || lo < 60) {
            val low = passages.filter { it.text.has("""blood pressure|\bbp\b""") }.flatMap { p -> Regex("""\b(\d{2,3})/(\d{2,3})\b""").findAll(p.text).map { it to ref(p) } }.minByOrNull { it.first.groupValues[1].toInt() }
            val now = if (hi < 90) "now" else "today"
            return alert(if (hi < 90) "urgent" else "check", "$said is low", "Please sit or lie down, and phone the clinic $now. Below 90/60 is often called low. $general${if (low != null) " The lowest in your papers is ${low.first.value}, and they don't say at what number to call." else ""}", listOfNotNull(low?.second), ask)
        }
        if (top != null && (hi > top.value || lo > (top.value2 ?: 999.0))) return alert("check", "$said is higher than any reading in your papers", "The highest there is ${shown(top)} on ${human(top.date)}. $silent, so please phone the clinic and ask.", listOf(top.ref), ask)
    }
    val value = said.toDoubleOrNull()?.takeIf { it > 0 && d["kind"] == "Blood sugar" } ?: return null
    val note = d["note"] ?: ""
    val mg = inMg(value, note)
    val mmol = mg != value
    val shown = "$said ${if (mmol) "mmol/L" else "mg/dL"}"
    fun both(n: Double) = Math.round(n).let { "$it mg/dL${if (mmol) ", about ${"%.1f".format(java.util.Locale.ROOT, it / 18.0)} mmol/L" else ""}" }
    val lab = r.series.filter { Regex("""^glucose\b""").containsMatchIn(it.key) }
    val ranged = lab.find { Regex("""^\d""").containsMatchIn(it.range) }
    val least = ranged?.let { inMg(it.range.substringBefore(' ').toDouble(), it.unit) } ?: 70.0
    val ask = "I measured a blood sugar of $shown at home. At what number should I call you?"
    if (mg < least) {
        val leaflet = r.watches.find { it.text.contains("something sugary", true) }
        val first = if (leaflet != null) "Your papers say: ${small(leaflet.text)}" else "Take something sugary now, such as juice or sweets, and get medical help if you do not feel better. $general"
        val range = if (ranged != null) "The laboratory's range for fasting sugar is ${ranged.range} ${ranged.unit}." else "Below 70 mg/dL is often called low."
        return alert("urgent", "Blood sugar $shown is low", "$first $range $silent, so phone the clinic ${if (mg < 54) "now" else "today"}.", listOfNotNull(leaflet?.ref, ranged?.points?.last()?.ref), ask, if (mg < 54) true else null)
    }
    val seen = lab.flatMap { s -> s.points.map { inMg(it.value, s.unit) to it.ref } } + passages.filter { it.text.has("blood sugar|glucose") }.flatMap { p -> Regex("""\b(?:(\d{2,3}) (?:and|to|-) )?(\d{2,3}) ?mg/dL""", I).findAll(p.text).map { it.groupValues[2].toDouble() to ref(p) } }
    val top = seen.maxByOrNull { it.first }
    val far = mg > (top?.let { it.first * 1.5 } ?: 300.0)
    if (!far && !(top != null && mg > top.first)) return null
    if (top == null) return alert("urgent", "Blood sugar $shown is very high", "Please phone the clinic now, and tell them this number. $general", emptyList(), ask)
    // 25 is very high on one meter and dangerously low on the other.
    val either = if (mmol && value > 19 && note.isEmpty()) " I took mmol/L to be the unit. If your meter shows mg/dL, it is far too low instead: take something sugary first." else ""
    return alert(if (far) "urgent" else "check", "Blood sugar $shown is ${if (far) "much " else ""}higher than any in your papers", "Please phone the clinic ${if (far) "now" else "today"}, and tell them this number.$either The highest in your papers is ${both(top.first)}, and they don't say at what number to call.", listOf(top.second), ask)
}
private fun overlap(a: String, b: String) = a.lowercase().split(Regex("""\W+""")).any { it.length > 3 && it !in listOf("type", "high", "blood", "with", "from") && it.take(7) in b.lowercase() }

/** Facts in the papers that are not yet in what was typed. */
fun suggest(entries: List<Entry>, r: Record, docs: List<Doc>): List<Suggestion> {
    val out = r.allergies.map { Suggestion("allergy", mapOf("what" to it.name, "reaction" to it.reaction), it.ref) }.toMutableList()
    for (d in docs) for (s in d.sections) for (p in s.passages) {
        val month = human(d.date.take(7))
        Regex("""^(Mother|Father|Brother|Sister) had (.+?)\.$""").find(p.text)?.let { out += Suggestion("family", mapOf("who" to it.groupValues[1], "what" to it.groupValues[2]), ref(p)) }
        if (s.title == "Diagnosis") out += Suggestion("illness", mapOf("what" to p.text.removeSuffix("."), "when" to month), ref(p))
        if (p.text.startsWith("Type 2 diabetes, newly")) out += Suggestion("illness", mapOf("what" to "Type 2 diabetes", "when" to "found $month"), ref(p))
        if (p.text == "High blood pressure." && s.title == "Assessment") out += Suggestion("illness", mapOf("what" to "High blood pressure", "when" to "found $month"), ref(p))
    }
    fun same(a: String, b: String) = a.contains(b, true) || (a.length > 3 && b.contains(a, true))
    return out.filter { s -> entries.none { e -> e.category == s.category && same(e.data["what"] ?: "", s.data["what"] ?: "") && (s.category != "family" || e.data["who"] == s.data["who"]) } }
}

/** Which pile an old strip belongs on. */
fun judgeStrip(typed: String, r: Record): StripResult {
    val penicillin = r.allergies.find { it.name.contains("penicillin", true) }
    val family = penicillinIn(typed)
    if (family != null && penicillin != null) return StripResult(0, typed, "unknown", family, false, "Do not take this one", "$family is in the penicillin family, and your papers say you are allergic to penicillin${bracket(penicillin.reaction)}. Take the strip to a pharmacist.", listOf(penicillin.ref))
    val hit = findMedicine(typed, r.medicines) ?: return StripResult(0, typed, "unknown", typed, false, "I can't find this in your papers", "A strip often has a brand name in large letters and the real medicine name in small letters underneath. Try typing the small name. If it still isn't here, don't take it until a pharmacist has seen it.", emptyList())
    val m = hit.med
    val mg = mgOf(typed)
    fun say(verdict: String, title: String, body: String, vararg refs: Ref) = StripResult(0, typed, verdict, m.name, hit.guessed, title, body, refs.toList())
    if (m.status == "stopped") return say("stopped", "Stopped. Don't take this one", "${m.events.last { it.action == "stopped" }.by} stopped ${m.name.lowercase()} on ${human(m.since)}. Set the strip aside and return it to the pharmacy.", decidedRef(m))
    if (m.status == "finished") return say("finished", "A short course that is finished", "Your papers say: ${dose(m)}. It was given on ${human(m.since)}. Return what is left to the pharmacy.", decidedRef(m))
    if (mg == null) return say("unknown", "You do take ${m.name.lowercase()}, but which strength is this?", "Your papers say ${dose(m)}. Look for the number before \"mg\" on the strip and type it too, for example \"${m.name} ${m.mg?.let(::num)} mg\".", decidedRef(m))
    if (mg == m.mg) return say("current", "Yes, this is one you take now", "${dose(m)}. Check the expiry date printed on the strip.", decidedRef(m), lastDecision(m))
    val old = m.oldDoses.find { it.mg == mg }
    return StripResult(0, typed, "old-dose", m.name, hit.guessed, if (old != null) "Right medicine, old strength" else "Right medicine, different strength", "This strip says ${num(mg)} mg. ${if (old != null) "That was your dose until ${human(old.until)}. " else ""}Your dose is now ${dose(m)}. Your papers don't say how many tablets of which size make up that dose, so ask the pharmacist before using this strip.", listOfNotNull(decidedRef(m), old?.ref))
}
