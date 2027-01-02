package app.medsis.phone.ui

import app.medsis.rules.tr
import android.graphics.Bitmap
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.medsis.phone.R
import app.medsis.phone.Talk
import app.medsis.phone.Voice
import app.medsis.rules.Doc
import app.medsis.rules.Ref
import app.medsis.rules.human
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

val PLACES_TO_GO = listOf(Triple("today", "Today", Icons.home), Triple("meds", "Meds", Icons.meds), Triple("health", "Health", Icons.health), Triple("calendar", "Calendar", Icons.calendar))
/** The round button for asking aloud stands in the middle of them. */
private const val MIDDLE = 2

/** Her own picture, or the first letter. */
@Composable fun Avatar(name: String, size: Dp = 40.dp, face: androidx.compose.ui.graphics.ImageBitmap? = Mine.face) = Box(Modifier.size(size).clip(CircleShape).background(warmMain(), CircleShape), Alignment.Center) { androidx.compose.animation.Crossfade(face, label = "face") { f -> Box(Modifier.fillMaxSize(), Alignment.Center) { if (f != null) Image(f, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) else Text(name.trim().take(1).uppercase().ifEmpty { "?" }, style = if (size > 44.dp) Type.title else Type.strong, color = colours.onMain) } } }

/** Who made this and whose it is, always in the same two corners. */
@Composable private fun Top(name: String, at: String, go: (String) -> Unit) = Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 8.dp, top = 4.dp, bottom = 4.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
    Row(Modifier.clip(RoundedCornerShape(12.dp)).clickable(onClickLabel = "Go to Today") { go("today") }.padding(vertical = 6.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) { Icon(painterResource(R.drawable.mark), null, Modifier.size(30.dp).logoPlace(), tint = Color.Unspecified); Text("Medsis", style = Type.title, color = colours.ink) }
    Row(verticalAlignment = Alignment.CenterVertically) {
        val on = at == "family"
        val back by animateColorAsState(colours.teal.copy(alpha = if (on) .2f else 0f), label = "family"); val ink by animateColorAsState(if (on) colours.main else colours.ink2, label = "tint")
        val add = LocalShell.current.upload
        Press(Icons.paper, "Add a paper", size = 23.dp, onClick = add)
        Box(Modifier.size(48.dp).clip(CircleShape).background(back).clickable(role = Role.Button) { go("family") }.semantics { contentDescription = tr("Family"); selected = on }, Alignment.Center) { Icon(Icons.people, null, Modifier.size(23.dp), tint = ink) }
        Box(Modifier.clip(CircleShape).clickable(role = Role.Button) { go("settings") }.semantics { contentDescription = tr("$name, settings") }.padding(6.dp)) { Avatar(name) }
    }
}

/** A floating pill. The chosen place grows and shows its name; the marker slides to it. */
@Composable private fun Pill(at: String, dot: Boolean, voice: Voice?, ask: () -> Unit, go: (String) -> Unit, modifier: Modifier) {
    val touch = LocalHapticFeedback.current
    val c = LocalContext.current
    Box(modifier.padding(horizontal = 14.dp, vertical = 10.dp).widthIn(max = 520.dp).fillMaxWidth(), Alignment.Center) {
    Surface(Modifier.fillMaxWidth().soft(CircleShape, 16.dp), CircleShape, colours.teal.copy(alpha = .1f).compositeOver(colours.raised), colours.ink2) {
        BoxWithConstraints(Modifier.padding(6.dp)) {
            val one = maxWidth / (PLACES_TO_GO.size + 1)
            val i = PLACES_TO_GO.indexOfFirst { it.first == at }
            val x by animateDpAsState(one * (if (i >= MIDDLE) i + 1 else i.coerceAtLeast(0)), spring(Spring.DampingRatioLowBouncy, Spring.StiffnessMediumLow), label = "marker")
            if (i >= 0) Box(Modifier.offset(x = x).size(one, 56.dp).background(colours.teal.copy(alpha = .2f), CircleShape))
            Row(Modifier.selectableGroup()) { for ((n, place) in PLACES_TO_GO.withIndex()) {
                val (id, label, icon) = place
                if (n == MIDDLE) Spacer(Modifier.weight(1f))
                val on = id == at
                val tint by animateColorAsState(if (on) colours.main else colours.ink2, label = "tint")
                val size by animateFloatAsState(if (on) 1.08f else 1f, spring(Spring.DampingRatioMediumBouncy), label = "size")
                Column(Modifier.weight(1f).height(56.dp).clip(CircleShape).selectable(on, remember { MutableInteractionSource() }, null, role = Role.Tab) { if (!on) touch.performHapticFeedback(HapticFeedbackType.SegmentTick); pressed(c); go(id) }, Arrangement.Center, Alignment.CenterHorizontally) {
                    Box { Icon(icon, null, Modifier.size(23.dp).scale(size), tint = tint); if (dot && id == "today" && !on) Box(Modifier.align(Alignment.TopEnd).size(8.dp).background(colours.coral, CircleShape)) }
                    Text(label, style = Type.small.copy(fontSize = androidx.compose.ui.unit.TextUnit(11.5f, androidx.compose.ui.unit.TextUnitType.Sp), lineHeight = androidx.compose.ui.unit.TextUnit(14f, androidx.compose.ui.unit.TextUnitType.Sp)), color = tint, maxLines = 1, overflow = TextOverflow.Clip)
                }
            } }
        }
    }
    // Outside the pill, which would cut it off when it rises.
    Orb(voice, ask, Modifier)
    }
}

@Composable fun Frame(at: String, go: (String) -> Unit, allow: @Composable () -> Unit = {}, voice: Voice? = null, ask: () -> Unit = {}, today: @Composable () -> Unit) {
    val sh = LocalShell.current
    Box(Modifier.fillMaxSize().background(colours.page).arrive()) {
        Column(Modifier.fillMaxSize().mist(voice != null && voice.state != Talk.OFF).statusBarsPadding()) {
            Top(sh.now.name, at.substringBefore(':'), go)
            AnimatedContent(at, Modifier.weight(1f), transitionSpec = { val page = { p: String -> PLACES_TO_GO.indexOfFirst { it.first == p.substringBefore(':') }.let { if (it < 0) PLACES_TO_GO.size else it } * 2 + (if (':' in p) 1 else 0) }; val d = if (page(targetState) >= page(initialState)) 1 else -1; (fadeIn() + slideInHorizontally(spring(stiffness = Spring.StiffnessMediumLow)) { it / 10 * d }) togetherWith fadeOut(androidx.compose.animation.core.tween(70)) }, label = "place") { place ->
                val scroll = rememberScrollState()
                CompositionLocalProvider(LocalScroll provides scroll) { Column(Modifier.fillMaxSize().verticalScroll(scroll).imePadding().padding(horizontal = 16.dp).padding(top = 6.dp).navigationBarsPadding().padding(bottom = 104.dp), Arrangement.spacedBy(14.dp)) {
                    when (place.substringBefore(':')) { "meds" -> Meds(place.substringAfter(':', "meds")); "health" -> Health(place.substringAfter(':', "me")); "calendar" -> Calendar(); "family" -> Family(place.substringAfter(':', "")); "settings" -> Settings(allow); else -> today() }
                } }
            }
        }
        // The page fades out behind the pill, so the two never run together.
        Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(150.dp).background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(colours.page.copy(alpha = 0f), colours.page.copy(alpha = .92f), colours.page))))
        if (voice != null) Veil(voice)
        Pill(at.substringBefore(':'), sh.now.theirs.isNotEmpty() || sh.now.cards.any { it.level == "urgent" }, voice, ask, go, Modifier.align(Alignment.BottomCenter).navigationBarsPadding())
    }
}

/** The page of the paper, with the lines marked. Pinch to look closer. */
@Composable fun SourceSheet(refs: List<Ref>) {
    val sh = LocalShell.current
    val c = LocalContext.current
    Sheet("Where this comes from") {
        if (refs.any { it.kind != "you" }) Small("Pinch, or press twice, to look closer.")
        for (r in refs.distinct()) {
            val d = sh.now.docs.find { it.id == r.docId }
            if (r.kind == "you") { Panel { Text("“${r.quote}”", style = Type.text, color = colours.coral); Small("You said this. It is in no paper.") }; continue }
            if (d == null) { Small("This paper is no longer here."); continue }
            Head(d.title); Small(listOf(if (d.date.isEmpty()) "" else human(d.date), d.author.ifEmpty { d.org }).filter { it.isNotEmpty() }.joinToString(", "))
            val pages = if (r.lines.isEmpty()) d.pages.indices.toList() else r.lines.map { d.lines[it].page - 1 }.distinct()
            for (p in pages) PageView(d, p, if (d.photo) emptyList() else r.lines.map { d.lines[it] }.filter { it.page == p + 1 }.map { Offset(it.x.toFloat(), it.y.toFloat()) to Size(it.w.toFloat(), it.h.toFloat()) }) { sh.m.store.pdf(d.id)?.let { if (d.photo) android.graphics.BitmapFactory.decodeByteArray(it, 0, it.size) else render(c.cacheDir, it, p) } }
        }
    }
}
@Composable private fun PageView(d: Doc, p: Int, marks: List<Pair<Offset, Size>>, load: () -> Bitmap?) {
    val b by produceState<Bitmap?>(null, d.id, p) { value = withContext(Dispatchers.IO) { runCatching(load).getOrNull() } }
    val page = d.pages[p]
    var zoom by remember { mutableFloatStateOf(1f) }
    var at by remember { mutableStateOf(Offset.Zero) }
    var room by remember { mutableStateOf(Size.Zero) }
    /** The paper never leaves its frame. */
    fun put(z: Float, o: Offset) { zoom = z.coerceIn(1f, 5f); val x = room.width * (zoom - 1) / 2; val y = room.height * (zoom - 1) / 2; at = Offset(o.x.coerceIn(-x, x), o.y.coerceIn(-y, y)) }
    val t = rememberTransformableState { z, pan, _ -> put(zoom * z, at * z + pan) }
    Box(Modifier.fillMaxWidth().aspectRatio((page.w / page.h).toFloat()).clip(RoundedCornerShape(12.dp)).background(Color.White).clipToBounds().onSizeChanged { room = Size(it.width.toFloat(), it.height.toFloat()) }.pointerInput(Unit) { detectTapGestures(onDoubleTap = { p -> if (zoom > 1f) put(1f, Offset.Zero) else put(2.5f, (Offset(room.width / 2, room.height / 2) - p) * 2.5f) }) }.transformable(t, canPan = { zoom > 1f }).semantics { customActions = listOf(CustomAccessibilityAction(tr("Look closer")) { put(2.5f, Offset.Zero); true }, CustomAccessibilityAction(tr("Whole page")) { put(1f, Offset.Zero); true }) }) {
        b?.let { Image(it.asImageBitmap(), "Page ${p + 1} of ${d.title}", Modifier.fillMaxSize().arrive(0.dp).graphicsLayer { scaleX = zoom; scaleY = zoom; translationX = at.x; translationY = at.y }.drawWithContent { drawContent(); val k = size.width / page.w.toFloat(); for ((o, s) in marks) drawRoundRect(Color(0x5CFBB315), Offset((o.x - 3) * k, (o.y - 2) * k), Size((s.width + 6) * k, (s.height + 6) * k), androidx.compose.ui.geometry.CornerRadius(4f)) }, contentScale = ContentScale.FillBounds) }
    }
}
/** Android reads a PDF only from a file. The name is taken away before anything is drawn, so nothing readable stays behind. */
private fun render(dir: File, pdf: ByteArray, page: Int): Bitmap {
    val f = File.createTempFile("page", null, dir)
    val fd = try { f.writeBytes(pdf); ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY) } finally { f.delete() }
    return PdfRenderer(fd).use { r -> r.openPage(page).use { p -> Bitmap.createBitmap(p.width * 3, p.height * 3, Bitmap.Config.ARGB_8888).also { it.eraseColor(android.graphics.Color.WHITE); p.render(it, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY) } } }
}
