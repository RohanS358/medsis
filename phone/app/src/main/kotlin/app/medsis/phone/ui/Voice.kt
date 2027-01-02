package app.medsis.phone.ui

import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.*
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.medsis.phone.Talk
import app.medsis.phone.Voice
import app.medsis.rules.Act
import app.medsis.rules.tr
import kotlin.math.sin

/** Asking aloud: the round button in the pill, and the veil that rises over the page with her words and the answer. The same in phone/ui.html. */
private val DEEP = Color(0xFF12484C)
private val HEIGHTS = floatArrayOf(.3f, .42f, .34f, .5f, .4f, .58f, .46f, .4f, .62f, .5f, .44f, .7f, .56f, 1f, .56f, .7f, .44f, .5f, .62f, .4f, .46f, .58f, .4f, .5f, .34f, .42f, .3f)
private val open = spring<Float>(Spring.DampingRatioNoBouncy, Spring.StiffnessMediumLow)

/** The page goes out of focus from below while she asks. Only from Android 12 on; before that the veil alone covers it. */
@Composable internal fun Modifier.mist(on: Boolean): Modifier {
    if (Build.VERSION.SDK_INT < 31) return this
    val much by animateFloatAsState(if (on) 1f else 0f, open, label = "mist")
    val page = rememberGraphicsLayer(); val soft = rememberGraphicsLayer()
    return drawWithContent {
        if (much < .01f) { drawContent(); return@drawWithContent }
        page.record { this@drawWithContent.drawContent() }
        drawLayer(page)
        val r = 9.dp.toPx() * much
        soft.renderEffect = BlurEffect(r, r, TileMode.Clamp)
        soft.record { drawLayer(page) }
        drawIntoCanvas { c ->
            c.saveLayer(Rect(Offset.Zero, size), Paint()); drawLayer(soft)
            drawRect(Brush.verticalGradient(.3f to Color.Transparent, .54f to Color.Black), blendMode = BlendMode.DstIn); c.restore()
        }
    }
}

/** It rises out of the pill when it is pressed, and rings go out from it while it hears her. */
@Composable internal fun Orb(voice: Voice?, ask: () -> Unit, modifier: Modifier) {
    val on = voice != null && voice.state != Talk.OFF
    val touch = LocalHapticFeedback.current
    val up by animateFloatAsState(if (on) 1f else 0f, spring(.5f, Spring.StiffnessMediumLow), label = "orb")
    val ring = colours.teal
    Box(modifier.graphicsLayer { translationY = -16.dp.toPx() * up; val s = 1 + .08f * up; scaleX = s; scaleY = s }, Alignment.Center) {
        if (voice?.state == Talk.HEARS) { val t by rememberInfiniteTransition("rings").animateFloat(0f, 1f, infiniteRepeatable(tween(1900, easing = LinearEasing)), label = "ring"); Box(Modifier.size(56.dp).drawBehind { for (k in 0..1) { val p = (t + k * .5f) % 1f; drawCircle(ring.copy(alpha = .45f * (1 - p)), size.minDimension / 2 * (1 + .9f * p + .15f * voice.level)) } }) }
        Box(Modifier.size(56.dp).soft(CircleShape, 8.dp).clip(CircleShape).background(warmMain()).clickable(role = Role.Button) { touch.performHapticFeedback(if (on) HapticFeedbackType.ToggleOff else HapticFeedbackType.ToggleOn); ask() }.semantics { contentDescription = tr(if (on) "Stop" else "Ask Medsis") }, Alignment.Center) { Icon(Icons.voice, null, Modifier.size(26.dp), tint = colours.onMain) }
    }
}

@Composable internal fun Veil(voice: Voice, modifier: Modifier = Modifier) {
    val on = voice.state != Talk.OFF
    BackHandler(on) { voice.stop() }
    val deep = voice.said.isNotEmpty() || voice.state == Talk.TYPES
    val rise by animateFloatAsState(if (on) 1f else 0f, open, label = "veil")
    val dark by animateFloatAsState(if (deep) 1f else 0f, tween(450), label = "deep")
    val ink by animateColorAsState(if (deep || colours.dark) Color.White else Light.ink, tween(400), label = "ink")
    val touch = LocalHapticFeedback.current
    LaunchedEffect(voice.state) { if (voice.state == Talk.SPEAKS) touch.performHapticFeedback(HapticFeedbackType.Confirm) }
    val page = colours.page; val main = Light.main
    AnimatedVisibility(on, modifier, enter = fadeIn(tween(260)), exit = fadeOut(tween(300))) {
        Box(Modifier.fillMaxSize().drawBehind {
            // Both come up from below, and both end in the colour of the page behind the pill.
            val low = size.height * .3f * (1 - rise)
            fun veil(vararg stops: Pair<Float, Color>, a: Float) = drawRect(Brush.verticalGradient(*stops, startY = low, endY = size.height + low), alpha = a)
            veil(.36f to Color.Transparent, .84f to main.copy(alpha = .6f), .95f to page.copy(alpha = .85f), 1f to page, a = 1 - dark * .5f)
            veil(.26f to DEEP.copy(alpha = 0f), .56f to DEEP.copy(alpha = .94f), .87f to DEEP.copy(alpha = .96f), .96f to page, 1f to page, a = dark)
        }.clickable(remember { MutableInteractionSource() }, null, onClickLabel = tr("Close")) { voice.stop() }, Alignment.BottomCenter) {
            Column(Modifier.widthIn(max = 520.dp).navigationBarsPadding().imePadding().padding(start = 24.dp, end = 24.dp, top = 72.dp, bottom = 104.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
                Column(Modifier.weight(1f, false).verticalScroll(rememberScrollState(), reverseScrolling = voice.reply == null), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
                    val r = voice.reply
                    val wakes = voice.state == Talk.THINKS && !app.medsis.phone.Chatting.awake && app.medsis.phone.Chatting.here
                    if (voice.state == Talk.TYPES) Typing(voice)
                    else if (voice.said.isEmpty() && r == null) Text("I am listening", Modifier.arrive(8.dp).semantics { liveRegion = LiveRegionMode.Polite }, style = Type.strong, color = ink)
                    // Her own words step back once there is an answer.
                    val back by animateFloatAsState(if (r != null) 1f else 0f, open, label = "said")
                    if (voice.said.isNotEmpty()) Words(voice.said, androidx.compose.ui.text.lerp(Type.title, Type.small, back), Color.White.copy(alpha = 1 - .2f * back), 0)
                    androidx.compose.animation.AnimatedVisibility(wakes, enter = fadeIn(tween(400, 1500)), exit = fadeOut(tween(200))) { Text("One moment, I am just waking up", Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = Type.text, color = Color.White.copy(alpha = .85f), textAlign = TextAlign.Center) }
                    if (r != null) { Words(tr(r.text), Type.title, Color.White, 55, Modifier.semantics { liveRegion = LiveRegionMode.Polite }); Offers(voice, r) }
                }
                if (voice.state != Talk.TYPES) Bars(voice, ink)
            }
        }
    }
}
/** What can be done with the answer. Nothing happens without a press. */
@Composable private fun Offers(voice: Voice, r: app.medsis.rules.Reply) {
    val sh = LocalShell.current
    @Composable fun Offer(label: String, icon: androidx.compose.ui.graphics.vector.ImageVector? = null, go: () -> Unit) = Big(label, Modifier.arrive(), icon, back = Color.White, ink = DEEP, onClick = go)
    if (r.quick.isNotEmpty()) FlowRow(Modifier.arrive(), Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Arrangement.spacedBy(8.dp)) { for ((label, says) in r.quick) Big(label, back = Color.White.copy(alpha = .18f), ink = Color.White) { voice.heard(says) } }
    voice.undo?.let { back -> Big("Undo", Modifier.arrive(), Icons.back, back = Color.White.copy(alpha = .18f), ink = Color.White) { back(); voice.stop(); sh.say("Taken back") } }
    val p = r.what.split('|', limit = 3)
    when (r.act) {
        Act.REMIND -> Offer("Yes, remind me", Icons.bell) { val wrong = sh.m.addReminder(p[2], p[0], p[1]); voice.stop(); sh.say(wrong.ifEmpty { "I will remind you" }) }
        Act.NOTE -> Offer("Yes, send it", Icons.people) { sh.m.note(p[0].toLong(), r.what.substringAfter('|')); voice.stop(); sh.say("It is on its way") }
        Act.DIAL -> Offer("Call", Icons.phone) { voice.stop(); sh.call(r.what) }
        Act.OPEN -> Offer("Open it", Icons.right) { voice.stop(); sh.go(r.what) }
        Act.READING -> if (r.urgent) Big("Call for help", Modifier.arrive(), Icons.phone, back = Light.red, ink = Color.White) { voice.stop(); sh.sheet("help") }
        Act.DOCTOR -> Big("Put it on my list", Modifier.arrive(), Icons.doctor, back = Color.White, ink = DEEP) { sh.m.ask(voice.said); voice.stop(); sh.say("It is on your list for the doctor") }
        Act.CALL -> Big("Call for help", Modifier.arrive(), Icons.phone, back = Light.red, ink = Color.White) { voice.stop(); sh.sheet("help") }
        else -> {}
    }
}
@Composable private fun Typing(voice: Voice) {
    var words by rememberSaveable { mutableStateOf("") }
    Text(voice.why, Modifier.arrive(8.dp).semantics { liveRegion = LiveRegionMode.Polite }, style = Type.text, color = Color.White, textAlign = TextAlign.Center)
    Field("What do you want to know?", words, Modifier.arrive(), end = { Press(Icons.right, "Ask", colours.main) { if (words.isNotBlank()) voice.heard(words.trim()) } }) { words = it.take(300) }
}
/** Each word drifts in by itself, `step` ms after the one before. Read out as one sentence. */
@Composable private fun Words(text: String, style: TextStyle, color: Color, step: Int, modifier: Modifier = Modifier) = FlowRow(modifier.clearAndSetSemantics { this.text = AnnotatedString(text) }, Arrangement.spacedBy(5.dp, Alignment.CenterHorizontally)) {
    text.split(' ').forEachIndexed { i, w -> key(i, w) {
        val p = remember { Animatable(0f) }
        LaunchedEffect(Unit) { p.animateTo(1f, tween(380, step * i, FastOutSlowInEasing)) }
        Text(w, Modifier.graphicsLayer { alpha = p.value; translationY = 9.dp.toPx() * (1 - p.value) }, style = style, color = color)
    } }
}
/** Her voice while it listens, a wave while it thinks, and its own voice while it speaks. */
@Composable private fun Bars(voice: Voice, ink: Color) {
    val loud by animateFloatAsState(when (voice.state) { Talk.HEARS -> .18f + .82f * voice.level; Talk.SPEAKS -> if (voice.level > 0f) .2f + .8f * voice.level else .25f; Talk.THINKS -> .4f; else -> 0f }, spring(stiffness = Spring.StiffnessMedium), label = "loud")
    val t = if (voice.state == Talk.DONE) remember { mutableFloatStateOf(0f) } else rememberInfiniteTransition("bars").animateFloat(0f, (2 * Math.PI).toFloat(), infiniteRepeatable(tween(2400, easing = LinearEasing)), label = "bar")
    val wave = voice.state == Talk.THINKS
    Canvas(Modifier.size(150.dp, 34.dp)) {
        val gap = size.width / HEIGHTS.size; val w = 2.5.dp.toPx()
        HEIGHTS.forEachIndexed { i, h ->
            // Whole turns only, so that it does not jump when it begins again.
            val move = if (wave) (.5f + .5f * sin(t.value * 2 - i * .45f)) else .5f + .5f * sin(t.value * (3 + i * 5 % 4) + i * 1.7f)
            val high = size.height * (if (wave) .12f + loud * move else h * (.18f + .82f * loud * (.35f + .65f * move)))
            drawRoundRect(ink, Offset(i * gap + (gap - w) / 2, (size.height - high) / 2), Size(w, high), CornerRadius(w / 2))
        }
    }
}
