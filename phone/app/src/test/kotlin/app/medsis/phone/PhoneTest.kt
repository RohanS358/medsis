package app.medsis.phone

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import app.medsis.phone.ui.Mine
import app.medsis.phone.ui.doses
import app.medsis.phone.ui.look
import app.medsis.phone.ui.organs
import app.medsis.rules.*
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.PDPage
import com.tom_roush.pdfbox.pdmodel.encryption.AccessPermission
import com.tom_roush.pdfbox.pdmodel.encryption.StandardProtectionPolicy
import kotlinx.serialization.json.Json
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.file.Files
import java.time.LocalDateTime
import javax.crypto.spec.SecretKeySpec
import kotlin.test.*

internal val app: Context get() = ApplicationProvider.getApplicationContext()
internal val key = SecretKeySpec(ByteArray(32) { it.toByte() }, "AES")
private const val CODE = "ABCDEFGHJKMNPQRSTVWXYZ2345678923"
internal class Bench(var time: LocalDateTime = LocalDateTime.of(2026, 12, 29, 10, 0), val dir: File = Files.createTempDirectory("medsis").toFile()) {
    init { PDFBoxResourceLoader.init(app) }
    fun open() = Medsis(app, Store(Vault(dir, key))) { time }
}

@RunWith(RobolectricTestRunner::class) @Config(sdk = [35])
class PhoneTest {
    @Before fun before() { PDFBoxResourceLoader.init(app) }
    private fun resource(name: String) = javaClass.getResourceAsStream("/$name")!!.use { it.readBytes() }

    /** Another PDF reader than the laptop's: positions may differ a little, what the papers say may not. */
    @Test fun `every sample paper says the same as on the laptop`() {
        val json = Json { explicitNulls = false }
        for ((who, files) in listOf("maya" to app.assets.list("samples")!!.sorted().map { it to app.assets.open("samples/$it").use { s -> s.readBytes() } }, "hari" to listOf("1_prescription", "2_lab", "3_letter", "4_leaflet").map { "$it.pdf" to resource("$it.pdf") }) + listOf("aarav_child_asthma", "bikram_heart_kidney", "kamala_breast_cancer", "sita_pregnancy", "tenzin_tb_remote").map { p -> p.substringBefore('_') to java.io.File("../../tests/people/$p").listFiles()!!.filter { it.extension == "pdf" && "scanned" !in it.name }.sorted().map { it.name to it.readBytes() } }) {
            val docs = together(files.map { (f, b) -> readLines(b).let { (l, p) -> buildDoc(l, p, paperId(b), f) } })
            val laptop = json.decodeFromString<List<Doc>>(resource("golden/$who.docs.json").decodeToString())
            for ((a, b) in laptop.zip(docs)) {
                assertEquals(listOf(a.id, a.title, a.org, a.date, a.author, a.personal, a.unsure), listOf(b.id, b.title, b.org, b.date, b.author, b.personal, b.unsure))
                // Where a wide gap ends one thing and begins the next, the two readers may differ. The words may not. A title in w i d e letters has its gaps elsewhere.
                fun words(d: Doc) = d.sections.map { s -> (listOf(s.title) + s.passages.map { it.text }).joinToString("").replace(" ", "") }
                assertEquals(words(a), words(b), a.file)
            }
            assertEquals(json.decodeFromString<Record>(resource("golden/$who.record.json").decodeToString()), buildRecord(docs, "2026-12-29"))
        }
    }
    @Test fun `a scan, a locked and a damaged file are refused in plain words`() {
        fun pdf(lock: Boolean) = ByteArrayOutputStream().also { out -> PDDocument().use { d -> d.addPage(PDPage()); if (lock) d.protect(StandardProtectionPolicy("a", "b", AccessPermission())); d.save(out) } }.toByteArray()
        val good = app.assets.open("samples/01_visit_note_2026-02-10.pdf").use { it.readBytes() }
        assertContains(assertFailsWith<Unreadable> { readLines(pdf(false)) }.message!!, "photo or scan")
        assertContains(assertFailsWith<Unreadable> { readLines(pdf(true)) }.message!!, "password")
        for (b in listOf(ByteArray(0), "hello".toByteArray(), good.copyOf(300))) assertFailsWith<Unreadable> { readLines(b) }
    }
    @Test fun `an invitation as a QR code, read back as a camera sees it`() {
        val code = "ABCD-EFGH-JKMN-PQRS-TVWX-YZ23-4567-8923"
        val q = qr(inviteLink(code))
        // Eleven points a square, grey on grey, turned, in rows that are longer than the picture.
        for (turn in 0..3) for (night in listOf(false, true)) { val n = q.width * 11; val row = n + 37; val b = ByteArray(row * n) { 90 }
            for (y in 0 until n) for (x in 0 until n) { val (u, v) = when (turn) { 0 -> x to y; 1 -> y to n - 1 - x; 2 -> n - 1 - x to n - 1 - y; else -> n - 1 - y to x }; b[y * row + x] = if (q[u / 11, v / 11] != night) 60 else 190.toByte() }
            assertEquals("medsis://join/$code", readQr(b, row, n, n), "turned $turn, night $night") }
        val laptop = Json.decodeFromString<List<String>>(resource("golden/qr.json").decodeToString()); val m0 = (laptop.size + 8) * 6
        assertEquals("medsis://join/$code", readQr(ByteArray(m0 * m0) { i -> if (laptop.getOrNull(i / m0 / 6 - 4)?.getOrNull(i % m0 / 6 - 4) == '#') 20 else 235.toByte() }, m0, m0, m0), "drawn by the laptop")
        assertNull(readQr(ByteArray(300 * 200) { (it * 31).toByte() }, 300, 300, 200))
        for (t in listOf(code, code.lowercase(), " medsis://join/$code ", "MEDSIS://JOIN/$code", plainCode(code))) assertEquals(plainCode(code), inviteCode(t), t)
        val m = Bench().open().apply { start("Asha", false) }
        assertContains(m.join("https://example.com"), "32 letters"); assertEquals("", m.join(inviteLink(code))); assertEquals(listOf(plainCode(code)), m.now.people)
        m.contact(Contact(0, "Ram", "", "", Shares(), "", null)); assertContains(m.join(inviteLink(m.now.contacts.single().code)), "your own Medsis")
    }
    /** A library may bring its own reporting along, as ONNX Runtime did. Only the parts named here start with the app. */
    @Test fun `nothing that reports starts with the app`() {
        val all = app.packageManager.getPackageInfo(app.packageName, android.content.pm.PackageManager.GET_PROVIDERS or android.content.pm.PackageManager.GET_SERVICES or android.content.pm.PackageManager.GET_RECEIVERS)
        val names = (all.providers.orEmpty().map { it.name } + all.services.orEmpty().map { it.name } + all.receivers.orEmpty().map { it.name }).filterNot { it.startsWith("app.medsis.") || it.startsWith("androidx.") }
        assertEquals(emptyList(), names)
    }
    @Test fun `other scanners find Medsis for an invitation`() {
        val i = android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(inviteLink("ABCD"))).addCategory(android.content.Intent.CATEGORY_BROWSABLE)
        assertEquals(listOf("app.medsis.phone.MainActivity"), app.packageManager.queryIntentActivities(i.setPackage(app.packageName), 0).map { it.activityInfo.name })
    }
    @Test fun `nothing readable on the disk, and everything back after a restart`() {
        val b = Bench(); b.open().start("Maya", true)
        val m = b.open()
        assertEquals("Maya", m.now.name); assertEquals(8, m.now.goals.size); assertFalse(m.fresh)
        for (f in b.dir.walk().filter { it.isFile }) { val s = f.readBytes().toString(Charsets.ISO_8859_1); for (w in listOf("Metformin", "Maya", "%PDF")) assertFalse(w in s || w in f.name, w) }
        m.habit(m.now.goals.first { it.id == "habit:salt" }, true)
        val kept = File(b.dir, "kept"); kept.writeBytes(kept.readBytes().also { it[20] = (it[20] + 1).toByte() })
        assertEquals("Maya", b.open().now.name, "the one before is used when the newest is damaged")
        val paper = app.assets.open("samples/01_visit_note_2026-02-10.pdf").use { it.readBytes() }
        assertEquals("This paper is already here.", m.addPaper("x.pdf", paper))
        for (f in b.dir.listFiles()!!.filter { it.name.startsWith("paper-") }) if (f.length() > 0) { f.writeBytes(ByteArray(50)); break }
        val after = b.open(); assertEquals(1, after.now.damaged, "one damaged paper does not lock her out")
        for (f in app.assets.list("samples")!!) after.addPaper(f, app.assets.open("samples/$f").use { it.readBytes() })
        assertEquals(0, after.now.damaged); assertEquals(10, after.now.docs.size)
    }
    @Test fun `a day from morning to midnight`() {
        val b = Bench(LocalDateTime.of(2026, 12, 29, 8, 10)); val m = b.open(); m.start("Maya", true)
        fun at(h: Int, min: Int = 0, day: Int = 29) { b.time = LocalDateTime.of(2026, 12, day, h, min); m.refresh() }
        fun slot(id: String) = m.now.slots.first { it.id == id }
        fun goal(id: String) = m.now.goals.first { it.id == "habit:$id" }
        assertEquals(Offer.TAKE, m.now.open.first { it.first.id == "morning" }.second)
        m.tablet(slot("morning"), true); at(8, 35); m.tablet(slot("meal1"), true); at(20, 30)
        assertEquals(Offer.MISSED, m.now.open.first { it.first.id == "meal2" }.second)
        m.tablet(slot("meal2"), false); m.habit(goal("walk"), true); m.habit(goal("sugar"), true); m.habit(goal("salt"), true); m.habit(goal("greens"), true)
        assertEquals(0, m.now.streak, "the night tablet is still to come")
        at(21, 5); m.tablet(slot("night"), true); assertEquals(6, m.now.done); assertEquals(1, m.now.streak)
        val stale = slot("night"); b.time = LocalDateTime.of(2026, 12, 30, 0, 1); m.tablet(stale, null)
        assertEquals(1, m.now.streak, "a day that is over can't be changed"); assertEquals(0, m.now.done)
        assertEquals("Metformin with your second meal missed", m.now.warnings.single().title)
        at(9, day = 29); assertEquals(1, m.now.streak); at(9, day = 31); assertEquals(End.FORGIVEN, m.now.week.first { it.first == "2026-12-30" }.second); assertEquals(1, m.now.streak)
        assertEquals(1, b.open().now.streak)
    }
    @Test fun `sleep and phone time stay on this phone, and lead to one suggestion`() {
        val b = Bench(LocalDateTime.of(2026, 12, 1, 9, 0)); val m = b.open(); m.start("Maya", true); m.store.startSync(false)
        fun on(d: Int, n: Seen) { m.seen("2026-12-%02d".format(d)) { n } }
        for (d in 1..21) on(d, Seen(440, by = "phone", screen = 180, late = 0)); for (d in 22..28) on(d, Seen(330, by = "phone", screen = 300, late = 50))
        b.time = LocalDateTime.of(2026, 12, 29, 9, 0); m.refresh()
        val t = m.now.tips.first { it.id == "sleep" }; assertEquals("Put the phone away an hour before bed", t.title); assertTrue(t.refs.isNotEmpty())
        assertTrue(m.store.kept.tables.values.none { r -> r.keys.any { "sleep" in it || "screen" in it || "pulse" in it } }); assertTrue(m.store.kept.outbox.keys.none { "sleep" in it || "screen" in it })
        val green = { care(Organ.HEART, m.now.goals, m.now.day, m.now.odd) }; val before = green()
        m.slept("2026-12-29", Seen(300, "00:00", "05:00", "phone")); assertEquals(before, green(), "an estimate alone changes nothing")
        m.slept("2026-12-29", Seen(450, "22:30", "06:00", "you")); assertTrue(green() > before); m.slept("2026-12-29", Seen(200, by = "watch")); assertEquals(450, m.now.seen["2026-12-29"]!!.sleep, "her own word stands")
        assertEquals(450, b.open().now.seen["2026-12-29"]!!.sleep); m.seen("2026-12-29") { it.copy(pulse = 60) }; assertNull(b.open().now.seen["2026-10-01"])
    }
    @Test fun `days from the screen's list`() {
        val z = java.time.ZoneId.systemDefault(); fun t(d: Int, h: Int, min: Int = 0) = LocalDateTime.of(2026, 12, d, h, min).atZone(z).toInstant().toEpochMilli()
        val e = listOf(t(27, 12) to true, t(27, 13) to false, t(28, 21) to true, t(28, 23, 30) to false, t(29, 6, 30) to true, t(29, 7) to false)
        val d = Screen.days(e, java.time.LocalDate.of(2026, 12, 29), t(29, 10))
        assertEquals(Seen(405, "23:45", "06:30", "phone", 30, 30), d["2026-12-29"]); assertEquals(150, d["2026-12-28"]!!.screen); assertNull(d["2026-12-27"], "the list begins in the middle of that day"); assertEquals(emptyMap(), Screen.days(emptyList(), java.time.LocalDate.of(2026, 12, 29), t(29, 10)))
    }
    @Test fun `unwell, steps and a walk`() {
        val b = Bench(); val m = b.open(); m.start("Maya", true)
        val e = m.tell("I have a pressing pain in my chest")!!; assertTrue(e.urgent); assertTrue(m.now.resting); assertFalse(m.now.habits.any { it.id == "habit:walk" })
        assertEquals("help", nextQuestion(m.now.episodes.single())!!.id); assertEquals("Chest pain", m.now.report.attention.first().text)
        m.mistake(e.id); assertFalse(m.now.resting); assertEquals(0, m.now.entries.size); assertEquals(e.id, m.now.episodes.single().id)
        m.steps(5000); assertEquals(0, m.now.steps); m.steps(6200); assertEquals(1200, m.now.steps); m.steps(40); assertEquals(1240, m.now.steps, "after a restart of the phone")
        b.time = b.time.plusDays(1); m.steps(9000); assertEquals(0, m.now.steps)
        repeat(7) { b.time = b.time.plusDays(1); m.steps(10_000); m.steps(14_000) }
        b.time = b.time.plusDays(1); m.refresh(); assertEquals(3000, m.now.stepGoal, "the leaflet's 30 minutes, also when she walks more")
    }
    @Test fun `a newer Medsis is taken only if it is newer, ours, and can be checked`() {
        fun said(tag: String, name: String = "Medsis-9.0.0-android.apk", digest: String = "\"sha256:ab\"", url: String = "https://github.com/RohanS358/medsis/releases/download/v9.0.0/a.apk") = """{"tag_name":"$tag","assets":[{"name":"$name","digest":$digest,"browser_download_url":"$url"}]}"""
        assertEquals("ab", NewVersion.read(said("v1.2.0"), "1.1.9")!!.sum); assertEquals("1.10.0", NewVersion.read(said("v1.10.0"), "1.9.0")!!.version)
        for (old in listOf("v1.1.9", "v1.1.0", "v0.9.9", "next")) assertNull(NewVersion.read(said(old), "1.1.9"), old)
        assertNull(NewVersion.read(said("v1.2.0", name = "Medsis-1.2.0-win-x64.exe"), "1.1.0")); assertNull(NewVersion.read(said("v1.2.0", digest = "null"), "1.1.0")); assertNull(NewVersion.read(said("v1.2.0", url = "https://example.com/a.apk"), "1.1.0"))
    }
    @Test fun `no papers is calm`() { val b = Bench(); val m = b.open(); m.start("Hari", false); assertTrue(m.now.noPapers); b.time = b.time.plusDays(3); m.refresh(); assertEquals(emptyList(), m.now.warnings); assertTrue(m.now.week.none { it.second == End.MISSED }) }
    @Test fun `what the laptop sealed opens here`() {
        val o = Json.parseToJsonElement(resource("golden/seals.json").decodeToString()).let { it as kotlinx.serialization.json.JsonObject }
        fun g(k: String) = (o[k] as kotlinx.serialization.json.JsonPrimitive).content
        val key = Seal.unhex(g("key"))
        assertEquals(g("key"), (Seal.unwrap(g("wrapped"), "abcd efgh jkmn pqrs")["key"] as kotlinx.serialization.json.JsonPrimitive).content)
        assertFailsWith<java.io.IOException> { Seal.unwrap(g("wrapped"), "ABCD-EFGH-JKMN-PQRT") }
        val item = o["item"] as kotlinx.serialization.json.JsonObject
        val row = mapOf("key" to "feel:2026-12-29", "answer" to "good", "at" to "2026-12-29T10:00").mapValues { kotlinx.serialization.json.JsonPrimitive(it.value) }
        val (id, data) = Seal.item(key, "care", keyOf("feel:2026-12-29"), row)
        assertEquals((item["id"] as kotlinx.serialization.json.JsonPrimitive).content, id, "the same line has the same name on both")
        assertEquals(Seal.open(key, id, (item["data"] as kotlinx.serialization.json.JsonPrimitive).content), Seal.open(key, id, data))
        assertEquals(g("addressee"), Seal.addressee(g("invite"))); assertEquals("{\"hello\":\"Asha\"}", Seal.openUpdate(Seal.un64(g("update")), g("invite"))); assertEquals("{\"version\":\"abc\"}", Seal.openUpdate(Seal.un64(g("seen")), g("invite"), "seen")); assertFails { Seal.openUpdate(Seal.un64(g("seen")), g("invite")) }
        assertEquals("x", Seal.openUpdate(Seal.update("x".repeat(40), g("invite"), "reply"), g("invite"), "reply").take(1)); assertFails { Seal.openUpdate(Seal.update("x".repeat(40), g("invite"), "reply"), g("invite")) }
    }
    @Test fun `every section keeps what is typed`() {
        val b = Bench(); val m = b.open(); m.start("Maya", true)
        assertEquals("Write blood pressure as two numbers, like 126/78", m.entry(null, "reading", mapOf("kind" to "Blood pressure", "value" to "126"))); assertEquals("", m.entry(null, "medicine", mapOf("what" to "Amoxicillin", "taking" to "Yes")))
        m.strip("Amlodipine 5 mg"); assertEquals("", m.addReminder("Call Asha", "daily", "09:00")); assertEquals("That time has already passed", m.addReminder("x", "2026-12-29", "09:00")); m.ask("May I travel?"); m.question(m.now.questions.first { it.id == "target" }.copy(done = true)); m.contact(Contact(0, "Asha", "Daughter", "98", Shares(history = false), "", null))
        val n = b.open().now
        assertEquals("urgent", n.alerts.single().level); assertEquals("urgent", n.cards.first().level); assertEquals("stopped", n.strips.single().verdict); assertEquals(1, n.own.size); assertTrue(n.questions.first { it.id == "target" }.done); assertEquals(1, n.questions.count { it.text == "May I travel?" })
        assertEquals(39, n.contacts.single().code.length); assertEquals(emptyList(), m.updateFor(n.contacts.single()).history)
        m.card(m.now.cards.first(), "ok"); assertTrue(m.now.cards.none { it.level == "urgent" })
        assertTrue("Amoxicillin" in sheet(m.now)); m.entry(null, "habit", mapOf("what" to "<script>")); assertFalse("<script>" in sheet(m.now))
    }
    @Test fun `alerts at the right minute, never late, never twice`() {
        val b = Bench(LocalDateTime.of(2026, 12, 29, 7, 0)); val m = b.open(); m.start("Maya", true)
        val said = mutableSetOf<String>()
        fun at(t: String): List<Notice> { b.time = LocalDateTime.parse("2026-12-29T$t"); m.refresh(); val n = m.now; return due(n.at, n.slots, n.day, n.goals, n.warnings, n.record, n.own, n.episodes, n.answers, true, true, true) { it in said }.also { l -> said += l.map { it.key } } }
        assertEquals(emptyList(), at("07:30")); assertEquals("2026-12-29T08:00", nextLook("2026-12-29T07:30", m.now.slots, emptyList(), emptyList()))
        val first = at("08:00"); assertEquals(listOf("dose", "goals"), first.map { it.kind }); assertEquals("Time for Losartan" to "50 mg, 8:00 am", first[0].title to first[0].body)
        assertEquals(emptyList(), at("08:10")); assertEquals(listOf("again:2026-12-29:morning", "dose:2026-12-29:meal1"), at("08:31").map { it.key }.sorted())
        m.tablet(m.now.slots.first { it.id == "morning" }, true)
        assertEquals("missed:2026-12-29:meal1", at("09:31").single().key); assertEquals(emptyList(), at("12:00")); assertEquals(listOf("evening"), at("20:30").map { it.kind }.filter { it != "missed" && it != "dose" })
    }
    @Test fun `the bar has a button for what is left`() {
        val b = Bench(LocalDateTime.of(2026, 12, 29, 12, 0)); val m = b.open(); m.start("Maya", true)
        // It stays whatever the day looks like, and comes back when swiped away.
        fun bar(): android.app.Notification { Alerts.changed(app, m); org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idleFor(java.time.Duration.ofSeconds(1)); return app.getSystemService(android.app.NotificationManager::class.java).activeNotifications.single { it.id == 1 }.notification.also { assertTrue(it.flags and android.app.Notification.FLAG_ONGOING_EVENT != 0); assertEquals("bar", org.robolectric.Shadows.shadowOf(it.deleteIntent).savedIntent.action) } }
        fun buttons() = bar().actions.orEmpty().map { "${it.title}" }
        m.feel("bad"); assertEquals(0, m.now.done); bar().let { assertEquals(android.app.Notification.VISIBILITY_PRIVATE, it.visibility); assertFalse("Losartan" in "${it.publicVersion.extras}", "a locked screen names nothing") }; m.feel(null)
        val habits = m.now.habits
        assertEquals(habits.take(3).map { it.title }, buttons())
        m.habit(habits[0], true); assertEquals(habits.drop(1).take(3).map { it.title }, buttons())
        val s = m.now.slots.last(); val (h, min) = s.time.split(":").map { it.toInt() }
        b.time = LocalDateTime.of(2026, 12, 29, h, min).minusMinutes(60); m.refresh()
        assertTrue("Took ${s.called}" in buttons())
        assertEquals(b.time.toString(), nextLook(b.time.minusMinutes(1).toString(), listOf(s), emptyList(), emptyList()))
        m.tablet(s, true); assertFalse("Took ${s.called}" in buttons())
        b.time = b.time.plusMinutes(121); m.tablet(s, null); assertFalse("Took ${s.called}" in buttons())
        m.feel("bad"); assertEquals(emptyList(), Alerts.left(m.now))
        for (g in habits) m.habit(g, true); m.feel(null); assertEquals(emptyList(), buttons()); for (x in m.now.slots) m.tablet(x, true); assertEquals(m.now.goals.size, m.now.done); bar()
    }
    @Test fun `later, but a tablet never past its hour, and nothing is marked done`() {
        val b = Bench(LocalDateTime.of(2026, 12, 29, 21, 20)); val m = b.open(); m.start("Maya", true); val k = "dose:2026-12-29:night"
        assertEquals("2026-12-29T22:00", m.latest(k)); m.later(k, "2026-12-29T22:01"); assertEquals(null, m.now.local.snooze[k]); m.later(k, "2026-12-29T21:40"); assertEquals("2026-12-29T21:40", m.now.local.snooze[k])
        assertNull(m.latest("evening:2026-12-29")); assertEquals(emptySet(), m.now.day.taken); assertEquals(0, m.now.done)
    }
    @Test fun `a picture of her stays locked, and goes when everything goes`() {
        val b = Bench(); val m = b.open(); m.start("Maya", true); val jpg = java.io.ByteArrayOutputStream().also { android.graphics.Bitmap.createBitmap(64, 64, android.graphics.Bitmap.Config.ARGB_8888).compress(android.graphics.Bitmap.CompressFormat.JPEG, 90, it) }.toByteArray()
        m.face(jpg); assertNotNull(Mine.face); assertFalse(File(b.dir, "face").readBytes().contentEquals(jpg)); b.open(); assertNotNull(Mine.face); m.wipe(); assertNull(Mine.face); assertNull(m.store.face)
    }

    @Test fun `alarming words and numbers in the forms`() {
        val b = Bench(); val m = b.open(); m.start("Maya", true)
        assertEquals(DARK_WORDS, m.entry(null, "symptom", mapOf("what" to "I feel like ending it all"))); assertEquals(DARK_WORDS, m.entry(null, "habit", mapOf("what" to "Walking", "note" to "मलाई मर्न मन लाग्छ"))); assertEquals(emptyList(), m.now.entries, "nothing is written down")
        assertEquals("", m.entry(null, "symptom", mapOf("what" to "I took all the tablets in the strip"))); assertEquals("urgent", m.now.cards.first().level); m.deleteEntry(m.now.entries.single().id)
        fun measured(kind: String, value: String, day: String = m.today()): String { m.entry(null, "reading", mapOf("kind" to kind, "value" to value, "when" to day)); return m.now.cards.first().level.also { m.deleteEntry(m.now.entries.single().id) } }
        val calm = measured("Blood sugar", "110"); assertNotEquals("urgent", calm)
        for ((kind, value) in listOf("Blood sugar" to "45", "Blood sugar" to "450", "Blood sugar" to "2.5", "Blood sugar" to "25", "Blood pressure" to "80/50", "Blood pressure" to "210/125")) assertEquals("urgent", measured(kind, value), "$kind $value")
        for ((kind, value) in listOf("Blood sugar" to "5.6", "Blood pressure" to "126/78", "Blood pressure" to "118/74")) assertEquals(calm, measured(kind, value), "$kind $value")
        assertEquals(calm, measured("Blood sugar", "45", "2026-12-20"), "last week's number is not for now")
    }

    // ---------- family on the home Wi-Fi ----------
    private fun pair(shares: Shares = Shares()): Triple<Medsis, Medsis, String> {
        val m = Bench().open(); m.start("Maya", true); m.contact(Contact(0, "Asha", "Daughter", "98", shares, "", null)); m.tell("I feel dizzy")
        val a = Bench().open(); a.start("Asha", false); val code = plainCode(m.now.contacts.single().code); a.store.addPerson(code); return Triple(m, a, code)
    }
    @Test fun `family is found on the network, and only with the code`() {
        val (m, _, code) = pair()
        Wifi.Door(app, m, 0).use { door ->
            assertNull(Wifi.find("A".repeat(32), "127.0.0.1", false, null, door.port), "a wrong code learns nothing")
            val (host, u) = Wifi.find(code, null, true, "127.0.0.77", door.port)!!; assertTrue(Wifi.isHome(host)); assertEquals("Maya", u.from); assertEquals("Dizziness", u.episodes.single().what); assertEquals("Female", u.about!!.sex); assertEquals(8, u.about!!.of); assertTrue(u.about!!.papers.isNotEmpty())
            val item = "e${u.episodes.single().id}"
            fun told() = m.now.told.values.single()[item]
            assertNull(told(), "asking for it does not mean that it arrived")
            // A stranger can repeat the request, but not make the receipt.
            fun ask(kind: String, method: String, body: ByteArray = ByteArray(0)) = runCatching { Wifi.answer(app, m, method, "/$kind/${Seal.addressee(code)}", body) }.getOrNull()
            val raw = ask("update", "GET")!!; assertNull(told()); val receipt = "{\"version\":\"${u.version}\"}"
            for (x in listOf(raw, Seal.update(receipt, code), Seal.update(receipt, code, "reply"), Seal.update(receipt, "B".repeat(32), "seen"), Seal.update("{\"version\":\"0\"}", code, "seen"), ByteArray(200))) assertNull(ask("seen", "POST", x))
            assertNull(told()); assertTrue(Wifi.seen("127.0.0.1", door.port, code, u.version!!)); assertEquals("", told(), "it has reached her")
            // The same receipt again says nothing about what came later.
            m.tell("I have chest pain"); assertFalse(Wifi.seen("127.0.0.1", door.port, code, u.version!!)); assertEquals(setOf(item), m.now.told.values.single().keys)
            fun reply(words: String, c: String = code) = Wifi.answer(app, m, "POST", "/reply/${Seal.addressee(c)}", Seal.update("{\"item\":\"$item\",\"words\":\"$words\"}", c, "reply"))
            assertNull(reply("Send me money"), "only the fixed answers"); assertNull(reply(REPLIES[0], "B".repeat(32))); assertNotNull(reply(REPLIES[0])); assertEquals(REPLIES[0], told())
            val late = "e${m.now.episodes.last().id}"; assertNotNull(Wifi.answer(app, m, "POST", "/reply/${Seal.addressee(code)}", Seal.update("{\"item\":\"$late\",\"words\":\"${REPLIES[2]}\"}", code, "reply")), "an answer proves it too"); assertEquals(REPLIES[2], m.now.told.values.single()[late])
            java.net.Socket("127.0.0.1", door.port).use { s -> s.getOutputStream().write("GET /papers HTTP/1.1\r\n\r\n".toByteArray()); assertTrue(s.getInputStream().readBytes().decodeToString().startsWith("HTTP/1.1 404")) }
        }
        assertNull(Wifi.find(code, "8.8.8.8", false, null)); for (x in listOf("8.8.8.8", "172.32.0.1", "11.0.0.1")) assertFalse(Wifi.isHome(x)); for (x in listOf("192.168.1.4", "10.0.0.2", "172.20.1.1", "::ffff:192.168.0.9")) assertTrue(Wifi.isHome(x))
    }
    @Test fun `nothing goes to someone it was not chosen for`() {
        val (m, _, _) = pair(Shares(false, false, false, false, false, false)); val u = m.updateFor(m.now.contacts.single()); assertEquals(UAbout(), u.about); assertEquals(emptyList(), u.episodes)
        m.contact(m.now.contacts.single().copy(shares = Shares(false, false, false, true, false, false))); val r = m.updateFor(m.now.contacts.single()).about!!; assertTrue(r.organs.isNotEmpty() && r.organs.all { it.of == 0 && it.care == 0f }); assertEquals(emptyList(), r.conditions); assertEquals(emptyList(), r.papers); assertEquals("", r.mood); assertNull(r.steps)
    }
    /** As it stands on the disk of a phone that was set up for looking after someone. */
    @Test fun `a phone that was only for looking after others opens as everyone's`() {
        val b = Bench(); val old = """{"tables":{"people":{"[\"$CODE\"]":{"code":"$CODE","address":""}}},"local":{"name":"Asha","role":"family","started":"2026-11-01","theme":"dark","offered":true,"received":{"$CODE":{"from":"Maya","at":"2026-12-29T09:50","shares":{},"episodes":[{"id":7,"what":"Chest pain","urgent":true,"said":"I have chest pain","at":"2026-12-29T09:45","over":null,"quiet":false,"mistake":false,"story":"","reply":""}]}},"found":{"$CODE":"192.168.1.5"},"said":["family:$CODE:urgent:7"]}}"""
        Vault(b.dir, key).write("kept", old.toByteArray())
        for (m in listOf(b.open(), b.open())) {
            val l = m.now.local; assertFalse(m.fresh); assertEquals(listOf("Asha", "patient", "2026-12-29", "dark"), listOf(l.name, l.role, l.started, l.theme)); assertTrue(l.offered, "nothing is asked again")
            assertEquals(listOf(CODE), m.now.people); assertEquals("192.168.1.5", l.found[CODE]); assertEquals("Maya", m.now.update(Seal.addressee(CODE))!!.second.from); assertEquals("Maya has a warning sign", m.now.theirs.single().title); assertEquals(setOf("family:$CODE:urgent:7"), l.said)
            assertTrue(m.now.warnings.isEmpty() && m.now.cards.isEmpty())
        }
        val m = b.open(); for (f in app.assets.list("samples")!!) m.addPaper(f, app.assets.open("samples/$f").use { it.readBytes() }); assertEquals(8, m.now.goals.size, "her own papers work"); assertTrue(m.now.warnings.all { it.id.startsWith("missed:") && it.id.endsWith(m.today()) }, "no day before today counts"); assertEquals(listOf(CODE), m.now.people)
    }
    /** Everything the screens, widgets, alerts and the doctor's sheet are made from, before and after someone else's update came. */
    @Test fun `what others share never mixes with her own`() {
        val b = Bench(LocalDateTime.of(2026, 12, 29, 8, 10)); val m = b.open(); m.start("Maya", true); m.contact(Contact(0, "Asha", "Daughter", "98", Shares(), "", null)); m.steps(100); m.steps(900)
        fun mine() = m.now.let { n -> listOf(n.goals, n.slots, n.day, n.streak, n.spots, n.organs().map(n::look), n.warnings, n.habits, n.cards, n.tips, n.alerts, n.episodes, n.entries, n.advice, n.questions, n.own, n.record, n.notes, n.told, n.steps, n.stepGoal, sheet(n), Alerts.left(n), Widgets.top(n)::class, n.doses().map { it.names to it.state }, m.updateFor(n.contacts.single()), due(n.at, n.slots, n.day, n.goals, n.warnings, n.record, n.own, n.episodes, n.answers, true, true, true) { false }.map { it.key + it.title }, m.store.kept.tables - "people") }
        val before = mine(); val r = Bench(LocalDateTime.of(2026, 12, 29, 8, 9)).open(); r.start("Ram", true); r.tell("I have chest pain"); r.entry(null, "reading", mapOf("kind" to "Blood sugar", "value" to "450", "when" to "2026-12-29")); r.entry(null, "allergy", mapOf("what" to "Peanuts")); r.contact(Contact(0, "Maya", "Wife", "", Shares(), "", null))
        val code = plainCode(r.now.contacts.single().code); m.store.addPerson(code); assertTrue(receive(app, m.store, code, r.updateFor(r.now.contacts.single()))); m.refresh()
        assertTrue(app.getSystemService(android.app.NotificationManager::class.java).activeNotifications.any { it.notification.channelId == "urgent-felt" }, "and it is felt")
        assertEquals("Ram has a warning sign", m.now.theirs.single().title); for ((x, y) in before.zip(mine())) assertEquals(x, y)
        m.answered(code, "e${r.now.episodes.single().id}", REPLIES[0]); assertEquals("Blood sugar", m.now.theirs.single().detail.take(11), "the sugar is still to be seen"); m.saw(Seal.addressee(code), m.now.update(Seal.addressee(code))!!.second); assertEquals(emptyList(), m.now.theirs); for ((x, y) in before.zip(mine())) assertEquals(x, y)
        // The next update was made before the answer came through: it stays answered. Over: nothing is left either.
        receive(app, m.store, code, r.updateFor(r.now.contacts.single())); m.refresh(); assertEquals(emptyList(), m.now.theirs)
        r.mistake(r.now.episodes.single().id); r.tell("I can't breathe"); receive(app, m.store, code, r.updateFor(r.now.contacts.single())); m.refresh(); assertEquals(1, m.now.theirs.size); r.mistake(r.now.episodes.last().id); receive(app, m.store, code, r.updateFor(r.now.contacts.single())); m.refresh(); assertEquals(emptyList(), m.now.theirs)
        m.store.removePerson(code); m.refresh(); assertEquals(1, m.now.contacts.size, "the other direction stays")
    }
    @Test fun `an urgent alert of theirs is a card until it is seen or gone`() {
        val b = Bench(); val m = b.open(); m.start("Maya", false); val who = Seal.addressee(CODE); val two = "D".repeat(32); m.store.addPerson(CODE); m.store.addPerson(two)
        fun a(level: String, title: String) = UAlert(level, title, "")
        fun come(code: String, name: String, vararg l: UAlert, e: List<UEpisode> = emptyList()) { b.time = b.time.plusMinutes(1); assertTrue(receive(app, m.store, code, Update(name, m.at(), Shares(), alerts = l.toList(), episodes = e))); m.refresh() }
        fun cards() = m.now.theirs.map { it.title to it.detail }
        val low = a("urgent", "Low one"); val ram = { t: String -> listOf("Ram has a warning sign" to t) }
        come(CODE, "Ram", a("check", "Some check"), a("note", "Some note")); assertEquals(emptyList(), cards(), "only what is urgent")
        come(CODE, "Ram", a("check", "Some check"), low); assertEquals(ram("Low one"), cards()); assertEquals(emptyList(), m.now.cards); assertEquals("family:$who", m.now.theirs.single().go); assertEquals(emptyList(), m.now.theirs.single().answers)
        come(CODE, "Ram"); assertEquals(emptyList(), cards(), "gone from the newer update"); come(CODE, "Ram", low); assertEquals(1, cards().size)
        fun open() = m.saw(who, m.now.update(who)!!.second)
        open(); assertEquals(emptyList(), cards()); come(CODE, "Ram", low); assertEquals(emptyList(), cards(), "seen today"); assertEquals(emptyList(), b.open().now.theirs, "also after a restart")
        come(CODE, "Ram", low, a("urgent", "Another")); assertEquals(ram("Another"), cards()); open(); b.time = b.time.plusDays(1); come(CODE, "Ram", low); assertEquals(ram("Low one"), cards(), "a later day")
        // One card each, and a danger sign before an alert.
        val e = UEpisode(5, "Chest pain", true, "", m.at(), null, false, false, "", ""); come(two, "Sita", low, e = listOf(e)); assertEquals(listOf("Sita has a warning sign", "Ram has a warning sign"), cards().map { it.first }); assertTrue(cards()[0].second.startsWith("Chest pain")); m.answered(two, "e5", REPLIES[0]); assertEquals(setOf("Low one"), cards().map { it.second }.toSet())
    }
    @Test fun `yesterday's update says nothing about today`() {
        val m = Bench(LocalDateTime.of(2026, 12, 29, 20, 0)).open(); m.start("Maya", true); m.feel("good"); m.contact(Contact(0, "Asha", "", "", Shares(), "", null)); val u = m.updateFor(m.now.contacts.single())
        assertEquals(u, u.on("2026-12-29")); val old = u.on("2026-12-30"); assertNull(old.doses); assertEquals("", old.about!!.mood); assertEquals(0, old.about!!.of); assertTrue(old.organs().all { it.of == 0 && it.care == 0f }); assertEquals(u.medicines, old.medicines); assertEquals(u.organs().map { it.value }, old.organs().map { it.value })
    }
    @Test fun `news of others is looked for every quarter of an hour, and her own times stand`() {
        val b = Bench(LocalDateTime.of(2026, 12, 29, 7, 30)); val m = b.open(); m.start("Maya", true); assertEquals("2026-12-29T08:00", Alerts.next(m))
        m.store.addPerson(CODE); m.refresh(); assertEquals("2026-12-29T07:45", Alerts.next(m)); b.time = b.time.withMinute(50); m.refresh(); assertEquals("2026-12-29T08:00", Alerts.next(m), "her tablet is sooner")
        b.time = b.time.withHour(8).withMinute(5); m.later("dose:2026-12-29:morning", "2026-12-29T08:12"); assertEquals("2026-12-29T08:12", Alerts.next(m)); m.store.removePerson(CODE); m.refresh(); assertTrue(Alerts.next(m) >= "2026-12-29T08:12")
        val own = (1..400).fold(setOf<String>()) { s, n -> s.andSaid("dose:$n") }; val all = (1..900).fold(own) { s, n -> s.andSaid("family:x:$n") }; assertTrue(all.containsAll(own), "their news never pushes out what was said about her tablets"); assertEquals(800, all.size)
    }
    @Test fun `a phone shares and looks at the same time`() {
        val x = Bench().open().apply { start("Maya", true) }; val y = Bench().open().apply { start("Ram", true) }
        x.contact(Contact(0, "Ram", "", "", Shares(), "", null)); y.contact(Contact(0, "Maya", "", "", Shares(), "", null)); x.tell("I have chest pain"); y.tell("I feel dizzy"); val toX = plainCode(x.now.contacts.single().code); val toY = plainCode(y.now.contacts.single().code)
        x.store.addPerson(toY); y.store.addPerson(toX); x.refresh(); y.refresh(); assertTrue(Sharing.wanted(app, x) && Sharing.wanted(app, y))
        Wifi.Door(app, x, 0).use { dx -> Wifi.Door(app, y, 0).use { dy ->
            fun fetch(to: Medsis, code: String, port: Int) { val (host, u) = Wifi.find(code, "127.0.0.1", false, null, port)!!; assertTrue(receive(app, to.store, code, u)); assertTrue(Wifi.seen(host, port, code, u.version!!)) }
            val t = listOf({ fetch(x, toY, dy.port) }, { fetch(y, toX, dx.port) }).map { f -> java.util.concurrent.CompletableFuture.runAsync(f) }; t.forEach { it.get(30, java.util.concurrent.TimeUnit.SECONDS) }
        } }
        x.refresh(); y.refresh(); assertEquals("Ram", x.now.local.received[toY]!!.from); assertEquals("Maya has a warning sign", y.now.theirs.single().title); assertEquals(emptyList(), x.now.theirs, "dizziness is no danger sign"); for (m in listOf(x, y)) assertEquals(1, m.now.told.values.single().size)
        assertEquals(listOf("Chest pain"), x.now.episodes.map { it.what }); assertEquals(listOf("Dizziness"), y.now.episodes.map { it.what })
        val only = Bench().open().apply { start("Asha", false); store.addPerson(toX); refresh() }; assertFalse(Sharing.wanted(app, only), "to look at others opens no door")
    }
    /** The laptop's own code, started by phone/family.ts. Skipped without it. */
    @Test fun `the laptop is found too`() {
        val port = System.getenv("MEDSIS_LAPTOP_PORT")?.toInt(); org.junit.Assume.assumeTrue(port != null)
        val (_, u) = Wifi.find(System.getenv("MEDSIS_LAPTOP_CODE"), "127.0.0.1", false, null, port!!)!!; assertEquals("Maya", u.from); assertTrue(u.organs().any { it.id == "fats" && it.mark == "Higher" })
        assertTrue(Wifi.seen("127.0.0.1", port, System.getenv("MEDSIS_LAPTOP_CODE"), u.version!!)); assertFalse(Wifi.seen("127.0.0.1", port, System.getenv("MEDSIS_LAPTOP_CODE"), u.version!!), "only once")
        // The other way round: a laptop in the family's hands opens this phone's update, and confirms it.
        val m = Bench().open(); m.start("Maya", true); m.contact(Contact(0, "Asha", "Daughter", "98", Shares(), System.getenv("MEDSIS_PHONE_CODE"), null)); m.tell("I feel dizzy")
        Wifi.Door(app, m, System.getenv("MEDSIS_PHONE_PORT").toInt()).use { val end = System.currentTimeMillis() + 60_000; while (m.now.told.values.single().isEmpty() && System.currentTimeMillis() < end) Thread.sleep(100) }
        assertEquals(1, m.now.told.values.single().size)
    }
    @Test fun `every alert is felt, and only the bar is still`() {
        val m = app.getSystemService(android.app.NotificationManager::class.java); m.createNotificationChannel(android.app.NotificationChannel("tablets", "old", android.app.NotificationManager.IMPORTANCE_HIGH)); Alerts.show(app, "x", "a", "b")
        assertNull(m.getNotificationChannel("tablets"), "the one that never vibrated is gone"); assertEquals(3, m.notificationChannels.count { it.shouldVibrate() && it.vibrationPattern != null }); assertFalse(m.getNotificationChannel("progress").shouldVibrate())
        val v = org.robolectric.Shadows.shadowOf(app.getSystemService(android.os.VibratorManager::class.java).defaultVibrator); Buzz.heart(app); assertTrue(v.isVibrating); assertEquals(0, v.repeat, "it goes on by itself"); Buzz.still(app); assertTrue(v.isCancelled)
        // A medicine rings until it is seen, answered, or two minutes are over. Then it still stands there, silent.
        val b = Bench(LocalDateTime.of(2026, 12, 29, 8, 0)).open(); b.start("Maya", true); fun raw(id: String) = m.getNotificationChannel(id)?.sound?.lastPathSegment
        assertEquals("medicine_alert_for_continuous_loop", raw("tablets-heard")); assertEquals("notification", raw("notes-heard"))
        m.notify(7, android.app.Notification.Builder(app, "tablets-heard").setSmallIcon(R.drawable.sign).setContentTitle("Time for Losartan").build().apply { flags = flags or android.app.Notification.FLAG_INSISTENT }); Alerts.hush(app)
        m.activeNotifications.single { it.id == 7 }.notification.let { assertEquals("progress", it.channelId); assertEquals(0, it.flags and android.app.Notification.FLAG_INSISTENT); assertEquals("Time for Losartan", it.extras.getString("android.title")) }
        try { b.look { it.copy(sounds = false) }; Alerts.show(app, "y", "a", "b"); assertNull(m.getNotificationChannel("notes-heard")); assertNull(raw("notes-quiet")); assertTrue(m.getNotificationChannel("notes-quiet").shouldVibrate(), "still felt"); assertNotNull(m.getNotificationChannel("urgent-felt").sound, "a danger sign is always heard") } finally { Sounds.on = true }
        for (p in listOf(Buzz.NOTE, Buzz.DOSE, Buzz.URGENT)) assertTrue(p[0] == 0L && p.size % 2 == 0 && p.all { it >= 0 })
    }
}
