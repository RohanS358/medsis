package app.medsis.rules

import kotlinx.serialization.Serializable
import java.time.Duration
import java.time.LocalDateTime
import kotlin.math.min

/** Port of src/shared/episodes.ts: what follows when something is wrong. */
@Serializable data class Check(val at: String, val answer: String)
@Serializable data class Episode(val id: Long, val entryId: Long?, val what: String, val urgent: Boolean, val at: String, val said: String, val since: String, val answers: Map<String, String> = emptyMap(), val checks: List<Check> = emptyList(), val checkAt: String?, val over: String?)
class CareQuestion(val id: String, val title: String, val answers: List<Pair<String, String>>)

fun plusMinutes(at: String, n: Long): String = LocalDateTime.parse(at).plusMinutes(n).toString().take(16)
fun minutesBetween(a: String, b: String): Long = Duration.between(LocalDateTime.parse(a), LocalDateTime.parse(b)).toMinutes()

private val Q = listOf(
    CareQuestion("help", "Is help coming?", listOf("called" to "Yes, I called", "over" to "It has stopped", "alone" to "Nobody answers")),
    CareQuestion("since", "When did it start?", listOf("just now" to "Just now", "today" to "Today", "yesterday" to "Yesterday", "some days ago" to "Days ago")),
    CareQuestion("strength", "How strong is it?", listOf("mild" to "A little", "quite strong" to "Quite strong", "very strong" to "Very strong")),
    CareQuestion("length", "How long does it last?", listOf("a moment" to "A moment", "some minutes" to "Some minutes", "longer" to "Longer", "all the time" to "All the time")),
    CareQuestion("doing", "What were you doing?", listOf("resting" to "Resting", "walking or working" to "Walking, working", "eating" to "Eating", "feeling upset" to "Feeling upset")),
    CareQuestion("before", "Has it happened before?", listOf("first time" to "First time", "a few times" to "A few times", "often" to "Often")),
).associateBy { it.id }
/** Help comes before any question, and is asked again as long as nobody answers. Then one at a time, and each can be skipped. */
fun nextQuestion(e: Episode): CareQuestion? {
    if ("stop" in e.answers || "mistake" in e.answers) return null
    val wanted = if (e.urgent) listOf("help", "since", "strength", "length", "doing", "before") else listOf("since", "strength", "before")
    return wanted.find { (it !in e.answers || (it == "help" && e.answers["help"] == "alone" && e.over == null)) && !(it == "since" && e.since.isNotEmpty()) }?.let(Q::get)
}
/** Ten minutes for a danger sign, then a little longer each time. Anything else waits for the evening, or the next morning. */
fun nextCheck(urgent: Boolean, checks: Int, now: String): String {
    if (urgent) return plusMinutes(now, min(10L shl min(checks, 6), 60L))
    val day = now.take(10)
    return if (checks == 0 && now.drop(11) < "15:00") "${day}T18:00" else "${addDays(day, 1)}T10:00"
}
/** Asked, and no answer for a while. */
fun isQuiet(e: Episode, now: String) = e.urgent && e.over == null && !e.checkAt.isNullOrEmpty() && minutesBetween(e.checkAt, now) >= 5

/** One episode as a doctor would want it: the taps in a fixed order, nothing added. */
fun story(e: Episode): String {
    val a = e.answers.filterValues { it != "skip" }
    fun time(t: String) = if (t.take(10) == e.at.take(10)) clock12(t.drop(11)) else "${human(t.take(10), false)}, ${clock12(t.drop(11))}"
    val since = e.since.ifEmpty { a["since"] ?: "" }
    val still = e.checks.filter { it.answer != "gone" }
    val place = placeWords(placeIn(e.said))
    val parts = listOf(
        place, if (since.isNotEmpty()) "Started $since" else "", a["strength"]?.let(::cap), a["length"]?.let { "Lasts $it" }, a["doing"]?.let { "Came while $it" }, a["before"]?.let { if (it == "first time") "First time" else "Had it $it before" },
        if (a["help"] == "called") "Called for help" else "", if (a["help"] == "alone") "Could not reach anyone" else "", still.lastOrNull()?.let { "${if (it.answer == "worse") "Worse" else "Still there"} at ${time(it.at)}" }, e.over?.let { "Gone by ${time(it)}" }, if (a["doctor"] == "yes") "A doctor has heard about it" else "",
    ).filter { !it.isNullOrEmpty() }
    return parts.joinToString(". ") + if (a.isNotEmpty() || place.isNotEmpty() || since.isNotEmpty() || still.isNotEmpty() || e.over != null) "." else ""
}
class Trouble(val what: String, val urgent: Boolean, val often: String, val episodes: List<Episode>)
/** The same trouble gathered together, newest first, dangers on top: the page a doctor reads. */
fun forDoctor(all: List<Episode>, today: String): List<Trouble> = all.filter { "mistake" !in it.answers }.sortedByDescending { it.at }.groupBy { it.what }.map { (what, list) ->
    val n = list.size
    val week = list.count { daysBetween(it.at.take(10), today) < 7 }
    Trouble(what, list.any { it.urgent }, if (n == 1) "Once" else "$n times since ${human(list.last().at.take(10), false)}${if (week in 2 until n) ", $week this week" else ""}", list)
}.sortedByDescending { it.urgent }
