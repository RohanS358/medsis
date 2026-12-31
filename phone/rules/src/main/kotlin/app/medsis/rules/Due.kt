package app.medsis.rules

/** What the phone should bring up at this minute, and when to look again. Medicines are called by their name; on a locked screen Android shows only `Alerts.HIDDEN` instead. */
data class Notice(val key: String, /** dose, missed, check, own, visit, goals, evening or warn */ val kind: String, val title: String, val body: String, val slot: String = "", val urgent: Boolean = false)
const val MORNING = "08:00"
const val EVENING = "19:30"

fun due(now: String, slots: List<DoseSlot>, d: Day, goals: List<Goal>, warnings: List<Warning>, r: Record, own: List<Reminder>, episodes: List<Episode>, answers: Map<String, Answer>, tablets: Boolean, visits: Boolean, daily: Boolean, shown: (String) -> Boolean): List<Notice> {
    val day = now.take(10)
    val clock = minutes(now.substring(11, 16))
    val out = mutableListOf<Notice>()
    fun add(n: Notice) { if (!shown(n.key)) out += n }
    for (e in episodes) if (e.over == null && e.checkAt != null && e.checkAt <= now) { add(Notice("check:${e.id}:${e.checkAt}", "check", "How are you now?", "Tap to tell me.", urgent = e.urgent)); if (isQuiet(e, now)) add(Notice("quiet:${e.id}:${e.checkAt}", "check", "Are you all right?", "Tap to tell me.", urgent = true)) }
    if (tablets) for (s in slots) {
        val past = clock - minutes(s.time)
        when (offer(s, d, now)) {
            Offer.TAKE -> { val first = "dose:$day:${s.id}"; if (!shown(first)) out += Notice(first, "dose", "Time for ${s.called}", s.small, s.id) else if (past in 30..LATE) add(Notice("again:$day:${s.id}", "dose", "${s.called} is still waiting", "Until ${clock12(plusMinutes("${day}T${s.time}", LATE.toLong()).drop(11))}.", s.id)) }
            // Said once. Only the app can still tick it.
            Offer.MISSED -> if (past <= LATE + 180) add(Notice("missed:$day:${s.id}", "missed", "${s.called} missed", "${s.small}. Took it? Tick it in Medsis. If not, don't take it now.", s.id))
            else -> {}
        }
    }
    for (o in own) if (if (o.date == "daily") clock - minutes(o.time) in 0..720 else o.date == day && clock >= minutes(o.time)) add(Notice("own:${o.id}:$day", "own", o.text, "You asked me to remind you."))
    if (visits) for (u in r.upcoming) if (u.date.length == 10) { val left = daysBetween(day, u.date)
        if (u.id == "visit") {
            if (clock >= 540) { if (left == 7) add(Notice("visit7:${u.date}", "visit", "Your visit is in one week", "Look through your questions.")); if (left == 1) add(Notice("visit1:${u.date}", "visit", "Your visit is tomorrow", "Bring all your medicines.")); if (left == 0) add(Notice("visit0:${u.date}", "visit", "Your visit is today", "Bring all your medicines.")) }
            if (left == 1 && clock >= 1200) fasting(u, answers["test:${u.date}"]?.answer)?.let { add(Notice("nofood:${u.date}", "visit", it.line, "For your blood test tomorrow.")) }
        } else if (u.id != "pneumonia" && left in 0..14 && clock >= 540) add(Notice("due:${u.id}:${u.date}", "visit", "${u.title} is due", "Ask the clinic about booking it."))
    }
    if (daily) {
        val left = goals.count { !isDone(it, d) }
        if (goals.isNotEmpty() && clock in minutes(MORNING)..719) add(Notice("goals:$day", "goals", "Good morning", "${goals.size} small things look after your body today."))
        if (left > 0 && clock >= minutes(EVENING) && d.answers["feel"] != "bad") goals.find { it.slots.isEmpty() && !isDone(it, d) && !(it.id == "habit:walk" && counted(d)) }?.let { add(Notice("evening:$day", "evening", it.title, if (left == 1) "The last one today" else "$left left today", it.id)) }
        if (clock >= 600) warnings.firstOrNull { it.level == Level.AMBER }?.let { add(Notice("warn:${it.id}", "warn", it.title, "Tap to see what to do.")) }
    }
    return out
}
/** The next minute at which something may be due. */
fun nextLook(now: String, slots: List<DoseSlot>, own: List<Reminder>, episodes: List<Episode>): String {
    val day = now.take(10)
    val times = slots.flatMap { s -> listOf(-LATE.toLong(), 0, 30, LATE + 1L).map { plusMinutes("${day}T${s.time}", it) } } + own.map { "${if (it.date == "daily") day else it.date}T${it.time}" } + episodes.filter { it.over == null }.mapNotNull { it.checkAt }.flatMap { listOf(it, plusMinutes(it, 5)) } + listOf(MORNING, "09:00", "10:00", EVENING, "20:00", "23:58").map { "${day}T$it" } + "${addDays(day, 1)}T00:01"
    return times.filter { it > now }.min()
}
