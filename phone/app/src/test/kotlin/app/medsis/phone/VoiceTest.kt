package app.medsis.phone

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Bundle
import android.speech.SpeechRecognizer
import androidx.activity.ComponentActivity
import androidx.compose.runtime.*
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import app.medsis.phone.ui.*
import app.medsis.rules.*
import org.junit.Rule
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowSpeechRecognizer
import java.io.File
import java.time.LocalDateTime
import kotlin.test.*

/** Asking aloud, with a microphone that is only played. */
@RunWith(RobolectricTestRunner::class) @GraphicsMode(GraphicsMode.Mode.NATIVE) @Config(sdk = [35], qualifiers = "w360dp-h780dp-xhdpi")
class VoiceTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()
    private fun shot(name: String) { rule.waitForIdle(); val v = rule.activity.window.decorView; val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888); rule.runOnUiThread { v.draw(Canvas(b)) }; File(System.getProperty("shots")!!).apply { mkdirs() }.resolve("$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) } }
    private fun words(s: String) = Bundle().apply { putStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION, arrayListOf(s)) }
    private val ear get() = shadowOf(ShadowSpeechRecognizer.getLatestSpeechRecognizer())
    private fun play(f: () -> Unit) { rule.runOnUiThread(f); rule.waitForIdle() }
    private lateinit var m: Medsis
    private lateinit var voice: Voice
    private var place by mutableStateOf("today")
    private val did = mutableListOf<Act>()
    private var adds = 0
    private fun open(hears: Boolean = true, dark: Boolean = false) {
        ShadowSpeechRecognizer.setIsOnDeviceRecognitionAvailable(hears)
        m = Bench(LocalDateTime.of(2026, 12, 29, 8, 10)).open().apply { start("Maya", true) }
        voice = Voice(rule.activity) { m.hear(it) }; voice.then = { _, r -> did += r.act; m.did(r) }
        rule.setContent { MedsisTheme(dark) { CompositionLocalProvider(LocalShell provides Shell(m, m.now, {}, {}, { place = it }, {}, { adds++ }, {}, {}, null, {}, null)) {
            Frame(place, { place = it }, {}, voice, { if (voice.state == Talk.HEARS) voice.finish() else voice.start() }) { Today(m.now, Actions(m::tablet, m::habit, {}, {}, {}, {}, {}, {})) }
        } } }
        rule.waitForIdle()
    }
    private fun press() { rule.onNodeWithContentDescription("Ask Medsis").performClick(); rule.waitForIdle() }

    @Test fun `family stands beside her picture`() {
        open(); val family = rule.onNodeWithContentDescription("Family").getUnclippedBoundsInRoot(); val me = rule.onNodeWithContentDescription("Maya, settings").getUnclippedBoundsInRoot()
        assertTrue(family.right <= me.left && family.top < me.bottom, "left of it, on the same line"); val add = rule.onAllNodesWithContentDescription("Add a paper").onFirst(); val paper = add.getUnclippedBoundsInRoot(); assertTrue(paper.right <= family.left && paper.top < me.bottom, "and adding a paper left of that"); add.performClick(); rule.waitForIdle(); assertEquals(1, adds); shot("70-home")
        rule.onNodeWithContentDescription("Family").performClick(); rule.waitForIdle(); assertEquals("family", place); shot("70-family")
    }
    @Test fun `she asks, sees her words, and hears the answer`() {
        open(); press(); assertEquals(Talk.HEARS, voice.state); rule.onNodeWithText("I am listening").assertIsDisplayed(); play { ear.triggerOnRmsChanged(8f) }; shot("71-listening")
        play { ear.triggerOnPartialResults(words("what is my")) }; rule.onNodeWithText("what is my").assertExists()
        play { ear.triggerOnPartialResults(words("what is my current condition")) }; shot("72-transcribed")
        play { ear.triggerOnEndOfSpeech() }; assertEquals(Talk.THINKS, voice.state)
        play { ear.triggerOnResults(words("what is my current condition")) }
        rule.onNodeWithText("What is my current condition").assertExists(); rule.onNodeWithText("Above the range: blood sugar and LDL cholesterol", substring = true).assertIsDisplayed(); shot("73-answer")
        play { voice.stop() }; rule.onNodeWithText("Above the range", substring = true).assertDoesNotExist()
    }
    @Test fun `danger opens its page, and the veil goes`() {
        open(); press(); play { ear.triggerOnResults(words("I have chest pain")) }
        assertEquals(listOf(Act.TELL), did); assertEquals(Talk.OFF, voice.state)
    }
    @Test fun `what the papers do not say can go on the list`() {
        open(); press(); play { ear.triggerOnResults(words("can I stop taking metformin")) }; shot("74-decision")
        rule.onNodeWithText("Put it on my list").performClick(); rule.waitForIdle()
        assertTrue(m.now.questions.any { it.text == "Can I stop taking metformin" }); assertEquals(Talk.OFF, voice.state)
    }
    /** A phone without Android's ready-made effects stays still when asked for one, so the motor itself has to run. */
    @Test fun `a press is felt once`() {
        open(); val motor = shadowOf(rule.activity.getSystemService(android.os.VibratorManager::class.java).defaultVibrator); android.os.SystemClock.sleep(200)
        rule.onNodeWithContentDescription("Family").performClick(); rule.waitForIdle(); assertEquals(Buzz.TAP, motor.milliseconds, "the icon")
        android.os.SystemClock.sleep(200); rule.onNodeWithText("Add someone").performClick(); rule.waitForIdle(); assertEquals(Buzz.TAP, motor.milliseconds, "a button")
    }
    /** Never sent to a recogniser on the internet instead. */
    @Test fun `a phone that can not listen by itself lets her type`() {
        open(hears = false); press(); assertEquals(Talk.TYPES, voice.state); assertEquals(Voice.NO_EAR, voice.why); shot("75-typing")
        rule.onNode(hasSetTextAction()).performTextInput("when do I see the doctor"); rule.onNodeWithContentDescription("Ask").performClick(); rule.waitForIdle()
        rule.onNodeWithText("9 February 2027", substring = true).assertIsDisplayed()
    }
    @Test fun `nothing said is not an answer, and a late word is not heard`() {
        open(); press(); val old = ear; play { old.triggerOnError(SpeechRecognizer.ERROR_NO_MATCH) }; rule.onNodeWithText("I didn't hear you. Please try again.").assertExists()
        play { voice.stop() }; play { old.triggerOnResults(words("I have chest pain")) }; assertEquals(Talk.OFF, voice.state); assertFalse(Act.TELL in did)
    }
    @Test fun `a fault in the answer does not close Medsis`() { open(); val v = Voice(rule.activity) { error("broken") }; play { v.heard("I have chest pain") }; assertEquals(Voice.FAILED, v.reply!!.text); assertEquals(Act.CALL, v.reply!!.act) }
    @Test fun `pressing again before a word puts it away`() { open(); press(); rule.onNodeWithContentDescription("Stop").performClick(); rule.waitForIdle(); assertEquals(Talk.OFF, voice.state) }
    @Test fun `a talk, and what she says can be undone`() {
        open(); press(); play { ear.triggerOnResults(words("hello how are you")) }; rule.onNodeWithText("I am here and well, thank you. How are you, Maya?").assertIsDisplayed(); rule.onNodeWithText("So-so").assertIsDisplayed(); shot("77-hello")
        rule.onNodeWithText("Good").performClick(); rule.waitForIdle(); assertEquals("good", m.now.day.answers["feel"]); rule.onNodeWithText("That makes me happy.", substring = true).assertExists()
        play { voice.heard("I took my tablets") }; assertEquals(setOf("morning", "meal1"), m.now.day.taken); shot("78-ticked"); rule.onNodeWithText("Undo").performClick(); rule.waitForIdle(); assertEquals(emptySet(), m.now.day.taken); assertEquals(Talk.OFF, voice.state)
        val n = m.now.entries.size; play { voice.heard("my sugar was 130 this morning") }; assertEquals(n + 1, m.now.entries.size); play { voice.undo!!() }; assertEquals(n, m.now.entries.size)
        play { voice.heard("remind me to call the clinic tomorrow at 10") }; assertTrue(m.now.own.isEmpty(), "asks first"); rule.onNodeWithText("Yes, remind me").performClick(); rule.waitForIdle(); assertEquals("Call the clinic", m.now.own.single().text)
    }
    @Test fun `silence after its question keeps the question`() { open(); play { voice.heard("hello how are you") }; play { voice.start(true) }; assertEquals(Talk.HEARS, voice.state); play { ear.triggerOnError(SpeechRecognizer.ERROR_SPEECH_TIMEOUT) }; assertEquals(Talk.DONE, voice.state); assertTrue("How are you" in voice.reply!!.text) }
    /** The model itself is tried on a phone. Here: it may take its time, and what comes too late is not said. */
    @Test fun `the AI does better, later`() {
        open(); var later: ((Reply) -> Unit)? = null; voice.better = { _, r, then -> if (r.open || r.chat) { later = then; true } else false }
        play { voice.heard("tell me a joke") }; assertEquals(Talk.THINKS, voice.state); play { later!!(Reply("What has hands but can't clap? A clock!", free = true)) }; rule.onNodeWithText("What has hands but can't clap? A clock!").assertExists()
        play { voice.heard("tell me a joke") }; val late = later!!; play { voice.stop() }; play { late(Reply("Too late")) }; assertEquals(Talk.OFF, voice.state)
        later = null; play { voice.heard("how much metformin should I take") }; assertNull(later, "her medicines never wait for the AI"); assertTrue("1000 mg" in voice.reply!!.text)
    }
    @Test fun `not well leads to the body`() {
        open(); play { voice.heard("I don't feel well") }; shot("79-not-well"); rule.onNodeWithText("Pain somewhere").performClick(); rule.waitForIdle(); assertEquals(Act.WHERE, did.last()); assertEquals(Talk.OFF, voice.state)
    }
    @Test fun `in the dark`() { open(dark = true); press(); play { ear.triggerOnResults(words("which medicines do I take")) }; shot("76-dark") }
    /** Every answer she can get, without a word of English left but names and units. */
    @Test fun `answers in Nepali`() {
        open()
        val asked = listOf("what is my current condition", "what is my blood sugar", "is my blood pressure okay", "which medicines do I take", "when is my next tablet", "tell me about amlodipine", "can I stop losartan", "what am I allergic to", "when do I see the doctor", "what is my shoe size", "I have chest pain", "I feel dizzy", "help me", "hello", "how are you", "thank you", "who are you", "I took my tablets", "my blood pressure is 128 over 80", "my sugar was 130", "remind me to call the clinic tomorrow at 10", "I feel good", "can I eat before the blood test", "how is my mother")
        val left = asked.associateWith { Nepali.say(m.hear(it).text) }.filter { Regex("\\b(the|your|you|is|of|in|at|was|please|and|ago|before)\\b", RegexOption.IGNORE_CASE).containsMatchIn(it.value.replace("Call the clinic", "")) }
        assertEquals(emptyMap(), left)
    }
}
