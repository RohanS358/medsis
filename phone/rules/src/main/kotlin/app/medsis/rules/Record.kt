package app.medsis.rules

/**
 * Port of src/main/record.ts: a person's record, worked out from their papers by rules.
 * The one judgement it encodes: a prescriber's decision outranks a list copied from memory.
 */
fun ref(p: Passage) = Ref("paper", p.text, p.docId, p.lines)
private fun capital(s: String) = (s.take(1).uppercase() + s.drop(1).lowercase()).replace(Regex("""\b[a-z]\d+\b""")) { it.value.uppercase() }
/** One plain strength. 150/75 mg and 250 mg/5 ml say more than one number can, and stay in words. */
private val MG = Regex("""(?<![\d./])([\d.]+)\s*mg\b(?!\s*/)""")
private fun mgOf(s: String) = MG.find(s)?.groupValues?.get(1)?.toDoubleOrNull()
internal fun lower(s: String) = if (Regex("^[A-Z][a-z]").containsMatchIn(s)) s.take(1).lowercase() + s.drop(1) else s
private fun String.has(re: String) = Regex(re, I).containsMatchIn(this)

/** What each medicine is generally for. General knowledge, shown with a label saying so. */
val PURPOSE: Map<String, String> = listOf(
    "for blood sugar" to "Metformin Glimepiride Gliclazide Sitagliptin Vildagliptin Empagliflozin Dapagliflozin",
    "for blood pressure" to "Losartan Amlodipine Telmisartan Olmesartan Valsartan Enalapril Ramipril Lisinopril Hydrochlorothiazide",
    "for cholesterol" to "Atorvastatin Rosuvastatin Simvastatin", "for the thyroid" to "Levothyroxine Thyroxine",
    "for stomach acid" to "Omeprazole Pantoprazole Rabeprazole Esomeprazole", "for pain or fever" to "Paracetamol",
    "an antibiotic" to "Azithromycin Amoxicillin Ciprofloxacin Cefixime Doxycycline Metronidazole",
).flatMap { (what, names) -> names.split(' ').map { it to what } }.toMap()

// ---------- the many ways clinics write the same thing ----------
private val MED_COLUMN = Regex("""^(medicines?|medications?|drugs?( name)?|(name of )?(the )?(drug|medicine|medication)s?( name)?|generic name|prescription|rx)$""", I)
private val FORM = Regex("""^(?:tab(?:let)?s?|cap(?:sule)?s?|inj(?:ection)?|syp|syr(?:up)?|t|c)\b\.?\s*""", I)
private val STRENGTH = Regex("""\d+(?:\.\d+)?(?:\s*/\s*\d+(?:\.\d+)?)?\s*(?:mg|mcg|µg|g|ml|iu|units?)\b""", I)
private val NAME = Regex("""^[A-Za-z][A-Za-z+/ -]{2,40}$""")
/** In a column of medicines there is room for more: "Vitamin D3", or four in one tablet. */
private val IN_COLUMN = Regex("""^[A-Za-z][A-Za-z0-9+/ -]{2,80}$""")
/** "Tab. Telmisartan 40 mg OD" -> its name, and the rest. null when there is no name and strength to be sure of. */
private fun medLine(text: String): Pair<String, String>? {
    val t = text.replaceFirst(Regex("""^\(?\d{1,2}[.)]\s+"""), "").replaceFirst(FORM, "")
    val at = STRENGTH.find(t)?.range?.first ?: return null
    val name = t.take(at).replace(Regex("""[\s,:(–-]+$"""), "")
    return if (at > 0 && NAME.matches(name) && name.split(' ').size <= 3 && !name.has("""\b(take|your|the|give|may|with|for|of)\b""")) capital(name) to t.drop(at) else null
}
private val DOSES = listOf("", "morning", "midday", "night")
private val OFTEN = listOf(
    """\bO\.?D\.?(?![a-z])""" to "once daily", """\bB\.?I?\.?D\.?(?![a-z])""" to "twice daily", """\bT\.?[DI]\.?[SD]\.?(?![a-z])""" to "three times daily", """\bQ\.?I\.?D\.?(?![a-z])""" to "four times daily",
    """\bH\.?S\.?(?![a-z])""" to "at night", """\b(SOS|PRN)\b""" to "only when needed", """\bAC\b""" to "before meals", """\bPC\b""" to "after meals",
).map { Regex(it.first) to it.second }
/** Doctors' shorthand in words. Capital letters only, and never for the eyes, where OD means the right eye. */
fun inWords(s: String): String {
    if (s.has("""\beye|\bdrops?\b""")) return s
    val counted = Regex("""\b([01])\s*[-–+]\s*([01])\s*[-–+]\s*([01])\b""").replace(s) { m ->
        val at = (1..3).filter { m.groupValues[it] == "1" }.map { DOSES[it] }
        if (at.isEmpty()) m.value else "${listOf("", "once", "twice", "three times")[at.size]} daily, ${at.joinToString(" and ")}"
    }
    return OFTEN.fold(counted) { t, (from, to) -> from.replace(t, to) }
}
/** Two weeks or less is a course. "30 days" is only how much was handed out. */
private fun isCourse(s: String) = Regex("""\b(\d+)\s*(day|week)s?\b""", I).find(s)?.let { it.groupValues[1].toInt() * (if (it.groupValues[2].equals("week", true)) 7 else 1) <= 14 } ?: false
private fun isListed(title: String) = title.has("as told by|not checked|on admission|previous|past|prior|history")

/** "Stop it if you vomit" is advice for later, not a stop. */
private val LATER = Regex("""\b(if|when|before|unless)\b""", I)
private fun stops(text: String, name: String = "[A-Za-z]+"): String {
    Regex("^(?:please )?(?:stop|discontinue)(?: taking)? ($name)\\b(.*)", I).find(text)?.let { return if (LATER.containsMatchIn(it.groupValues[2])) "" else it.groupValues[1] }
    val done = Regex("^(?:stopped|discontinued) ($name)\\b(.*)|^($name)(?: (?:was|is|has been))? (?:stopped|discontinued)\\b(.*)", I).find(text)?.groupValues ?: return ""
    return if ((done[2] + done[4]).has("""\bif\b""")) "" else done[1].ifEmpty { done[3] }
}
/** Given by a nurse, once. Nothing to take at home. */
private fun inHospital(title: String) = title.has("""\bgiven\b.*\b(hospital|ward|emergency|icu|drip)\b|\bduring (the |this )?(stay|admission)\b""")
private val ALL_STOPPED = Regex("""^all (?:(?:his|her|your|the|regular|other) )*(?:(\w+) )?(?:medicines?|medications?|tablets|drugs) (?:were|are|have been) stopped\b(?!.*\b(?:restart|resum|again|if)\w*)""", I)
/** The last day of "until end of July 2026", or "" */
private fun lastDay(how: String): String {
    val (day, month, year) = Regex("""\buntil (?:the )?(?:end of )?(?:(\d{1,2}) )?([A-Z][a-z]+) (\d{4})""").find(how)?.destructured ?: return ""
    val n = monthNumber(month)
    if (n == 0) return ""
    val first = "$year-${n.toString().padStart(2, '0')}-01"
    return if (day.isNotEmpty()) first.take(8) + day.padStart(2, '0') else addDays(addMonths(first, 1), -1)
}

/** `today` decides which tablets are over and which visit is next. Without it, the day of the newest paper. */
fun buildRecord(all: List<Doc>, today: String = all.filter { it.personal }.maxOfOrNull { it.date } ?: ""): Record {
    val docs = all.filter { it.personal && it.date.isNotEmpty() }.sortedBy { it.date }
    val listed = mutableListOf<Listed>()
    val medicines = readMedicines(docs, listed, today)
    return Record(medicines, findDisagreements(docs, medicines), readSeries(docs), readUpcoming(all, docs, today), readWatches(all.passages()), readAllergies(docs), listed.filter { x -> medicines.none { it.name == x.name } })
}
fun List<Doc>.passages() = flatMap { d -> d.sections.flatMap { it.passages } }

// ---------- medicines ----------
private fun how(s: String) = lower(inWords(s).replaceFirst(MG, "").replace(Regex("""^[\s,;]+|[\s,;.]+$"""), ""))
fun dose(mg: Double?, how: String) = listOfNotNull(mg?.takeIf { it != 0.0 }?.let { "${num(it)} mg" }, how.ifEmpty { null }).joinToString(" ")

private fun readMedicines(docs: List<Doc>, listed: MutableList<Listed>, today: String): List<Medicine> {
    val meds = linkedMapOf<String, Medicine>()
    fun record(name: String, e: MedEvent) {
        if (name !in meds) {
            if (e.action == "reported") listed += Listed(name, dose(e.mg, e.how), e.date, e.ref)
            if (e.action in listOf("confirmed", "reported", "stopped")) return // nothing here says it was ever decided
            meds[name] = Medicine(name, "current", null, "", PURPOSE[name] ?: "", e.date, emptyList(), emptyList())
        }
        val m = meds.getValue(name).let { it.copy(events = it.events + e) }
        meds[name] = when (e.action) {
            "reported", "confirmed" -> m // evidence, not a decision
            "course" -> m.copy(status = "finished", mg = e.mg, how = e.how, since = e.date)
            "stopped" -> m.copy(status = "stopped", since = e.date)
            else -> m.copy(
                status = "current", mg = e.mg ?: m.mg, how = e.how.ifEmpty { m.how }, since = if (m.mg != e.mg || m.status != "current") e.date else m.since,
                oldDoses = if (m.mg != null && e.mg != null && m.mg != e.mg) m.oldDoses + OldDose(m.mg, e.date, m.events.first { it.mg == m.mg && it.action in listOf("started", "changed") }.ref) else m.oldDoses,
            )
        }
    }
    for (d in docs) for (s in d.sections) {
        fun event(action: String, text: String, p: Passage) = MedEvent(d.date, action, mgOf(text), how(text), ref(p), d.author.ifEmpty { d.org.ifEmpty { "a doctor" } })
        for (t in s.tables) {
            val nameAt = t.header.indexOfFirst { MED_COLUMN.matches(it.trim()) }
            if (nameAt < 0) continue
            val change = t.header.indexOf("Change")
            for (r in t.rows) {
                val whole = medLine(r.cells[nameAt])
                val name = whole?.first ?: capital(r.cells[nameAt].replaceFirst(FORM, "").trim())
                val p = s.passages.first { it.lines == r.lines }
                if (!IN_COLUMN.matches(name) || inHospital(s.title)) continue
                if (change > 0) {
                    val said = r.cells[change].lowercase()
                    record(name, event(if ("stop" in said) "stopped" else if ("start" in said) "started" else if ("no change" in said) "confirmed" else "changed", r.cells.getOrElse(change + 1) { "" }, p))
                } else {
                    // The cholesterol note is a reason, not an instruction.
                    val text = (listOf(whole?.second ?: "") + r.cells.withIndex().drop(nameAt + 1).map { (i, c) -> if (c.isNotEmpty() && t.header[i].has("^(until|till|end date|stop date)$")) "until " + c.replaceFirst(Regex("""^(The )?End\b"""), "end") else c }).filter { it.isNotEmpty() }.joinToString(", ") { lower(inWords(it)) }.replace(Regex(", for [a-z ]+$"), "")
                    val course = s.title.has("short course") || text.has("then stop") || isCourse(text)
                    record(name, event(if (isListed(s.title)) "reported" else if (course) "course" else "started", text, p))
                }
            }
        }
        // A medicine already known, stopped in a plan or in advice, is stopped.
        if (s.title.has("^(plan|advice|assessment|recommendations?|follow)")) for (p in s.passages) for (med in meds.values.toList()) {
            if (med.status == "current" && stops(p.text, Regex.escape(med.name)).isNotEmpty()) record(med.name, event("stopped", "", p))
        }
        // "All TB medicines were stopped": each of them, unless the same sentence gives them back.
        if (!isListed(s.title)) for (p in s.passages) {
            val which = ALL_STOPPED.find(p.text)?.groupValues?.get(1) ?: continue
            if (which.isEmpty() || which.equals("tb", true)) for (med in meds.values.toList()) if (med.status == "current" && (which.isEmpty() || med.name.has("rifampicin|isoniazid|pyrazinamide|ethambutol"))) record(med.name, event("stopped", "", p))
        }
        if (!s.title.has("medicine|medication|drug|continue|^rx$|℞|prescription|^treatment") || s.title.has("allerg") || inHospital(s.title)) continue
        for (p in s.passages) {
            if (s.tables.any { t -> t.rows.any { it.lines == p.lines } }) continue
            if (isListed(s.title)) {
                for (m in Regex("""([A-Za-z]+) ([\d.]+ mg[^,.]*)""").findAll(p.text)) record(capital(m.groupValues[1]), event("reported", m.groupValues[2], p))
                continue
            }
            val m = Regex("""^([A-Z][a-z]+) (?:was )?(increased|reduced|decreased|changed|raised|lowered) to (.+?)\.?$""").find(p.text)
            if (m != null) { record(m.groupValues[1], event("changed", m.groupValues[3], p)); continue }
            val stop = stops(p.text)
            if (stop.isNotEmpty()) { record(capital(stop), event("stopped", "", p)); continue }
            val line = if (s.title.equals("continue", true)) null else medLine(p.text)
            if (line != null) { record(line.first, event(if (isCourse(line.second)) "course" else "started", line.second, p)); continue }
            for (med in meds.values.toList()) {
                if (med.status != "current") continue
                val others = p.text.has("^Continue all other") && s.passages.none { it !== p && med.name in it.text }
                if (others || (s.title.has("continue") && p.text.contains(med.name, true))) record(med.name, event("confirmed", "", p).copy(mg = med.mg, how = med.how))
            }
        }
    }
    for ((name, m) in meds.toMap()) { val end = lastDay(m.how); if (m.status == "current" && end.isNotEmpty() && end < today) meds[name] = m.copy(status = "finished") }
    val order = listOf("current", "stopped", "finished")
    return meds.values.sortedWith(compareBy({ order.indexOf(it.status) }, { it.name }))
}

private val DECIDES = listOf("started", "changed", "stopped", "confirmed")
private fun findDisagreements(docs: List<Doc>, meds: List<Medicine>): List<Disagreement> = meds.flatMap { m -> m.events.filter { it.action == "reported" }.mapNotNull { said ->
    // What a prescriber had decided by the day the unchecked list was written.
    val decided = m.events.lastOrNull { it.action in DECIDES && it.date <= said.date } ?: return@mapNotNull null
    val stopped = decided.action == "stopped"
    if (!stopped && (decided.mg == null || said.mg == null || decided.mg == said.mg)) return@mapNotNull null
    // A newer decision settles it by itself: going by either of the two older papers would then be wrong.
    val newer = m.events.lastOrNull { it.action in listOf("started", "changed", "stopped", "course") && it.date > said.date }
    if (newer != null && (newer.action == "course" || (newer.action == "stopped") != stopped || (!stopped && newer.mg != decided.mg))) return@mapNotNull null
    val later = m.events.lastOrNull { it.action == "confirmed" && it.date > said.date }
    val doc = docs.first { it.id == said.ref.docId }
    val hospital = doc.org.has("hospital")
    val name = m.name.lowercase()
    val mg = decided.mg?.let(::num)
    Disagreement(
        id = "dose-${m.name}-${said.date}", medicine = m.name, title = "Two papers disagree about $name",
        a = Side("${doc.title}, ${human(said.date)}", dose(said.mg, said.how).ifEmpty { "Still listed" }, said.ref),
        b = Side("${decided.by}, ${human(decided.date)}", if (stopped) "Stopped" else dose(decided.mg, decided.how), decided.ref),
        settled = (if (hospital) "The hospital list" else "That list") + " was written down from what you told them" + (if (doc.sections.any { it.title.has("not checked against records") }) ", and the paper says it was \"not checked against records\"" else ", not decided there") +
            ". ${decided.by} ${if (stopped) "stopped it" else "set the $mg mg dose"}" + (if (later != null) ", and on ${human(later.date)} wrote to continue at that same dose." else "."),
        settledBy = later?.ref ?: decided.ref,
        ask = "The ${if (hospital) "hospital " else ""}paper from ${human(said.date).replaceFirst(Regex("""^\d+ """), "")} " + (if (stopped) "still lists $name, but it was stopped. Can you confirm I should not take it" else "lists my $name as ${said.mg?.let(::num)} mg. Can you confirm my dose is $mg mg") + ", and correct ${if (hospital) "the hospital" else "that"} record?",
    )
} }

// ---------- results ----------
private class Def(val key: String, val label: String, match: String, says: String? = null) { val match = Regex(match, I); val says = says?.let { Regex(it, I) } }
private val SERIES = listOf(
    Def("hba1c", "Blood sugar (HbA1c)", """\bhba1c\b|\ba1c\b|glycated|glycosylated""", "blood sugar"),
    Def("bp", "Blood pressure", "^(blood pressure|bp)$", "blood pressure (is|are)|and blood pressure"),
    Def("ldl", "LDL cholesterol", """^(?!.*(vldl|ratio)).*\bldl\b""", "LDL|cholesterol"),
    Def("weight", "Weight", "^(body )?weight"),
    Def("glucose", "Fasting glucose", """^(?=.*(glucose|sugar))(?=.*fasting)|^(fbs|fpg|fbg)$"""),
    Def("total", "Total cholesterol", """^((serum |s\.? ?)?total cholesterol|cholesterol[ ,(-]*total\)?|(serum )?cholesterol)$"""),
    Def("hdl", "HDL cholesterol", """^(?!.*ratio).*\bhdl\b"""),
    Def("trig", "Triglycerides", "triglycerides?"),
    Def("creatinine", "Creatinine (kidneys)", """^(serum |s\.? ?)?creatinine(?!.*clear)""", "kidney function (is )?normal"),
    Def("egfr", "eGFR (kidneys)", """\begfr\b"""),
    Def("potassium", "Potassium", """^(serum |s\.? ?)?potassium"""),
    Def("urine", "Urine albumin/creatinine (kidneys)", "^(urine )?(micro)?albumin.*creatinine|^acr$"),
    Def("hb", "Haemoglobin", """^(ha?emoglobin|hb|hgb)\b(?!.*a1c)"""),
    Def("alt", "ALT (liver)", """^alt\b|sgpt"""),
    Def("tsh", "TSH (thyroid)", """^tsh\b|thyroid stimulating"""),
    Def("ast", "AST (liver)", """^ast\b|sgot"""),
    Def("bilirubin", "Bilirubin (liver)", """^(serum |s\.? ?)?(total bilirubin|bilirubin[ ,(-]*total\)?|bilirubin)$"""),
    Def("uric", "Uric acid", """^(serum |s\.? ?)?uric acid"""),
    Def("vitd", "Vitamin D", """\bvit(amin|\.)? ?d3?\b|25[- ]?(oh|hydroxy)"""),
    Def("calcium", "Calcium", """^(serum |s\.? ?|total )?calcium\b(?!.*(urin|ioni))"""),
    Def("ferritin", "Ferritin (iron)", """^(serum |s\.? ?)?ferritin"""),
    Def("platelets", "Platelets", """^platelets?( count)?\b(?!.*(volume|width))"""),
    Def("b12", "Vitamin B12", """\bb ?-?12\b|cobalamin"""),
    Def("psa", "PSA (prostate)", """^(total |serum |s\.? ?)?psa\b|prostate[- ]specific"""),
)
/** A laboratory's range as "below 100", "above 60" or "70 - 99". Anything else is left out: a wrong tick is worse than none. */
fun plainRange(raw: String): String {
    val s = raw.trim().replaceFirst(Regex("""^(normal|desirable|optimal|reference)\s*:?\s*""", I), "")
    val n = """(\d+(?:\.\d+)?)"""
    val unit = """\s*[^\d\s<>;,]*(?:/[^\s;,]+)?(?: m2)?$"""
    val two = Regex("""^$n\s*(?:-|–|to)\s*$n$unit""", I).find(s)
    val low = Regex("""^(?:<|≤|<=|below|less than|under|up ?to)\s*$n$unit""", I).find(s)
    val high = Regex("""^(?:>|≥|>=|above|more than|greater than|over)\s*$n$unit""", I).find(s)
    return when {
        two != null && two.groupValues[1].toDouble() < two.groupValues[2].toDouble() -> "${two.groupValues[1]} - ${two.groupValues[2]}"
        low != null -> "below ${low.groupValues[1]}"
        high != null -> "above ${high.groupValues[1]}"
        else -> ""
    }
}
private class Value(val value: Double, val value2: Double?, val flag: String?)
private fun parse(raw: String): Value? {
    val m = Regex("""^(\d+(?:\.\d+)?)(?:/(\d+))?""").find(raw) ?: return null
    val flag = Regex("""\((H|L)\)|\s(H|L)$""").find(raw)?.let { it.groupValues[1] + it.groupValues[2] } // not the L of U/L
    return Value(m.groupValues[1].toDouble(), m.groupValues[2].toDoubleOrNull(), flag)
}
private class Filling(val key: String, val label: String, var unit: String = "", var range: String = "", val points: MutableList<Point> = mutableListOf(), var says: Says? = null)

private fun readSeries(docs: List<Doc>): List<Series> {
    val out = SERIES.map { Filling(it.key, it.label) }.toMutableList()
    fun same(s: String) = s.lowercase().replace(Regex("""\s"""), "")
    fun put(key: String, raw: String, unit: String, d: Doc, p: Passage, v: Value, range: String = "") {
        var s = out.first { it.key == key }
        // 8.4 mmol/L and 162 mg/dL can't share a chart. Another unit gets its own.
        // Without a unit, a sugar of 96 and one of 5.4 were not measured in the same one.
        val times = s.points.lastOrNull()?.let { v.value / it.value } ?: 1.0
        val far = (unit.isEmpty() || s.unit.isEmpty()) && key.has("^(glucose|total|ldl|hdl|trig|creatinine|bilirubin|uric|hb)$") && (times > 8 || times < 1.0 / 8)
        if ((unit.isNotEmpty() && s.unit.isNotEmpty() && same(unit) != same(s.unit)) || far) { val label = s.label; val other = unit.ifEmpty { "no unit written" }; s = out.find { it.key == "$key:$other" } ?: Filling("$key:$other", "$label, $other", unit).also { out += it } }
        if (range.isNotEmpty()) s.range = range
        if (s.unit.isEmpty()) s.unit = unit.ifEmpty { raw.replaceFirst(Regex("""\([HL]\)|\s[HL]$"""), "").replaceFirst(Regex("""^[\d./\s]+"""), "").replaceFirst(Regex("[,(].*$"), "").trim() }
        if (s.points.none { it.date == d.date }) s.points += Point(d.date, v.value, v.value2, d.title, ref(p), v.flag) // laboratory papers are read first
    }
    for (d in docs.sortedWith(compareBy({ it.date }, { !it.title.has("laboratory") }))) for (s in d.sections) {
        for (t in s.tables) {
            if (!t.header[0].trim().has("^(tests?( name)?|name of test|investigations?|parameters?|measurements?|examinations?|analyte)$") && t.header.any { it.isNotEmpty() }) continue
            fun col(re: String) = t.header.withIndex().indexOfFirst { (i, h) -> i > 0 && h.trim().has(re) }
            val at = listOf(col("^at discharge$"), col("""^(results?|values?|observed( value)?|today)$"""), 1).first { it > 0 }
            val unitAt = col("^units?$")
            val rangeAt = col("""reference|\bref\b|normal|range""")
            for (r in t.rows) {
                val def = SERIES.find { it.match.containsMatchIn(r.cells[0]) } ?: continue
                val v = r.cells.getOrNull(at)?.let(::parse) ?: continue
                put(def.key, r.cells[at], if (unitAt > 0) r.cells[unitAt] else "", d, s.passages.first { it.lines == r.lines }, v, if (rangeAt > 0) plainRange(r.cells.getOrElse(rangeAt) { "" }) else "")
            }
        }
        if (s.title.has("^(about this paper|vitals?|vital signs|(on |physical )?examination|findings)$")) for (p in s.passages) {
            if (s.tables.any { t -> t.rows.any { it.lines == p.lines } }) continue
            Regex("""\b(?:BP|Blood pressure)\s*[:=-]?\s*(\d{2,3}/\d{2,3})""", I).find(p.text)?.groupValues?.get(1)?.let { put("bp", "$it mmHg", "mmHg", d, p, parse(it)!!) }
            Regex("""\bweight\s*[:=-]?\s*(\d{2,3}(?:\.\d+)?) ?kg""", I).find(p.text)?.groupValues?.get(1)?.let { put("weight", "$it kg", "kg", d, p, parse(it)!!) }
        }
        if (s.title.equals("Checks today", true)) for (p in s.passages) {
            val m = Regex("""^(Blood pressure|Weight) (.+?)\.?$""").find(p.text) ?: continue
            parse(m.groupValues[2])?.let { put(if (m.groupValues[1] == "Weight") "weight" else "bp", m.groupValues[2], "", d, p, it) }
        }
    }
    for (s in out) {
        val says = SERIES.find { it.key == s.key }?.says ?: continue
        for (d in docs) for (sec in d.sections) if (sec.title == "Assessment" || sec.title == "Results reviewed")
            sec.passages.find { says.containsMatchIn(it.text) && !Regex("""^\w+ .*\d""").containsMatchIn(it.text) && !it.text.startsWith("High blood pressure") }?.let { s.says = Says(it.text, d.date, ref(it)) }
    }
    return out.filter { it.points.isNotEmpty() }.map { Series(it.key, it.label, it.unit, it.range, it.points, it.says) }
}

// ---------- what is coming, and what to watch for ----------
private fun readUpcoming(all: List<Doc>, docs: List<Doc>, today: String): List<Upcoming> {
    val out = mutableListOf<Upcoming>()
    val visits = mutableListOf<Upcoming>()
    for (d in docs) for (s in d.sections) for (p in s.passages) {
        val coming = Regex("""^(?:next (?:visit|appointment|review)|follow[- ]?up|review)(?: on| date)?\s*[:\-]?\s*""", I).find(p.text)
        val day = coming?.let { c -> datesIn(p.text.drop(c.value.length), d.monthFirst).find { it.at == 0 }?.iso }
        if (day != null) {
            val note = s.passages.filter { it !== p && it.text.has("eat|water") }.joinToString(" ") { it.text }
            val title = "Visit to " + d.author.ifEmpty { d.org }
            visits.removeAll { it.title == title }
            visits += Upcoming("visit", title, human(day), day, (if (p.text.has("fasting blood test")) "With a fasting blood test. " else "") + note, ref(p))
        }
        Regex("""^Repeat in (\d+) months""").find(p.text)?.let {
            val at = addMonths(d.date, it.groupValues[1].toInt())
            out += Upcoming("eyes", "Eye screening", "Around " + human(at.take(7)), at, "Last one was ${human(d.date)}: ${lower(d.sections.find { x -> x.title == "Result" }?.passages?.firstOrNull()?.text ?: "")}", ref(p))
        }
    }
    // Each doctor may expect them. The next one is "the visit"; if none is ahead, the last one that was planned.
    val ahead = visits.filter { it.date >= today }.sortedBy { it.date }
    out += ahead.ifEmpty { visits.takeLast(1) }.mapIndexed { i, v -> if (i == 0) v else v.copy(id = "visit:${v.date}") }
    for (d in docs) for (s in d.sections) for (t in s.tables) {
        val due = t.header.indexOf("Next due")
        if (due < 0) continue
        for (r in t.rows) {
            val said = r.cells.getOrElse(due) { "" }.split(" ")
            val month = monthNumber(said[0])
            if (month == 0) continue
            out += Upcoming("vaccine-" + r.cells[0], r.cells[0].replaceFirst(Regex("^Influenza.*"), "Flu vaccine"), r.cells[due], "${said.getOrNull(1)}-${month.toString().padStart(2, '0')}-01", "Last given ${humanise(r.cells[1])}.", ref(s.passages.first { it.lines == r.lines }))
        }
    }
    // Mentioned but not given: an open loop that is easy to forget.
    val said = docs.passages()
    val missed = said.find { Regex("""^(\w+) vaccine was mentioned but not given""").containsMatchIn(it.text) }
    val later = said.lastOrNull { it.text.has("vaccine to be discussed at that visit") }
    val visit = out.find { it.id == "visit" }
    if (missed != null) {
        val name = missed.text.substringBefore(' ')
        val asked = later != null && visit != null
        out += Upcoming("pneumonia", "$name vaccine", if (asked) "Ask on ${visit.`when`}" else "Not given yet", visit?.date ?: "9999", "The ${name.lowercase()} vaccine has not been given. It was mentioned on ${human(docs.first { it.id == missed.docId }.date)}${if (asked) ", and is to be discussed at your visit on ${visit.`when`}" else ""}.", ref(later ?: missed))
    }
    // The leaflet says kidneys (blood and urine) once a year.
    val yearly = all.passages().find { Regex("""^Kidneys \(blood and urine\);.*Once a year""").containsMatchIn(it.text) }
    val urine = docs.lastOrNull { d -> d.sections.any { s -> s.passages.any { it.text.startsWith("Urine albumin") } } }
    if (yearly != null && urine != null) { val at = addMonths(urine.date, 12); out += Upcoming("urine", "Yearly urine test for kidneys", "Around " + human(at.take(7)), at, "The leaflet says once a year for most people. The last urine test in your papers is ${human(urine.date)}.", ref(yearly)) }
    return out.sortedBy { it.date }
}

private fun readWatches(passages: List<Passage>): List<Watch> = passages.withIndex().filter { (_, p) ->
    p.section.has("^Come back urgently") || p.text.has("^(Tell the clinic about|Report any|Seek help|Get medical help|Contact the clinic|See the clinic|Take something sugary)") || p.text.has("contact the clinic early")
}.map { (i, p) ->
    // "Contact the clinic if it does not" needs the sentence before it to make sense.
    val before = if (p.text.has("if it (does not|lasts)")) passages.getOrNull(i - 1) else null
    if (before != null) Watch("${before.text} ${p.text}", false, ref(p).copy(lines = before.lines + p.lines))
    else Watch(if (p.section.has("^Come back")) "${p.section} ${lower(p.text)}" else p.text, "${p.section} ${p.text}".has("urgent|at once|seek help sooner|get medical help"), ref(p))
}

/** The doctor's name at the foot of the paper is no allergy. */
private val SIGNED = Regex("""(?:^|\s)(?:Dr\b|(?:Electronically )?[Ss]igned\b|[A-Z][\w.]* (?:[A-Z][\w.]* )?[A-Z][\w.]+, (?:MD|MBBS|MS|RN)\b).*$""")
private fun readAllergies(docs: List<Doc>): List<Allergy> {
    val out = linkedMapOf<String, Allergy>()
    for (d in docs) for (s in d.sections) for (p in s.passages) {
        val said = if (s.title.has("^(known |drug )*allerg(y|ies)$")) p.text else Regex("""^(?:(?:known |drug )*allerg(?:y|ies)|allergic to)\s*[:\-]?\s+(.+)""", I).find(p.text)?.groupValues?.get(1) ?: continue
        for (one in said.replaceFirst(SIGNED, "").split(Regex(""",(?![^(]*\))|;(?![^(]*\))|\band\b(?![^(]*\))"""))) {
            val m = Regex("""^([A-Za-z ]+?)(?: \((.+)\))?\.?$""").find(one.trim()) ?: continue
            val name = m.groupValues[1]
            if (!"$name ".has("^(none|nil|no |not |nkda|nka)") && name.split(' ').size <= 4 && (out[name]?.reaction.isNullOrEmpty() || m.groupValues[2].has("anaphyla"))) out[name] = Allergy(name, m.groupValues[2], ref(p))
        }
    }
    return out.values.toList()
}
