package app.medsis.rules

/**
 * What Medsis says to something she asked aloud. Rules only: every answer is read from her papers, and what they do not say is not guessed.
 * Danger is looked at first, with the guards of `danger` in src/main/companion.ts.
 */
enum class Act { /** Only words. */ SAY, /** She feels something: write it down and open its page. */ TELL, /** She asked for help. */ HELP, /** Pain without a place: the body to point at. */ WHERE, /** Someone to listen. */ LISTEN, /** Offer the page with the numbers. */ CALL, /** Offer to put it on the list for the doctor. */ DOCTOR,
    /** Saved at once, and can be undone: a feeling, doses ticked, a number measured, how Medsis looks. */ MOOD, TICK, READING, LOOK, /** Asked first: a reminder, a message to one of her people. */ REMIND, NOTE, /** Another page. */ OPEN, /** One of her people's numbers. */ DIAL }
data class Reply(val text: String, val act: Act = Act.SAY, /** Answers to tap: what stands there, and what it says for her. */ val quick: List<Pair<String, String>> = emptyList(), /** What the act needs, parts joined by "|". */ val what: String = "", /** A question to her, so Medsis listens again. */ val asks: Boolean = false, val urgent: Boolean = false,
    /** The rules are not sure, so the AI may sort it. */ val open: Boolean = false, /** Small talk: the AI may say it in its own words. */ val chat: Boolean = false, /** In the AI's own words. */ val free: Boolean = false)
/** What can be asked about. */
class Known(val record: Record, val docs: List<Doc>, val spots: List<Spot>, val report: Report, val slots: List<DoseSlot>, val goals: List<Goal>, val day: Day, val at: String, val name: String = "", val mood: String = "", val contacts: List<Contact> = emptyList()) { val today get() = at.take(10) }

internal val QUESTION = Regex("""\?\s*$|^(what|when|why|who|which|where|how|is|are|am|do|does|did|can|could|should|will|was|were|have i|has)\b""", I)
internal val PAST = Regex("""^(did|was|were|why (did|was)|when (did|was)|what (did|was|happened)|have i ever)\b|\b(in|last|since) (january|february|march|april|may|june|july|august|september|october|november|december|year|month)\b|\b(months?|years?) ago\b|\bin (19|20)\d\d\b""", I)
internal val OTHERS = Regex("""\bmy (mother|father|mum|mom|dad|brother|sister|son|daughter|husband|wife|grand\w+|aunt|uncle|cousin|friend|neighbou?r|aama|ama|buwa|baba|dai|didi|bhai|bahini|cat|dog)('?s)?\b""", I)
private val GONE = Regex("""\b(gone|went away|stopped|better now|is better|no more|over now|passed|finished)\b""", I)
private val HELP = Regex("""^(please )?(help me|help|i need help|i need an? (ambulance|doctor) now|emergency|call (an |the )?ambulance|sos|(help,? )?(i think )?i('?m| am) dying)( now| please)?[!. ]*$""", I)
private val DECIDE = Regex("""\b(should i|can i|could i|may i|is it (ok|okay|safe|fine)( for me)? to|do i (need|have) to)\b.*\b(stop|skip|take|taking|change|double|increase|reduce|start|miss|halve|cut|use|mix|quit)\b""", I)
/** Medicines that sound alike. One is never turned into another. */
private val ALIKE = (PURPOSE.keys + listOf("Prednisone", "Prednisolone", "Hydralazine", "Hydroxyzine", "Clonidine", "Clonazepam", "Glipizide", "Glyburide", "Lovastatin", "Pravastatin", "Candesartan", "Irbesartan", "Ampicillin", "Nifedipine", "Felodipine", "Nimodipine", "Cilnidipine")).map { it.lowercase() }.toSet()

/** "loss artin" is losartan: speech is written down by its sound. Only names from her own papers, and only from seven letters on. */
fun medicineIn(said: String, mine: List<String>): String? {
    val words = Regex("""[\p{L}]+""").findAll(said.lowercase()).map { it.value }.toList()
    mine.find { m -> m.lowercase().let { n -> if (' ' in n) n in words.joinToString(" ") else n in words } }?.let { return it }
    for (n in 1..3) for (w in words.windowed(n)) {
        if (w.any { it in ALIKE }) continue
        val heard = w.joinToString("")
        if (heard.length >= 7) mine.filter { it.length >= 7 }.minByOrNull { apart(heard, it.lowercase()) }?.takeIf { apart(heard, it.lowercase()) <= 2 }?.let { return it }
    }
    return null
}
private fun apart(a: String, b: String): Int {
    var row = IntArray(b.length + 1) { it }
    for (i in 1..a.length) { val next = IntArray(b.length + 1); next[0] = i; for (j in 1..b.length) next[j] = minOf(row[j] + 1, next[j - 1] + 1, row[j - 1] + if (a[i - 1] == b[j - 1]) 0 else 1); row = next }
    return row[b.length]
}

private fun doctor(docs: List<Doc>) = docs.lastOrNull { it.personal && it.author.isNotEmpty() && Regex("visit|prescription|letter|consult|opd", I).containsMatchIn(it.title) }?.author ?: "your doctor"
private fun first(s: String) = s.replaceFirstChar { it.uppercase() }
private fun sentence(s: String) = first(s.trim()).let { if (it.last() in ".!?") it else "$it." }

/** A result, which way it went, and how it stands beside the paper's own range. Nothing is called good or bad without one. */
private fun result(s: Series, today: String): String {
    val a = s.points.first(); val b = s.points.last(); val m = mark(s)
    return "${s.label.replace(Regex(""" \(.*"""), "")}: ${shown(b)} ${s.unit}, ${ago(b.date, today)}." +
        (if (m == null) "" else if (m.`is` == "Inside") " In the range on the paper." else if (m.`is` == "Higher") " Above the range on the paper." else " Below the range on the paper.") +
        (if (a !== b && shown(a) != shown(b)) " It was ${shown(a)} before." else "") + if (m?.critical == true) " That is far out. Please call your doctor today." else ""
}
private val ASKED_OF = listOf(
    """fasting""" to listOf("glucose"), """sugar|glucose|diabet|a1c|सुगर|चिनी""" to listOf("hba1c", "glucose"), """pressure|\bbp\b|प्रेसर""" to listOf("bp"), """cholesterol|\bldl\b|\bfat|कोलेस्ट्रोल""" to listOf("ldl", "total"),
    """kidney|creatinine|मिर्गौला""" to listOf("creatinine", "egfr"), """liver|कलेजो""" to listOf("alt"), """thyroid|थाइराइड""" to listOf("tsh"), """h(a)?emoglobin|रगत""" to listOf("hb"), """weigh|तौल""" to listOf("weight"), """potassium""" to listOf("potassium"),
).map { (re, keys) -> Regex(re, I) to keys }
private val PLACED = listOf("""\b(eyes?|sight|vision)\b|आँखा""" to "eyes", """\b(feet|foot)\b|खुट्टा""" to "feet", """\blungs?\b|फोक्सो""" to "lungs").map { (re, id) -> Regex(re, I) to id }

fun reply(said: String, k: Known): Reply {
    val q = said.trim()
    fun has(re: String) = Regex(re, I).containsMatchIn(q)
    if (q.none { it.isLetterOrDigit() }) return Reply("I didn't hear you. Please try again.")
    val asks = QUESTION.containsMatchIn(q); val others = OTHERS.containsMatchIn(q)

    // 1. Danger, before anything else.
    if (dark(q)) return Reply("I am so sorry it hurts this much. You don't have to be alone with it. Please call one of these people now.", Act.LISTEN)
    if (HELP.matches(q)) return Reply("Please call now. The numbers are here.", Act.HELP)
    if (!PAST.containsMatchIn(q)) {
        val signs = symptomsIn(q, k.record.watches, k.docs.passages())
        val danger = signs.any { isDanger(it.name) }
        if (danger && (asks || others)) return Reply("If this is happening now, please call. Don't wait for an answer from me.", Act.CALL)
        if (signs.isNotEmpty() && !asks && !others && (danger || !GONE.containsMatchIn(q))) return Reply(if (signs.any { it.name == "Took too many tablets" }) "Please call now, and don't take any more tablets." else if (signs[0].urgent) "${signs[0].name} can be serious. Please call now. Don't wait, and don't go alone." else "I am sorry. I wrote it down for your doctor.", Act.TELL)
        if (signs.isNotEmpty() && !asks && !others) return Reply("I am glad it has stopped. If it comes back, tell me.")
        if (!asks && !others && has("""^(i have|i feel|i am in|i'?m in|there is|it is|i'?ve got)? ?(a |some |much |bad |strong |a lot of |a bit of |so much )*(pain|aches?|hurting)( somewhere| in my body| all over| now| today| again)*[!. ]*$|^(something|somewhere|it|my body|everything) (really )?(hurts?|aches?|is hurting|is aching)( me| now| today| a lot| so much)*[!. ]*$|^i'?m hurting[!. ]*$|दुख्यो|दुखिरह|दुख्छ""")) return Reply("I am sorry. Show me where it hurts.", Act.WHERE)
    }
    val penicillin = penicillinIn(q); val allergic = k.record.allergies.any { it.name.contains("penicillin", true) }
    if (penicillin != null && allergic && !penicillin.startsWith("penicillin", true)) return Reply("Please don't take ${penicillin.lowercase()} before you speak to a doctor or pharmacist. It is in the penicillin family, and you are allergic to penicillin.", Act.DOCTOR)
    val unsure = Reply("Your papers don't say, so I won't guess. Shall I put it on your list for the doctor?", Act.DOCTOR, open = true)
    chat(q, k)?.let { return it }
    if (others) return Reply("I only know your own papers. I can't answer for someone else.", open = true)

    // 3. Her medicines. Whether to take, stop or change one is never for Medsis to say.
    val dr = doctor(k.docs)
    val medicine = medicineIn(q, k.record.medicines.map { it.name })?.let { n -> k.record.medicines.first { it.name == n } }
    val about = medicine?.let { m ->
        val amount = dose(m.mg, m.how)
        if (m.status == "current") "You take ${m.name}, $amount." + (m.oldDoses.lastOrNull()?.let { " Before that it was ${num(it.mg)} mg." } ?: "") + (if (has("""what.*for\b|why""") && m.purpose.isNotEmpty()) " In general it is ${m.purpose}." else "")
        else "${m.name} was ${m.status} ${ago(m.since, k.today)}. It is not one of your medicines now."
    }
    if (DECIDE.containsMatchIn(q)) return Reply("That is a decision for $dr, not for me." + (about?.let { " $it" } ?: ""), Act.DOCTOR)
    if (about != null) return Reply(about)
    if (has("""\bnext\b.*(tablet|medicine|pill|dose|meds)|what (should|do|must) i (take|do) (now|next|today)|(when|what time).*(tablet|medicine|pill|dose|meds)|left (for )?today|अब.*(औषधि|खान)""")) return Reply(next(k))
    if (has("""\b(tablets?|medicines?|medications?|pills?|meds)\b|औषधि""")) return Reply(if (k.report.takes.isEmpty()) "None of your papers lists a medicine yet." else "You take ${k.report.takes.size} ${if (k.report.takes.size == 1) "medicine" else "medicines"}. " + k.report.takes.joinToString(" ") { sentence(it.text) })
    if (has("""allerg|एलर्जी""")) return Reply(if (k.report.allergies.isEmpty()) "Your papers name no allergy. That does not mean you have none." else k.report.allergies.joinToString(" ") { "You are allergic to ${lower(it.text)}." })

    // 4. What is coming.
    val visit = k.record.upcoming.find { it.id == "visit" && it.date >= k.today }
    if (visit != null && has("""\b(eat|food|drink|fast|fasting)\b.*\b(test|visit|blood)|\b(test|visit)\b.*\b(eat|fast)""")) fastingHours(visit)?.let { return Reply("Do not eat for $it hours before the blood test on ${human(visit.date, false)}.") }
    for ((re, id) in listOf("""eye.*(check|screen|test|appointment|next)|next.*eye""" to "eyes", """pneumonia.*vaccin""" to "pneumonia", """flu|influenza|vaccin""" to "vaccine", """urine""" to "urine")) if (has(re)) k.record.upcoming.find { it.id.startsWith(id) }?.let { return Reply("${it.title}: ${lower(it.`when`)}.") }
    if (has("""\b(visit|appointment|see (the|my) doctor|doctor|check-?up|clinic)\b|डाक्टर""") && !has("""\bname\b|\bwho\b""")) return if (visit == null) unsure else Reply("Your ${lower(visit.title)} is on ${human(visit.date)}, ${ago(visit.date, k.today)}.")
    if (has("""\bwho\b.*doctor|doctor.*name""") && dr != "your doctor") return Reply("Your doctor is ${dr.trimEnd('.')}.")

    // What a word means, and how to do something, stands in the leaflets.
    if (has("""\bmeans?\b|look after|leaflet|^how (do|should|can) i\b""")) inPapers(q.replace(Regex("""\bleaflet\b""", I), ""), k.docs, true)?.let { return Reply(it) }

    // 5. Results.
    for ((re, keys) in ASKED_OF) if (re.containsMatchIn(q)) keys.firstNotNullOfOrNull { key -> k.record.series.find { it.key == key } }?.let { s ->
        val home = k.report.home.find { it.text.startsWith(if (s.key == "bp") "Blood pressure" else if (s.key == "weight") "Weight" else if (s.key == "hba1c" || s.key == "glucose") "Blood sugar" else "-") }
        return Reply(result(s, k.today) + (home?.let { " At home: ${lower(it.text)}, ${it.more}." } ?: ""))
    }
    if (has("""\b(steps?|walked)\b""")) return Reply(k.day.answers["steps"]?.let { "You walked ${"%,d".format(java.util.Locale.US, it.toInt())} steps today." } ?: "I can't count your steps yet.")
    for ((re, id) in PLACED) if (re.containsMatchIn(q)) k.spots.find { it.id == id }?.let { return Reply("${it.label}: ${lower(it.value)}, ${it.more}.") }

    // 6. How she is, and how to live with it.
    if (has("""\b(condition|illness|disease|diagnos\w*|what do i have)\b|how am i\b|how('?s| is) my health|my health|am i (ok|okay|fine|well|healthy|getting better|better)|how (have|did) i (been|do)|\bresults?\b|overall|summary|कस्तो छ|अवस्था|स्वास्थ्य""")) return Reply(overall(k))
    if (has("""how many.*(done|left)|goals?|what.*(do|left).*today|आज""")) return Reply(next(k))
    val live = listOf("""sugar|sweet|tea|food|eat|diet|drink""" to """sugar|sweet|salt|greens|vegetable|food""", """walk|exercise|sport|active""" to """walk|exercise|active""", """salt|pickle|noodle""" to """salt""").firstOrNull { has(it.first) }
    if (live != null) k.report.advice.filter { Regex(live.second, I).containsMatchIn(it.fact.text) }.take(2).takeIf { it.isNotEmpty() }?.let { l -> return Reply("Your papers say: " + l.joinToString(" ") { sentence(it.fact.text) }) }
    inPapers(q, k.docs)?.let { return Reply(it) }
    // Only something about her health is a question for the doctor.
    return if (has(HEALTHY)) unsure else Reply("That one is outside what I know. I am good with your health, your papers, your tablets and your family.", open = true)
}
private const val HEALTHY = """\b(doctors?|clinic|hospital|medicines?|tablets?|pills?|dose|pain|hurts?|aches?|sick|ill|illness|disease|infection|blood|tests?|results?|sugar|pressure|cholesterol|heart|liver|kidneys?|lungs?|thyroid|eyes?|feet|foot|skin|stomach|throat|ears?|teeth|bones?|diabet\w*|allerg\w*|vaccin\w*|operation|surgery|treatment|symptoms?|healthy?|diet|food|eat|drink|sleep|pregnan\w*|cancer|fever|cough|urine|weight|visit|appointment|papers?|reports?)\b|औषधि|डाक्टर|रिपोर्ट"""

/** What is due, what comes after it, and how far the day is. */
internal fun next(k: Known): String {
    val open = k.slots.map { it to offer(it, k.day, k.at) }
    fun at(s: DoseSlot) = "${list(s.medicines)} at ${clock12(s.time)}"
    val now = open.find { it.second == Offer.TAKE }?.first
    val missed = open.filter { it.second == Offer.MISSED }.map { it.first }
    val later = open.find { it.second == Offer.SOON || it.second == Offer.WAIT }?.first
    val left = k.goals.filter { it.slots.isEmpty() && !isDone(it, k.day) }
    return listOfNotNull(now?.let { "Now: ${at(it)}." }, missed.firstOrNull()?.let { "Missed: ${at(it)}." }, later?.let { "Next: ${at(it)}." },
        if (now == null && later == null && missed.isEmpty() && k.slots.isNotEmpty()) "All your medicines are done for today." else null,
        left.firstOrNull()?.let { "Still to do: ${lower(it.title)}." }).joinToString(" ").ifEmpty { "Nothing is left for today." }
}
/** The whole of it in a few breaths: what waits for a doctor, what she has, how the numbers stand, and today. */
private fun overall(k: Known): String {
    val urgent = k.report.attention.find { it.urgent }?.let { "First: ${lower(it.text)}. Please speak to a doctor about it." }
    // A diagnosis from a stay in hospital may be long over, so it is never said as if she had it now.
    val (stays, once) = k.report.conditions.distinctBy { it.text }.partition { it.own || it.more.startsWith("found") || it.more.isEmpty() }
    val has = stays.take(3).takeIf { it.isNotEmpty() }?.let { l -> "Your papers name ${list(l.map { lower(it.text) })}." }
    val before = once.take(2).map { "Written ${it.more}: ${lower(it.text)}." }.takeIf { it.isNotEmpty() }?.joinToString(" ")
    val judged = k.spots.mapNotNull { s -> s.series?.let { x -> mark(x)?.let { s to it } } }
    fun names(l: List<Pair<Spot, Mark>>) = list(l.map { lower(it.first.label.substringBefore(" (").substringBefore(",")) }.distinct())
    val high = judged.filter { it.second.`is` == "Higher" }; val low = judged.filter { it.second.`is` == "Lower" }; val fine = judged.filter { it.second.`is` == "Inside" }
    val far = judged.any { it.second.critical }
    val done = k.goals.count { isDone(it, k.day) }
    return listOfNotNull(urgent, has, if (high.isEmpty()) null else "Above the range: ${names(high)}.", if (low.isEmpty()) null else "Below the range: ${names(low)}.", if (fine.isEmpty()) null else "In range: ${names(fine)}.",
        if (far) "One result is far out. Please call your doctor today." else null, before, if (k.goals.isEmpty()) null else "$done of ${k.goals.size} done today.").joinToString(" ").ifEmpty { "I have no papers of yours yet. Add one, and I can tell you more." }
}
