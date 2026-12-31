package app.medsis.phone

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class Try : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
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
