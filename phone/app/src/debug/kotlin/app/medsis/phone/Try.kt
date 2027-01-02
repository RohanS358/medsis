package app.medsis.phone

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class Try : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        // --es say "text": reads it aloud with Medsis's own voice, and writes to the log how soon it began.
        i.getStringExtra("say")?.let { x -> val t = android.os.SystemClock.elapsedRealtime(); var first = true; val p = Piper(c.applicationContext); p.say(app.medsis.rules.sentences(x), { l -> if (first && l > .05f) { first = false; android.util.Log.i("MedsisSay", "first sound after ${android.os.SystemClock.elapsedRealtime() - t} ms") } }) { ok -> android.util.Log.i("MedsisSay", "finished $ok after ${android.os.SystemClock.elapsedRealtime() - t} ms"); if (i.hasExtra("again")) { val t2 = android.os.SystemClock.elapsedRealtime(); var f2 = true; p.say(app.medsis.rules.sentences(x), { l -> if (f2 && l > .05f) { f2 = false; android.util.Log.i("MedsisSay", "second time after ${android.os.SystemClock.elapsedRealtime() - t2} ms") } }) { p.rest() } } else p.rest() }; return }
        // --es ask "a|b|c": sorts and answers each with the AI that is on this phone, and writes the times to the log. Invented sentences only. Keeps nothing.
        i.getStringExtra("ask")?.let { q -> Thread { try { val t = android.os.SystemClock.elapsedRealtime(); Brain(c, "Maya").use { b -> val log = { x: String -> android.util.Log.i("MedsisAsk", x) }; log("open ${android.os.SystemClock.elapsedRealtime() - t} ms")
            val none = app.medsis.rules.Record(emptyList(), emptyList(), emptyList(), emptyList(), emptyList(), emptyList(), emptyList()); val day = "2026-12-29"
            val k = app.medsis.rules.Known(none, emptyList(), emptyList(), app.medsis.rules.report(none, emptyList(), emptyList(), emptyList(), emptyList(), emptyList(), emptySet(), day), emptyList(), emptyList(), app.medsis.rules.Day(day), "${day}T10:00", "Maya")
            for (x in q.split('|')) { val s = android.os.SystemClock.elapsedRealtime(); val r = app.medsis.rules.converse(x, app.medsis.rules.reply(x, k), k, b); log("${android.os.SystemClock.elapsedRealtime() - s} ms ${if (r.free) "AI   " else "rules"} [$x] ${r.text}"); b.rest() }
            log("memory ${android.os.Debug.MemoryInfo().also { android.os.Debug.getMemoryInfo(it) }.totalPss / 1024} MB") } } catch (e: Throwable) { android.util.Log.e("MedsisAsk", "failed", e) } }.start(); return }
        // --es eye photo.jpg: reads a picture from the app's cache folder and writes the text to the log. Keeps nothing.
        val photo = i.getStringExtra("eye") ?: return Alerts.tryOut(c, i.getStringExtra("slot") ?: "night")
        val wait = goAsync()
        Thread { try {
            val at = System.currentTimeMillis()
            val text = Eye { c.assets.open(it).use { f -> f.readBytes() } }.use { it.copy(shotOf(android.graphics.ImageDecoder.createSource(java.io.File(c.cacheDir, photo)))).first }
            for (l in text.lines()) android.util.Log.i("MedsisEye", l)
            android.util.Log.i("MedsisEye", "read in ${System.currentTimeMillis() - at} ms")
        } catch (e: Throwable) { android.util.Log.e("MedsisEye", "failed", e) } finally { wait.finish() } }.start()
    }
}
