package app.medsis.phone.ui

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import app.medsis.phone.Eye
import app.medsis.phone.Medsis
import app.medsis.phone.Shot
import app.medsis.phone.Unreadable
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@Composable fun AddSheet(camera: () -> Unit, picture: () -> Unit, pdf: () -> Unit) = Sheet("Add a paper") {
    Big("Take a photo", Modifier.fillMaxWidth(), Icons.camera, onClick = camera)
    Big("Choose a picture", Modifier.fillMaxWidth(), Icons.paper, main = false, onClick = picture)
    Big("Choose a PDF", Modifier.fillMaxWidth(), Icons.paper, main = false, onClick = pdf)
    Small("One page, flat, in good light. The photo stays on this phone.")
}

/** The AI copies the print; the person compares it with the photo; only then does it count. */
@Composable fun PhotoSheet(m: Medsis, close: () -> Unit, read: (suspend (Shot) -> Pair<String, List<String>>)? = null, saved: (String) -> Unit) {
    val c = LocalContext.current
    val shot = remember { m.shot }
    var text by rememberSaveable { mutableStateOf<String?>(null) }
    var first by rememberSaveable { mutableStateOf(listOf<String>()) }
    var problem by rememberSaveable { mutableStateOf("") }
    var sure by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(shot) {
        if (shot == null) return@LaunchedEffect close()
        if (text == null) try {
            val (t, look) = read?.invoke(shot) ?: withContext(Dispatchers.Default) { Eye { c.assets.open(it).use { f -> f.readBytes() } }.use { it.copy(shot) } }
            text = t; first = look
        } catch (e: Unreadable) { problem = e.message!! } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (_: Exception) { problem = "I can't read photos right now. A PDF works." } catch (_: OutOfMemoryError) { problem = "I can't read photos right now. A PDF works." }
    }
    val picture = remember(shot) { shot?.let { BitmapFactory.decodeByteArray(it.jpeg, 0, it.jpeg.size)?.asImageBitmap() } }
    Sheet(if (text == null) "Your photo" else "Does it match?") {
        if (text != null) Text("I can misread. Please compare with the photo.", style = Type.text, color = colours.ink2)
        var zoom by remember { mutableFloatStateOf(1f) }
        var at by remember { mutableStateOf(Offset.Zero) }
        if (picture != null) Box(Modifier.fillMaxWidth().height(300.dp).clip(RoundedCornerShape(14.dp)).background(colours.wash).clipToBounds().pointerInput(Unit) {
            detectTransformGestures { _, pan, by, _ -> zoom = (zoom * by).coerceIn(1f, 6f); val x = size.width * (zoom - 1) / 2; val y = size.height * (zoom - 1) / 2; at = Offset((at.x + pan.x).coerceIn(-x, x), (at.y + pan.y).coerceIn(-y, y)) }
        }) { Image(picture, "Your photo of the paper", Modifier.fillMaxSize().graphicsLayer { scaleX = zoom; scaleY = zoom; translationX = at.x; translationY = at.y }, contentScale = ContentScale.Fit) }
        if (problem.isNotEmpty()) Text(problem, style = Type.strong, color = colours.red)
        else if (text == null) Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(Modifier.size(24.dp), color = colours.main); Text("Reading your photo. This takes a few seconds.", style = Type.text, color = colours.ink2) }
        text?.let { t ->
            if (first.isNotEmpty()) Panel { Head("Check these first"); for (l in first) Text(l, style = Type.text, color = colours.ink) }
            Text("Everything I read. Correct anything that is wrong.", style = Type.text, color = colours.ink2)
            OutlinedTextField(t, { text = it; sure = false; problem = "" }, Modifier.fillMaxWidth(), textStyle = Type.text)
            Switched("The medicines and numbers match", sure) { sure = it }
            if (sure) Big("Save this paper", Modifier.fillMaxWidth(), Icons.check) { try { saved(m.addPhoto(shot!!, t)) } catch (e: Unreadable) { problem = e.message!! } }
        }
        Quiet("Don't keep this photo", Modifier.fillMaxWidth(), close)
    }
}
