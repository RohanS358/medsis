package app.medsis.phone.ui

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import app.medsis.phone.inviteCode
import app.medsis.phone.qr
import app.medsis.phone.readQr
import app.medsis.rules.tr
import java.util.concurrent.Executors

/** Always dark on white, also at night, or scanners fail. */
@Composable fun QrCode(text: String, label: String) {
    val q = remember(text) { qr(text) }
    val said = tr(label)
    Box(Modifier.fillMaxWidth(), Alignment.Center) { Canvas(Modifier.widthIn(max = 260.dp).fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(14.dp)).background(Color.White).semantics { contentDescription = said }) {
        val k = (size.width / q.width).toInt().coerceAtLeast(1).toFloat() // whole points, so no thin lines show between the squares
        val o = (size.width - k * q.width) / 2
        for (y in 0 until q.height) for (x in 0 until q.width) if (q[x, y]) drawRect(Color.Black, Offset(o + x * k, o + y * k), Size(k, k))
    } }
}

/** The camera looks for an invitation. No picture is kept. `found` connects, and says what is wrong with the code, or nothing. */
@Composable fun ScanSheet(found: (String) -> String) {
    val c = LocalContext.current
    var may by remember { mutableStateOf(c.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) }
    var refused by remember { mutableStateOf(false) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { may = it; refused = !it }
    var wrong by remember { mutableStateOf("") }
    Sheet("Scan their QR code") {
        if (!may) {
            Text(if (refused) "Medsis may not use the camera. You can allow it in Android's settings." else "To scan, Medsis needs the camera. Pictures from it are not kept.", style = Type.text, color = colours.ink)
            if (!refused) Big("Allow the camera", Modifier.fillMaxWidth(), Icons.camera) { ask.launch(Manifest.permission.CAMERA) }
        } else {
            Text("Point the camera at the QR code. It is in their Medsis, under Family.", style = Type.text, color = colours.ink2)
            Finder({ wrong = it }) { text -> wrong = if (inviteCode(text).length == 32) found(text) else "This is not a Medsis invitation."; wrong.isEmpty() }
            if (wrong.isNotEmpty()) Text(wrong, style = Type.strong, color = colours.red)
        }
    }
}
/** `read` gets each QR code once, and says whether to stop. */
@Composable private fun Finder(problem: (String) -> Unit, read: (String) -> Boolean) {
    val c = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val view = remember { PreviewView(c).apply { implementationMode = PreviewView.ImplementationMode.COMPATIBLE } }
    DisposableEffect(owner) {
        val main = ContextCompat.getMainExecutor(c)
        val work = Executors.newSingleThreadExecutor()
        val coming = ProcessCameraProvider.getInstance(c)
        var over = false
        var last = ""
        coming.addListener({ if (!over) try {
            val cameras = coming.get()
            val look = ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
            look.setAnalyzer(work) { image ->
                val t = image.use { val p = it.planes[0]; val b = ByteArray(p.buffer.remaining()); p.buffer.get(b); if (b.size < p.rowStride * (it.height - 1) + it.width) null else readQr(b.copyOf(p.rowStride * it.height), p.rowStride, it.width, it.height) }
                if (t != null) main.execute { if (!over && t != last) { last = t; if (read(t)) over = true } }
            }
            cameras.unbindAll()
            cameras.bindToLifecycle(owner, if (cameras.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)) CameraSelector.DEFAULT_BACK_CAMERA else CameraSelector.DEFAULT_FRONT_CAMERA, Preview.Builder().build().also { it.surfaceProvider = view.surfaceProvider }, look)
        } catch (_: Exception) { problem("The camera could not be opened") } }, main)
        onDispose { over = true; if (coming.isDone) runCatching { coming.get().unbindAll() }; work.shutdown() }
    }
    AndroidView({ view }, Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(18.dp)).border(3.dp, colours.main, RoundedCornerShape(18.dp)))
}
/** An invitation opened from another scanner. Anyone can make such a link, so nothing happens until it is agreed to. */
@Composable fun JoinSheet(yes: () -> Unit, no: () -> Unit) = Sheet("Someone invites you") {
    Text("You will see how they are, as far as they allow. They see nothing of yours.", style = Type.text, color = colours.ink)
    Big("Connect", Modifier.fillMaxWidth(), onClick = yes); Quiet("Cancel", Modifier.fillMaxWidth(), no)
}
