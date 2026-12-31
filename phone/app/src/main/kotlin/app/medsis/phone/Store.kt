package app.medsis.phone

import app.medsis.rules.*
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.*
import java.io.IOException
import java.time.Instant
import java.util.Base64

typealias Fields = Map<String, JsonElement>
/** Only about this phone. Never sent anywhere. */
@Serializable data class Local(
    val name: String = "", /** "maya" for the sample, otherwise "patient". An older Medsis also had "family". */ val role: String = "", val started: String = "", val sensor: Long? = null, val sensorDay: String = "",
    val theme: String = "system", val size: Float = 1f, val lock: Int = 0, val ambulance: String = "102", /** What she reads: "en" or "ne". */ val lang: String = "en", /** What the people who share with her last sent, by their code. Only to look at: nothing here is counted as hers. */ val received: Map<String, Update> = emptyMap(), val problems: Map<String, String> = emptyMap(),
    /** What this phone has already brought up, and what is put off until a minute. */
    val said: Set<String> = emptySet(), val snooze: Map<String, String> = emptyMap(), /** Asked once whether alerts may come over other apps. */ val offered: Boolean = false, /** She is still to be shown around. */ val tour: Boolean = false, val sounds: Boolean = true,
    /** Sleep, screen time and pulse, by day. They stay on this phone, also when it is linked. */ val seen: Map<String, Seen> = emptyMap(), /** The day on which the suggestion was put away. */ val tipped: String = "",
    /** How each medicine looks, as she chose it: "oval:white". */ val looks: Map<String, String> = emptyMap(), /** Where the people were last found on the Wi-Fi. */ val found: Map<String, String> = emptyMap(),
)
/** Remembers what was said. News of others is counted apart, so that it never pushes out her own. */
fun Set<String>.andSaid(key: String) = (this + key).partition { it.startsWith("family:") }.let { (theirs, own) -> (theirs.takeLast(400) + own.takeLast(400)).toSet() }
/** Rows with the laptop's own table and column names and keys, so that the two can be put together through the server. `outbox`: what still has to be sent, and when it was changed. */
@Serializable data class Kept(val tables: Map<String, Map<String, Map<String, JsonElement>>> = emptyMap(), val outbox: Map<String, Long> = emptyMap(), val since: Long = 0, val syncing: Boolean = false, val local: Local = Local(), val cloud: Cloud? = null)
/** The linked Google account, as on the laptop. `key` encrypts what is sent; `wrapped` is that key, closed with the recovery code. */
@Serializable data class Cloud(val user: String, val email: String, val token: String?, val key: String, val wrapped: String, val unsent: String? = null)
/** Lines with positions, not what was made of them, so better rules also read old papers. */
@Serializable class Paper(val id: String, val file: String, val lines: List<Line>, val pages: List<Page>, val pdf: String, /** What the person checked on a photo. Then `pdf` names the photo. */ val text: String? = null)

private val json = Json { ignoreUnknownKeys = true }
private fun s(v: String?) = if (v == null) JsonNull else JsonPrimitive(v)
private fun Fields.str(k: String) = (this[k] as? JsonPrimitive)?.contentOrNull ?: ""
private fun Fields.orNull(k: String) = (this[k] as? JsonPrimitive)?.contentOrNull
private fun Fields.long(k: String) = (this[k] as? JsonPrimitive)?.longOrNull ?: 0
private fun map(t: String) = json.decodeFromString<Map<String, String>>(t.ifEmpty { "{}" })
fun keyOf(vararg v: Any) = JsonArray(v.map { if (it is Long) JsonPrimitive(it) else JsonPrimitive(it.toString()) }).toString()
/** Put together with the laptop. Talks, and the AI's choices of lines, belong to the laptop only. */
val SYNCED = setOf("history", "strips", "contacts", "notes", "told", "episodes", "people", "reminders", "taken", "settings", "shown", "care", "questions")

/** ponytail: one locked file, written whole at each change. A database when years of days make that slow. */
class Store(private val vault: Vault) {
    var kept: Kept = vault.read("kept")?.let { json.decodeFromString(Kept.serializer(), it.decodeToString()) } ?: Kept(); private set
    /** Called after each change that has to be sent. */
    var changed: () -> Unit = {}
    @Synchronized private fun change(f: (Kept) -> Kept) { val next = f(kept); if (next != kept) { vault.write("kept", json.encodeToString(Kept.serializer(), next).toByteArray()); kept = next } }
    fun local(f: (Local) -> Local) = change { it.copy(local = f(it.local)) }
    fun cloud(c: Cloud?) = change { it.copy(cloud = c) }

    // ---------- rows ----------
    private fun rows(t: String) = kept.tables[t] ?: emptyMap()
    private fun Kept.with(t: String, key: String, row: Fields?) = copy(tables = tables + (t to (tables[t] ?: emptyMap()).let { if (row == null) it - key else it + (key to row) }))
    private fun Kept.sending(t: String, key: String) = if (syncing) copy(outbox = outbox + ("$t\n$key" to System.currentTimeMillis())) else this
    fun put(t: String, key: String, row: Fields?) { if (rows(t)[key] == row) return; change { it.with(t, key, row).sending(t, key) }; changed() }
    /** For papers and the name, which are not in these tables. */
    fun mark(t: String, key: String) { change { it.sending(t, key) }; changed() }
    /** Numbers made from the time, so that two devices never give the same number to two different things. */
    private var last = 0L
    @Synchronized fun newId(): Long { last = maxOf(last + 1, System.currentTimeMillis() * 1000 + (0..999).random()); return last }

    // ---------- keeping devices the same ----------
    fun startSync(everything: Boolean) = change { k ->
        val now = System.currentTimeMillis()
        val all = k.tables.flatMap { (t, r) -> r.keys.map { "$t\n$it" to now } } + ("account\n[]" to now) + papers().map { "paper\n${keyOf(it.id)}" to now }
        k.copy(syncing = true, since = 0, outbox = if (everything) all.toMap() else emptyMap())
    }
    fun stopSync() = change { it.copy(syncing = false, since = 0, outbox = emptyMap(), cloud = null) }
    fun outgoing(most: Int) = kept.outbox.entries.sortedBy { it.value }.take(most).map { (k, at) -> Out(k.substringBefore('\n'), k.substringAfter('\n'), at) }
    fun row(t: String, key: String): Fields? = rows(t)[key]
    /** A change made meanwhile has a new time, and stays. */
    fun sent(list: List<Out>) = change { k -> k.copy(outbox = k.outbox.filterNot { (key, at) -> list.any { "${it.tbl}\n${it.key}" == key && it.at == at } }) }
    fun newer(t: String, key: String, at: Long) = (kept.outbox["$t\n$key"] ?: 0) > at
    /** What another device changed, unless it was changed here later. */
    fun arrive(list: List<In>, since: Long) = change { k -> list.filter { it.tbl in SYNCED && !newer(it.tbl, it.key, it.at) }.fold(k) { a, x -> a.with(x.tbl, x.key, x.row).copy(outbox = a.outbox - "${x.tbl}\n${x.key}") }.copy(since = since) }

    // ---------- answers and tablets ----------
    fun answer(key: String): String? = rows("care")[keyOf(key)]?.str("answer")
    fun saveAnswer(key: String, answer: String?, at: String) = put("care", keyOf(key), if (answer == null) null else mapOf("key" to s(key), "answer" to s(answer), "at" to s(at)))
    fun answers(): Map<String, Answer> = rows("care").values.associate { it.str("key") to Answer(it.str("answer"), it.str("at")) }
    fun setTaken(day: String, slot: String, yes: Boolean) = put("taken", keyOf(day, slot), if (yes) mapOf("day" to s(day), "slot" to s(slot)) else null)
    fun taken(day: String) = rows("taken").values.filter { it.str("day") == day }.map { it.str("slot") }.toSet()
    /** "habit:walk:2026-12-29" and "late:2026-12-29:night" become "habit:walk" and "late:night" of that day. */
    fun day(date: String) = Day(date, taken(date), answers().filterKeys { date in it }.entries.associate { it.key.replace(":$date", "") to it.value.answer })
    fun ends(): Map<String, End> = answers().filterKeys { it.startsWith("day:") }.mapNotNull { (k, v) -> End.entries.find { it.name.equals(v.answer, true) }?.let { k.drop(4) to it } }.toMap()

    // ---------- settings ----------
    @Serializable data class Reminding(val tablets: Boolean = true, val visits: Boolean = true, val checkins: Boolean = true, val habits: Boolean = true, val times: Map<String, String> = emptyMap())
    fun setting(key: String) = rows("settings")[keyOf(key)]?.str("value")
    fun saveSetting(key: String, value: String) = put("settings", keyOf(key), mapOf("key" to s(key), "value" to s(value)))
    var reminding: Reminding
        get() = (setting("reminders")?.let { json.decodeFromString(Reminding.serializer(), it) } ?: Reminding()).let { it.copy(times = DEFAULT_TIMES + it.times) }
        set(v) = saveSetting("reminders", Json { encodeDefaults = true }.encodeToString(Reminding.serializer(), v))

    // ---------- what was typed ----------
    fun entries() = rows("history").values.map { Entry(it.long("id"), it.str("category"), map(it.str("data")), it.str("created_at"), it.str("updated_at"), it.orNull("from_paper")?.let { x -> json.decodeFromString<Ref>(x) }) }.sortedBy { it.id }
    fun saveEntry(id: Long?, category: String, data: Map<String, String>): Long {
        val n = id ?: newId()
        val now = Instant.now().toString()
        put("history", keyOf(n), mapOf("id" to JsonPrimitive(n), "category" to s(category), "data" to s(json.encodeToString(data)), "from_paper" to JsonNull, "created_at" to s(row("history", keyOf(n))?.str("created_at") ?: now), "updated_at" to s(now)))
        return n
    }
    fun deleteEntry(id: Long) = put("history", keyOf(id), null)
    fun strips() = rows("strips").values.map { it.str("typed") }.asReversed()
    fun addStrip(typed: String) { put("strips", keyOf(typed.lowercase()), null); put("strips", keyOf(typed.lowercase()), mapOf("typed" to s(typed))) }
    fun removeStrip(typed: String) = put("strips", keyOf(typed.lowercase()), null)

    /** Suggested questions are worked out each time; only the ones that were touched, and her own, are kept. */
    fun questions(wanted: List<Question>): List<Question> {
        val mine = rows("questions").map { (k, r) -> val id = json.parseToJsonElement(k).jsonArray[0].jsonPrimitive; (r.long("hidden") != 0L) to Question(if (id.isString) id.content else "#${id.content}", r.str("text"), r.str("why"), r.orNull("ref")?.let { json.decodeFromString<Ref>(it) }, r.str("answer"), r.long("done") != 0L) }
        val touched = mine.map { it.second.id }.toSet()
        return (mine.filter { !it.first }.map { it.second } + wanted.filter { it.id !in touched }).sortedWith(compareBy({ it.done }, { !it.id.startsWith("h:") }, { !it.id.startsWith("#") }))
    }
    fun saveQuestion(q: Question, hidden: Boolean = false) {
        val own = q.id.startsWith("#")
        put("questions", if (own) keyOf(q.id.drop(1).toLong()) else keyOf(q.id), if (own && hidden) null else mapOf("text" to s(q.text), "why" to s(q.why), "ref" to s(q.ref?.let { json.encodeToString(Ref.serializer(), it) }), "answer" to s(q.answer), "done" to JsonPrimitive(if (q.done) 1 else 0), "hidden" to JsonPrimitive(if (hidden) 1 else 0), "edited" to JsonPrimitive(if (own) 0 else 1)))
    }

    fun reminders() = rows("reminders").values.map { Reminder(it.long("id"), it.str("text"), it.str("date"), it.str("time")) }.sortedWith(compareBy({ it.date }, { it.time }))
    fun addReminder(text: String, date: String, time: String) { val n = newId(); put("reminders", keyOf(n), mapOf("id" to JsonPrimitive(n), "text" to s(text), "date" to s(date), "time" to s(time))) }
    fun deleteReminder(id: Long) = put("reminders", keyOf(id), null)

    fun episodes() = rows("episodes").values.map { Episode(it.long("id"), (it["entry_id"] as? JsonPrimitive)?.longOrNull, it.str("what"), it.long("urgent") != 0L, it.str("at"), it.str("said"), it.str("since"), map(it.str("answers")), json.decodeFromString(ListSerializer(Check.serializer()), it.str("checks").ifEmpty { "[]" }), it.orNull("check_at"), it.orNull("over")) }.sortedWith(compareBy({ it.at }, { it.id }))
    fun saveEpisode(e: Episode) = put("episodes", keyOf(e.id), mapOf("id" to JsonPrimitive(e.id), "entry_id" to (e.entryId?.let { JsonPrimitive(it) } ?: JsonNull), "what" to s(e.what), "urgent" to JsonPrimitive(if (e.urgent) 1 else 0), "at" to s(e.at), "said" to s(e.said), "since" to s(e.since), "answers" to s(json.encodeToString(e.answers)), "checks" to s(json.encodeToString(ListSerializer(Check.serializer()), e.checks)), "check_at" to s(e.checkAt), "over" to s(e.over)))

    // ---------- family ----------
    private val shares = Json { encodeDefaults = true }
    fun contacts() = rows("contacts").values.map { c -> Contact(c.long("id"), c.str("name"), c.str("relation"), c.str("phone"), json.decodeFromString(Shares.serializer(), c.str("shares")), c.str("code"), rows("told").values.filter { it.long("contact_id") == c.long("id") }.maxOfOrNull { it.str("at") }) }.sortedBy { it.id }
    fun saveContact(c: Contact): Long { val n = if (c.id == 0L) newId() else c.id; put("contacts", keyOf(n), mapOf("id" to JsonPrimitive(n), "name" to s(c.name), "relation" to s(c.relation), "phone" to s(c.phone), "shares" to s(shares.encodeToString(Shares.serializer(), c.shares)), "code" to s(c.code))); return n }
    fun deleteContact(id: Long) { put("contacts", keyOf(id), null); for (t in listOf("notes", "told")) for ((k, r) in rows(t)) if (r.long("contact_id") == id) put(t, k, null) }
    fun notes() = rows("notes").values.map { Note(it.long("id"), it.long("contact_id"), it.str("text"), it.str("at")) }.sortedBy { it.id }
    fun addNote(contact: Long, text: String, at: String) { val n = newId(); put("notes", keyOf(n), mapOf("id" to JsonPrimitive(n), "contact_id" to JsonPrimitive(contact), "text" to s(text), "at" to s(at))) }
    /** What has really been handed over, and what came back. */
    fun told(contact: Long): Map<String, String> = rows("told").values.filter { it.long("contact_id") == contact }.associate { it.str("item") to it.str("reply") }
    fun tell(item: String, contact: Long, at: String, reply: String? = null) { val k = keyOf(item, contact); val was = row("told", k); if (was == null || reply != null) put("told", k, mapOf("item" to s(item), "contact_id" to JsonPrimitive(contact), "at" to s(was?.str("at") ?: at), "reply" to s(reply ?: was?.str("reply") ?: ""))) }
    fun people() = rows("people").values.map { it.str("code") }
    fun addPerson(code: String) = put("people", keyOf(code), mapOf("code" to s(code), "address" to s("")))
    fun removePerson(code: String) { put("people", keyOf(code), null); local { it.copy(received = it.received - code, problems = it.problems - code, found = it.found - code) } }
    fun shown(key: String) = keyOf(key) in rows("shown")
    fun markShown(key: String) = put("shown", keyOf(key), mapOf("key" to s(key), "at" to s(Instant.now().toString())))

    // ---------- papers ----------
    private var broken = listOf<String>()
    /** Papers that can't be opened any more. The rest still work, and the screen says so. */
    val damaged get() = broken.size
    private fun stored(): Map<String, Paper> {
        val bad = mutableListOf<String>()
        return vault.names().filter { it.startsWith("paper-") }.mapNotNull { n -> try { n to json.decodeFromString(Paper.serializer(), vault.read(n)!!.decodeToString()) } catch (_: IOException) { bad += n; null } }.toMap().also { broken = bad }
    }
    fun papers(): List<Doc> = together(stored().values.map { if (it.text != null) readPhotoText(it.text, it.id, it.file, it.pages[0]) else buildDoc(it.lines, it.pages, it.id, it.file) })
    fun pdf(id: String): ByteArray? = stored().values.find { it.id == id }?.let { vault.read(it.pdf) }
    fun addPaper(id: String, file: String, lines: List<Line>, pages: List<Page>, bytes: ByteArray, text: String? = null) {
        val pdf = "pdf-" + Vault.newName()
        broken.firstOrNull()?.let { vault.setAside(it) } // the one she was asked to add again
        vault.write(pdf, bytes)
        vault.write("paper-" + Vault.newName(), json.encodeToString(Paper.serializer(), Paper(id, file, lines, pages, pdf, text)).toByteArray())
    }
    fun removePaper(id: String) { for ((n, p) in stored()) if (p.id == id) { vault.delete(n); vault.delete(p.pdf) } }
    fun paperRow(id: String): Fields? = stored().values.find { it.id == id }?.let { mapOf("file" to s(it.file), "bytes" to s(Base64.getEncoder().encodeToString(vault.read(it.pdf)!!)), "text" to s(it.text)) }
    /** A picture of her, for this phone only. */
    var face: ByteArray?
        get() = try { vault.read("face") } catch (_: IOException) { null }
        set(v) { if (v == null) vault.delete("face") else vault.write("face", v) }
    fun wipe() { for (n in vault.names()) vault.delete(n); kept = Kept() }
}
data class Out(val tbl: String, val key: String, val at: Long)
data class In(val tbl: String, val key: String, val at: Long, val row: Fields?)
