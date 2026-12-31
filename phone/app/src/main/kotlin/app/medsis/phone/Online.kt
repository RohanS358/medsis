package app.medsis.phone

import android.content.Context
import android.content.Intent
import android.net.Uri
import app.medsis.rules.*
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.runInterruptible
import kotlinx.serialization.json.*
import org.bouncycastle.crypto.digests.SHA256Digest
import org.bouncycastle.crypto.generators.HKDFBytesGenerator
import org.bouncycastle.crypto.generators.SCrypt
import org.bouncycastle.crypto.params.HKDFParameters
import java.io.IOException
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/** The same boxes as the laptop makes (vault.ts, online.ts, family.ts), so either can open what the other sent. */
object Seal {
    fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }
    fun unhex(s: String) = ByteArray(s.length / 2) { s.substring(it * 2, it * 2 + 2).toInt(16).toByte() }
    fun random(n: Int) = ByteArray(n).also { SecureRandom().nextBytes(it) }
    fun b64(b: ByteArray): String = Base64.getEncoder().encodeToString(b)
    fun un64(s: String): ByteArray = Base64.getDecoder().decode(s)
    private fun gcm(mode: Int, key: ByteArray, iv: ByteArray, about: ByteArray, data: ByteArray) = Cipher.getInstance("AES/GCM/NoPadding").run { init(mode, SecretKeySpec(key, "AES"), GCMParameterSpec(128, iv)); updateAAD(about); doFinal(data) }
    fun lock(key: ByteArray, data: ByteArray, about: String): ByteArray { val iv = random(12); return iv + gcm(Cipher.ENCRYPT_MODE, key, iv, about.toByteArray(), data) }
    fun unlock(key: ByteArray, b: ByteArray, about: String): ByteArray = gcm(Cipher.DECRYPT_MODE, key, b.copyOf(12), about.toByteArray(), b.copyOfRange(12, b.size))
    private fun derive(secret: String, salt: ByteArray) = SCrypt.generate(java.text.Normalizer.normalize(secret, java.text.Normalizer.Form.NFKC).toByteArray(), salt, 1 shl 16, 8, 1, 32)
    /** The key in a box that only the recovery code opens. */
    fun wrap(key: String, code: String, name: String, role: String): String { val salt = random(16); return "${hex(salt)}:${b64(lock(derive(plainCode(code), salt), buildJsonObject { put("key", key); put("name", name); put("role", role) }.toString().toByteArray(), "medsis-key-v1"))}" }
    fun unwrap(wrapped: String, code: String): JsonObject { val (salt, box) = wrapped.split(':'); return try { Json.parseToJsonElement(unlock(derive(plainCode(code), unhex(salt)), un64(box), "medsis-key-v1").decodeToString()).jsonObject } catch (_: Exception) { throw IOException("That recovery code is not right") } }
    /** The server sees only this: not which table a line is from, nor what it says. */
    fun item(key: ByteArray, tbl: String, k: String, row: Fields?): Pair<String, String> { val id = hex(Mac.getInstance("HmacSHA256").run { init(SecretKeySpec(key, "HmacSHA256")); doFinal("$tbl\u0000$k".toByteArray()) }); return id to b64(lock(key, buildJsonObject { put("tbl", tbl); put("key", k); put("row", row?.let { JsonObject(it) } ?: JsonNull) }.toString().toByteArray(), id)) }
    fun open(key: ByteArray, id: String, data: String) = Json.parseToJsonElement(unlock(key, un64(data), id).decodeToString()).jsonObject

    // ---------- for family ----------
    private fun derived(code: String, use: String) = ByteArray(32).also { out -> HKDFBytesGenerator(SHA256Digest()).run { init(HKDFParameters(plainCode(code).toByteArray(), "medsis-family-v1".toByteArray(), use.toByteArray())); generateBytes(out, 0, 32) } }
    /** Says which contact an update is for, without revealing the key. */
    fun addressee(code: String) = hex(derived(code, "id")).take(32)
    fun update(text: String, code: String, use: String = "key"): ByteArray { val iv = random(12); val id = addressee(code).toByteArray(); return "MEDSIS1".toByteArray() + id + iv + gcm(Cipher.ENCRYPT_MODE, derived(code, use), iv, id, text.toByteArray()) }
    fun openUpdate(b: ByteArray, code: String, use: String = "key"): String { val id = addressee(code).toByteArray(); if (b.size < 80 || !b.copyOfRange(7, 39).contentEquals(id)) throw IOException("This update is for someone else, or the code is not right"); return gcm(Cipher.DECRYPT_MODE, derived(code, use), b.copyOfRange(39, 51), id, b.copyOfRange(51, b.size)).decodeToString() }
}
class Refused(val status: Int, message: String) : IOException(message)

/** The phone as one more of her devices. Its own copy always comes first: changes wait here until there is internet. */
class Online(private val app: Context, private val server: String, private val m: Medsis) {
    private val store get() = m.store
    val state = MutableStateFlow("waiting")
    private val one = Mutex()
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private fun key() = Seal.unhex(store.kept.cloud!!.key)

    private fun ask(method: String, path: String, body: JsonObject? = null, token: String? = store.kept.cloud?.token): JsonObject {
        val c = URL(server + path).openConnection() as HttpURLConnection
        try {
            c.instanceFollowRedirects = false; c.connectTimeout = 15000; c.readTimeout = if (path == "/sync") 120000 else 15000
            c.requestMethod = if (method == "GET") "GET" else "POST"
            c.setRequestProperty("x-medsis-do", method); if (token != null) c.setRequestProperty("x-medsis-session", token)
            if (method != "GET") { c.doOutput = true; c.setRequestProperty("content-type", "application/json"); c.outputStream.use { it.write((body ?: JsonObject(emptyMap())).toString().toByteArray()) } }
            val ok = c.responseCode in 200..299
            val text = (if (ok) c.inputStream else c.errorStream)?.use { it.readBytes().decodeToString() } ?: "{}"
            val out = try { Json.parseToJsonElement(text).jsonObject } catch (_: Exception) { throw IOException("The connection was lost") }
            if (!ok) throw Refused(c.responseCode, out["error"]?.jsonPrimitive?.contentOrNull ?: "The server did not answer")
            return out
        } finally { c.disconnect() }
    }
    private fun JsonObject.s(k: String) = this[k]?.jsonPrimitive?.contentOrNull
    private fun url(b: ByteArray) = Base64.getUrlEncoder().withoutPadding().encodeToString(b)

    /** Google's own page opens in the browser, so Medsis never sees the Google password. The answer comes back to this phone only. */
    private suspend fun login(): JsonObject = withContext(Dispatchers.IO) {
        val client = ask("GET", "/google", token = null).s("clientId")!!
        val say = url(Seal.random(24)); val nonce = url(Seal.random(24)); val verifier = url(Seal.random(48))
        ServerSocket(0, 5, InetAddress.getByName("127.0.0.1")).use { door ->
            val back = "http://127.0.0.1:${door.localPort}"
            val q = mapOf("client_id" to client, "redirect_uri" to back, "response_type" to "code", "scope" to "openid email profile", "state" to say, "nonce" to nonce, "code_challenge" to url(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray())), "code_challenge_method" to "S256", "prompt" to "select_account")
            app.startActivity(Intent(Intent.ACTION_VIEW, q.entries.fold(Uri.parse("https://accounts.google.com/o/oauth2/v2/auth").buildUpon()) { u, (k, v) -> u.appendQueryParameter(k, v) }.build()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            door.soTimeout = 300_000
            var code: String? = null
            while (code == null) runInterruptible { door.accept() }.use { s ->
                s.soTimeout = 5000
                val u = Uri.parse(back + (s.getInputStream().bufferedReader().readLine() ?: "").split(' ').getOrElse(1) { "/" })
                val good = u.getQueryParameter("state") == say
                val page = if (good && u.getQueryParameter("code") != null) "You can go back to Medsis" else if (good) "Nothing was changed" else ""
                s.getOutputStream().write("HTTP/1.1 ${if (good) 200 else 404} OK\r\ncontent-type: text/html; charset=utf-8\r\nconnection: close\r\n\r\n<meta name=viewport content='width=device-width'><h1 style='font:24px system-ui;text-align:center;margin-top:40vh'>$page</h1>".toByteArray())
                if (good) code = u.getQueryParameter("code") ?: throw IOException("Google sign-in was not finished")
            }
            ask("POST", "/login", buildJsonObject { put("code", code); put("verifier", verifier); put("nonce", nonce); put("redirect", back) }, null)
        }
    }
    private var arriving: JsonObject? = null
    /** Returns a new recovery code to write down; "restore" when this account has a record and needs its code; "" when it was only signed out. */
    suspend fun link(): String {
        val p = login()
        app.startActivity(Intent(app, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))
        val c = store.kept.cloud
        if (c != null && c.user == p.s("user")) { store.cloud(c.copy(token = p.s("token"))); m.refresh(); sync(); return "" }
        if (p.s("wrapped") != null) { arriving = p; return "restore" }
        return withContext(Dispatchers.Default) {
            val key = Seal.hex(Seal.random(32)); val code = readable(16)
            store.cloud(Cloud(p.s("user")!!, p.s("email") ?: "", p.s("token"), key, Seal.wrap(key, code, m.now.name, store.kept.local.role), "first"))
            store.startSync(true); m.refresh(); code
        }.also { sync() }
    }
    /** This Google account has a record already. Its papers and notes come here, and what is on this phone joins them. */
    suspend fun restore(code: String) {
        val p = arriving ?: throw IOException("Please continue with Google first")
        withContext(Dispatchers.Default) {
            val o = Seal.unwrap(p.s("wrapped")!!, code)
            // Trying it out with Maya's papers must not put them into someone's real record.
            val mine = store.kept.local.role == "patient" && store.kept.tables.isNotEmpty() && o.s("role") != "maya"
            if (!mine) { val l = store.kept.local; store.wipe(); store.local { Local(name = o.s("name") ?: l.name, role = if (o.s("role") == "maya") "maya" else "patient", started = m.today(), theme = l.theme, size = l.size, lock = l.lock, ambulance = l.ambulance, lang = l.lang) } }
            store.cloud(Cloud(p.s("user")!!, p.s("email") ?: "", p.s("token"), o.s("key")!!, p.s("wrapped")!!)); store.startSync(mine)
        }
        arriving = null; m.reload(); sync()
    }
    suspend fun unlink() { withContext(Dispatchers.IO) { runCatching { ask("POST", "/logout") } }; store.cloud(store.kept.cloud?.copy(token = null)); m.refresh() }
    suspend fun others() { withContext(Dispatchers.IO) { ask("POST", "/others") } }
    suspend fun deleteOnline() { withContext(Dispatchers.IO) { ask("DELETE", "/me") }; store.stopSync(); m.refresh() }

    /** One round at a time. */
    suspend fun sync() {
        if (store.kept.cloud?.token == null) return
        one.withLock {
            state.value = "waiting"
            state.value = try { withContext(Dispatchers.IO) { round() }; "synced" } catch (e: Refused) {
                if (e.status == 401 || e.status == 409) store.kept.cloud?.let { store.cloud(it.copy(token = null)) }
                if (e.status == 507) "full" else "offline"
            } catch (_: IOException) { "offline" }
            m.refresh()
        }
    }
    private suspend fun round() {
        val c = store.kept.cloud!!
        if (c.unsent != null) { ask("PUT", "/key", buildJsonObject { put("wrapped", c.wrapped); put("first", c.unsent == "first") }); store.cloud(store.kept.cloud!!.copy(unsent = null)) }
        val key = key()
        var papers = false
        while (true) {
            var size = 0
            val out = mutableListOf<Out>()
            val items = buildJsonArray { for (w in store.outgoing(200)) {
                val row = when (w.tbl) { "account" -> mapOf("name" to JsonPrimitive(m.now.name)); "paper" -> store.paperRow(Json.parseToJsonElement(w.key).jsonArray[0].jsonPrimitive.content); else -> store.row(w.tbl, w.key) }
                val (id, data) = Seal.item(key, w.tbl, w.key, row)
                if (out.isNotEmpty() && size + data.length > 6_000_000) break
                size += data.length; out += w; add(buildJsonObject { put("id", id); put("at", w.at); put("data", data) })
            } }
            val back = ask("POST", "/sync", buildJsonObject { put("since", store.kept.since); put("items", items) })
            store.sent(out)
            val got = back["items"]!!.jsonArray.mapNotNull { x -> try { val o = x.jsonObject; Seal.open(key, o.s("id")!!, o.s("data")!!).let { In(it.s("tbl")!!, it.s("key")!!, o["at"]!!.jsonPrimitive.long, it["row"] as? JsonObject) } } catch (_: Exception) { null } }
            for (g in got) if (!store.newer(g.tbl, g.key, g.at)) when (g.tbl) {
                "account" -> (g.row?.get("name") as? JsonPrimitive)?.contentOrNull?.let { n -> store.local { it.copy(name = n) } }
                "paper" -> { papers = true; m.paperArrived(Json.parseToJsonElement(g.key).jsonArray[0].jsonPrimitive.content, (g.row?.get("file") as? JsonPrimitive)?.content?.replace(Regex("""[^\p{L}\p{N} ._()-]"""), "_") ?: "", (g.row?.get("bytes") as? JsonPrimitive)?.contentOrNull?.let(Seal::un64), (g.row?.get("text") as? JsonPrimitive)?.contentOrNull) }
            }
            store.arrive(got, back["seq"]!!.jsonPrimitive.long)
            if (back["more"]?.jsonPrimitive?.boolean != true && store.kept.outbox.isEmpty()) break
        }
        withContext(Dispatchers.Main) { if (papers) m.reload() else m.refresh() }
        collect(); relay()
    }
    /** What waits online for each contact, sealed with their code, and what they answered. */
    private val left = mutableMapOf<String, Pair<String, Long>>()
    private val holds = mutableMapOf<String, List<String>>()
    private fun relay() {
        val there = ask("GET", "/relay")
        val updates = there["updates"]!!.jsonArray.map { it.jsonObject }
        val people = if (store.setting("familyOnline") == "false") emptyList() else m.now.contacts
        for (c in people) updates.find { it.s("addr") == Seal.addressee(c.code) }?.s("fetched")?.let { v -> holds.remove(v)?.forEach { store.tell(it, c.id, m.at()) } }
        for (r in there["replies"]!!.jsonArray.map { it.jsonObject }) {
            val c = people.find { Seal.addressee(it.code) == r.s("addr") } ?: continue
            val o = try { Json.parseToJsonElement(Seal.openUpdate(Seal.un64(r.s("data")!!), c.code, "reply")).jsonObject } catch (_: Exception) { continue }
            if (o.s("words") in REPLIES && (o.s("item") in store.told(c.id).keys || o.s("item") in m.updateFor(c).items())) { store.tell(o.s("item")!!, c.id, m.at(), o.s("words")); Alerts.show(app, "reply:${o.s("item")}", "${c.name} answered", o.s("words")!!); ask("DELETE", "/replies/${r.s("id")}") }
        }
        for (x in updates) if (people.none { Seal.addressee(it.code) == x.s("addr") }) ask("DELETE", "/relay/${x.s("addr")}")
        for (c in people) {
            val addr = Seal.addressee(c.code)
            val u = m.updateFor(c)
            val same = json.encodeToString(Update.serializer(), u.copy(at = ""))
            val was = left[addr]
            if (was?.first == same && System.currentTimeMillis() - was.second < 15 * 60000 && updates.any { it.s("addr") == addr }) continue
            val version = Seal.hex(Seal.random(16))
            ask("PUT", "/relay/$addr", buildJsonObject { put("version", version); put("data", Seal.b64(Seal.update(json.encodeToString(Update.serializer(), u), c.code))) })
            left[addr] = same to System.currentTimeMillis(); holds[version] = u.items()
        }
    }
    /** From those who share with her. The server is told it arrived only after it could be opened. */
    private fun collect() { for (p in store.people()) try {
        val r = ask("GET", "/relay/${Seal.addressee(p)}")
        val u = json.decodeFromString(Update.serializer(), Seal.openUpdate(Seal.un64(r.s("data")!!), p))
        receive(app, store, p, u)
        ask("PUT", "/relay/${Seal.addressee(p)}/seen", buildJsonObject { put("version", r.s("version")) })
    } catch (e: Exception) { store.local { it.copy(problems = it.problems + (p to if ((e as? Refused)?.status == 404) "Nothing has arrived yet" else e.message ?: "")) } } }
    suspend fun reply(person: String, item: String, words: String) { withContext(Dispatchers.IO) { ask("POST", "/relay/${Seal.addressee(person)}/reply", buildJsonObject { put("data", Seal.b64(Seal.update(buildJsonObject { put("item", item); put("words", words) }.toString(), person, "reply"))) }) } }
}
