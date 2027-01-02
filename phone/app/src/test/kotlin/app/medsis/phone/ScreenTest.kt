package app.medsis.phone

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.*
import androidx.compose.ui.unit.dp
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import app.medsis.phone.ui.*
import app.medsis.rules.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.LocalDateTime
import kotlin.test.*

/** The real screens, drawn on this computer. Pictures go to phone/build/shots. */
@RunWith(RobolectricTestRunner::class) @GraphicsMode(GraphicsMode.Mode.NATIVE) @Config(sdk = [35], qualifiers = "w360dp-h780dp-xhdpi")
class ScreenTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()
    private fun shell(m: Medsis, now: Now, go: (String) -> Unit = {}) = Shell(m, now, {}, {}, go, {}, {}, {}, {}, null, {}, null)
    private fun page(m: Medsis, at: String = "today", dark: Boolean = false) = show(dark) { var p by remember { mutableStateOf(at) }; CompositionLocalProvider(LocalShell provides shell(m, m.now) { p = it }) { Frame(p, { p = it }, {}) { Today(m.now, act(m)) } } }
    private fun act(m: Medsis, organ: (Organ) -> Unit = {}) = Actions(m::tablet, m::habit, organ, {}, {}, {}, {}, { m.feel(null) })
    private fun shot(name: String) { rule.waitForIdle(); val v = rule.activity.window.decorView; val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888); rule.runOnUiThread { v.draw(Canvas(b)) }; File(System.getProperty("shots")!!).apply { mkdirs() }.resolve("$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) } }
    private fun show(dark: Boolean = false, content: @Composable () -> Unit) = rule.setContent { MedsisTheme(dark) { Box(Modifier.background(colours.page)) { content() } } }
    private fun maya(h: Int = 8, min: Int = 10) = Bench(LocalDateTime.of(2026, 12, 29, h, min)).let { it to it.open().apply { start("Maya", true) } }

    @Test fun `a newer Medsis waits at the end of Today`() {
        val b = Bench(); val m = b.open(); m.start("Hari", false)
        try { NewVersion.ready = "9.0.0"; page(m); shot("90-newer"); rule.onNodeWithText("Update now").assertExists() } finally { NewVersion.ready = null }
    }
    @Test fun `her day by tapping`() {
        val (b, m) = maya(); page(m)
        shot("1-morning")
        val pill = rule.onAllNodes(hasText("Calendar") and hasClickAction()).onLast().getUnclippedBoundsInRoot().top; assertTrue(rule.onNodeWithContentDescription("I took it").getUnclippedBoundsInRoot().bottom < pill, "the button is not under the pill on a small phone")
        rule.onNodeWithContentDescription("I took it").performClick(); rule.waitForIdle()
        assertEquals(setOf("morning"), m.now.day.taken)
        rule.runOnUiThread { b.time = b.time.withHour(10); m.refresh() }
        rule.onNodeWithText("Missed at 8:30 am").assertExists(); shot("1-missed"); val top = rule.onAllNodes(hasText("Calendar") and hasClickAction()).onLast().getUnclippedBoundsInRoot().top; assertTrue(rule.onNodeWithText("I took it").getUnclippedBoundsInRoot().bottom < top, "nor is the question"); rule.onNodeWithText("I took it").performClick()
        rule.onNodeWithContentDescription("Blood vessels, 0 of 3 done today. LDL cholesterol: 109 mg/dL, higher than the range on the paper").assertExists()
        rule.waitForIdle(); repeat(5) { if (m.now.habits.isNotEmpty()) { rule.onNodeWithContentDescription("Done").performClick(); rule.waitForIdle() } }
        assertEquals(6, m.now.done); rule.onNodeWithText("All good").assertExists(); rule.onNodeWithText("How do you feel today?").assertExists(); shot("2-afternoon")
        rule.runOnUiThread { b.time = b.time.withHour(19).withMinute(5); m.refresh() }; rule.onNodeWithContentDescription("I took it").performClick()
        rule.runOnUiThread { b.time = b.time.withHour(21).withMinute(5); m.refresh() }; rule.onNodeWithContentDescription("I took it").performClick(); rule.waitForIdle()
        rule.onNodeWithText("All looked after").assertExists(); rule.onNodeWithText("1 day").assertExists(); shot("3-done"); rule.onNodeWithText("Good").performScrollTo().performClick(); rule.waitForIdle(); assertEquals("good", m.now.day.answers["feel"]); assertTrue(m.now.question!!.key.startsWith("q:job"), "what the doctor asked comes first"); shot("3-question"); rule.onRoot().performTouchInput { swipeUp(centerY, centerY - 300f) }; rule.waitForIdle(); rule.onNodeWithText("Yes, done").performClick(); rule.waitForIdle(); assertNull(m.now.question, "one a day"); rule.runOnUiThread { b.time = b.time.plusDays(1); m.refresh() }; assertNotNull(m.now.question)
    }
    /** The AI itself is tried in EyeTest. Here: nothing is saved before it was compared, and what was corrected counts. */
    @Test fun `a photo counts only once it was compared`() {
        val m = Bench().open().apply { start("Sita", false) }
        m.shot = Shot(File("../../tests/people/sita_pregnancy/03_handwritten_prescription_2026-02-27.jpg").readBytes())
        val read = "# Marigold Women's Clinic\nName: Sita Example\n## Rx\n1. Tab. Levothyroxine 50 mcg OD empty stomach\n2. Tab. Ferrous sulphate 200 mg BD"
        var said = ""
        show { CompositionLocalProvider(LocalShell provides shell(m, m.now)) { PhotoSheet(m, {}, { read to listOf("2. Tab. Ferrous sulphate 200 mg BD") }) { said = it } } }
        rule.waitForIdle(); shot("60-photo"); rule.onNodeWithText("Check these first").assertExists(); rule.onNodeWithText("Save this paper").assertDoesNotExist()
        rule.onNodeWithText("The medicines and numbers match").performScrollTo().performClick(); rule.onNodeWithText("Save this paper").performScrollTo().performClick(); rule.waitForIdle()
        assertEquals("", said); assertTrue(m.now.docs.isEmpty()); rule.onNodeWithText("I can't find the date", substring = true).assertExists()
        rule.onNode(hasSetTextAction()).performTextReplacement(read.replace("## Rx", "Date: 27 Feb 2026\n## Rx")); rule.waitForIdle()
        rule.onNodeWithText("Save this paper").assertDoesNotExist() // a correction has to be compared again
        rule.onNodeWithText("The medicines and numbers match").performScrollTo().performClick(); rule.onNodeWithText("Save this paper").performScrollTo().performClick(); rule.waitForIdle()
        assertEquals("Added: Marigold Women's Clinic, 27 February 2026.", said)
        assertEquals(listOf("Ferrous sulphate", "Levothyroxine"), m.now.record.medicines.map { it.name }); assertTrue(m.now.docs.single().photo)
        assertFailsWith<Unreadable> { m.addPhoto(m.shot!!, read) }
    }
    @Test fun `an invitation shown, scanned and agreed to`() {
        val m = Bench().open().apply { start("Maya", false); contact(Contact(0, "Asha", "Daughter", "", Shares(), "", null)) }
        page(m, "family"); rule.onNodeWithText("Invitation code").performScrollTo().performClick(); rule.waitForIdle()
        rule.onNodeWithContentDescription("QR code of the invitation for Asha").performScrollTo().assertIsDisplayed(); shot("62-invite")
    }
    @Test fun `scanning asks for the camera first`() { show { Column { ScanSheet { "" }; JoinSheet({}, {}) } }; rule.onNodeWithText("Allow the camera").assertIsDisplayed(); rule.onNodeWithText("Connect").assertIsDisplayed(); shot("63-scan") }
    @Test fun `three ways to add a paper`() { show { AddSheet({}, {}, {}) }; for (t in listOf("Take a photo", "Choose a picture", "Choose a PDF")) rule.onNodeWithText(t).assertIsDisplayed(); shot("61-add") }
    @Test fun nepali() {
        val (_, m) = maya()
        try {
            m.look { it.copy(lang = "ne") }; page(m); shot("40-nepali")
            rule.onNodeWithContentDescription("खाएँ").performClick(); rule.waitForIdle(); assertEquals(setOf("morning"), m.now.day.taken)
        } finally { Nepali.on = false }
    }
    /** Opens every section in Nepali and writes down what is still in English. Names, doses, units and quotes are meant to stay. */
    @Test fun `every section in Nepali`() {
        val (_, m) = maya(); m.contact(Contact(0, "Asha", "Daughter", "9800000000", Shares(), "", null)); val left = StringBuilder()
        try {
            m.look { it.copy(lang = "ne") }
            page(m)
            for (label in listOf("आज", "औषधि", "स्वास्थ्य", "पात्रो", "परिवार")) {
                rule.onAllNodes((hasText(label) or hasContentDescription(label)) and hasClickAction()).onLast().performClick(); rule.waitForIdle(); shot("41-${listOf("आज", "औषधि", "स्वास्थ्य", "पात्रो", "परिवार").indexOf(label)}"); left.append("## ").append(label).append("\n")
                fun walk(n: androidx.compose.ui.semantics.SemanticsNode) {
                    val said = (n.config.getOrElseNullable(androidx.compose.ui.semantics.SemanticsProperties.Text) { null }?.map { it.text } ?: emptyList()) + (n.config.getOrElseNullable(androidx.compose.ui.semantics.SemanticsProperties.ContentDescription) { null } ?: emptyList())
                    said.filter { Regex("[A-Za-z]{3}").containsMatchIn(it) }.forEach { left.append(it).append("\n") }; n.children.forEach(::walk)
                }
                walk(rule.onRoot(useUnmergedTree = true).fetchSemanticsNode())
            }
        } finally { Nepali.on = false; File(System.getProperty("shots")!!, "left.txt").writeText(left.toString()) }
    }
    @Test fun dark() { val (b, m) = maya(); b.time = b.time.plusDays(2).withHour(12); m.habit(m.now.goals.first { it.id == "habit:salt" }, true); m.steps(100); m.steps(2900); page(m, dark = true); shot("4-dark-warning") }
    @Test fun `largest letters`() {
        RuntimeEnvironment.setFontScale(2f); val (_, m) = maya(); page(m); shot("5-large")
        rule.onNodeWithContentDescription("I took it").assertIsDisplayed().performClick(); assertEquals(setOf("morning"), m.now.day.taken); rule.onNodeWithText("Help").performScrollTo().assertIsDisplayed(); shot("6-large-below")
    }
    @Test fun `a medicine has one colour on every page`() { for (n in listOf("Losartan", "Vitamin D3")) for (d in listOf(" 50 mg", " 2.5 mg", "  mg")) assertEquals(paintOf(n), paintOf(n + d)) }
    @Test fun `every picture`() = art(false)
    @Test fun `every picture, dark`() = art(true)
    private fun art(dark: Boolean) {
        val all = listOf("walk", "sugar", "salt", "greens", "fruit", "feet", "water", "fluidlimit", "oil", "glucose", "bp", "weigh", "smoke", "drink", "sleep").map { @Composable { GoalArt("habit:$it", 80.dp, .6f) } } +
            listOf("Metformin", "Losartan", "Atorvastatin", "Azithromycin").map { @Composable { Tablet(it, 80.dp) } } + listOf("morning", "afternoon", "evening", "night").map { @Composable { Sky(it, size = 80.dp) } } + listOf("good", "okay", "bad").map { @Composable { Feeling(it, 80.dp) } }
        show(dark) { androidx.compose.foundation.layout.Column { for (r in all.chunked(4)) androidx.compose.foundation.layout.Row { for (x in r) Box { x() } } } }; shot(if (dark) "15-art-dark" else "15-art")
    }
    @Test fun `a woman, a man, or neither`() {
        assertEquals("Female", maya().second.now.sex)
        show { androidx.compose.foundation.layout.Column { for (front in listOf(true, false)) androidx.compose.foundation.layout.Row { for (b in listOf(WOMAN, MAN, PERSON)) androidx.compose.foundation.Canvas(Modifier.size(120.dp, 240.dp)) { figure(b, front, "M100 66V196", null) } }
            androidx.compose.foundation.layout.Row { for (b in listOf(WOMAN, MAN, PERSON)) androidx.compose.foundation.Canvas(Modifier.size(120.dp)) { region(b, 32f, 0f, 136f, listOf(Organ.HEART)) } } } }; shot("16-figures")
    }
    @Test fun `every organ can be drawn`() {
        assertEquals(Organ.entries.toSet(), PLACES.keys)
        val sets = listOf(listOf(Organ.BONES), listOf(Organ.JOINTS, Organ.EARS), listOf(Organ.NERVES), listOf(Organ.BLOOD, Organ.TEETH), listOf(Organ.BRAIN, Organ.LUNGS, Organ.HEART, Organ.STOMACH, Organ.GUT, Organ.LIVER, Organ.GALL), listOf(Organ.SKIN, Organ.SPLEEN, Organ.WOMB))
        show { androidx.compose.foundation.layout.Column { sets.chunked(3).forEachIndexed { r, row -> androidx.compose.foundation.layout.Row { row.forEachIndexed { i, s -> androidx.compose.foundation.Canvas(Modifier.size(120.dp, 240.dp)) { person(if ((r + i) % 2 == 0) MAN else WOMAN, s) { Light.main } } } } } } }; shot("17-organs")
    }
    /** Three weeks of using it, some days good and some not. */
    private fun weeks() = maya().also { (b, m) -> repeat(26) { n -> for (h in listOf(8, 9, 19, 21)) { b.time = b.time.withHour(h).withMinute(5); m.refresh(); if (n !in listOf(4, 7, 15)) m.now.open.filter { it.second == Offer.TAKE }.forEach { m.tablet(it.first, true) } }; if (n !in listOf(4, 7, 15)) m.now.goals.filter { it.slots.isEmpty() }.forEach { m.habit(it, true) }; if (n == 11) m.feel("bad"); b.time = b.time.plusDays(1).withHour(8).withMinute(10); m.refresh() } }
    @Test fun `the week opens into the month`() {
        val (_, m) = weeks(); page(m); shot("18-streak"); val week = rule.onNodeWithContentDescription("This week:", substring = true)
        week.performClick(); rule.waitForIdle(); rule.onNodeWithText("January 2027").assertIsDisplayed(); rule.onNodeWithContentDescription("Month before").performClick(); rule.waitForIdle(); rule.onNodeWithText("December 2026").assertIsDisplayed(); rule.onNodeWithContentDescription("Month before").assertDoesNotExist()
        rule.onNodeWithContentDescription("Close").performClick(); rule.waitForIdle(); rule.onNodeWithText("December 2026").assertDoesNotExist()
    }
    @Test fun `the parts of a place change smoothly and start at the top`() {
        val (_, m) = maya(); page(m, "health"); rule.waitForIdle()
        fun tab(t: String) = rule.onNode(hasText(t) and SemanticsMatcher.expectValue(androidx.compose.ui.semantics.SemanticsProperties.Role, androidx.compose.ui.semantics.Role.Tab) and hasAnySibling(hasText("Papers") or hasText("Numbers")))
        rule.mainClock.autoAdvance = false
        fun frames(name: String) { for (t in listOf(48, 80, 128)) { rule.mainClock.advanceTimeBy(t.toLong()); val v = rule.activity.window.decorView; val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888); rule.runOnUiThread { v.draw(Canvas(b)) }; File(System.getProperty("shots")!!).resolve("$name-$t.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) } } }
        tab("Numbers").performClick(); frames("21-forward"); rule.mainClock.advanceTimeBy(1000)
        rule.onNodeWithText("Add my own number").assertIsDisplayed(); rule.onNodeWithText("Download report").assertDoesNotExist()
        rule.onRoot().performTouchInput { swipeUp(centerY, centerY - 60f) }; rule.mainClock.advanceTimeBy(1000)
        tab("Papers").performClick(); rule.mainClock.advanceTimeBy(1500); rule.onNodeWithText("Upload a document").assertIsDisplayed(); rule.onNodeWithText("Add my own number").assertDoesNotExist(); val top = tab("Papers").getUnclippedBoundsInRoot().top
        tab("About me").performClick(); frames("22-back"); rule.mainClock.advanceTimeBy(1500); assertEquals(top, tab("About me").getUnclippedBoundsInRoot().top); rule.onNodeWithText("Upload a document").assertDoesNotExist()
        rule.mainClock.autoAdvance = true
    }
    @Test fun `the day by time`() {
        val (b, m) = maya(10, 0); m.tablet(m.now.slots.first { it.id == "morning" }, true); page(m, "meds"); shot("23-day")
        for (w in listOf("Taken", "Missed")) rule.onAllNodesWithText(w).onFirst().assertExists(); assertEquals(2, rule.onAllNodes(hasText("Later")).fetchSemanticsNodes().size)
        rule.onNode(hasText("Atorvastatin 20 mg") and isToggleable()).performScrollTo().performClick(); assertFalse("night" in m.now.day.taken, "not hours before its time")
        rule.onNode(hasText("Losartan 50 mg") and isToggleable()).performScrollTo().performClick(); assertFalse("morning" in m.now.day.taken); rule.runOnUiThread { b.time = b.time.withHour(19).withMinute(5); m.refresh() }; rule.waitForIdle(); rule.onNodeWithText("Now").assertExists(); shot("23-day-evening")
    }
    @Test fun `the picture of the day opens into names`() {
        val (_, m) = maya(12, 0); page(m); rule.onNodeWithText("Atorvastatin 20 mg").assertDoesNotExist()
        rule.onNodeWithContentDescription("Medicines today.", substring = true).performScrollTo().performClick(); rule.waitForIdle(); rule.onNodeWithText("Atorvastatin 20 mg").assertExists(); rule.onRoot().performTouchInput { swipeUp(centerY, centerY - 500f) }; shot("24-day-open")
    }
    @Test fun `the four skies`() { val (b, m) = maya(6, 0); m.tablet(m.now.slots.first { it.id == "morning" }, true); show { androidx.compose.foundation.layout.Column { for (h in listOf(6, 13, 18, 22)) { b.time = b.time.withHour(h); m.refresh(); DayCard(m.now.doses(), m.now.at) } } }; shot("25-skies") }
    @Test fun `every shape a medicine can have`() { show { androidx.compose.foundation.layout.Column { for (r in SHAPES.chunked(4)) androidx.compose.foundation.layout.Row { for ((id, _) in r) Tablet("Metformin", 80.dp, look = "$id:orange:white") } } }; shot("26-shapes") }
    @Test fun `she chooses how it looks`() {
        val (b, m) = maya(); show { CompositionLocalProvider(LocalShell provides shell(m, m.now)) { LookSheet("Losartan", { m.looks("Losartan", it) }) {} } }
        rule.onNodeWithText("Capsule").performClick(); rule.onAllNodesWithContentDescription("blue").onFirst().performScrollTo().performClick(); rule.waitForIdle(); assertEquals("capsule:blue:white", m.now.local.looks["Losartan"]); shot("27-look"); assertEquals("capsule:blue:white", b.open().now.local.looks["Losartan"])
    }
    @Test fun `day and time in one place`() { var got = "" to ""; show { When("2026-12-29", "10:00", "2026-12-29") { d, t -> got = d to t } }; rule.onNodeWithContentDescription("When", substring = true).performClick(); rule.waitForIdle(); rule.onNodeWithContentDescription("30 December 2026").performClick(); rule.onNodeWithText("Tomorrow, 10:00 am").performClick(); assertEquals("2026-12-30" to "10:00", got) }
    @Test fun `how was today`() { val (b, m) = maya(20, 40); show { CompositionLocalProvider(LocalShell provides shell(m, m.now)) { DaySheet(m.now.today) {} } }; rule.onNodeWithText("How was today?").assertExists(); shot("28-evening") }
    private fun asha(m: Medsis, shares: Shares = Shares()): Pair<Medsis, String> { m.contact(Contact(0, "Asha", "Daughter", "98", shares, "", null)); val a = Bench(m.at().let(LocalDateTime::parse).plusMinutes(1)).open(); a.start("Asha", false); val code = plainCode(m.now.contacts.last().code); a.store.addPerson(code); receive(app, a.store, code, m.updateFor(m.now.contacts.last())); a.refresh(); return a to code }
    /** What someone who shares looks like, from a phone and from a laptop, which used to send less. */
    @Test fun `how they are`() {
        val (_, m) = maya(20, 0); m.feel("good"); m.tablet(m.now.slots[0], true); val (a, code) = asha(m); val u = a.now.local.received[code]!!
        page(a, "family"); shot("29-family-list"); rule.onNodeWithText("1 not ticked today").assertExists(); rule.onNodeWithText("See how they are").performClick(); rule.waitForIdle(); shot("29-family")
        rule.onNodeWithText("Updated 8:00 pm").assertExists(); rule.onNodeWithText("Allergy: Penicillin (skin rash)").assertExists(); rule.onNodeWithText("Medicines").performScrollTo(); rule.onRoot().performTouchInput { swipeUp(centerY, centerY - 300f) }; rule.waitForIdle(); rule.onNodeWithText("Medicines").performClick(); rule.waitForIdle(); shot("29-family-below")
        for (x in listOf("Add paper", "Download report", "Not well")) rule.onNodeWithText(x).assertDoesNotExist()
        rule.onNodeWithText("‹ Back").performScrollTo().performClick(); rule.waitForIdle(); rule.onNodeWithText("Add someone").assertExists()
        rule.runOnUiThread { a.store.local { it.copy(received = mapOf(code to u.copy(at = "2026-12-29T20:05", about = null))) }; a.refresh() }; rule.waitForIdle(); rule.onNodeWithText("See how they are").performClick(); rule.waitForIdle(); rule.onNodeWithContentDescription("Blood vessels, nothing to do. LDL cholesterol: 109 mg/dL, higher than the range on the paper").assertExists(); shot("29-family-laptop")
    }
    @Test fun `their warning, on her own page and in the list, until it is answered`() = warning(false)
    @Test fun `their warning in the dark`() = warning(true)
    private fun warning(dark: Boolean) {
        val x = if (dark) "-dark" else ""; val (_, m) = maya(8, 10); val (_, h) = maya(8, 5); h.rename("Ram"); h.tell("I have chest pain")
        h.contact(Contact(0, "Maya", "Wife", "98", Shares(), "", null)); val code = plainCode(h.now.contacts.single().code); m.contact(Contact(0, "Asha", "Daughter", "9800000000", Shares(), "", null)); m.store.addPerson(code); m.store.addPerson("C".repeat(32)); receive(app, m.store, code, h.updateFor(h.now.contacts.single())); m.refresh()
        page(m, dark = dark); val card = { rule.onNodeWithText("Ram has a warning sign").getUnclippedBoundsInRoot().top }
        assertTrue(card() > rule.onNodeWithContentDescription("I took it").getUnclippedBoundsInRoot().top, "her own tablet comes first"); shot("31-today-due$x"); rule.onNodeWithContentDescription("I took it").performClick(); rule.waitForIdle()
        assertTrue(card() < rule.onAllNodesWithContentDescription("Done").onFirst().getUnclippedBoundsInRoot().top); shot("31-today$x")
        rule.runOnUiThread { m.tell("I have chest pain") }; rule.waitForIdle(); assertTrue(card() > rule.onAllNodesWithText("Chest pain", substring = true).onFirst().getUnclippedBoundsInRoot().top, "her own danger comes first"); shot("31-today-own$x"); rule.runOnUiThread { m.mistake(m.now.episodes.single().id) }; rule.waitForIdle()
        rule.onNodeWithText("See how they are").performScrollTo().performClick(); rule.waitForIdle(); shot("31-warning$x"); rule.onNodeWithText("Chest pain").assertExists(); for (r in REPLIES) rule.onNodeWithText(r).assertExists()
        rule.onNodeWithText("‹ Back").performClick(); rule.waitForIdle(); rule.onNodeWithText("Has a warning sign").assertExists(); rule.onNodeWithText("Waiting for the first update").assertExists(); rule.onNodeWithText("Call Asha").assertExists(); shot("31-list$x")
        rule.runOnUiThread { m.answered(code, "e${h.now.episodes.single().id}", REPLIES[0]) }; rule.waitForIdle(); assertEquals(emptyList(), m.now.theirs); rule.onNodeWithText("Has a warning sign").assertDoesNotExist(); rule.onNodeWithText("You answered: I am calling you now").assertExists()
    }
    @Test fun `their urgent number is red, and opening it is enough`() {
        val (_, m) = maya(8, 10); val (_, h) = maya(8, 5); h.rename("Ram"); h.entry(null, "reading", mapOf("kind" to "Blood sugar", "value" to "45", "when" to "2026-12-29")); h.contact(Contact(0, "Maya", "Wife", "98", Shares(), "", null)); val code = plainCode(h.now.contacts.single().code); val u = h.updateFor(h.now.contacts.single()); val title = u.alerts.single { it.level == "urgent" }.title
        m.store.addPerson(code); receive(app, m.store, code, u); m.refresh(); page(m); assertTrue(rule.onNodeWithText(title).getUnclippedBoundsInRoot().top > rule.onNodeWithContentDescription("I took it").getUnclippedBoundsInRoot().top, "her own tablet comes first"); rule.onNodeWithContentDescription("I took it").performClick(); rule.waitForIdle(); shot("34-today-alert")
        rule.onNodeWithText("See how they are").performScrollTo().performClick(); rule.waitForIdle(); shot("34-summary-alert"); rule.onNodeWithText("Has a warning sign").assertExists(); rule.onNodeWithText(title).assertExists(); for (r in REPLIES) rule.onNodeWithText(r).assertDoesNotExist(); assertEquals(emptyList(), m.now.theirs)
        rule.onNodeWithText("‹ Back").performClick(); rule.waitForIdle(); rule.onNodeWithText("Has a warning sign").assertExists(); shot("34-list-alert")
    }
    @Test fun `nobody yet, and the two ways to add someone`() {
        val (_, m) = maya(); page(m, "family"); shot("32-empty"); rule.onNodeWithText("Add someone").performClick(); rule.waitForIdle(); shot("32-two"); rule.onNodeWithText("I see how they are").performClick(); rule.waitForIdle(); shot("32-code")
        rule.onNode(hasSetTextAction()).performTextInput("a".repeat(32)); rule.onNodeWithText("Connect").performClick(); rule.waitForIdle()
        assertEquals(listOf("A".repeat(32)), m.now.people); assertEquals(emptyList(), m.now.contacts, "seeing someone shares nothing"); rule.onNodeWithText("Waiting for the first update").assertExists()
        rule.onNodeWithText("Add someone").performClick(); rule.waitForIdle(); rule.onNodeWithText("They see how I am").performClick(); rule.waitForIdle(); rule.onNodeWithText("What they may see").assertExists(); shot("32-mine")
    }
    @Test fun `family in Nepali`() {
        val (_, h) = maya(8, 5); h.rename("Ram"); h.tell("I have chest pain"); val (a, _) = asha(h); a.contact(Contact(0, "Sita", "Sister", "98", Shares(), "", null))
        try { a.look { it.copy(lang = "ne") }; var at by mutableStateOf("today"); show { CompositionLocalProvider(LocalShell provides shell(a, a.now) { at = it }) { Frame(at, { at = it }, {}) { Today(a.now, act(a)) } } }; shot("33-today-nepali"); rule.runOnUiThread { at = "family" }; shot("33-list-nepali"); rule.runOnUiThread { at = "family:${Seal.addressee(a.now.people.single())}" }; shot("33-warning-nepali") } finally { Nepali.on = false }
    }
    @Test fun widgets() {
        val (b, m) = maya(8, 10); val p = { _: String, _: Int -> android.app.PendingIntent.getActivity(app, 1, android.content.Intent(), android.app.PendingIntent.FLAG_IMMUTABLE) }; val q = { _: String, _: Int, _: String, _: String -> p("", 0) }
        val views = mutableListOf<android.view.View>()
        fun add() = views.add(Widgets.large(app, m.now, false, p, q).apply(rule.activity, null))
        add(); assertEquals("Time for Losartan", views[0].findViewById<android.view.View>(R.id.title).contentDescription)
        m.tablet(m.now.slots.first { it.id == "morning" }, true); m.tablet(m.now.slots.first { it.id == "meal1" }, true); b.time = b.time.withHour(10); m.refresh(); add(); assertTrue(Widgets.top(m.now) is Top.Habit); b.time = b.time.withHour(12); m.refresh(); add(); assertEquals(Top.Feel, Widgets.top(m.now)); m.feel("good"); for (g in m.now.habits) m.habit(g, true); add(); assertTrue(Widgets.top(m.now) is Top.Rest)
        rule.setContent { androidx.compose.foundation.layout.Column { for (v in views) androidx.compose.ui.viewinterop.AndroidView({ v }, Modifier.size(340.dp, 170.dp)) } }; shot("30-widgets")
    }
    @Test fun `the day by time, dark`() { val (_, m) = maya(); page(m, "meds", dark = true); shot("23-day-dark") }
    @Test fun month() { val (_, m) = weeks(); show { Box(Modifier.size(328.dp, 480.dp)) { Month(m.now) {} } }; shot("19-month") }
    @Test fun `month in the dark, in Nepali`() { val (_, m) = weeks(); try { m.look { it.copy(lang = "ne") }; show(true) { Box(Modifier.size(328.dp, 480.dp)) { Month(m.now) {} } }; shot("20-month-nepali") } finally { Nepali.on = false } }
    private fun someDays(): Medsis { val (b, m) = weeks(); b.time = b.time.withHour(8).withMinute(35); m.looks("Metformin", "oval:white"); m.looks("Losartan", "round:green"); m.looks("Atorvastatin", "capsule:orange:white"); m.tablet(m.now.slots.first { it.id == "morning" }, true); m.habit(m.now.goals.first { it.id == "habit:greens" }, true); m.steps(100); m.steps(2000); return m }
    private val press: (String, Int) -> android.app.PendingIntent = { _, _ -> android.app.PendingIntent.getActivity(app, 1, android.content.Intent(), android.app.PendingIntent.FLAG_IMMUTABLE) }
    private val tick: (String, Int, String, String) -> android.app.PendingIntent = { _, _, _, _ -> press("", 0) }
    private fun widget(k: Class<*>, now: Now, w: Int, h: Int, empty: Boolean = false): Bitmap {
        val d = rule.activity.resources.displayMetrics.density
        fun px(x: Int) = (x * d).toInt()
        fun exactly(x: Int) = android.view.View.MeasureSpec.makeMeasureSpec(px(x), android.view.View.MeasureSpec.EXACTLY)
        val v = Widgets.make(app, k, now, empty, empty, press, tick, Room.of(k, w, h)).apply(rule.activity, android.widget.FrameLayout(rule.activity)); v.measure(exactly(w), exactly(h)); v.layout(0, 0, px(w), px(h))
        return Bitmap.createBitmap(px(w), px(h), Bitmap.Config.ARGB_8888).also { v.draw(Canvas(it)) }
    }
    /** Columns and rows each asks for, and the largest it may well be pulled to. */
    private val spans = mapOf("small" to (2 to 1), "large" to (4 to 2), "day" to (4 to 2), "now" to (4 to 1), "feel" to (4 to 1), "next" to (2 to 2), "list" to (4 to 3), "habits" to (4 to 3), "body" to (2 to 3), "organs" to (4 to 1), "ring" to (2 to 2), "streak" to (2 to 2), "month" to (4 to 3), "steps" to (2 to 2), "numbers" to (4 to 1), "visit" to (3 to 1), "help" to (1 to 1))
    /** All of them on one sheet, in the cells of a home screen `col` by `row` dp. */
    private fun sheet(name: String, now: Now, col: Int, row: Int, gap: Int, empty: Boolean = false, more: Int = 0) {
        val d = rule.activity.resources.displayMetrics.density; val pad = 14; val all = Widgets.ALL.map { k -> val (c, r) = spans.getValue(Room.nameOf(k)); widget(k, now, col * c + gap * (c - 1), row * (r + more) + gap * (r + more - 1), empty) }
        val wide = ((col * 8 + gap * 7 + pad * 3) * d).toInt(); var x = pad * d; var y = pad * d; var high = 0; val at = all.map { b -> if (x + b.width > wide) { x = pad * d; y += high + pad * d; high = 0 }; val p = x to y; x += b.width + pad * d; high = maxOf(high, b.height); p }
        val out = Bitmap.createBitmap(wide, (y + high + pad * d).toInt(), Bitmap.Config.ARGB_8888); val c = Canvas(out); c.drawColor(0xFF7F9AA0.toInt()); all.zip(at) { b, (px, py) -> c.drawBitmap(b, px, py, null) }
        File(System.getProperty("shots")!!).apply { mkdirs() }.resolve("$name.png").outputStream().use { out.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
    /** A home screen draws a TextView in its own font, whatever the layout asks for. */
    @Test fun `no widget leaves its words to the home screen`() {
        fun all(v: android.view.View): List<android.view.View> = listOf(v) + ((v as? android.view.ViewGroup)?.let { g -> (0 until g.childCount).flatMap { all(g.getChildAt(it)) } } ?: emptyList())
        val now = someDays().now
        for (k in Widgets.ALL) for (empty in listOf(false, true)) assertTrue(all(Widgets.make(app, k, now, empty, empty, press, tick).apply(rule.activity, null)).none { it is android.widget.TextView }, k.simpleName)
    }
    /** On a Samsung home screen, which has large cells, and on one with small cells. */
    @Test fun `widgets at every size`() { val now = someDays().now; sheet("60-samsung", now, 82, 93, 24); sheet("61-small-cells", now, 70, 74, 14); sheet("62-taller", now, 82, 93, 24, more = 1); sheet("63-empty", now, 82, 93, 24, empty = true) }
    @Test @Config(sdk = [35], qualifiers = "w360dp-h780dp-night-xhdpi") fun `widgets in the dark, in Nepali`() { val m = someDays(); try { m.look { it.copy(lang = "ne") }; sheet("64-dark-nepali", m.now, 82, 93, 24) } finally { Nepali.on = false } }
    @Test @Config(sdk = [30]) fun `widgets before Android 12`() = sheet("65-android-11", someDays().now, 82, 93, 24)
    /** Every widget, as it stands on a home screen. These pictures are also what the widget list shows: res/drawable-nodpi. */
    @Test fun `every widget`() {
        val m = someDays(); val p = press; val q = tick
        assertEquals(Room.MADE_FOR.keys, Widgets.ALL.map(Room::nameOf).toSet())
        for (k in Widgets.ALL) { val n = Room.nameOf(k); val (w, h) = Room.MADE_FOR.getValue(n); File(System.getProperty("shots")!!).apply { mkdirs() }.resolve("w-$n.png").outputStream().use { widget(k, m.now, w, h).compress(Bitmap.CompressFormat.PNG, 100, it) } }
        val l = Widgets.make(app, ListWidget::class.java, m.now, false, false, p, q).apply(rule.activity, null); val rows = l.findViewById<android.view.ViewGroup>(R.id.rows); assertEquals(4, rows.childCount)
        fun may(i: Int) = rows.getChildAt(i).findViewById<android.view.View>(R.id.tick).hasOnClickListeners()
        assertFalse(may(0), "taken already"); assertTrue(may(1), "due now"); assertFalse(may(3), "not hours before its time")
        for (k in Widgets.ALL) assertNotNull(Widgets.make(app, k, m.now, true, true, p, q).apply(rule.activity, null))
    }
    @Test fun organ() { val (_, m) = maya(); show { OrganSheet(Organ.FATS, m.now, act(m)) }; rule.onNodeWithText("Prescription").assertExists(); rule.onNodeWithText("Why?").assertDoesNotExist(); rule.onNode(hasText("Atorvastatin 20 mg") and hasClickAction()).performClick(); rule.waitForIdle(); rule.onNodeWithText("once daily, at night", substring = true).assertExists(); assertFalse("night" in m.now.day.taken); shot("7-organ") }
    private fun nights(m: Medsis, by: String = "phone") { for (n in 0..28) m.seen(addDays(m.today(), -n)) { if (n <= 7) Seen(330 + n * 8, "23:40", "05:10", by, 290 - n * 9, 50, 64 + n % 3) else Seen(440, "22:00", "05:20", by, 180, 0, 62) } }
    @Test fun suggestion() { val (_, m) = maya(); nights(m); for (c in m.now.cards) m.card(c, c.answers.lastOrNull()?.first ?: "ok"); page(m); assertNotNull(m.now.tip); val up = { rule.onRoot().performTouchInput { swipeUp(centerY, centerY - 500f) }; rule.waitForIdle() }; up(); up(); shot("17-tip"); rule.onNodeWithText("Put the phone away an hour before bed").performClick(); rule.waitForIdle(); up(); up(); rule.onNodeWithText("Show the paper").assertExists(); shot("17-why"); rule.onNodeWithContentDescription("Put this away").performScrollTo().performClick(); rule.waitForIdle(); assertNull(m.now.tip) }
    @Test fun `your days`() { val (_, m) = maya(); m.steps(100); m.steps(2000); nights(m); page(m, "health:numbers"); shot("18-days") }
    @Test fun `your days, nothing known, in Nepali and then with nights`() { val (_, m) = maya(); try { m.look { it.copy(lang = "ne") }; page(m, "health:numbers"); shot("18-days-empty"); rule.runOnUiThread { nights(m) }; shot("18-days-nepali"); val left = m.now.tips.flatMap { t -> listOf(t.title) + t.why }.map(Nepali::say).filter { Regex("[a-z]{4}").containsMatchIn(it) }; assertEquals(emptyList(), left) } finally { Nepali.on = false } }
    @Test fun night() { val (_, m) = maya(); nights(m); show { CompositionLocalProvider(LocalShell provides shell(m, m.now)) { NightSheet(m.now) {} } }; shot("19-night"); rule.onNodeWithText("That's right").performClick(); assertEquals("you", m.now.seen[m.today()]!!.by) }
    @Test fun `an organ with sleep`() { val (_, m) = maya(); nights(m, "watch"); m.tablet(m.now.slots[0], true); show { CompositionLocalProvider(LocalShell provides shell(m, m.now)) { OrganSheet(Organ.SUGAR, m.now, act(m)) } }; shot("20-organ-sleep") }
    @Test fun unwell() { val (_, m) = maya(); show { CompositionLocalProvider(LocalShell provides shell(m, m.now)) { UnwellSheet({}) } }; shot("8-unwell"); rule.onNodeWithText("Pain somewhere").performClick(); shot("8-pain") }
    @Test fun help() { val (_, m) = maya(); m.contact(Contact(0, "Asha", "Daughter", "9800000000", Shares(), "", null)); val e = m.tell("I have chest pain")!!; show { CompositionLocalProvider(LocalShell provides shell(m, m.now)) { HelpSheet(e) } }; shot("9-help") }
    @Test fun welcome() { var got = "" to true; show { Welcome(false, null, {}) { n, samples -> got = n to samples } }; shot("0-welcome"); rule.onNodeWithText("For me").assertDoesNotExist(); rule.onNodeWithText("I look after someone").assertDoesNotExist(); rule.onNode(hasSetTextAction()).performTextInput("Asha"); rule.onNodeWithText("Start").performClick(); assertEquals("Asha" to false, got) }
    @Test fun list() { val (_, m) = maya(); show { ListSheet(m.now, act(m)) }; shot("11-list") }
    @Test fun `every section opens from the pill`() {
        val (_, m) = maya(); m.strip("Amlodipine 5 mg"); m.contact(Contact(0, "Asha", "Daughter", "9800000000", Shares(), "", null)); page(m)
        for ((label, sees) in listOf("Meds" to "Losartan", "Health" to "Download report", "Calendar" to "December 2026", "Family" to "Call Asha")) { rule.onAllNodes((hasText(label) or hasContentDescription(label)) and hasClickAction()).onLast().performClick(); rule.waitForIdle(); rule.onAllNodesWithText(sees, substring = true).onFirst().assertExists(); shot("12-$label") }
        rule.onNodeWithContentDescription("Maya, settings").performClick(); rule.waitForIdle(); rule.onNodeWithText("Delete everything").assertExists(); shot("13-settings")
    }
    @Test fun `the wheels set a time`() { var t = "21:00"; show { Time(t) { t = it } }; rule.onNodeWithText("9:00 pm").performClick(); rule.waitForIdle(); rule.onNodeWithContentDescription("Hour").performTouchInput { swipeUp(centerY + 48.dp.toPx(), centerY - 48.dp.toPx(), 400) }; rule.waitForIdle(); rule.onNode(hasContentDescription("Set ", substring = true)).performClick(); assertNotEquals("21:00", t); assertTrue(t.endsWith(":00") && t > "21:00" || t < "13:00", t) }
    @Test fun `a press clicks once`() { var n = 0; show { val under = androidx.compose.foundation.LocalIndication.current as Clicks; CompositionLocalProvider(androidx.compose.foundation.LocalIndication provides Clicks(under.under) { n++ }) { RowLine("Press") { } } }; rule.onNodeWithText("Press").performClick(); rule.waitForIdle(); assertEquals(1, n); rule.onNodeWithText("Press").performClick(); rule.waitForIdle(); assertEquals(2, n) }
    @Test fun tour() { var done = false; show { TourCard("Maya", "102") { done = true } }
        for (i in 1..5) { rule.mainClock.advanceTimeBy(1500); shot("50-tour-$i"); rule.onNodeWithText(if (i < 5) "Next" else "Let's start").performClick() }; assertTrue(done) }
    @Test fun `tour in Nepali, dark, large`() { RuntimeEnvironment.setFontScale(1.4f); val (_, m) = maya(); try { m.look { it.copy(lang = "ne") }; show(true) { TourCard("Maya", "102") {} }; rule.mainClock.advanceTimeBy(1500); shot("51-tour-nepali"); rule.onNodeWithText("अर्को").performClick(); rule.mainClock.advanceTimeBy(1500); shot("51-tour-nepali-2") } finally { Nepali.on = false } }
    @Test fun `opens, and says goodbye`() { val (_, m) = maya(); var bye by mutableStateOf(false); var ends by mutableIntStateOf(0); rule.mainClock.autoAdvance = false
        fun later(ms: Long) = rule.mainClock.advanceTimeBy(ms)
        fun now(name: String) { val v = rule.activity.window.decorView; val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888); rule.runOnUiThread { v.draw(Canvas(b)) }; File(System.getProperty("shots")!!).apply { mkdirs() }.resolve("$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) } }
        show { CompositionLocalProvider(LocalShell provides shell(m, m.now)) { Box { Frame("today", {}, {}) { Today(m.now, act(m)) }; if (ends < 1 || bye && ends < 2) key(bye) { Intro(bye, true) { ends++ } } } } }
        later(150); now("52-open-1"); later(850); now("52-open-2"); later(650); now("52-open-3"); later(1500); assertEquals(1, ends)
        rule.runOnUiThread { bye = true }; repeat(3) { later(50); rule.waitForIdle() }; later(1200); now("53-bye"); rule.onNodeWithText("See you soon").assertExists(); later(2500); assertEquals(2, ends) }
    @Test fun allow() { show { AllowPage(listOf(Allowed("tell", "Reminders", "Tablets, visits and today's bar", Icons.bell, false), Allowed("over", "Over other apps", "A small card when a tablet is due", Icons.pill, false), Allowed("steps", "Steps", "Counted by the phone itself", Icons.walk, false)), {}, {}) }; shot("14-allow") }
}
