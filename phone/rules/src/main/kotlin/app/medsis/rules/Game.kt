package app.medsis.rules

/**
 * Looking after the body, one day at a time. Rules only.
 * Green means "cared for today", never "healed": a test result is not changed by anything here.
 */
enum class Organ { EYES, THYROID, LUNGS, HEART, LIVER, SUGAR, FATS, KIDNEYS, FEET, BRAIN, EARS, TEETH, STOMACH, GUT, GALL, SPLEEN, BONES, JOINTS, BLOOD, BLADDER, PROSTATE, WOMB, SKIN, NERVES; val id get() = name.lowercase() }

data class Goal(
    /** "med:Metformin" or "habit:walk" */
    val id: String, val title: String,
    /** Which organs it helps. General knowledge, not from the papers, and the app says so. */
    val helps: Set<Organ>,
    /** Times of day, for a tablet. Done when each is ticked. */
    val slots: List<String> = emptyList(),
    /** From a leaflet, not from a doctor. */
    val general: Boolean = false, val ref: Ref? = null,
)
/** One day of answers, keyed without the date: "habit:walk", "late:night", "feel", "steps", "stepgoal", "cardio", "cardiogoal", "sleep" (minutes, only when it is sure). */
data class Day(val date: String, val taken: Set<String> = emptySet(), val answers: Map<String, String> = emptyMap())
data class Share(val done: Int, val of: Int) { val part get() = if (of == 0) 0f else done.toFloat() / of }
/** How a day ended. Kept in small letters as "day:<date>". */
enum class End { KEPT, REST, FORGIVEN, MISSED }

private val BY_PURPOSE = mapOf("for blood sugar" to Organ.SUGAR, "for blood pressure" to Organ.HEART, "for cholesterol" to Organ.FATS, "for the thyroid" to Organ.THYROID, "for stomach acid" to Organ.STOMACH)
private val BY_HABIT = mapOf(
    "walk" to setOf(Organ.HEART, Organ.SUGAR, Organ.FATS), "sugar" to setOf(Organ.SUGAR), "salt" to setOf(Organ.HEART, Organ.KIDNEYS), "feet" to setOf(Organ.FEET),
    "greens" to setOf(Organ.SUGAR, Organ.FATS), "smoke" to setOf(Organ.LUNGS, Organ.HEART), "drink" to setOf(Organ.LIVER),
)
private val HABIT_TITLE = mapOf("walk" to "Walk", "sugar" to "Easy on sugar", "salt" to "Easy on salt", "feet" to "Look at both feet", "greens" to "Eat vegetables", "smoke" to "No smoking", "drink" to "No alcohol")

/** Tablets first, then what the doctor asked, then what a leaflet adds. A medicine whose time is not clear gives no goal: times are never guessed. */
fun goalsFor(r: Record, advice: List<Advice>, docs: List<Doc>, slots: Slots): List<Goal> {
    val tablets = r.medicines.filter { it.status == "current" }.mapNotNull { m ->
        val at = slots.slots.filter { s -> s.medicines.any { it.startsWith(m.name + " ") } }.map { it.id }
        if (at.isEmpty()) null else Goal("med:${m.name}", "${m.name}${m.mg?.let { " ${num(it)} mg" } ?: ""}", setOfNotNull(BY_PURPOSE[m.purpose]), at, ref = m.events.lastOrNull { it.action in listOf("started", "changed") }?.ref)
    }
    fun habit(id: String, general: Boolean, ref: Ref) = Goal("habit:$id", HABIT_TITLE.getValue(id), BY_HABIT.getValue(id), general = general, ref = ref)
    val asked = advice.filter { it.habit != null }.map { habit(it.habit!!, false, it.refs.first()) }
    // The same leaflet sections as habitFor on the laptop.
    val tips = docs.filter { !it.personal }.asReversed().flatMap { d -> d.sections.filter { Regex("food|diet|eating|activity|exercise|foot|lifestyle", I).containsMatchIn(it.title) }.flatMap { it.passages } }
    val more = HABITS.filter { h -> asked.none { it.id == "habit:${h.id}" } }.mapNotNull { h -> tips.find { h.re.containsMatchIn(it.text) && !ONLY_TELLS.containsMatchIn(it.text) }?.let { habit(h.id, true, ref(it)) } }
    return tablets + asked + moreGoals(advice).filter { m -> asked.none { it.id == m.id } } + more
}

/** Minutes of walking or other cardio, when no paper names a number. */
const val CARDIO = 10
/** The phone counts, so walking is never asked about: it completes by itself. */
fun counted(d: Day) = "steps" in d.answers
fun isDone(g: Goal, d: Day): Boolean {
    if (g.slots.isNotEmpty()) return d.taken.containsAll(g.slots)
    if (d.answers[g.id] == "yes") return true
    if (g.id == "habit:sleep") return (d.answers["sleep"]?.toIntOrNull() ?: 0) >= ENOUGH_SLEEP
    if (g.id != "habit:walk") return false
    val goal = d.answers["stepgoal"]?.toIntOrNull()
    return (d.answers["cardio"]?.toIntOrNull() ?: 0) >= (d.answers["cardiogoal"]?.toIntOrNull() ?: CARDIO) || (goal != null && (d.answers["steps"]?.toIntOrNull() ?: 0) >= goal)
}
/** How far a goal is, from 0 to 1: doses taken, or steps walked. */
fun partOf(g: Goal, d: Day): Float = if (isDone(g, d)) 1f else if (g.slots.isNotEmpty()) g.slots.count { it in d.taken }.toFloat() / g.slots.size else if (g.id == "habit:walk") maxOf((d.answers["steps"]?.toFloatOrNull() ?: 0f) / (d.answers["stepgoal"]?.toFloatOrNull() ?: Float.MAX_VALUE), (d.answers["cardio"]?.toFloatOrNull() ?: 0f) / (d.answers["cardiogoal"]?.toFloatOrNull() ?: CARDIO.toFloat())).coerceIn(0f, 1f) else if (g.id == "habit:sleep") sleepPart(d) else 0f
/** The eyes have no goal of their own: their paper says that looking after blood sugar and blood pressure protects them. */
fun goalsOf(o: Organ, goals: List<Goal>) = if (o == Organ.EYES) goals.filter { Organ.HEART in it.helps || Organ.SUGAR in it.helps } else goals.filter { o in it.helps }
fun green(o: Organ, goals: List<Goal>, d: Day) = goalsOf(o, goals).let { mine -> Share(mine.count { isDone(it, d) }, mine.size) }

// ---------- tablets ----------
/** One hour either way. Before it a tablet can't be ticked yet; after it, it is missed, unless she ticks it herself in the app. */
enum class Offer { /** More than an hour before. */ WAIT, /** Within the hour before: may be ticked, nobody asks yet. */ SOON, /** "Take your tablet" */ TAKE, /** Too late to say take. Marked missed by itself. */ MISSED, /** Ticked, or put away as missed. */ ANSWERED, /** That day is over. */ CLOSED }
fun answered(slot: String, d: Day) = slot in d.taken || d.answers["late:$slot"] in listOf("yes", "no", "unsure")
/** `now` is local time, "2026-12-29T21:30". */
fun offer(s: DoseSlot, d: Day, now: String): Offer {
    val past = minutes(now.substring(11, 16)) - minutes(s.time)
    return when {
        now.take(10) != d.date -> Offer.CLOSED
        answered(s.id, d) -> Offer.ANSWERED
        past < -LATE -> Offer.WAIT
        past < 0 -> Offer.SOON
        past <= LATE -> Offer.TAKE
        else -> Offer.MISSED
    }
}
/** In the app a missed one can still be ticked: she may have taken it and forgotten to say so. */
fun mayTick(o: Offer) = o == Offer.SOON || o == Offer.TAKE || o == Offer.MISSED || o == Offer.ANSWERED
/** Nothing of today is still to be taken. */
fun settledTablets(slots: List<DoseSlot>, d: Day, now: String) = slots.all { offer(it, d, now) in listOf(Offer.ANSWERED, Offer.MISSED) }

// ---------- the streak ----------
/** `before`: how earlier days ended. A day that was settled stays as it was, also if the clock goes back. */
fun settle(goals: List<Goal>, d: Day, before: Map<String, End>): End {
    before[d.date]?.let { return it }
    if (goals.isEmpty() || d.answers["feel"] == "bad") return End.REST
    if (goals.count { isDone(it, d) } * 3 >= goals.size * 2) return End.KEPT
    val week = (1..6).mapNotNull { before[addDays(d.date, -it)] }
    return if (week.any { it == End.FORGIVEN || it == End.MISSED }) End.MISSED else End.FORGIVEN
}
/** Kept days in a row, up to today. Rest and forgiven days neither add to it nor end it. */
fun streak(ends: Map<String, End>, today: String): Int {
    var n = 0
    var day = if (today in ends) today else addDays(today, -1)
    while (true) {
        when (ends[day]) { End.KEPT -> n++; End.REST, End.FORGIVEN -> {}; End.MISSED, null -> return n }
        day = addDays(day, -1)
    }
}

/** The longest row of kept days inside one month, by the same rules. `month`: 2026-12. */
fun longest(ends: Map<String, End>, month: String): Int {
    var n = 0
    var best = 0
    for (d in 1..java.time.LocalDate.parse("$month-01").lengthOfMonth()) when (ends["$month-${d.toString().padStart(2, '0')}"]) { End.KEPT -> best = maxOf(best, ++n); End.REST, End.FORGIVEN -> {}; End.MISSED, null -> n = 0 }
    return best
}

// ---------- warnings ----------
/** Red is only for danger signs, which are not part of the game. */
enum class Level { AMBER, BLUE }
data class Warning(val id: String, val level: Level, val title: String, val body: String, val organs: Set<Organ>)
private fun dose(slot: String, what: String) = when (slot) { "morning" -> "Morning $what"; "meal1" -> "$what with your first meal"; "afternoon" -> "Afternoon $what"; "meal2" -> "$what with your second meal"; "evening" -> "Evening $what"; else -> "Night $what" }

/** `days`: today and the days before that this phone knows of. The most serious first; then organs whose last result is out of range. */
fun warnings(goals: List<Goal>, spots: List<Spot>, days: List<Day>, today: String, late: Set<String> = emptySet()): List<Warning> {
    val by = days.associateBy { it.date }
    val yesterday = addDays(today, -1)
    /** `late`: today's tablets whose hour is over. */
    fun missed(slot: String, date: String) = by[date]?.let { slot !in it.taken && it.answers["late:$slot"] != "yes" && (date < today || slot in late || it.answers["late:$slot"] == "no") } ?: false
    val out = mutableListOf<Warning>()
    for (slot in goals.flatMap { it.slots }.distinct()) {
        val last = listOf(today, yesterday).find { missed(slot, it) } ?: continue
        if (last == yesterday && slot in (by[today]?.taken ?: emptySet())) continue // back on track
        val organs = goals.filter { slot in it.slots }.flatMap { it.helps }.toSet()
        val name = dose(slot, called(goals.filter { slot in it.slots }.map { it.title }))
        out += if (missed(slot, addDays(last, -1))) Warning("missed2:$slot:$last", Level.AMBER, "$name missed 2 days in a row", "Please phone your clinic or pharmacist and tell them. Don't take extra tablets to catch up.", organs)
        else Warning("missed:$slot:$last", Level.BLUE, "$name missed", "Take the next one at its usual time. Don't take two. If you are unsure, ask your pharmacist.", organs)
    }
    val walk = goals.find { it.id == "habit:walk" }
    if (walk != null && by[today]?.let { isDone(walk, it) || it.answers["feel"] == "bad" } != true && (1..3).all { n -> by[addDays(today, -n)]?.let { !isDone(walk, it) && it.answers["feel"] != "bad" } ?: false })
        out += Warning("walk:$today", Level.BLUE, "A short walk today?", "Ten minutes is enough.", walk.helps)
    val odd = spots.filter { it.mark != null && it.mark.`is` != "Inside" }.map { it.id }.toSet()
    return out.sortedWith(compareBy({ it.level }, { w -> w.organs.none { it.id in odd } }))
}
/** Goals still open, those for an organ out of range first. Tablets keep their time and are offered separately. */
fun nextHabits(goals: List<Goal>, spots: List<Spot>, d: Day): List<Goal> {
    val odd = spots.filter { it.mark != null && it.mark.`is` != "Inside" }.map { it.id }.toSet()
    return goals.filter { it.slots.isEmpty() && !isDone(it, d) && !(it.id == "habit:walk" && (counted(d) || d.answers["feel"] == "bad")) }.sortedByDescending { g -> g.helps.count { it.id in odd } }
}
