package app.medsis.rules

/** Port of the body part of src/shared/summary.ts: what is known about each organ. */
/** Which way it went. "Above range" beside a falling number would otherwise read as a rise. */
fun moved(a: Point, b: Point): String { val n = (b.value - a.value).takeIf { it != 0.0 } ?: ((b.value2 ?: 0.0) - (a.value2 ?: 0.0)); return if (n < 0) "down from" else if (n > 0) "up from" else "the same as" }
fun shown(p: Point) = if (p.value2 != null) "${num(p.value)}/${num(p.value2)}" else num(p.value)

/** The latest value beside the laboratory's own range. Null when the paper gives no range. */
fun against(s: Series): String? {
    val v = s.points.last().value
    val n = Regex("""[\d.]+""").findAll(s.range).mapNotNull { it.value.toDoubleOrNull() }.toList()
    return when {
        n.isEmpty() -> null
        s.range.startsWith("below") -> if (v < n[0]) "Inside" else "Higher"
        s.range.startsWith("above") -> if (v > n[0]) "Inside" else "Lower"
        v < n[0] -> "Lower"
        v > (n.getOrNull(1) ?: Double.POSITIVE_INFINITY) -> "Higher"
        else -> "Inside"
    }
}
private class Limit(val unit: String, val low: Double? = null, val high: Double, val high2: Double = Double.POSITIVE_INFINITY)
/** Commonly used laboratory alert limits. General, not from the papers. */
private val ALERT = mapOf("glucose" to Limit("mg/dL", 54.0, 400.0), "potassium" to Limit("mmol/L", 2.5, 6.0), "hb" to Limit("g/dL", 7.0, 20.0), "bp" to Limit("mmHg", null, 180.0, 120.0))
/** Good, higher, lower, or far enough out that a laboratory would phone. */
fun mark(s: Series): Mark? {
    val p = s.points.last()
    val a = ALERT[s.key]?.takeIf { it.unit == s.unit }
    if (a != null && (p.value >= a.high || (p.value2 ?: 0.0) >= a.high2)) return Mark("Higher", true)
    if (a?.low != null && p.value <= a.low) return Mark("Lower", true)
    return against(s)?.let { Mark(it, false) }
}

/** An illness named in the papers: what, when, and where it says so. From suggest in src/main/history.ts. */
private fun illnesses(docs: List<Doc>) = docs.flatMap { d -> d.sections.flatMap { s -> s.passages.flatMap { p ->
    val month = human(d.date.take(7))
    listOfNotNull(
        if (s.title == "Diagnosis") Triple(p.text.removeSuffix("."), month, ref(p)) else null,
        if (p.text.startsWith("Type 2 diabetes, newly")) Triple("Type 2 diabetes", "found $month", ref(p)) else null,
        if (p.text == "High blood pressure." && s.title == "Assessment") Triple("High blood pressure", "found $month", ref(p)) else null,
    )
} } }

fun spots(r: Record, docs: List<Doc>, today: String): List<Spot> {
    class At(val d: Doc, val title: String, val p: Passage)
    val passages = docs.filter { it.personal }.sortedBy { it.date }.asReversed().flatMap { d -> d.sections.flatMap { s -> s.passages.map { At(d, s.title, it) } } }
    val out = mutableListOf<Spot>()
    fun put(id: String, label: String, vararg keys: String, always: Boolean = true) {
        val all = r.series.filter { it.key in keys }
        val odd = all.find { s -> mark(s)?.let { it.`is` != "Inside" } ?: false }
        val x = odd ?: all.firstOrNull() ?: return
        if (!always && odd == null) return
        val a = x.points.first()
        val b = x.points.last()
        out += Spot(id, if (keys.size > 1) "$label, ${lower(x.label.replaceFirst(Regex(""" \(.*"""), ""))}" else label, "${shown(b)} ${x.unit}", (if (a !== b && shown(a) != shown(b)) "${moved(a, b)} ${shown(a)}, " else "") + ago(b.date, today), x, listOf(b.ref), mark(x))
    }
    passages.find { Regex("eye|retin", I).containsMatchIn(it.d.title) && it.title.startsWith("result", true) }?.let { out += Spot("eyes", "Eyes", it.p.text.removeSuffix("."), ago(it.d.date, today), refs = listOf(ref(it.p))) }
    put("thyroid", "Thyroid", "tsh", always = false)
    illnesses(docs).find { Regex("chest infection|pneumonia|lung|asthma|bronch|copd|tubercul", I).containsMatchIn(it.first) }?.let { (what, since, ref) -> out += Spot("lungs", "Lungs", what, fromToday(since, today), refs = listOf(ref)) }
    put("heart", "Blood pressure", "bp"); put("liver", "Liver", "alt", always = false); put("sugar", "Blood sugar (HbA1c)", "hba1c")
    if (out.none { it.id == "sugar" }) put("sugar", "Blood sugar", "glucose")
    put("fats", "LDL cholesterol", "ldl"); put("kidneys", "Kidneys", "creatinine", "egfr", "urine", "potassium")
    passages.find { Regex("""^Feet\b""").containsMatchIn(it.p.text) && ":" in it.p.text }?.let { out += Spot("feet", "Feet", Regex(""":\s*([^;]+)""").find(it.p.text)!!.groupValues[1].trim().removeSuffix("."), ago(it.d.date, today), refs = listOf(ref(it.p))) }
    return out
}

/** Tests that speak for one organ. Shown only when out of the paper's range, like the thyroid and the liver. */
private val TESTS = listOf("blood" to listOf("hb", "ferritin", "platelets"), "bones" to listOf("vitd", "calcium"), "joints" to listOf("uric"), "nerves" to listOf("b12"), "prostate" to listOf("psa"), "liver" to listOf("bilirubin", "ast"))
/** An illness the doctor wrote as a diagnosis, and where it sits. */
private val ILLNESS = listOf(
    "brain" to """\bstroke|\btia\b|migraine|epilep|seizure|parkinson|dementia|alzheimer""", "ears" to """\bear infection|otitis|hearing loss|tinnitus|vertigo""", "teeth" to """\bdental|\btooth|\bteeth|gingivitis|periodont""",
    "eyes" to "cataract|glaucoma|retinopathy|conjunctivitis", "thyroid" to "thyroid", "heart" to "heart (failure|attack|disease)|coronary|angina|myocardial|atrial fib", "lungs" to "asthma|copd|bronchi|pneumonia|tubercul|chest infection",
    "stomach" to """\bgastritis|(peptic|gastric|duodenal|stomach) ulcer|acid reflux|\bgerd\b|dyspepsia|h\.? ?pylori""", "gut" to """colitis|crohn|irritable bowel|\bibs\b|constipation|gastroenteritis|diarrh|diverticul|appendic|ha?emorrhoid|typhoid|c(o)?eliac""",
    "liver" to "fatty liver|hepatitis|cirrhosis|jaundice", "gall" to "gall ?(stone|bladder)|cholelith|cholecyst", "spleen" to "splenomegaly|spleen", "kidneys" to "kidney|nephr|renal", "bladder" to """urinary (tract )?infection|\buti\b|cystitis|incontinence|overactive bladder""",
    "prostate" to """prostat|\bbph\b""", "womb" to """fibroid|endometri|\bpcos\b|polycystic ovar|ovarian|\buter(us|ine)""", "bones" to "osteopor|osteopenia|fracture|rickets|osteomalacia", "joints" to """arthritis|\bgout|osteoarth|frozen shoulder|spondyl""",
    "blood" to """an(a)?emia|iron deficiency|thalass|leuka?emia|dengue|malaria""", "nerves" to "neuropath|sciatica|neuralgia|carpal tunnel", "skin" to """eczema|psoriasis|dermatitis|cellulitis|scabies|fungal|urticaria""", "feet" to "foot ulcer|diabetic foot",
).map { (id, re) -> id to Regex(re, I) }
/** "No retinopathy" and "risk of stroke" are not illnesses she has. */
private val NOT_SAID = Regex("""\b(no|not|non|without|denies|never|negative|normal|exclude[ds]?|ruled out|unlikely|risk|prevent\w*|screen\w*|if|may|might|family|possible|suspected|query)\b|\?""", I)
private val DIAGNOSIS = Regex("^(provisional |final |principal )?(diagnos[ie]s|assessment|impression)$", I)

/** The other organs, as at the end of the spots in src/shared/summary.ts. Never replaces what `spots` found. */
fun moreSpots(r: Record, docs: List<Doc>, today: String, have: List<Spot>): List<Spot> {
    val out = mutableListOf<Spot>()
    fun free(id: String) = (have + out).none { it.id == id }
    for ((id, keys) in TESTS) if (free(id)) {
        val x = keys.firstNotNullOfOrNull { k -> r.series.find { s -> s.key == k && mark(s).let { it != null && it.`is` != "Inside" } } } ?: continue
        val b = x.points.last()
        out += Spot(id, x.label, "${shown(b)} ${x.unit}".trim(), ago(b.date, today), x, listOf(b.ref), mark(x))
    }
    val said = docs.filter { it.personal }.sortedBy { it.date }.asReversed().flatMap { d -> d.sections.filter { DIAGNOSIS.matches(it.title.trim()) }.flatMap { s -> s.passages.map { d to it } } }
    for ((id, re) in ILLNESS) if (free(id)) {
        // Each part of a sentence for itself: "Gastritis. No ulcer."
        val hit = said.firstNotNullOfOrNull { (d, p) -> p.text.split(Regex("""[.;,]\s+|\.$""")).find { re.containsMatchIn(it) && !NOT_SAID.containsMatchIn(it) }?.let { Triple(d, p, it.trim()) } } ?: continue
        out += Spot(id, "Named in your papers", hit.third.replaceFirstChar(Char::uppercase), ago(hit.first.date, today), refs = listOf(ref(hit.second)))
    }
    return out
}
