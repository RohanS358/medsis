package app.medsis.phone

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asImageBitmap
import app.medsis.phone.ui.Mine
import app.medsis.phone.ui.look
import app.medsis.phone.ui.organs
import app.medsis.rules.*
import java.security.SecureRandom
import java.time.LocalDateTime

/** Everything the screens show, worked out again after every change. */
class Now(
    val at: String, val local: Local, val record: Record, val docs: List<Doc>, val entries: List<Entry>, val episodes: List<Episode>, val advice: List<Advice>, val alerts: List<Alert>, val answers: Map<String, Answer>,
    val goals: List<Goal>, val slots: List<DoseSlot>, val unclear: List<String>, val spots: List<Spot>, val day: Day, val walk: WalkTarget?, val streak: Int, val ends: Map<String, End>, val warnings: List<Warning>, val habits: List<Goal>, val cards: List<Card>,
    val questions: List<Question>, val own: List<Reminder>, val contacts: List<Contact>, val notes: List<Note>, val told: Map<Long, Map<String, String>>, val strips: List<StripResult>, val reminding: Store.Reminding, val taken: Map<String, Int>, val people: List<String>, val damaged: Int, val linked: Boolean, val email: String,
    /** What to suggest, the most useful first. */ val tips: List<Tip>, /** Danger signs of those who share with her. */ val theirs: List<Card>,
) {
    val today get() = at.take(10)
    /** The code and the last update of someone who shares with her. `who`: Seal.addressee of the code, so the code itself is in no notification. */
    fun update(who: String) = people.find { Seal.addressee(it) == who }?.let { p -> local.received[p]?.let { p to it.on(today) } }
    val name get() = local.name
    val started get() = local.started
    val noPapers get() = docs.isEmpty()
    val open get() = slots.map { it to offer(it, day, at) }
    val resting get() = day.answers["feel"] == "bad"
    val done get() = goals.count { isDone(it, day) }
    val steps get() = day.answers["steps"]?.toIntOrNull()
    val stepGoal get() = day.answers["stepgoal"]?.toIntOrNull()
    val week get() = addDays(today, -(java.time.LocalDate.parse(today).dayOfWeek.value - 1)).let { m -> (0..6).map { addDays(m, it) }.map { it to ends[it] } }
    val seen get() = local.seen
    /** One suggestion, and only when nothing else asks for attention. */
    val tip get() = if (resting || warnings.isNotEmpty() || cards.isNotEmpty() || local.tipped == today) null else tipToday(tips, today)
    val odd get() = oddOrgans(spots)
    /** For when nothing else is left to do. What her doctor asked of her comes before what Medsis would like to know. */
    val question get() = if (!reminding.checkins || resting) null else cards.find { it.key.startsWith("q:") } ?: smallQuestion(answers, entries, strips.size, contacts.size, record.upcoming.any { it.id == "visit" && it.date > today }, today)
    val closed get() = questions.filter { it.done }.map { it.id }.toSet()
    val sex by lazy { aboutPatient(docs).sex }
    val report by lazy { report(record, docs, entries, alerts, episodes, advice, closed, today) }
    val days by lazy { dayItems(record, docs, entries, episodes, own) }
    /** The trouble that is being talked about: told less than six hours ago, and something is still to ask. */
    val asking get() = episodes.lastOrNull { it.over == null && minutesBetween(it.at, at) in 0..360 && nextQuestion(it) != null }
}

/** Behind the screens: papers and taps in, a day out. */
class Medsis(private val app: Context, val store: Store, private val clock: () -> LocalDateTime = LocalDateTime::now) {
    // Everyone has the same Medsis now. One that was only for looking after others keeps its people, and its own days begin today.
    init { if (store.kept.local.role == "family") store.local { it.copy(role = "patient", started = today()) } }
    private var docs = store.papers()
    private var record = buildRecord(docs, today())
    private var recordOf = today()
    fun at() = clock().toString().take(16)
    fun today() = at().take(10)
    /** False when this copy has no server. Then nothing may say that news is on its way, even if Google was linked before. */
    var canSend = true; set(v) { field = v; now = look() }
    var now by mutableStateOf(look()); private set
    /** Nobody has started yet. */
    val fresh get() = now.started.isEmpty()

    private fun look(): Now {
        Nepali.on = store.kept.local.lang == "ne" // widgets and alerts ask here too, without a screen
        Sounds.on = store.kept.local.sounds
        Mine.looks = store.kept.local.looks
        val at = at()
        val today = at.take(10)
        if (recordOf != today) { record = buildRecord(docs, today); recordOf = today } // some tablets are over, some visits have passed
        val answers = store.answers()
        val reminding = store.reminding
        val advice = readAdvice(record, docs, today, answers)
        val slots = slots(record, reminding.times)
        val goals = goalsFor(record, advice, docs, slots)
        val target = walkTarget(advice, docs)
        close(today, goals, target)
        val entries = store.entries()
        val episodes = store.episodes()
        val alerts = findAlerts(entries, record, docs)
        val questions = store.questions(questionsFor(record, docs, alerts, slots.slots, today))
        val closed = questions.filter { it.done }.map { it.id }.toSet()
        val spots = spots(record, docs, today).let { it + moreSpots(record, docs, today, it) }
        val day = day(today)
        val ends = store.ends()
        val started = store.kept.local.started.ifEmpty { today }
        // Today counts at once when it is good enough, and only a finished day can count against her.
        val live = if (settledTablets(slots.slots, day, at) && settle(goals, day, ends - today) == End.KEPT) ends + (today to End.KEPT) else ends - today
        val contacts = store.contacts()
        val own = store.reminders()
        return Now(at, store.kept.local, record, docs, entries, episodes, advice, alerts, answers, goals, slots.slots, slots.unclear, spots, day, target, streak(live, today), live,
            warnings(goals, spots, (0..4).map { addDays(today, -it) }.filter { it >= started }.map(::day), today, slots.slots.filter { offer(it, day, at) == Offer.MISSED }.map { it.id }.toSet()), nextHabits(goals, spots, day), cards(record, alerts, episodes, own, advice, answers, closed, reminding.checkins, at, entries),
            questions, own, contacts, store.notes(), contacts.associate { it.id to store.told(it.id) }, store.strips().map { judgeStrip(it, record) }, reminding, answers.keys.filter { it.startsWith("feel:") }.map { it.drop(5) }.plus(today).distinct().associateWith { store.taken(it).size }, store.people(), store.damaged, canSend && store.kept.cloud?.token != null, store.kept.cloud?.email ?: "",
            tips(goals, spots, (0..7).map { addDays(today, -it) }.filter { it >= started }.map(::day), store.kept.local.seen, readings(entries), today, day.answers["feel"] == "bad" || episodes.any { it.over == null }), theirCards(store.people().mapNotNull { p -> store.kept.local.received[p]?.let { Seal.addressee(p) to it } }.toMap(), today) { who, title -> saw(who, today, title) in store.kept.local.said })
    }
    /** A day's answers, with the night before it when that is sure. */
    private fun day(date: String) = store.day(date).let { d -> d.copy(answers = d.answers - "sleep" + (store.kept.local.seen[date]?.sure?.let { mapOf("sleep" to "$it") } ?: emptyMap())) }
    private fun readings(entries: List<Entry>) = entries.filter { it.category == "reading" }.mapNotNull { e -> (e.data["value"] ?: "").split('/').mapNotNull { it.toDoubleOrNull() }.takeIf { it.isNotEmpty() }?.let { Reading(e.data["kind"] ?: "", e.data["when"] ?: e.createdAt.take(10), it[0], it.getOrNull(1)) } }
    /** Settles the days that are over, oldest first, and sets today's step goal. */
    private fun close(today: String, goals: List<Goal>, target: WalkTarget?) {
        val started = store.kept.local.started.ifEmpty { return }
        var d = maxOf(started, addDays(today, -60))
        while (d < today) { if (store.answer("day:$d") == null) store.saveAnswer("day:$d", settle(goals, day(d), store.ends()).name.lowercase(), at()); d = addDays(d, 1) }
        if (store.answer("stepgoal:$today") == null) {
            val past = (1..28).map { addDays(today, -it) }
            val last = past.firstNotNullOfOrNull { store.answer("stepgoal:$it")?.toIntOrNull() }
            // Worked out again once a week.
            val same = last != null && past.take(7).any { store.answer("stepgoal:$it")?.toIntOrNull() != last }
            // The paper's own number leads. Her usual day only says where to begin.
            val usual = if (same) last else stepGoal(past.mapNotNull { store.answer("steps:$it")?.toIntOrNull() }.filter { it > 0 }, last)
            store.saveAnswer("stepgoal:$today", "${stepsToday(target, usual)}", at())
            if (target != null) store.saveAnswer("cardiogoal:$today", "${target.minutes}", at())
        }
    }
    /** The bar in the notifications, the widgets and the alarms follow every change. */
    var after: () -> Unit = {}
    fun refresh() { now = look(); after() }
    private fun save(key: String, answer: String?) { store.saveAnswer("$key:${today()}", answer, at()); refresh() }
    private fun then(f: () -> Unit) { f(); refresh() }

    // ---------- papers ----------
    fun start(name: String, samples: Boolean) { store.local { it.copy(name = name.trim().take(60), started = today(), role = if (samples) "maya" else "patient", tour = true) }; if (samples) samples() else reload() }
    /** Maya's ten papers, to try it with. */
    fun samples() { for (f in app.assets.list("samples").orEmpty().sorted()) keep(f, app.assets.open("samples/$f").use { it.readBytes() }); reload() }
    private fun keep(name: String, bytes: ByteArray): Doc? {
        val id = paperId(bytes)
        if (docs.any { it.id == id }) return null
        val (lines, pages) = readLines(bytes)
        store.addPaper(id, name, lines, pages, bytes)
        return buildDoc(lines, pages, id, name)
    }
    fun reload() { docs = store.papers(); record = buildRecord(docs, today()); store.saveAnswer("stepgoal:${today()}", null, at()); store.saveAnswer("cardiogoal:${today()}", null, at()); refresh() }
    /** A photo, or a scan, that waits to be read and checked. Nothing of it is kept until then. */
    var shot: Shot? = null
    /** `text`: what the person compared with the photo. Only that counts, never what the AI made of it. */
    fun addPhoto(shot: Shot, text: String): String {
        val id = paperId(shot.jpeg)
        if (docs.any { it.id == id }) throw Unreadable("This photo is already here")
        val d = readPhotoText(text.take(20_000), id, "photo-$id.jpg", shot.page())
        if (d.date.isEmpty()) throw Unreadable("I can't find the date. Add a line near the top like \"Date: 2026-07-19\".")
        if (docs.any { it.title == d.title && it.date == d.date }) throw Unreadable("You already have this paper: ${d.title}, ${human(d.date)}")
        if (d.sections.none { it.passages.isNotEmpty() }) throw Unreadable("There is no text to save")
        store.addPaper(id, d.file, d.lines, d.pages, shot.jpeg, text.take(20_000))
        return became(d)
    }
    /** Says plainly what became of it. Silence would look like "all is well". */
    fun addPaper(name: String, bytes: ByteArray): String {
        val alone = try { keep(name, bytes) ?: return "This paper is already here." } catch (e: Scanned) { throw e } catch (e: Unreadable) { return e.message!! }
        return became(alone)
    }
    private fun became(alone: Doc): String {
        store.mark("paper", keyOf(alone.id))
        reload()
        val d = docs.find { it.id == alone.id } ?: alone
        val r = buildRecord(listOf(d), today())
        return when {
            !d.personal -> "I saw no patient name on it, so I keep it as general reading. Nothing in it changes your medicines or results."
            d.date.isEmpty() -> "I couldn't find a date I am sure of, so I kept it, but it changes nothing in your medicines or results."
            r.medicines.isEmpty() && r.series.isEmpty() && r.allergies.isEmpty() && r.upcoming.isEmpty() -> "I kept it, but I found no medicines or results in it that I am sure of. Please read it yourself."
            d.unsure -> "Added. I read its date as ${human(d.date)}. The newest dose is the one I use, so please check that date."
            else -> "Added: ${d.title}, ${human(d.date)}."
        }
    }
    /** From another device. Returns nothing: a paper that can't be read here is left out. */
    fun paperArrived(id: String, name: String, bytes: ByteArray?, text: String? = null) { if (bytes == null) store.removePaper(id) else if (docs.none { it.id == id } && paperId(bytes) == id) try { if (text != null) readPhotoText(text, id, name).let { store.addPaper(id, name, it.lines, it.pages, bytes, text) } else keep(name, bytes) } catch (_: Unreadable) {}; docs = store.papers() }
    fun removePaper(id: String) { store.removePaper(id); store.mark("paper", keyOf(id)); reload() }

    // ---------- the day ----------
    /** Only while it may still be answered: a day that is over stays as it was. */
    fun tablet(slot: DoseSlot, taken: Boolean?) {
        val today = today()
        if (offer(slot, store.day(now.today), at()) == Offer.CLOSED) return refresh()
        store.setTaken(today, slot.id, taken == true)
        store.saveAnswer("late:$today:${slot.id}", if (taken == false) "no" else null, at())
        refresh()
    }
    /** The last minute to which this can be put off: a tablet only within its hour. Null: any time today. */
    fun latest(key: String): String? { val (kind, day, slot) = (key.split(':') + listOf("", "")).take(3); return if (kind != "dose" && kind != "again") null else now.slots.find { it.id == slot }?.let { plusMinutes("${day}T${it.time}", LATE.toLong()) } }
    /** "Remind me later". Marks nothing as done. */
    fun later(key: String, until: String) {
        val last = latest(key)
        if (last != null && until > last) return
        val k = key.replace("again:", "dose:")
        store.local { it.copy(snooze = it.snooze + (k to until), said = it.said - k - k.replace("dose:", "again:")) }; refresh()
    }
    /** From a watch or another app. The larger number stands, because one of the two may have missed some. */
    fun watched(what: String, n: Int) { val was = store.answer("$what:${today()}")?.toIntOrNull(); if (n > 0 && (was == null || (if (what == "steps" || what == "cardio") n > was else n != was))) save(what, "$n") }
    /** What the screen or a watch saw on a day. Kept for two months, on this phone only. */
    fun seen(date: String, f: (Seen) -> Seen) {
        val was = store.kept.local.seen[date] ?: Seen()
        val new = f(was)
        if (new != was) then { store.local { l -> l.copy(seen = (l.seen + (date to new)).filterKeys { it >= addDays(today(), -60) }) } }
    }
    /** What she says stands above a watch, and a watch above the estimate. */
    fun slept(date: String, n: Seen) { val rank = listOf("", "phone", "watch", "you"); seen(date) { if (rank.indexOf(n.by) < rank.indexOf(it.by)) it else it.copy(sleep = n.sleep, from = n.from, to = n.to, by = n.by) } }
    fun measured(id: String, kind: String, value: String, day: String) { val k = "health:$id"; if (store.shown(k) || store.entries().any { it.category == "reading" && it.data["kind"] == kind && it.data["value"] == value && it.data["when"] == day }) return; store.markShown(k); then { store.saveEntry(null, "reading", mapOf("kind" to kind, "value" to value, "when" to day, "note" to "From your watch or another app")) } }
    fun habit(g: Goal, yes: Boolean?) = save(g.id, when (yes) { true -> "yes"; false -> "no"; null -> null })
    fun feel(mood: String?) = save("feel", mood)
    /** From the phone's own step counter, which only runs up since the phone was started. It is also read around midnight, so little falls between two days. */
    fun steps(sensor: Long) {
        val today = today()
        val l = store.kept.local
        val count = StepCount(l.sensor.takeIf { l.sensorDay == today }, store.answer("steps:$today")?.toIntOrNull() ?: 0).read(sensor)
        if (l.sensor == sensor && l.sensorDay == today) return
        store.local { it.copy(sensor = sensor, sensorDay = today) }
        save("steps", "${count.today}")
    }
    fun card(c: Card, answer: String): String {
        val at = at()
        var back = ""
        val id = c.key.split(':').getOrNull(1)?.toLongOrNull()
        val e = store.episodes().find { it.id == id }
        if (c.key.startsWith("check:") && e != null) {
            val checks = e.checks + Check(at, answer)
            store.saveEpisode(e.copy(checks = checks, checkAt = nextCheck(e.urgent, checks.size, at)))
            if (answer == "gone") { finish(e.id); back = if (e.urgent) "I am so glad. Please still tell a doctor today." else "So glad!" }
            else back = if (e.urgent) "Please call for help now. I will ask again soon." else if (answer == "worse") "I am sorry. Please phone the clinic today." else "I wrote it down, and I will ask again tomorrow."
        } else if (c.key.startsWith("doctor:") && answer == "yes" && e != null) store.saveEpisode(e.copy(answers = e.answers + ("doctor" to "yes")))
        else if (answer == "remind") { store.addReminder("Call the clinic about: ${c.title.removeSuffix(" is due")}", addDays(today(), 1), "10:00"); back = "I will remind you tomorrow at 10." }
        store.saveAnswer(c.key, kept(c.key, answer, at), at)
        refresh()
        return back
    }

    // ---------- when something is wrong ----------
    /** From a picture or the body: written down, put on the Summary, and offered to family. Returns whether to get help at once. */
    fun tell(sentence: String): Episode? {
        val at = at()
        val sign = symptomsIn(sentence, record.watches, docs.passages()).firstOrNull()
        val open = store.episodes().lastOrNull { it.what == sign?.name && it.over == null && minutesBetween(it.at, at) < 360 }
        val id = when {
            sign == null -> null
            open != null -> { store.saveEpisode(open.copy(checkAt = nextCheck(open.urgent, open.checks.size, at))); open.id } // said twice is still once
            else -> {
                val old = store.entries().find { it.category == "symptom" && it.data["what"] == sign.name }
                val entry = store.saveEntry(old?.id, "symptom", (old?.data ?: emptyMap()) + mapOf("what" to sign.name, "when" to human(at.take(10)), "ongoing" to "Yes"))
                store.newId().also { store.saveEpisode(Episode(it, entry, sign.name, sign.urgent, at, sentence, "", checkAt = nextCheck(sign.urgent, 0, at), over = null)) }
            }
        }
        store.saveAnswer("feel:${today()}", "bad", at)
        refresh()
        return store.episodes().find { it.id == id }
    }
    /** Pressing "Call for help" also tells the family. */
    fun help(): Long { val at = at(); val open = store.episodes().lastOrNull { it.what == "Asked for help" && it.over == null && minutesBetween(it.at, at) < 60 }; val id = open?.id ?: store.newId().also { store.saveEpisode(Episode(it, null, "Asked for help", true, at, "Call for help", "", checkAt = nextCheck(true, 0, at), over = null)) }; refresh(); return id }
    fun answer(id: Long, question: String, answer: String) { val e = store.episodes().find { it.id == id } ?: return; if (question == "help" && answer == "over") finish(id, mapOf("help" to "over")) else store.saveEpisode(e.copy(answers = e.answers + (question to answer))); refresh() }
    private fun finish(id: Long, more: Map<String, String> = emptyMap()) {
        val e = store.episodes().find { it.id == id } ?: return
        store.saveEpisode(e.copy(answers = e.answers + more, checkAt = null, over = e.over ?: at()))
        store.entries().find { it.id == e.entryId }?.let { x -> if (store.episodes().none { it.entryId == x.id && it.over == null }) store.saveEntry(x.id, x.category, x.data + ("ongoing" to "No")) }
    }
    /** "That was a mistake": takes it back, and family who already heard are told so. */
    fun mistake(id: Long) = then {
        finish(id, mapOf("mistake" to "yes"))
        val e = store.episodes().find { it.id == id }
        val entry = e?.entryId
        if (entry != null && store.episodes().none { it.entryId == entry && "mistake" !in it.answers }) store.deleteEntry(entry)
        if (store.episodes().none { it.at.take(10) == today() && "mistake" !in it.answers }) store.saveAnswer("feel:${today()}", null, at())
    }

    /** The answer to something asked aloud. Nothing is written down here. */
    fun hear(said: String) = reply(said, known())
    fun known() = Known(record, docs, now.spots, now.report, now.slots, now.goals, now.day, at(), now.name, now.day.answers["feel"] ?: "", now.contacts)
    /** What she said is done at once. Returns how to take it back, or null when there was nothing to do. */
    fun did(r: Reply): (() -> Unit)? { val p = r.what.split('|'); return when (r.act) {
        Act.MOOD -> { val was = now.day.answers["feel"]; feel(r.what); { feel(was) } }
        Act.TICK -> { val s = now.slots.filter { it.id in p && it.id !in now.day.taken }; for (x in s) tablet(x, true); { for (x in s) tablet(x, null) } }
        Act.READING -> { val had = store.entries().map { it.id }.toSet(); if (entry(null, "reading", mapOf("kind" to p[0], "value" to p[1], "when" to today(), "note" to p[2])).isNotEmpty()) null else ({ store.entries().filter { it.id !in had && it.category == "reading" }.forEach { deleteEntry(it.id) } }) }
        Act.LOOK -> { val l = now.local; val sizes = listOf(.9f, 1f, 1.2f, 1.4f); val i = sizes.indexOfLast { it <= l.size + .01f }.coerceAtLeast(0); look { when (r.what) { "up" -> it.copy(size = sizes[(i + 1).coerceAtMost(3)]); "down" -> it.copy(size = sizes[(i - 1).coerceAtLeast(0)]); else -> it.copy(theme = r.what) } }; { look { it.copy(size = l.size, theme = l.theme) } } }
        else -> null
    } }

    // ---------- the other sections ----------
    fun strip(typed: String) { val t = typed.trim().take(120); if (t.isNotEmpty()) then { store.addStrip(t) } }
    fun removeStrip(typed: String) = then { store.removeStrip(typed) }
    fun remind(f: (Store.Reminding) -> Store.Reminding) = then { store.reminding = f(store.reminding) }
    /** Returns what is wrong with it, or "". */
    fun addReminder(text: String, date: String, time: String): String { if (text.isBlank()) return "Write what to remind you of"; if (date != "daily" && "${date}T$time" <= at()) return "That time has already passed"; then { store.addReminder(text.trim().take(200), date, time) }; return "" }
    fun deleteReminder(id: Long) = then { store.deleteReminder(id) }
    fun entry(id: Long?, category: String, data: Map<String, String>): String {
        val d = data.mapValues { it.value.trim().take(500) }.filterValues { it.isNotEmpty() }
        if (d["what"] == null && d["value"] == null) return "Please fill in the first box"
        // Not something for a list, and nobody is told.
        if (dark("${d["what"] ?: ""}. ${d["note"] ?: ""}")) return DARK_WORDS
        if (category == "reading") { val bp = d["kind"] == "Blood pressure"; if (!Regex(if (bp) """\d{2,3}/\d{2,3}""" else """\d{1,3}(\.\d+)?""").matches(d["value"] ?: "")) return if (bp) "Write blood pressure as two numbers, like 126/78" else "Please write it as a number" }
        then { store.saveEntry(id, category, d) }
        // A number that was asked for every day is done once it is written down.
        if (category == "reading" && (d["when"] ?: today()) == today()) mapOf("Blood pressure" to "bp", "Blood sugar" to "glucose", "Weight" to "weigh")[d["kind"]]?.let { k -> now.goals.find { it.id == "habit:$k" }?.let { habit(it, true) } }
        return ""
    }
    fun deleteEntry(id: Long) = then { store.deleteEntry(id) }
    fun question(q: Question, remove: Boolean = false) = then { store.saveQuestion(q, remove) }
    fun ask(text: String) { val t = text.trim().take(500); if (t.isNotEmpty() && now.questions.none { it.text == t }) then { store.saveQuestion(Question("#${store.newId()}", t, "", null, "", false)) } }
    fun job(id: String, done: Boolean) = then { store.saveAnswer("q:job:$id", if (done) "done" else "later:${at()}", at()) }
    /** Connects to the person who gave this code. Returns what is wrong, or nothing. */
    fun join(said: String): String {
        val x = inviteCode(said)
        if (x.length != 32) return "The code has 32 letters and numbers. This one has ${x.length}."
        if (now.contacts.any { plainCode(it.code) == x }) return "This code is from your own Medsis. Ask them for theirs."
        store.addPerson(x); refresh()
        return ""
    }
    fun contact(c: Contact) = then { store.saveContact(c.copy(name = c.name.trim().take(60), relation = c.relation.trim().take(60), phone = c.phone.trim().take(30), code = c.code.ifEmpty { readable(32) })) }
    fun deleteContact(id: Long) = then { store.deleteContact(id) }
    fun note(contact: Long, text: String) { if (text.isNotBlank()) then { store.addNote(contact, text.trim().take(500), at()) } }
    /** Their copy of Medsis really has it now. */
    fun arrived(contact: Long, items: List<String>) { val new = items - store.told(contact).keys; for (x in new) store.tell(x, contact, at()); if (new.isNotEmpty()) refresh() }
    private fun saw(who: String, day: String, title: String) = "family:saw:$who:$day:$title"
    /** She opened their summary with these alerts in it, so Today is done with them until tomorrow. `who`: Seal.addressee of their code. */
    fun saw(who: String, u: Update) { val new = u.urgent().map { saw(who, today(), it.title) } - store.kept.local.said; if (new.isNotEmpty()) then { store.local { it.copy(said = new.fold(it.said) { s, k -> s.andSaid(k) }) } } }
    /** Her answer to someone who shares with her has reached them. */
    fun answered(code: String, item: String, words: String) = then { store.local { l -> l.received[code]?.let { l.copy(received = l.received + (code to it.answered(mapOf(item to words)))) } ?: l } }
    fun updateFor(c: Contact): Update = buildUpdate(c, now.name, at(), store.told(c.id), record, now.alerts, now.episodes, now.notes, now.entries, now.closed, now.questions.filter { !it.done }.map { it.text }, now.slots, now.reminding.tablets, now.day.taken, now.own).copy(about = about().cut(c.shares))
    private fun about() = now.report.let { r -> UAbout(now.sex, now.day.answers["feel"] ?: "", now.resting, now.done, now.goals.size, now.streak, now.steps, now.organs().map(now::look), r.conditions.map { UFact(it.text, it.more) }, r.said.map { it.text }, r.saidBy, docs.filter { it.personal }.asReversed().map { UFact(it.title, listOf(if (it.date.isEmpty()) "" else human(it.date), it.author.ifEmpty { it.org }).filter { x -> x.isNotEmpty() }.joinToString(", ")) }, now.local.looks) }
    fun look(f: (Local) -> Local) = then { store.local(f) }
    fun rename(name: String) = then { store.local { it.copy(name = name.trim().take(60)) }; store.mark("account", "[]") }
    /** How a medicine looks, only for this phone. */
    fun looks(name: String, look: String) = look { it.copy(looks = it.looks + (name to look)) }
    /** A picture of her: small, square, locked like everything else. null takes it away. */
    fun face(bytes: ByteArray?) { store.face = bytes; showFace() }
    private fun showFace() { Mine.face = store.face?.let { android.graphics.BitmapFactory.decodeByteArray(it, 0, it.size) }?.asImageBitmap() }
    init { showFace() }
    fun wipe() { store.wipe(); showFace(); reload() }
}
private const val ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789"
/** A code people can read out and type: groups of four, no look-alike letters. */
fun readable(length: Int) = SecureRandom().let { r -> (1..length).map { ALPHABET[r.nextInt(30)] }.joinToString("").chunked(4).joinToString("-") }
fun plainCode(s: String) = s.uppercase().filter { it in 'A'..'Z' || it in '0'..'9' }
/** What was typed, pasted or scanned: the code alone, or the whole link in its QR code. */
fun inviteCode(s: String) = plainCode(s.trim().replace(Regex("^medsis:/*join/*", RegexOption.IGNORE_CASE), ""))
