package app.medsis.rules

import kotlinx.serialization.Serializable

/** Port of buildUpdate in src/main/family.ts: what one contact may see, by choice, and nothing else. */
@Serializable data class UEpisode(val id: Long, val what: String, val urgent: Boolean, val said: String, val at: String, val over: String?, val quiet: Boolean, val mistake: Boolean, val story: String, val reply: String)
@Serializable data class UNote(val id: Long, val text: String, val at: String, val reply: String)
@Serializable data class UAlert(val level: String, val title: String, val body: String)
@Serializable data class UClash(val title: String, val settled: String)
@Serializable data class UMed(val name: String, val status: String, val mg: Double?, val how: String, val purpose: String, val since: String)
@Serializable data class UDose(val name: String, val time: String, val icon: String? = null, val medicines: List<String>, val state: String)
@Serializable data class UReminder(val text: String, val date: String, val time: String)
@Serializable data class UPoint(val date: String, val value: Double, val value2: Double? = null)
@Serializable data class USays(val text: String, val date: String)
@Serializable data class UResult(val label: String, val unit: String, val range: String, val points: List<UPoint>, val doctorSays: USays? = null)
@Serializable data class UComing(val id: String, val title: String, val `when`: String, val date: String, val note: String)
@Serializable data class UEntry(val category: String, val data: Map<String, String>)
@Serializable data class Update(
    val from: String, val at: String, val shares: Shares, val episodes: List<UEpisode> = emptyList(), val notes: List<UNote> = emptyList(), val alerts: List<UAlert> = emptyList(), val disagreements: List<UClash> = emptyList(), val medicines: List<UMed> = emptyList(), val allergies: List<String> = emptyList(),
    val doses: List<UDose>? = null, val reminders: List<UReminder> = emptyList(), val results: List<UResult> = emptyList(), val upcoming: List<UComing> = emptyList(), val questions: List<String> = emptyList(), val history: List<UEntry> = emptyList(),
    /** Only from a phone. A laptop's update comes without it. */ val about: UAbout? = null,
    /** Names this one copy, so that the family's app can confirm it. Only over the Wi-Fi, and missing from an older Medsis. */ val version: String? = null,
)
/** What an update carries that she may be told about once it has arrived. */
fun Update.items() = episodes.map { "e${it.id}" } + notes.map { "n${it.id}" }
/** Danger signs that are not over yet. */
fun Update.dangers() = episodes.filter { it.urgent && it.over == null && !it.mistake }
/** Alerts as serious as a danger sign. Nothing can be answered to them. */
fun Update.urgent() = alerts.filter { it.level == "urgent" }
fun Update.replies() = (episodes.map { "e${it.id}" to it.reply } + notes.map { "n${it.id}" to it.reply }).filter { it.second.isNotEmpty() }.toMap()
/** With what was answered from here, until an update brings it back by itself. */
fun Update.answered(replies: Map<String, String>) = copy(episodes = episodes.map { if (it.reply.isEmpty()) it.copy(reply = replies["e${it.id}"] ?: "") else it }, notes = notes.map { if (it.reply.isEmpty()) it.copy(reply = replies["n${it.id}"] ?: "") else it })
/** An update of an earlier day says nothing about today: what was only true for that day is left out. */
fun Update.on(today: String) = if (at.take(10) == today) this else copy(doses = null, about = about?.run { copy(mood = "", resting = false, done = 0, of = 0, streak = 0, steps = null, organs = organs.map { it.copy(done = 0, of = 0, care = 0f) }) })
/** An organ as the picture of the body shows it: the last result, and today's care from 0 to 1. */
@Serializable data class UOrgan(val id: String, val label: String = "", val value: String = "", val more: String = "", val mark: String? = null, val critical: Boolean = false, /** "126/78" and "mmHg", where it is a number. */ val number: String = "", val unit: String = "", val done: Int = 0, val of: Int = 0, val care: Float = 0f) { val odd get() = mark != null && mark != "Inside" }
@Serializable data class UFact(val text: String, val more: String = "")
@Serializable data class UAbout(
    val sex: String = "", val mood: String = "", val resting: Boolean = false, val done: Int = 0, val of: Int = 0, val streak: Int = 0, val steps: Int? = null, val organs: List<UOrgan> = emptyList(), val conditions: List<UFact> = emptyList(),
    val said: List<String> = emptyList(), val saidBy: String = "", /** The names of the papers, never the papers. */ val papers: List<UFact> = emptyList(), /** How she chose to picture her medicines. */ val looks: Map<String, String> = emptyMap(),
) {
    /** The same limits as for the rest: nothing that was not chosen for this person. */
    fun cut(s: Shares) = copy(
        sex = if (s.results || s.history) sex else "", mood = if (s.history) mood else "", resting = s.history && resting, steps = steps.takeIf { s.history }, done = if (s.reminders) done else 0, of = if (s.reminders) of else 0, streak = if (s.reminders) streak else 0,
        organs = if (!s.results) emptyList() else if (s.reminders) organs else organs.map { it.copy(done = 0, of = 0, care = 0f) }, conditions = if (s.history) conditions else emptyList(),
        said = if (s.visits && s.history) said else emptyList(), saidBy = if (s.visits && s.history) saidBy else "", papers = if (s.visits && s.results) papers else emptyList(), looks = if (s.medicines) looks else emptyMap(),
    )
}
fun organ(x: Spot) = UOrgan(x.id, x.label, x.value, x.more, x.mark?.`is`, x.mark?.critical == true, x.series?.let { shown(it.points.last()) } ?: "", x.series?.unit ?: "")
private val KEYS = listOf("bp" to "blood pressure", "hba1c" to "hba1c", "glucose" to "glucose", "ldl" to "\\bldl\\b", "creatinine" to "creatinine", "alt" to "\\balt\\b", "tsh" to "\\btsh\\b", "potassium" to "potassium").map { (k, re) -> k to Regex(re, I) }
/** The organs in an update. A laptop sends only the results, so there they are worked out from those. */
fun Update.organs(): List<UOrgan> = about?.organs ?: spots(Record(emptyList(), emptyList(), results.mapNotNull { r -> KEYS.find { it.second.containsMatchIn(r.label) }?.let { (k) -> Series(k, r.label, r.unit, r.range, r.points.map { Point(it.date, it.value, it.value2, "", Ref("paper", "")) }) } }.filter { it.points.isNotEmpty() }, emptyList(), emptyList(), emptyList(), emptyList()), emptyList(), at.take(10)).map(::organ)
data class Note(val id: Long, val contactId: Long, val text: String, val at: String)
val REPLIES = listOf("I am calling you now", "I am coming to you", "I have seen it")

/** Words written to the person, turned round so family doesn't think they are about themselves. */
private fun aboutHer(t: String, name: String) = t.replace(Regex("""\bYour\b"""), Regex.escapeReplacement("$name's")).replace(Regex("""\bYou\b"""), Regex.escapeReplacement(name)).replace(Regex("""\byour\b"""), "their").replace(Regex("""\byou\b"""), "they").replace("I can't judge that.", "Medsis can't judge that.")

fun buildUpdate(c: Contact, name: String, at: String, replies: Map<String, String>, r: Record, alerts: List<Alert>, episodes: List<Episode>, notes: List<Note>, entries: List<Entry>, closed: Set<String>, questions: List<String>, slots: List<DoseSlot>, tablets: Boolean, taken: Set<String>, own: List<Reminder>): Update {
    val s = c.shares
    val day = at.take(10)
    val recent = episodes.filter { (if (it.urgent) s.warnings else s.history) && daysBetween(it.at.take(10), day) < 14 }
    val old = entries.filter { it.category == "reading" && (it.data["when"] ?: "").let { w -> w.isNotEmpty() && w < day } }.map { it.id }.toSet()
    val told = recent.filter { it.urgent }.mapNotNull { it.entryId }.toSet()
    fun <T> on(yes: Boolean, x: () -> List<T>) = if (yes) x() else emptyList()
    return Update(
        name, at, s,
        episodes = recent.asReversed().map { UEpisode(it.id, it.what, it.urgent, it.said, it.at, it.over, isQuiet(it, at), "mistake" in it.answers, story(it), replies["e${it.id}"] ?: "") },
        notes = notes.filter { it.contactId == c.id && daysBetween(it.at.take(10), day) < 14 }.asReversed().map { UNote(it.id, it.text, it.at, replies["n${it.id}"] ?: "") },
        // A danger sign is told once, as itself, not a second time as something to check.
        alerts = on(s.warnings) { alerts.filter { a -> a.level != "note" && a.refs.none { it.kind == "you" && it.entryId in told } }.map { a ->
            // A number that was measured is urgent on that day only, the same as on the person's own screen.
            val past = a.level == "urgent" && a.refs.any { it.kind == "you" && it.entryId in old }
            UAlert(if (past) "check" else a.level, aboutHer(a.title, name), aboutHer(a.body, name))
        } },
        disagreements = on(s.medicines) { r.disagreements.filter { it.id !in closed }.map { UClash(it.title, aboutHer(it.settled, name)) } },
        medicines = on(s.medicines) { r.medicines.map { UMed(it.name, it.status, it.mg, it.how, it.purpose, it.since) } },
        allergies = on(s.medicines) { r.allergies.map { it.name + if (it.reaction.isEmpty()) "" else " (${it.reaction})" } },
        doses = if (s.reminders && tablets) slots.map { UDose(it.name, it.time, "time:${it.part}${if (it.food.isNotEmpty()) ":meal" else ""}", if (s.medicines) it.medicines else emptyList(), if (it.id in taken) "taken" else if (minutes(at.substring(11, 16)) - minutes(it.time) > LATE) "missed" else "later") } else null,
        reminders = on(s.reminders) { own.filter { it.date == "daily" || "${it.date}T${it.time}" > at }.map { UReminder(it.text, it.date, it.time) } },
        results = on(s.results) { r.series.map { x -> UResult(x.label, x.unit, x.range, x.points.map { UPoint(it.date, it.value, it.value2) }, x.doctorSays?.let { USays(it.text, it.date) }) } },
        upcoming = on(s.visits) { r.upcoming.map { UComing(it.id, it.title, it.`when`, it.date, aboutHer(it.note, name)) } },
        // Questions mention medicines, results and private notes, so they go only to someone who may see all of those.
        questions = on(s.visits && s.medicines && s.results && s.history) { questions },
        history = on(s.history) { entries.map { UEntry(it.category, it.data) } },
    )
}
