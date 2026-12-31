package app.medsis.phone

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.ConnectivityManager
import android.os.Build
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.serialization.json.*
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/** A newer Medsis: looked for on GitHub once a day while the app is open, fetched on Wi-Fi, and put in by Android itself, which takes only one signed with the same key. Nothing about her is sent. */
object NewVersion {
    private const val LATEST = "https://api.github.com/repos/RohanS358/medsis/releases/latest"
    class Release(val version: String, val url: String, val sum: String)
    /** The version that waits on this phone, or null. */
    var ready by mutableStateOf<String?>(null); internal set
    @Volatile private var looking = false

    private fun number(v: String): Int? = v.split(".").map { it.toIntOrNull() ?: return null }.takeIf { it.size == 3 }?.fold(0) { all, n -> all * 100 + n }
    fun newer(v: String, mine: String) = (number(v) ?: 0) > (number(mine) ?: Int.MAX_VALUE)
    /** What GitHub says of the latest release. Null if it is not newer, has no phone app, or gives no sum to check it by. */
    fun read(json: String, mine: String): Release? {
        val r = Json.parseToJsonElement(json).jsonObject; val v = r["tag_name"]!!.jsonPrimitive.content.removePrefix("v")
        if (!newer(v, mine)) return null
        val a = r["assets"]!!.jsonArray.map { it.jsonObject }.find { it["name"]!!.jsonPrimitive.content.endsWith("-android.apk") } ?: return null
        val sum = a["digest"]?.jsonPrimitive?.contentOrNull?.takeIf { it.startsWith("sha256:") } ?: return null
        return Release(v, a["browser_download_url"]!!.jsonPrimitive.content.takeIf { it.startsWith("https://github.com/RohanS358/medsis/") } ?: return null, sum.drop(7))
    }
    private fun folder(c: Context) = File(c.cacheDir, "update")
    private fun open(url: String) = (URL(url).openConnection() as HttpURLConnection).apply { connectTimeout = 15000; readTimeout = 30000 }

    /** Not on the main thread. Without internet, or with nothing newer, nothing happens. */
    fun look(c: Context, now: Long = System.currentTimeMillis()) {
        if (looking) return
        looking = true
        try {
            val mine = BuildConfig.VERSION_NAME
            for (f in folder(c).listFiles().orEmpty()) if (f.extension == "apk" && newer(f.nameWithoutExtension, mine)) ready = f.nameWithoutExtension else f.delete()
            val kept = c.getSharedPreferences("update", Context.MODE_PRIVATE)
            if (now - kept.getLong("looked", 0) in 0 until 20 * 3600_000L || c.getSystemService(ConnectivityManager::class.java).isActiveNetworkMetered) return
            val r = read(open(LATEST).run { try { inputStream.use { it.readBytes().decodeToString() } } finally { disconnect() } }, mine)
            if (r != null && r.version != ready) fetch(c, r)
            kept.edit().putLong("looked", now).apply()
        } catch (e: Exception) { android.util.Log.i("Medsis", "no update: ${e.javaClass.simpleName}") } finally { looking = false }
    }
    private fun fetch(c: Context, r: Release) {
        val part = File(folder(c).apply { mkdirs() }, "part"); val sum = MessageDigest.getInstance("SHA-256")
        open(r.url).run { try { inputStream.use { from -> part.outputStream().use { to -> val b = ByteArray(1 shl 16); while (true) { val n = from.read(b); if (n < 0) break; sum.update(b, 0, n); to.write(b, 0, n) } } } } finally { disconnect() } }
        if (Seal.hex(sum.digest()) != r.sum) { part.delete(); throw java.io.IOException("not the right file") }
        for (f in folder(c).listFiles().orEmpty()) if (f.extension == "apk") f.delete()
        part.renameTo(File(folder(c), "${r.version}.apk")); ready = r.version
    }
    /** Hands it to Android, which asks her the first time. Medsis closes, and everything of hers stays. */
    fun install(c: Context) {
        val f = File(folder(c), "$ready.apk"); val installer = c.packageManager.packageInstaller
        val id = installer.createSession(PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply { setAppPackageName(c.packageName); if (Build.VERSION.SDK_INT >= 31) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED) })
        installer.openSession(id).use { s ->
            s.openWrite("medsis", 0, f.length()).use { to -> f.inputStream().use { it.copyTo(to) }; s.fsync(to) }
            s.commit(PendingIntent.getBroadcast(c, id, Intent(c, Updating::class.java), PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0).intentSender)
        }
    }
}
/** Android answers here, and only Android: it may want to ask her first. */
class Updating : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        when (i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> @Suppress("DEPRECATION") i.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)?.let { c.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            PackageInstaller.STATUS_SUCCESS, PackageInstaller.STATUS_FAILURE_ABORTED -> {} // done, or she said no
            else -> android.widget.Toast.makeText(c, app.medsis.rules.tr("The update did not work. Nothing has changed."), android.widget.Toast.LENGTH_LONG).show()
        }
    }
}
