package app.medsis.rules

import kotlinx.serialization.Serializable
import kotlin.math.roundToInt

/**
 * What the phone and a watch saw, beside the results in the papers: how well each organ is looked after today, and one suggestion with its reasons. Rules only.
 * What is not known is left out, never counted as bad. A suggestion never changes a tablet and never names an illness.
 */

/** One day. `sleep` is the night before it, in minutes, from `from` to `to` where known. */
@Serializable data class Seen(
    val sleep: Int? = null, val from: String = "", val to: String = "", /** watch, phone (an estimate) or you */ val by: String = "",
    /** Minutes the screen was on; `late` between 11 at night and 4 in the morning of the night before. */
    val screen: Int? = null, val late: Int? = null, /** The lowest pulse of the day, from a watch. */ val pulse: Int? = null,
) { /** An estimate counts only after she agreed to it. */ val sure get() = sleep?.takeIf { by == "watch" || by == "you" } }

/** Adults: 7 hours or more (AASM and Sleep Research Society, 2015). General, not from the papers. */
const val ENOUGH_SLEEP = 420
/** Medsis's own numbers for the estimate. They can be changed after trying it on real nights. */
private const val GLANCE = 5
private const val FALL_ASLEEP = 15
private val SLEEP_HELPS = setOf(Organ.HEART, Organ.SUGAR, Organ.BRAIN)

private fun odd(s: Spot) = s.mark != null && s.mark.`is` != "Inside"
fun oddOrgans(spots: List<Spot>) = spots.filter(::odd).map { it.id }.toSet()
/** A tablet counts most, then what a doctor asked, then a leaflet; half as much again when it helps an organ whose last result is out of range. Medsis's own choice. */
fun worth(g: Goal, odd: Set<String>) = (if (g.slots.isNotEmpty()) 3f else if (g.general) 1f else 2f) * if (g.helps.any { it.id in odd }) 1.5f else 1f
fun sleepCounts(o: Organ, goals: List<Goal>, d: Day) = o in SLEEP_HELPS && "sleep" in d.answers && goalsOf(o, goals).let { m -> m.isNotEmpty() && m.none { it.id == "habit:sleep" } }
/** How far an organ is looked after today, from 0 to 1. Half a walk is half a walk. The streak doesn't use this, so nobody has a reason to tick a tablet falsely. */
fun care(o: Organ, goals: List<Goal>, d: Day, odd: Set<String>): Float {
    val parts = goalsOf(o, goals).map { worth(it, odd) to partOf(it, d) } + if (sleepCounts(o, goals, d)) listOf(1f to sleepPart(d)) else emptyList()
    return if (parts.isEmpty()) 0f else parts.sumOf { (w, p) -> (w * p).toDouble() }.toFloat() / parts.sumOf { it.first.toDouble() }.toFloat()
}
fun sleepPart(d: Day) = ((d.answers["sleep"]?.toFloatOrNull() ?: 0f) / ENOUGH_SLEEP).coerceIn(0f, 1f)

// ---------- the night, from the screen ----------
/** The longest quiet stretch, without a watch. `on`: when the screen was on, in minutes since 18:00 the evening before; `until`: how far it is known. A short glance at the clock doesn't end the night. Null: not clear enough to say. */
fun night(on: List<IntRange>, until: Int): Seen? {
    val uses = on.filter { it.last - it.first > GLANCE }.sortedBy { it.first }
    if (uses.isEmpty()) return null // switched off, or lying in a drawer
    val gaps = uses.zipWithNext { a, b -> a.last to b.first } + if (until >= 18 * 60) listOf(uses.last().last to 18 * 60) else emptyList()
    val (a, b) = gaps.maxByOrNull { it.second - it.first } ?: return null
    val glances = on.filter { it.first >= a && it.last <= b && it.last - it.first <= GLANCE }.sumOf { it.last - it.first }
    val slept = b - a - FALL_ASLEEP - glances
    if (slept !in 180..720 || b >= 18 * 60) return null
    fun clock(m: Int) = ((m + 18 * 60) % 1440).let { "%02d:%02d".format(java.util.Locale.ROOT, it / 60, it % 60) }
    return Seen(slept, clock(a + FALL_ASLEEP), clock(b), "phone")
}
/** Minutes from one time of day to another, past midnight too. */
fun span(from: String, to: String) = (minutes(to) - minutes(from) + 1440) % 1440
fun hours(m: Int) = if (m < 60) "$m min" else if (m % 60 == 0) "${m / 60} h" else "${m / 60} h ${m % 60} min"
/** Not more exact than it is. */
private fun about(m: Int) = hours((m / 10.0).roundToInt() * 10)

// ---------- suggestions ----------
/** `why`: short lines, the first one the most telling. `refs`: where the papers say it. */
data class Tip(val id: String, val title: String, val why: List<String>, val organs: Set<Organ>, val refs: List<Ref>, /** For the clinic. */ val clinic: Boolean, internal val score: Int)
data class Reading(val kind: String, val date: String, val value: Double, val value2: Double? = null)

private fun median(v: List<Int>): Int = v.sorted().let { if (it.size % 2 == 1) it[it.size / 2] else (it[it.size / 2 - 1] + it[it.size / 2]) / 2 }
/** The last seven whole days, once at least four are known. */
private fun week(today: String, of: (String) -> Int?) = (1..7).mapNotNull { of(addDays(today, -it)) }.takeIf { it.size >= 4 }?.let(::median)
/** What is usual for her: the three weeks before that. */
private fun usual(today: String, of: (String) -> Int?) = (8..28).mapNotNull { of(addDays(today, -it)) }.takeIf { it.size >= 7 }?.let(::median)

/** The most useful first. `days`: the days this phone knows. `unwell`: then nothing asks her to move. */
fun tips(goals: List<Goal>, spots: List<Spot>, days: List<Day>, seen: Map<String, Seen>, readings: List<Reading>, today: String, unwell: Boolean): List<Tip> {
    val by = days.associateBy { it.date }
    val out = mutableListOf<Tip>()
    fun add(id: String, title: String, why: List<String>, helps: Set<Organ>, score: Int, ref: Ref? = null, clinic: Boolean = false) {
        val hit = spots.filter { odd(it) && helps.any { o -> o.id == it.id } }
        val results = hit.map { "${it.label}: ${it.value}, ${it.mark!!.`is`.lowercase()} than the range on the paper" }
        out += Tip(id, title, why + results, helps, (hit.flatMap { it.refs } + listOfNotNull(ref)).distinct(), clinic, score + 3 * hit.size.coerceAtMost(1) + if (hit.any { it.mark!!.critical }) 1 else 0)
    }
    val walk = goals.find { it.id == "habit:walk" }

    // Numbers measured at home. These go to people who can judge them.
    val lately = readings.filter { it.date > addDays(today, -14) && it.date <= today }
    lately.filter { it.kind == "Blood pressure" && it.value2 != null }.takeIf { it.size >= 3 }?.let { r ->
        val a = r.map { it.value }.average().roundToInt(); val b = r.map { it.value2!! }.average().roundToInt()
        // 135/85 at home: the usual limit in the European and American guidelines.
        if (a >= 135 || b >= 85) add("bp", "Show your home blood pressure to your clinic", listOf("Your last ${r.size} readings at home are about $a/$b", "At home, the usual aim is below 135/85. Your doctor may have set another one for you."), setOf(Organ.HEART), 20, clinic = true)
    }
    val sugar = readings.filter { it.kind == "Blood sugar" }
    fun sugars(from: Int, to: Int) = sugar.filter { it.date <= addDays(today, -from) && it.date > addDays(today, -to) }.map { it.value }.takeIf { it.size >= 3 }?.average()
    val now = sugars(0, 7); val before = sugars(7, 35)
    // Only beside her own numbers, so mg/dL or mmol/L makes no difference.
    if (now != null && before != null && now >= before * 1.2) add("glucose", "Show your sugar readings to your clinic", listOf("Your sugar readings are higher this week than in the weeks before"), setOf(Organ.SUGAR), 20, clinic = true)
    if (goals.any { it.id == "habit:weigh" || it.id == "habit:fluidlimit" }) { // for others a kilo or two is only a heavy coat
        val w = readings.filter { it.kind == "Weight" && it.date >= addDays(today, -7) && it.date <= today }.sortedBy { it.date }
        if (w.size >= 2 && w.last().value - w.first().value >= 2) add("weight", "Tell your clinic about your weight today", listOf("${num(((w.last().value - w.first().value) * 10).roundToInt() / 10.0)} kg more within a week"), setOf(Organ.HEART, Organ.KIDNEYS), 25, clinic = true)
    }
    val pulse = week(today) { seen[it]?.pulse }; val pulseUsual = usual(today) { seen[it]?.pulse }
    if (pulse != null && pulseUsual != null && pulse >= pulseUsual + 10) add("pulse", "Tell your clinic about your pulse", listOf("At rest your pulse is about $pulse this week. Usually it is $pulseUsual."), setOf(Organ.HEART), 15, clinic = true)

    val sleep = week(today) { seen[it]?.sleep }
    val late = week(today) { seen[it]?.late }
    if (sleep != null && sleep < ENOUGH_SLEEP - 15) {
        val guess = (1..7).any { seen[addDays(today, -it)]?.by == "phone" }
        val phone = late != null && late >= 30
        add("sleep", if (phone) "Put the phone away an hour before bed" else "Go to bed half an hour earlier tonight",
            listOfNotNull("You slept about ${about(sleep)} a night this week", if (phone) "The phone was on for about ${about(late)} after 11 at night" else null, "Most adults need 7 hours or more. Good sleep helps the heart and blood sugar.", if (guess) "The sleep is an estimate, from when the phone was quiet" else null),
            setOf(Organ.HEART, Organ.SUGAR, Organ.BRAIN), if (sleep < 360) 5 else 3)
    } else {
        val was = usual(today) { seen[it]?.late }
        if (late != null && was != null && late >= 30 && late >= was + 15) add("late", "Put the phone away an hour before bed", listOf("The phone was on for about ${about(late)} after 11 at night, more than usual for you"), setOf(Organ.BRAIN), 2)
    }
    // Nobody has set a limit of hours for grown-ups, so a day is only held beside her own days.
    val screen = week(today) { seen[it]?.screen }; val screenUsual = usual(today) { seen[it]?.screen }
    if (screen != null && screenUsual != null && screen >= screenUsual + 30 && screen >= screenUsual * 1.25 && (walk == null || !unwell))
        add("screen", if (walk != null) "Stand up and walk a little each hour" else "Take a break from the phone each hour", listOf("About ${about(screen)} on the phone each day this week. Usually it is ${about(screenUsual)}."), walk?.helps ?: emptySet(), 1, walk?.ref)

    if (walk != null && !unwell) {
        val steps = week(today) { by[it]?.answers?.get("steps")?.toIntOrNull()?.takeIf { n -> n > 0 } }
        val goal = by[today]?.answers?.get("stepgoal")?.toIntOrNull()
        val whole = (1..7).count { n -> by[addDays(today, -n)]?.let { isDone(walk, it) } == true } // a walk that was timed counts as well
        if (steps != null && goal != null && steps < goal * .8 && whole < 4) add("walk", "Walk 10 minutes after dinner", listOf("You walked about %,d steps a day this week. Your goal is %,d.".format(java.util.Locale.ROOT, steps / 100 * 100, goal)), walk.helps, 3, walk.ref)
    }
    val known = (1..7).mapNotNull { by[addDays(today, -it)] }
    if (known.size == 7) for (g in goals) if (g.slots.isEmpty() && g.id != "habit:walk" && g.id != "habit:sleep" && g.helps.any { o -> o.id in oddOrgans(spots) }) {
        val n = known.count { isDone(g, it) }
        if (n <= 2 && by[today]?.let { isDone(g, it) } != true) add(g.id, g.title, listOf("Ticked on $n of the last 7 days"), g.helps, if (g.general) 1 else 2, g.ref)
    }
    return out.sortedByDescending { it.score }
}
/** One for today. What belongs to the clinic stays until it is settled; the others take turns, so it is not the same every day. */
fun tipToday(all: List<Tip>, today: String): Tip? = all.firstOrNull { it.clinic } ?: all.take(3).let { if (it.isEmpty()) null else it[(java.time.LocalDate.parse(today).toEpochDay() % it.size).toInt()] }

// ---------- the screen ----------
/** When the screen was on, from Android's list of "on" and "off". An "off" with nothing before it was on from the start; an "on" with nothing after it is still on. */
fun uses(events: List<Pair<Long, Boolean>>, from: Long, until: Long): List<LongRange> {
    val out = mutableListOf<LongRange>()
    var on: Long? = if (events.firstOrNull()?.second == false) from else null
    for ((t, lit) in events) if (lit) on = on ?: t else { on?.let { if (t > it) out += it..t }; on = null }
    on?.let { if (until > it) out += it..until }
    return out
}
/** Minutes of these between two moments. */
fun within(uses: List<LongRange>, from: Long, until: Long) = (uses.sumOf { (minOf(it.last, until) - maxOf(it.first, from)).coerceAtLeast(0) } / 60_000).toInt()
