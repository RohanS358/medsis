package app.medsis.phone

import android.app.Notification
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import app.medsis.rules.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.*
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.Callable
import java.util.concurrent.ExecutorCompletionService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Sharing with family over the home network, the same way as the laptop (src/main/family.ts), so a phone and a laptop find each other too.
 * An update is locked with the invitation code before it leaves, and only addresses inside a home network are asked or answered. Nothing goes to the internet.
 */
object Wifi {
    const val PORT = 47600
    const val LOCAL = "android.permission.ACCESS_LOCAL_NETWORK"
    private const val BIGGEST_UPDATE = 5_000_000
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val HOME = Regex("""^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|127\.)""")
    fun isHome(ip: String) = HOME.containsMatchIn(ip.removePrefix("::ffff:"))
    /** From Android 17 on, talking to other devices at home has to be allowed. */
    fun may(c: Context) = Build.VERSION.SDK_INT < 37 || c.checkSelfPermission(LOCAL) == PackageManager.PERMISSION_GRANTED
    /** This phone's own address on the Wi-Fi. Mobile data also uses addresses that look like home, so only Wi-Fi and cable count. */
    fun address(): String? = try { NetworkInterface.getNetworkInterfaces().toList().filter { it.isUp && Regex("^(wlan|swlan|ap|eth)").containsMatchIn(it.name) }.flatMap { it.inetAddresses.toList() }.filterIsInstance<Inet4Address>().mapNotNull { it.hostAddress }.firstOrNull { isHome(it) && !it.startsWith("169.254") && !it.startsWith("127.") } } catch (_: IOException) { null }

    // ---------- what she shares ----------
    /** Updates given out and not confirmed yet: which contact, and what was in them. Each is confirmed once, so a repeated receipt does nothing. */
    private val out = object : LinkedHashMap<String, Pair<Long, List<String>>>() { override fun removeEldestEntry(e: Map.Entry<String, Pair<Long, List<String>>>) = size > 200 }
    /** What is answered to someone on the network. null: nothing, whatever the reason. Without the code nobody learns whether a contact exists. */
    fun answer(c: Context, m: Medsis, method: String, path: String, body: ByteArray): ByteArray? {
        val (kind, id) = Regex("^/(update|reply|seen)/([0-9a-f]{32})$").find(path)?.destructured ?: return null
        val who = m.now.contacts.find { Seal.addressee(it.code) == id } ?: return null
        val told = m.store.told(who.id)
        if (kind == "update" && method == "GET") {
            // Handed out is not arrived: anyone on the Wi-Fi can ask, and the connection may break. It counts once their app confirms it.
            val u = m.updateFor(who).copy(version = Seal.hex(Seal.random(16)))
            synchronized(out) { out[u.version!!] = who.id to u.items() }
            return Seal.update(json.encodeToString(Update.serializer(), u), who.code)
        }
        if (kind == "seen" && method == "POST") {
            val version = Json.parseToJsonElement(Seal.openUpdate(body, who.code, "seen")).jsonObject["version"]?.jsonPrimitive?.contentOrNull ?: return null
            val items = synchronized(out) { out[version]?.takeIf { it.first == who.id }?.also { out.remove(version) } }?.second ?: return null
            m.arrived(who.id, items)
            return "ok".toByteArray()
        }
        if (kind == "reply" && method == "POST") {
            val o = Json.parseToJsonElement(Seal.openUpdate(body, who.code, "reply")).jsonObject
            val item = o["item"]?.jsonPrimitive?.contentOrNull ?: return null
            val words = o["words"]?.jsonPrimitive?.contentOrNull ?: return null
            // An answer proves that they have it, but only of something this person was shown.
            if (words !in REPLIES || (item !in told && item !in m.updateFor(who).items())) return null
            if (told[item] != words) { m.store.tell(item, who.id, m.at(), words); Alerts.show(c, "reply:$item", "${who.name} answered", words); m.refresh() }
            return "ok".toByteArray()
        }
        return null
    }
    /** Keeps the door open until it is closed. One small request at a time for each visitor, and never for long. */
    class Door(private val c: Context, private val m: Medsis, port: Int = PORT) : AutoCloseable {
        private val socket = ServerSocket().apply { reuseAddress = true; bind(InetSocketAddress(port), 20) }
        private val pool = Executors.newFixedThreadPool(4)
        val port get() = socket.localPort
        init { Thread { while (!socket.isClosed) try { val s = socket.accept(); pool.execute { s.use { runCatching { serve(it) } } } } catch (_: IOException) {} catch (_: java.util.concurrent.RejectedExecutionException) {} }.apply { isDaemon = true; name = "family" }.start() }
        private fun serve(s: Socket) {
            s.soTimeout = 5000
            if (!isHome(s.inetAddress.hostAddress ?: "")) return
            val from = s.getInputStream()
            val head = head(from) ?: return
            val (method, path) = head.lineSequence().first().split(' ').let { if (it.size < 2) return else it[0] to it[1] }
            val length = Regex("(?im)^content-length: *(\\d{1,9})").find(head)?.groupValues?.get(1)?.toInt() ?: 0
            if (length > 2000) return
            val body = ByteArray(length).also { var n = 0; while (n < length) { val k = from.read(it, n, length - n); if (k < 0) return; n += k } }
            val out = runCatching { answer(c, m, method, path, body) }.getOrNull()
            s.getOutputStream().run { write("HTTP/1.1 ${if (out != null) "200 OK" else "404 Not Found"}\r\ncontent-type: application/octet-stream\r\ncache-control: no-store\r\ncontent-length: ${out?.size ?: 0}\r\nconnection: close\r\n\r\n".toByteArray()); if (out != null) write(out); flush() }
        }
        override fun close() { socket.close(); pool.shutdownNow() }
    }
    /** Up to the empty line, and not more than a request like this ever needs. */
    private fun head(i: InputStream): String? { val b = ByteArrayOutputStream(); while (b.size() < 4096) { val c = i.read(); if (c < 0) return null; b.write(c); if (c == '\n'.code && b.toString("ISO-8859-1").endsWith("\r\n\r\n")) return b.toString("ISO-8859-1") }; return null }

    // ---------- what others share with her ----------
    /** HTTP 1.0, so the answer simply ends when it is over. */
    private fun ask(host: String, port: Int, method: String, path: String, body: ByteArray? = null, patience: Int = 700): ByteArray? {
        if (!isHome(host)) return null
        return Socket().use { s ->
            s.connect(InetSocketAddress(host, port), patience); s.soTimeout = 5000
            s.getOutputStream().run { write("$method $path HTTP/1.0\r\nHost: $host\r\n${if (body != null) "Content-Type: application/octet-stream\r\nContent-Length: ${body.size}\r\n" else ""}\r\n".toByteArray()); if (body != null) write(body); flush() }
            val head = head(s.getInputStream()) ?: return null
            if (!Regex("^HTTP/1\\.[01] 200").containsMatchIn(head)) return null
            val out = ByteArrayOutputStream(); val b = ByteArray(16384)
            while (true) { val n = s.getInputStream().read(b); if (n < 0) break; out.write(b, 0, n); if (out.size() > BIGGEST_UPDATE) return null }
            out.toByteArray()
        }
    }
    private fun fetch(host: String, port: Int, code: String): Update? = try { ask(host, port, "GET", "/update/${Seal.addressee(code)}")?.let { json.decodeFromString(Update.serializer(), Seal.openUpdate(it, code)) } } catch (_: Exception) { null }
    /** Where they were last time, and otherwise everyone in this home: nobody has to type an address, also when the router gives out new ones. */
    fun find(code: String, last: String?, everyone: Boolean, mine: String? = address(), port: Int = PORT): Pair<String, Update>? {
        if (last != null) fetch(last, port, code)?.let { return last to it }
        if (!everyone || mine == null) return null
        val near = mine.substringBeforeLast('.')
        val pool = Executors.newFixedThreadPool(48)
        try {
            val all = ExecutorCompletionService<Pair<String, Update>?>(pool)
            val hosts = (1..254).map { "$near.$it" }.filter { it != mine }
            for (h in hosts) all.submit(Callable { fetch(h, port, code)?.let { h to it } })
            repeat(hosts.size) { (all.poll(8, TimeUnit.SECONDS) ?: return null).get()?.let { return it } }
        } finally { pool.shutdownNow() }
        return null
    }
    private val one = Mutex()
    private var looked = 0L
    /** Brings what is new. `now`: someone is waiting for it, so everyone is asked at once. Otherwise the whole network is asked only every five minutes. */
    suspend fun collect(c: Context, m: Medsis, now: Boolean = false) {
        val people = m.store.people()
        if (people.isEmpty() || !may(c)) return
        one.withLock { withContext(Dispatchers.IO) {
            val everyone = now || System.currentTimeMillis() - looked > 5 * 60_000
            if (everyone) looked = System.currentTimeMillis()
            for (p in people) {
                val got = find(p, m.store.kept.local.found[p], everyone)
                if (got != null) { m.store.local { it.copy(found = it.found + (p to got.first)) }; if (receive(c, m.store, p, got.second)) got.second.version?.let { v -> seen(got.first, PORT, p, v) } }
                else m.store.local { it.copy(problems = it.problems + (p to if (address() == null) "This phone is not on Wi-Fi" else "They are not on this Wi-Fi now")) }
            }
        } }
        m.refresh()
    }
    /** Tells her Medsis that this update was opened and kept here. If it gets lost, the next one is confirmed instead. */
    fun seen(host: String, port: Int, code: String, version: String) = runCatching { ask(host, port, "POST", "/seen/${Seal.addressee(code)}", Seal.update(buildJsonObject { put("version", version) }.toString(), code, "seen"), 3000) }.getOrNull() != null
    suspend fun reply(m: Medsis, person: String, item: String, words: String) = withContext(Dispatchers.IO) {
        val host = m.store.kept.local.found[person]
        val box = Seal.update(buildJsonObject { put("item", item); put("words", words) }.toString(), person, "reply")
        val ok = host != null && runCatching { ask(host, PORT, "POST", "/reply/${Seal.addressee(person)}", box, 3000) }.getOrNull() != null
        if (!ok) throw IOException("I can't reach them on this Wi-Fi. Please call instead.")
    }
}
/** One update of someone who shares with her, from the Wi-Fi or from the online copy. An older one never replaces a newer one: then it returns false. */
fun receive(c: Context, store: Store, p: String, u: Update): Boolean {
    val old = store.kept.local.received[p]
    if (old != null && u.at < old.at) return false
    store.local { it.copy(received = it.received + (p to u.answered(old?.replies() ?: emptyMap())), problems = it.problems - p) }
    Alerts.family(c, store, p, u)
    return true
}

/** Keeps the door open while the app is closed. It uses the notification of today's bar, so there is still only one. */
class Sharing : Service() {
    private var door: Wifi.Door? = null
    override fun onBind(i: Intent?): IBinder? = null
    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        val m = Home.get(this)
        on = true
        val n: Notification = Alerts.standing(this, m)
        if (Build.VERSION.SDK_INT >= 34) startForeground(Alerts.PROGRESS, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(Alerts.PROGRESS, n)
        if (!wanted(this, m)) { stopSelf(); return START_NOT_STICKY }
        if (door == null) door = try { Wifi.Door(this, m) } catch (_: IOException) { null }
        if (door == null) { stopSelf(); return START_NOT_STICKY }
        return START_STICKY
    }
    override fun onDestroy() { door?.close(); door = null; on = false; super.onDestroy() }
    companion object {
        /** The door is open, so what is written now can reach family by itself. */
        @Volatile var on = false; private set
        fun wanted(c: Context, m: Medsis) = !m.fresh && m.now.contacts.isNotEmpty() && Wifi.may(c)
        /** Android lets an app start this only from its window or from an alarm. Otherwise it starts the next time. */
        fun keep(c: Context, m: Medsis) { val i = Intent(c, Sharing::class.java); try { if (wanted(c, m)) { if (!on) c.startForegroundService(i) } else if (on) c.stopService(i) } catch (_: IllegalStateException) {} catch (_: SecurityException) {} }
    }
}
