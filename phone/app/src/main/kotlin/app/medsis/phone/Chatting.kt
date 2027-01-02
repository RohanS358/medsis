package app.medsis.phone

import android.app.ActivityManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.medsis.rules.*
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors

/** The phone's AI for talking: fetched once when she agrees, opened when she first speaks, and let go soon after Medsis is left, because it takes over a gigabyte of memory. */
object Chatting {
    private const val FROM = "https://huggingface.co/litert-community/Qwen3.5-0.8B/resolve/main/Qwen3.5-0.8B_dynamic_wi8_afp32.litertlm"
    private const val SUM = "63f10ec01fcc6b8fbe36612658593ae99c2b369cada6558f6e18b28ca01824c4"
    private const val SIZE = 790_659_072L
    /** Percent while it is being fetched, else -1. */
    var coming by mutableIntStateOf(-1); private set
    var here by mutableStateOf(false); private set
    /** It is open, so an answer takes seconds and not half a minute. */
    var awake by mutableStateOf(false); private set
    private val work = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var brain: Brain? = null
    @Volatile private var broken = false

    /** A phone with too little memory would close other apps, or Medsis itself. */
    fun fits(c: Context) = ActivityManager.MemoryInfo().also { c.getSystemService(ActivityManager::class.java).getMemoryInfo(it) }.totalMem > 5_000_000_000L
    fun look(c: Context) { here = Brain.file(c).length() == SIZE }

    /** Begins to open it, so that it is ready when she has finished speaking. */
    fun wake(c: Context, name: String) { main.removeCallbacks(leave); if (here && !broken && !Nepali.on && brain == null) work.execute { open(c.applicationContext, name) } }
    private fun open(c: Context, name: String) { if (brain == null && !broken) try { brain = Brain(c, name); main.post { awake = true } } catch (e: Throwable) { broken = true; android.util.Log.w("medsis", "the AI does not open", e) } }
    /** Something better than what the rules said, later on the main thread. False: what the rules said stands, at once. */
    fun better(c: Context, name: String, said: String, first: Reply, k: Known, then: (Reply) -> Unit): Boolean {
        if (!here || broken || Nepali.on || !(first.open || first.chat)) return false
        // The rules can greet too. For that nobody waits until a model is open.
        if (first.chat && brain == null) { wake(c, name); return false }
        work.execute { open(c.applicationContext, name); val b = brain; val r = if (b == null) first else try { converse(said, first, k, b) } catch (e: Throwable) { android.util.Log.w("medsis", "the AI did not answer", e); first }; main.post { then(r) }; b?.rest() }
        return true
    }
    private val leave = Runnable { work.execute { brain?.close(); brain = null; main.post { awake = false } } }
    /** Medsis is out of sight. She may only have looked at something else. */
    fun rest(soon: Boolean = false) { main.removeCallbacks(leave); main.postDelayed(leave, if (soon) 0 else 90_000) }

    /** Goes on where it stopped. Nothing about her is sent: it is the same file for everyone. Returns what went wrong, or "". Not on the main thread. */
    fun fetch(c: Context): String {
        if (coming >= 0) return ""
        coming = 0
        val to = Brain.file(c).apply { parentFile!!.mkdirs() }; val part = File(to.path + ".part")
        try {
            if (to.parentFile!!.usableSpace < SIZE - part.length() + 500_000_000L) return "There is not enough room on this phone. It needs 1.3 GB."
            if (part.length() < SIZE) { val have = part.length(); val web = (URL(FROM).openConnection() as HttpURLConnection).apply { connectTimeout = 15000; readTimeout = 30000; if (have > 0) setRequestProperty("Range", "bytes=$have-") }
                try { val on = web.responseCode == 206; web.inputStream.use { from -> java.io.FileOutputStream(part, on).use { out -> val b = ByteArray(1 shl 16); var n = if (on) have else 0L; while (coming >= 0) { val r = from.read(b); if (r < 0) break; out.write(b, 0, r); n += r; coming = (n * 100 / SIZE).toInt().coerceIn(0, 100) } } } } finally { web.disconnect() } }
            if (coming < 0) return ""
            val sum = MessageDigest.getInstance("SHA-256"); part.inputStream().use { f -> val b = ByteArray(1 shl 16); while (true) { val r = f.read(b); if (r < 0) break; sum.update(b, 0, r) } }
            if (Seal.hex(sum.digest()) != SUM) { part.delete(); return "What arrived was damaged. Please try again." }
            part.renameTo(to); broken = false; main.post { look(c) }
            return ""
        } catch (e: IOException) { return "The connection was lost. Press again to go on." } finally { coming = -1 }
    }
    fun stop() { coming = -1 }
    fun remove(c: Context) { rest(true); work.execute { Brain.file(c).delete(); File(Brain.file(c).path + ".part").delete(); main.post { look(c) } } }
}
