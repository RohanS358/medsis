package app.medsis.phone

import app.medsis.rules.tr
import android.Manifest
import android.app.KeyguardManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.OpenableColumns
import android.provider.Settings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import app.medsis.phone.ui.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.health.connect.client.PermissionController
import app.medsis.phone.ui.*
import app.medsis.rules.Act
import app.medsis.phone.ui.Settings as SettingsPage
import app.medsis.rules.Organ
import app.medsis.rules.Ref
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** When a day is nearly over. */
const val CLOSING = "20:30"

class MainActivity : ComponentActivity(), SensorEventListener {
    private var medsis by mutableStateOf<Medsis?>(null)
    private var problem by mutableStateOf<String?>(null)
    private var place by mutableStateOf("today")
    private var locked by mutableStateOf(false)
    /** A sheet that a widget asked for. */
    private var wanted by mutableStateOf("")
    /** "open" or "bye" while Medsis opens or closes. What she comes for from a widget or an alert never waits for it, nor does a danger sign. */
    private var scene by mutableStateOf("")
    private fun opening() { if (medsis?.now?.episodes?.any { it.urgent && it.over == null } != true) scene = "open" }
    private fun to(open: String) { scene = ""; if (open.startsWith("sheet:")) { place = "today"; wanted = open.drop(6) } else place = open }
    private val sensors by lazy { getSystemService(SensorManager::class.java) }
    private val counter by lazy { sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) }
    private fun has(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED
    private fun counts() = Build.VERSION.SDK_INT < 29 || has(Manifest.permission.ACTIVITY_RECOGNITION)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        try { medsis = Home.get(this) } catch (e: Exception) { problem = e.message ?: "Your records could not be opened" }
        Sounds.ready(this); Chatting.look(this)
        if (savedInstanceState == null) opening()
        if (savedInstanceState == null) intent?.let(::from)
        locked = (medsis?.now?.local?.lock ?: 0) > 0
        setContent {
            val l = medsis?.now?.local ?: Local()
            val d = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(d.density, d.fontScale * l.size)) {
                MedsisTheme(if (l.theme == "system") isSystemInDarkTheme() else l.theme == "dark") { problem?.let { Text(it, Modifier.safeDrawingPadding().padding(24.dp), style = Type.title) } ?: medsis?.let { m -> key(l.lang) { Box(Modifier.fillMaxSize()) { App(m); if (scene.isNotEmpty()) key(scene) { Intro(scene == "bye", m.now.reminding.run { tablets || visits || checkins || habits } || m.now.own.isNotEmpty()) { val bye = scene == "bye"; if (bye) finish() else scene = "" } } } } } }
            }
        }
    }
    /** Back from another page of Android, like the file picker, is not an opening. */
    override fun onRestart() { super.onRestart(); if (left > 0 && SystemClock.elapsedRealtime() - left > 5 * 60_000L) opening() }
    override fun onNewIntent(i: Intent) { super.onNewIntent(i); from(i) }
    /** A widget or alert says which page. A scanner hands over an invitation. */
    private fun from(i: Intent) { val link = i.data?.takeIf { i.action == Intent.ACTION_VIEW }?.toString(); if (link != null) { if (inviteCode(link).length == 32) to("sheet:join:${inviteCode(link)}") } else i.getStringExtra("open")?.let(::to) }
    override fun onResume() {
        super.onResume()
        open = true
        Alerts.hush(this)
        val lock = medsis?.now?.local?.lock ?: 0
        if (lock > 0 && left > 0 && SystemClock.elapsedRealtime() - left > lock * 60_000L) locked = true
        medsis?.refresh(); listen()
        kotlin.concurrent.thread { NewVersion.look(applicationContext) }
    }
    override fun onPause() { open = false; left = SystemClock.elapsedRealtime(); sensors.unregisterListener(this); voice.stop(); Chatting.rest(); android.os.Handler(mainLooper).postDelayed({ if (!open) voice.rest() }, 90_000); super.onPause() }
    override fun onDestroy() { voice.close(); super.onDestroy() }
    /** Asking aloud. The microphone is only open between a press and the end of the sentence. */
    private val voice by lazy { Voice(this) { medsis!!.hear(it) }.also { v -> v.better = { said, first, then -> medsis!!.let { Chatting.better(this, it.now.name, said, first, it.known(), then) } } } }
    private fun listen() { if (counter != null && counts()) sensors.registerListener(this, counter, SensorManager.SENSOR_DELAY_UI) }
    override fun onSensorChanged(e: SensorEvent) { medsis?.takeIf { !it.fresh }?.steps(e.values[0].toLong()) }
    override fun onAccuracyChanged(s: Sensor?, n: Int) {}
    private fun say(t: String) = Toast.makeText(this, tr(t), Toast.LENGTH_LONG).show()

    @OptIn(ExperimentalMaterial3Api::class)
    @Composable private fun App(m: Medsis) {
        val scope = rememberCoroutineScope()
        var busy by remember { mutableStateOf(false) }
        var sheet by rememberSaveable { mutableStateOf("") } // "organ:HEART", "list", "unwell", "help", "talk", "trouble:5", "source", "add", "photo", "scan", "join:<code>", "restore", "look:Metformin", "day:2026-12-29", "theirs:<Seal.addressee>:HEART"
        var refs by remember { mutableStateOf(listOf<Ref>()) }
        val run: (suspend () -> Unit) -> Unit = { f -> scope.launch { try { f() } catch (e: java.io.IOException) { say(e.message ?: "There is no internet now") } } }
        var asked by remember { mutableIntStateOf(0) }
        val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { asked++; listen(); Alerts.changed(this, m) }
        val health = rememberLauncherForActivityResult(PermissionController.createRequestPermissionResultContract()) { run { Watch.read(this, m) } }
        val pick = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> if (uri != null) scope.launch { busy = true; val t = withContext(Dispatchers.IO) { add(m, uri) }; busy = false; sheet = if (m.shot != null) "photo" else ""; if (t.isNotEmpty()) say(t) } }
        val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok -> scope.launch { busy = true; val t = withContext(Dispatchers.IO) { taken(m, ok) }; busy = false; if (m.shot != null) sheet = "photo"; if (t.isNotEmpty()) say(t) } }
        val face = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> if (uri != null) scope.launch { try { withContext(Dispatchers.IO) { m.face(small(uri)) } } catch (_: Exception) { say("I could not open this picture") } } }
        val shoot = { try { camera.launch(androidx.core.content.FileProvider.getUriForFile(this, "$packageName.photos", photoFile())) } catch (_: ActivityNotFoundException) { say("This phone has no camera app") } }
        // Since Medsis scans QR codes itself, Android lets it open the camera app only with the same permission.
        val lens = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { if (it) shoot() else say("Medsis may not use the camera. You can allow it in Android's settings.") }
        val upload = { if (!busy) sheet = "add" }
        val join: (String) -> String = { code -> m.join(code).also { if (it.isEmpty()) { sheet = ""; place = "family"; say("Connected. I look for them on this Wi-Fi."); run { Wifi.collect(this, m, true) } } } }

        if (locked) return Locked(m.now.name)
        if (m.fresh) { if (sheet != "restore") return Welcome(busy, Home.online?.let { o -> { run { busy = true; try { sheet = o.link().let { if (it == "restore") it else "" }; if (sheet.isEmpty()) say("There is no Medsis record in this Google account yet") } finally { busy = false } } } }, { m.look { it.copy(lang = if (it.lang == "ne") "en" else "ne") } }) { name, samples -> scope.launch { busy = true; try { withContext(Dispatchers.IO) { m.start(name, samples) } } finally { busy = false } } } }

        // Once, right after the first start: agree or not. After that only Settings has them.
        var look by remember { mutableIntStateOf(0) }
        var watch by remember { mutableStateOf(false) }
        LaunchedEffect(look, place) { watch = Watch.linked(this@MainActivity) }
        val may = remember(look, asked, place, watch, m.now.at) { allowed(m, watch) }
        val android = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { look++; Alerts.changed(this, m); run { Screen.read(this, m) } }
        val one: (String) -> Unit = { id -> when (id) {
            "steps" -> if (counts()) android.launch(appPage()) else ask.launch(arrayOf(Manifest.permission.ACTIVITY_RECOGNITION))
            "tell" -> if (Build.VERSION.SDK_INT < 33 || has(Manifest.permission.POST_NOTIFICATIONS)) android.launch(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)) else ask.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
            "over" -> android.launch(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
            "screen" -> try { android.launch(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:$packageName"))) } catch (_: ActivityNotFoundException) { android.launch(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }
            else -> health.launch(Watch.WANTED)
        } }
        if (!m.now.local.offered) return AllowPage(may, {
            m.look { it.copy(offered = true) }
            val want = buildList { if (counter != null && !counts()) add(Manifest.permission.ACTIVITY_RECOGNITION); if (Build.VERSION.SDK_INT >= 33 && !has(Manifest.permission.POST_NOTIFICATIONS)) add(Manifest.permission.POST_NOTIFICATIONS) }
            if (want.isNotEmpty()) ask.launch(want.toTypedArray())
            if (!Alerts.canDraw(this)) one("over")
        }) { m.look { it.copy(offered = true) } }
        // Times pass while the screen is open. The watch and the online copy are looked at too.
        LaunchedEffect(m) { var n = 0; while (true) { if (!busy) { m.refresh(); runCatching { Watch.read(this@MainActivity, m) }; if (n % 2 == 0) runCatching { Wifi.collect(this@MainActivity, m) }; if (n % 10 == 0) runCatching { Screen.read(this@MainActivity, m) }; if (n++ % 2 == 0) runCatching { Home.online?.sync() } }; delay(30_000) } }

        LaunchedEffect(wanted) { if (wanted.isNotEmpty()) { sheet = wanted; wanted = "" } }
        val go: (String) -> Unit = { voice.stop(); place = it }
        val mic = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { if (it) voice.start() else voice.type(Voice.NO_MIC) }
        val speak = { when (voice.state) { Talk.OFF, Talk.DONE, Talk.SPEAKS -> if (has(Manifest.permission.RECORD_AUDIO)) { Chatting.wake(this, m.now.name); voice.start() } else mic.launch(Manifest.permission.RECORD_AUDIO); Talk.HEARS -> voice.finish(); else -> voice.stop() } }
        val shell = Shell(m, m.now, ::say, { refs = it; sheet = "source" }, go, { sheet = it }, upload, ::dial, { print(m) }, Home.online, run, null, { face.launch(androidx.activity.result.PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) })
        // Talking to family at home has to be allowed once, from Android 17 on. It is asked when there is someone to talk to.
        var wifi by rememberSaveable { mutableStateOf(false) }
        LaunchedEffect(m.now.contacts.size, m.now.people.size) { if (!wifi && !Wifi.may(this@MainActivity) && (m.now.contacts.isNotEmpty() || m.now.people.isNotEmpty())) { wifi = true; ask.launch(arrayOf(Wifi.LOCAL)) } }
        // Once in the evening the day comes up by itself.
        LaunchedEffect(m.now.at, sheet) { val k = "howday:${m.now.today}"; if (sheet.isEmpty() && !m.now.noPapers && m.now.reminding.checkins && m.now.at.drop(11) >= CLOSING && k !in m.now.local.said) { m.look { it.copy(said = it.said.andSaid(k)) }; sheet = "day:${m.now.today}"; Sounds.popup(this@MainActivity) } }
        BackHandler { if (place != "today") place = "today" else scene = "bye" }
        if (m.now.local.tour && scene.isEmpty() && sheet.isEmpty() && m.now.cards.none { it.level == "urgent" }) { val seen = { m.look { it.copy(tour = false) } }; androidx.compose.ui.window.Dialog(seen, androidx.compose.ui.window.DialogProperties(dismissOnClickOutside = false, usePlatformDefaultWidth = false)) { TourCard(m.now.name, m.now.local.ambulance, seen) } }
        val tell: (String) -> Unit = { s -> if (s.isEmpty()) { m.feel("bad"); sheet = ""; say("Rest today. Your streak is safe.") } else { val e = m.tell(s); sheet = if (e == null) "" else if (e.urgent) "help:${e.id}" else "trouble:${e.id}" } }
        val act = Actions(m::tablet, m::habit, { sheet = "organ:${it.name}" }, { sheet = "list" }, { sheet = "unwell" }, upload, { sheet = "help:${m.help()}" }, { m.feel(null) },
            samples = { if (!busy) scope.launch { busy = true; try { withContext(Dispatchers.IO) { m.samples() } } finally { busy = false } } }, busy = busy)
        // What she said aloud counts as if she had pressed it.
        SideEffect { voice.then = { q, r -> when (r.act) { Act.TELL -> tell(q); Act.HELP -> sheet = "help:${m.help()}"; Act.LISTEN -> sheet = "talk"; Act.WHERE -> sheet = "pain"; else -> {} }; m.did(r) } }
        CompositionLocalProvider(LocalShell provides shell) {
            Frame(place, go, { AllowPanel(may, one) }, voice, speak) { Today(m.now, act) }
            val slide = rememberModalBottomSheetState(skipPartiallyExpanded = true)
            var kept by remember { mutableStateOf("") } // still drawn while it slides away
            var about by remember { mutableStateOf<app.medsis.rules.Episode?>(null) }
            LaunchedEffect(sheet) { if (sheet.isNotEmpty()) kept = sheet else if (kept.isNotEmpty()) { slide.hide(); kept = "" } }
            if (kept.isNotEmpty()) ModalBottomSheet({ sheet = ""; kept = "" }, sheetState = slide, containerColor = colours.page) { androidx.compose.animation.AnimatedContent(kept, transitionSpec = { androidx.compose.animation.fadeIn(androidx.compose.animation.core.tween(240, 70)) togetherWith androidx.compose.animation.fadeOut(androidx.compose.animation.core.tween(120)) }, label = "sheet") { sheet_ ->
                val e = m.now.episodes.find { "${it.id}" == sheet_.substringAfter(':', "") }?.also { about = it } ?: about.takeIf { sheet_.startsWith("trouble:") || "${it?.id}" == sheet_.substringAfter(':', "") }
                when {
                    sheet_.startsWith("organ:") -> OrganSheet(Organ.valueOf(sheet_.drop(6)), m.now, act)
                    sheet_ == "list" -> ListSheet(m.now, act)
                    sheet_ == "unwell" || sheet_ == "pain" -> UnwellSheet(tell, sheet_ == "pain")
                    sheet_.startsWith("look:") -> LookSheet(sheet_.drop(5), { m.looks(sheet_.drop(5), it) }) { sheet = "" }
                    sheet_.startsWith("day:") -> DaySheet(sheet_.drop(4)) { sheet = "" }
                    sheet_.startsWith("theirs:") -> sheet_.split(':').let { (_, p, o) -> m.now.update(p)?.let { TheirSheet(it.second, Organ.valueOf(o)) } }
                    sheet_ == "night" -> NightSheet(m.now) { sheet = "" }
                    sheet_ == "source" -> SourceSheet(refs)
                    sheet_ == "add" -> AddSheet({ if (has(Manifest.permission.CAMERA)) shoot() else lens.launch(Manifest.permission.CAMERA) }, { pick.launch(arrayOf("image/*")) }) { pick.launch(arrayOf("application/pdf")) }
                    sheet_ == "scan" -> ScanSheet(join)
                    sheet_.startsWith("join:") -> JoinSheet({ join(sheet_.drop(5)).let { if (it.isNotEmpty()) { sheet = ""; say(it) } } }) { sheet = "" }
                    sheet_ == "photo" -> PhotoSheet(m, { m.shot = null; sheet = "" }) { m.shot = null; sheet = ""; say(it) }
                    sheet_ == "restore" -> Restore(busy) { code -> run { busy = true; try { Home.online!!.restore(code); sheet = ""; say("Everything is here") } finally { busy = false } } }
                    sheet_.startsWith("trouble:") && e != null -> TroubleSheet(e)
                    else -> HelpSheet(e, sheet_ == "talk")
                }
            } }
        }
    }
    private fun appPage() = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
    private fun allowed(m: Medsis, watch: Boolean) = buildList {
        add(Allowed("tell", "Reminders", "Tablets, visits and today's bar", Icons.bell, Build.VERSION.SDK_INT < 33 || has(Manifest.permission.POST_NOTIFICATIONS)))
        add(Allowed("over", "Over other apps", "A small card when a tablet is due", Icons.pill, Alerts.canDraw(this@MainActivity))); if (counter != null) add(Allowed("steps", "Steps", "Counted by the phone itself", Icons.walk, counts())); add(Allowed("screen", "Phone time and sleep", "Only when the screen is on, never what you do. Stays on this phone.", Icons.device, Screen.may(this@MainActivity), true)); if (Watch.there(this@MainActivity)) add(Allowed("watch", "A watch or scale", "If you have one", Icons.unwell, watch, true))
    }
    @Composable private fun Restore(busy: Boolean, go: (String) -> Unit) { var code by rememberSaveable { mutableStateOf("") }; Sheet("Welcome back") { Text("Type your recovery code. It opens your papers on this phone.", style = Type.text); Field("Recovery code", code) { code = it }; Big(if (busy) "Bringing everything back…" else "Open Medsis", Modifier.fillMaxWidth()) { if (!busy) go(code) } } }

    /** The phone's own lock opens Medsis: a finger, a face or the usual code. */
    @Composable private fun Locked(name: String) {
        val k = getSystemService(KeyguardManager::class.java)
        val ask = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { if (it.resultCode == RESULT_OK) locked = false }
        @Suppress("DEPRECATION") val open = { val i = k.createConfirmDeviceCredentialIntent("Medsis", "Open your papers"); if (i != null) ask.launch(i) else locked = false }
        LaunchedEffect(scene) { if (scene.isEmpty()) open() }
        Column(Modifier.fillMaxSize().background(colours.page).arrive().padding(24.dp), Arrangement.spacedBy(16.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) { Avatar(name, 72.dp); Text("Hello, $name", style = Type.big, color = colours.ink); Big("Open Medsis", Modifier.fillMaxWidth(), Icons.lock, onClick = open) }
    }
    /** Opens the phone with the number in it. She presses call herself. */
    private fun dial(number: String) { try { startActivity(Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", number, null))) } catch (_: ActivityNotFoundException) { say("This device can't call. The number is $number") } }
    private var paper: WebView? = null
    /** Android's own print page, which can also save a PDF. */
    private fun print(m: Medsis) { paper = WebView(this).apply { settings.javaScriptEnabled = false; webViewClient = object : WebViewClient() { override fun onPageFinished(v: WebView, u: String?) { val t = "Health summary ${m.now.name} ${m.now.today}"; getSystemService(PrintManager::class.java).print(t, v.createPrintDocumentAdapter(t), PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build()) } }; loadDataWithBaseURL(null, sheet(m.now), "text/html", "utf-8", null) } }
    private fun add(m: Medsis, uri: Uri): String = try {
        m.shot = null // one that was not saved
        val name = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } ?: "Paper.pdf"
        val bytes = contentResolver.openInputStream(uri)!!.use { readUpTo(it, BIGGEST + 1) }
        when {
            bytes.size > BIGGEST -> "This file is too large for me."
            contentResolver.getType(uri)?.startsWith("image/") == true || !bytes.take(1024).toByteArray().toString(Charsets.ISO_8859_1).contains("%PDF") -> { m.shot = shotOf(android.graphics.ImageDecoder.createSource(java.nio.ByteBuffer.wrap(bytes))); "" }
            else -> try { m.addPaper(name, bytes) } catch (_: Scanned) { m.shot = shotOf(bytes, cacheDir); "" }
        }
    } catch (e: Unreadable) { e.message!! } catch (_: Exception) { "I could not open this file. Please try again." }
    /** Where the camera puts its picture. It is gone as soon as it has been read into memory. */
    private fun photoFile() = java.io.File(cacheDir, "photos").apply { mkdirs() }.resolve("paper.jpg")
    private fun taken(m: Medsis, ok: Boolean): String = try { m.shot = null; if (ok) m.shot = shotOf(android.graphics.ImageDecoder.createSource(java.nio.ByteBuffer.wrap(photoFile().readBytes()))); "" } catch (_: Exception) { "I could not open this picture" } finally { photoFile().delete() }
    /** A square of 512 from the middle, turned the right way up. */
    private fun small(uri: Uri): ByteArray {
        val b = android.graphics.ImageDecoder.decodeBitmap(android.graphics.ImageDecoder.createSource(contentResolver, uri)) { d, i, _ -> d.allocator = android.graphics.ImageDecoder.ALLOCATOR_SOFTWARE; val k = 512f / minOf(i.size.width, i.size.height); if (k < 1) d.setTargetSize((i.size.width * k).toInt().coerceAtLeast(1), (i.size.height * k).toInt().coerceAtLeast(1)) }
        val s = minOf(b.width, b.height)
        return java.io.ByteArrayOutputStream().also { android.graphics.Bitmap.createBitmap(b, (b.width - s) / 2, (b.height - s) / 2, s, s).compress(android.graphics.Bitmap.CompressFormat.JPEG, 88, it) }.toByteArray()
    }
    /** readNBytes is only in newer Androids. */
    private fun readUpTo(from: java.io.InputStream, most: Int): ByteArray { val out = java.io.ByteArrayOutputStream(); val b = ByteArray(65536); while (out.size() < most) { val n = from.read(b); if (n < 0) break; out.write(b, 0, n) }; return out.toByteArray() }

    companion object { /** Medsis is what she is looking at, so nothing needs to come up over it. */ var open = false; private var left = 0L }
}
