package app.medsis.phone

import android.os.Looper
import app.medsis.rules.*
import kotlinx.coroutines.*
import org.junit.Assume
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.net.URL
import java.net.URLEncoder
import java.time.LocalDateTime
import kotlin.test.*

/** The phone's half of phone/sharing.ts, which starts the real server, a real Postgres and a real laptop copy. Skipped without them. */
@RunWith(RobolectricTestRunner::class) @Config(sdk = [35])
class SharingTest {
    /** Runs a suspending step while the main thread keeps turning. */
    private fun <T> wait(f: suspend () -> T): T {
        val d = CoroutineScope(Dispatchers.Default).async { f() }
        val end = System.currentTimeMillis() + 60_000
        while (!d.isCompleted) {
            shadowOf(Looper.getMainLooper()).idle()
            Thread.sleep(10)
            if (System.currentTimeMillis() > end) error("too slow")
        }
        return runBlocking { d.await() }
    }
    /** Google's page opens in the browser; someone picks an account there. */
    private fun link(o: Online, who: String): String = wait {
        coroutineScope {
            val r = async { o.link() }
            var i: android.content.Intent? = null
            while (i?.data == null) {
                i = shadowOf(app as android.app.Application).nextStartedActivity
                delay(20)
            }
            val u = i.data!!
            fun g(k: String) = u.getQueryParameter(k)!!
            val code = URLEncoder.encode(who + "~" + g("nonce") + "~" + g("code_challenge"), "UTF-8")
            URL(g("redirect_uri") + "/?state=" + g("state") + "&code=" + code).readText()
            r.await()
        }
    }

    @Test fun `laptop, phone and family`() {
        val server = System.getenv("MEDSIS_TEST_SERVER"); Assume.assumeTrue(server != null)
        val b = Bench(LocalDateTime.of(2026, 12, 29, 10, 0)); val m = b.open(); val o = Online(app, server, m)
        assertEquals("restore", link(o, "maya")); assertFailsWith<java.io.IOException> { wait { o.restore("ABCD-EFGH-JKMN-PQRS") } }
        wait { o.restore(System.getenv("MEDSIS_TEST_CODE")) }
        assertEquals("synced", o.state.value); assertEquals("Maya", m.now.name); assertEquals(10, m.now.docs.size, "her papers came"); assertEquals(8, m.now.goals.size)
        assertEquals(setOf("morning"), m.now.day.taken, "ticked on the laptop"); assertEquals("172/98", m.now.entries.single { it.category == "reading" }.data["value"]); assertEquals("Asha", m.now.contacts.single().name)
        // What is done on the phone, for the laptop to find.
        m.tablet(m.now.slots.first { it.id == "meal1" }, true); m.habit(m.now.goals.first { it.id == "habit:walk" }, true); m.entry(null, "allergy", mapOf("what" to "Peanuts")); m.ask("May I travel?"); m.tell("I feel dizzy"); m.note(m.now.contacts.single().id, "Please call me")
        m.removePaper(m.now.docs.first { !it.personal }.id); m.rename("Maya R")
        wait { o.sync() }; assertEquals("synced", o.state.value); assertEquals(0, m.store.kept.outbox.size)
        // Asha, on a phone of her own.
        val a = Bench(LocalDateTime.of(2026, 12, 29, 10, 5)); val am = a.open(); am.start("Asha", false, "family"); val ao = Online(app, server, am)
        assertEquals(19, link(ao, "asha").length); am.store.addPerson(plainCode(m.now.contacts.single().code)); wait { ao.sync() }
        val u = am.now.local.received.values.single(); assertEquals("Maya R", u.from); assertEquals("Dizziness", u.episodes.single().what); assertEquals("Please call me", u.notes.single().text)
        wait { ao.reply(am.store.people().single(), "n${u.notes.single().id}", REPLIES[0]) }; wait { o.sync() }; wait { o.sync() }
        assertEquals(REPLIES[0], m.now.told.values.single()["n${u.notes.single().id}"])
        for (f in b.dir.walk().filter { it.isFile }) assertFalse(System.getenv("MEDSIS_TEST_CODE") in f.readBytes().toString(Charsets.ISO_8859_1))
    }
}
