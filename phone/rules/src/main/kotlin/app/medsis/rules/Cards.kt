package app.medsis.rules

/**
 * What Medsis brings up by itself on Today, besides the goals: one at a time, in order of importance.
 * From cards in src/main/care.ts, with the same keys and answers, so something answered on the laptop is not asked again here.
 */
data class Card(val key: String, /** urgent, check, note or "" */ val level: String, val title: String, val detail: String, val answers: List<Pair<String, String>>, val refs: List<Ref> = emptyList(), val emergency: Boolean = false, val go: String = "")

private val OK = "ok" to "OK"
private val TEST_TIMES = listOf("08:00", "09:00", "10:00", "11:00")
/** `now` is local time, "2026-12-29T10:00". `closed`: disagreements the doctor has already heard about. */
fun cards(r: Record, alerts: List<Alert>, episodes: List<Episode>, own: List<Reminder>, advice: List<Advice>, answers: Map<String, Answer>, closed: Set<String>, checkins: Boolean, now: String, entries: List<Entry> = emptyList()): List<Card> {
    val day = now.take(10)
    val clock = minutes(now.substring(11, 16))
    val out = mutableListOf<Card>()
    fun hidden(key: String) = answers[key]?.let { if (it.answer.startsWith("later:")) now < it.answer.drop(6) else true } ?: false
    fun add(c: Card) { if (!hidden(c.key)) out += c }

    val due = episodes.filter { it.over == null && it.checkAt != null && it.checkAt <= now }
    fun lookIn(urgent: Boolean) { for (e in due) if (e.urgent == urgent) add(Card("check:${e.id}:${e.checkAt}", if (urgent) "urgent" else "", "How are you now?", "${e.what}, ${human(e.at.take(10), false)} at ${clock12(e.at.drop(11))}", listOf("gone" to "All gone", "still" to "Still there", "worse" to "Worse"), emergency = urgent)) }
    lookIn(true)
    for (e in episodes) if (e.urgent && e.over != null && "doctor" !in e.answers && "mistake" !in e.answers && daysBetween(e.over.take(10), day) < 7) add(Card("doctor:${e.id}", "check", "Did a doctor hear about this?", "${e.what}, ${human(e.at.take(10), false)}. It is on your Summary.", listOf("yes" to "Yes", "notyet" to "Not yet")))
    for (g in forDoctor(episodes, day)) { val n = g.episodes.count { daysBetween(it.at.take(10), day) < 7 }; if (!g.urgent && n >= 3) add(Card("often:${g.what}:${g.episodes.size}", "check", "${g.what}: $n times this week", "Please phone the clinic instead of waiting for your visit.", listOf(OK))) }
    // While a check is waiting, its warning does not say the same thing twice.
    val followed = due.mapNotNull { it.entryId }.toSet()
    // "Take something sugary" is for the day it was measured, not for the days after. It stays on "About me".
    val old = entries.filter { it.category == "reading" && (it.data["when"] ?: "").let { w -> w.isNotEmpty() && w < day } }.map { it.id }.toSet()
    fun warn(level: String) { for (a in alerts) if (a.level == level && a.refs.none { it.kind == "you" && (it.entryId in followed || (level == "urgent" && it.entryId in old)) }) add(Card("alert:${a.title}${if (level == "urgent") ":$day" else ""}", level, a.title, a.body, listOf(OK), a.refs, a.emergency == true)) }
    warn("urgent"); lookIn(false); warn("check")
    for (o in own) if (if (o.date == "daily") clock >= minutes(o.time) else "${o.date}T${o.time}" <= now) add(Card("own:${o.id}:${if (o.date == "daily") day else o.date}", "", o.text, "You asked me to remind you", listOf("done" to "Done", "later" to "Later")))
    for (u in r.upcoming) {
        if (u.date.length != 10) continue
        val left = daysBetween(day, u.date)
        if (u.id == "visit") {
            when (left) {
                0 -> add(Card("visit:${u.date}:day", "", "Your visit is today", "${u.note} Bring all your medicines.", listOf(OK), listOf(u.ref), go = "questions"))
                1 -> add(Card("visit:${u.date}:eve", "", "Your visit is tomorrow", "${u.note} Bring all your medicines.", listOf(OK), listOf(u.ref), go = "questions"))
                in 2..7 -> add(Card("visit:${u.date}:week", "", "$left days until your visit", human(u.date), listOf(OK), listOf(u.ref), go = "questions"))
                in -14..-1 -> add(Card("visit:${u.date}:after", "", "How was your visit?", "Write down what the doctor said, or add the new paper.", listOf(OK), go = "questions"))
            }
            val at = answers["test:${u.date}"]?.answer
            val food = fasting(u, at)
            if (food != null && left in 1..7) add(Card("test:${u.date}", "", "What time is your blood test?", "You can't eat for ${food.hours} hours before it. I will remind you.", TEST_TIMES.map { it to clock12(it) } + ("unknown" to "Not sure"), listOf(u.ref)))
            if (food != null && ((left == 1 && clock >= 18 * 60) || (left == 0 && now.drop(11) < (if (food.stop != null) at!! else "10:00")))) add(Card("nofood:${u.date}:$left", "check", food.line, "For your blood test ${if (left == 1) "tomorrow" else "today"}", listOf(OK), listOf(u.ref)))
        } else if (u.id != "pneumonia" && left in -30..14) add(Card("due:${u.id}:${u.date}", "", "${u.title} is due", u.`when`, listOf("remind" to "Remind me to call", OK), listOf(u.ref)))
    }
    for (d in r.disagreements) if (d.id !in closed) add(Card("conflict:${d.id}", "check", d.title, if (d.b.text == "Stopped") "It was stopped. Do not go by the paper that still lists it." else "Go by this one: ${d.b.text}.", listOf(OK), listOf(d.settledBy), go = "medicines"))
    if (checkins) {
        val asked = answers.any { (k, a) -> k.startsWith("q:") && a.at.take(10) == day }
        if (!asked) advice.filter { it.kind == "job" && it.done != true }.map { Card("q:job:${it.id}", "", it.text.removeSuffix("."), "${it.by} asked for this, ${ago(it.date, day)}. Is it done?", listOf("done" to "Yes, done", "later" to "Not yet"), listOf(it.refs[0])) }.find { !hidden(it.key) }?.let { out += it }
    }
    return out
}
/**
 * One card for each person who shares with her and has a danger sign that is not answered, or else an urgent alert that she has not opened today. Danger signs first.
 * Kept apart from her own cards. The names in the map: where on the family page they are. `seen`: person and title of an alert.
 */
fun theirCards(updates: Map<String, Update>, today: String, seen: (String, String) -> Boolean): List<Card> {
    fun card(to: String, u: Update, what: String, detail: String) = Card("theirs:$to:$what", "urgent", "${u.from} has a warning sign", detail, emptyList(), go = "family:$to")
    val danger = updates.mapNotNull { (to, u) -> u.dangers().filter { it.reply.isEmpty() }.maxByOrNull { it.at }?.let { Triple(to, u, it) } }.sortedByDescending { it.third.at }
    return danger.map { (to, u, e) -> card(to, u, "${e.id}", e.what + (if (e.at.take(10) == today) "" else ", ${human(e.at.take(10), false)}") + " at ${clock12(e.at.drop(11))}") } +
        (updates - danger.map { it.first }.toSet()).mapNotNull { (to, u) -> u.urgent().find { !seen(to, it.title) }?.let { card(to, u, it.title, it.title) } }
}
class Fast(val hours: Int, val stop: String?, val line: String)
/** A blood test on an empty stomach. `at` is the time she gave, because the papers never say it. */
fun fasting(u: Upcoming, at: String?): Fast? {
    val hours = fastingHours(u) ?: return null
    val stop = at?.takeIf { Regex("""\d\d:\d\d""").matches(it) }?.let { "${((it.take(2).toInt() + 24 - hours) % 24).toString().padStart(2, '0')}:${it.drop(3)}" }
    return Fast(hours, stop, (if (stop != null) "Nothing to eat after ${if (stop == "00:00") "midnight" else clock12(stop)}." else "Nothing to eat for $hours hours before the test.") + if (u.note.contains("water is allowed", true)) " Water is allowed." else "")
}
/** What to answer to a tap on a card, and what is kept: "later" comes back after a while. */
fun kept(key: String, answer: String, now: String): String = when {
    key.startsWith("q:job:") && answer != "done" -> "later:${plusMinutes(now, 7 * 24 * 60)}"
    answer == "later" -> "later:${plusMinutes(now, 20)}"
    key.startsWith("doctor:") && answer != "yes" -> "later:${plusMinutes(now, 180)}"
    else -> answer
}

/** One small question a day, when nothing else is left, as on the laptop and with its keys. Only what she alone can know: never what a paper says or a doctor should settle. */
fun smallQuestion(answers: Map<String, Answer>, entries: List<Entry>, strips: Int, contacts: Int, visit: Boolean, today: String): Card? {
    if (answers.any { (k, a) -> k.startsWith("q:") && a.at.take(10) == today }) return null
    val month = today.take(7)
    fun ask(key: String, title: String, yes: String, go: String) = Card("q:$key", "", title, "", listOf("no" to "No", "yes" to yes), go = go)
    return listOfNotNull(
        if (strips == 0) ask("strips", "Any old tablet strips at home?", "Yes, sort them", "strips") else null,
        if (contacts == 0) ask("family", "Who helps look after you?", "Add someone", "family").copy(answers = listOf("no" to "Nobody now", "yes" to "Add someone")) else null,
        if (entries.none { it.category == "medicine" }) ask("remedy", "Do you take any herbs, teas or shop tablets?", "Yes, tell you", "takes") else null,
        if (entries.none { it.category == "reading" && daysBetween((it.data["when"] ?: it.createdAt).take(10).ifEmpty { today }, today) < 30 }) ask("reading:$month", "Did you measure your blood pressure at home?", "Yes, add it", "numbers") else null,
        if (visit) ask("doctor:$month", "Anything new to ask the doctor?", "Yes, add it", "ask") else null,
    ).find { it.key !in answers }
}
