package app.medsis.phone.ui

import android.animation.ValueAnimator
import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Where the logo stands on the page below, and whether it is away because the opening is bringing it there. */
object LogoPlace { var at by mutableStateOf<Rect?>(null); var away by mutableStateOf(false) }
@Composable fun Modifier.logoPlace(): Modifier { DisposableEffect(Unit) { onDispose { LogoPlace.at = null } }; return onGloballyPositioned { LogoPlace.at = it.boundsInRoot() }.graphicsLayer { alpha = if (LogoPlace.away) 0f else 1f } }

private val LEFT = d("M160 338H68a27 27 0 0 1-27-27v-81a27 27 0 0 1 27-27h109v-85a81 81 0 0 1 162 0v67A179 153 0 0 0 160 338z")
private val RIGHT = d("M355 203h92a27 27 0 0 1 27 27v81a27 27 0 0 1-27 27H339v85a81 81 0 0 1-162 0v-68A178 152 0 0 0 355 203z")
private val LEAF = d("M177 338A162 135 0 0 1 339 203 162 135 0 0 1 177 338z")
private val EASE = CubicBezierEasing(.77f, 0f, .175f, 1f)
private val OUT = CubicBezierEasing(.23f, 1f, .32f, 1f)
private val SIZE = 128.dp
private val UP = 44.dp

/** The laptop's opening and closing (Intro.tsx): the two halves of the logo come together, and it takes its place on the page; at the end it comes back and says goodbye. Any press ends it. With "remove animations" it only stands there a moment. */
@Composable fun Intro(bye: Boolean, reminds: Boolean, done: () -> Unit) {
    val run = rememberCoroutineScope()
    val join = remember { Animatable(if (bye) 1f else 0f) }
    val leaf = remember { Animatable(if (bye) 1f else 0f) }
    val words = remember { Animatable(0f) }
    /** 0 in the middle, 1 in its place on the page. */
    val home = remember { Animatable(if (bye && LogoPlace.at != null) 1f else 0f) }
    val gone = remember { Animatable(0f) }
    var over by remember { mutableStateOf(false) }
    val end = { if (!over) { over = true; run.launch { gone.animateTo(1f, tween(160)); done() } } }
    DisposableEffect(Unit) { LogoPlace.away = true; onDispose { LogoPlace.away = false } }
    LaunchedEffect(Unit) {
        val still = !ValueAnimator.areAnimatorsEnabled()
        if (bye) { home.animateTo(0f, tween(480, easing = EASE)); words.animateTo(1f, tween(320)); delay(1300); end() }
        else {
            launch { join.animateTo(1f, tween(700, easing = OUT)) }; launch { leaf.animateTo(1f, tween(450, 420, OUT)) }
            words.animateTo(1f, tween(400, 500)); delay(if (still) 500 else 450)
            if (LogoPlace.at == null) end() else if (!over) { launch { words.animateTo(0f, tween(160)) }; home.animateTo(1f, tween(520, easing = EASE)); if (!over) { over = true; done() } }
        }
    }
    BackHandler { end() }
    BoxWithConstraints(Modifier.fillMaxSize().graphicsLayer { alpha = 1 - gone.value }.clickable(remember { MutableInteractionSource() }, null) { end() }) {
        val w = constraints.maxWidth.toFloat(); val h = constraints.maxHeight.toFloat()
        Box(Modifier.fillMaxSize().graphicsLayer { alpha = 1 - home.value }.background(colours.page))
        Canvas(Modifier.align(Alignment.Center).size(SIZE).graphicsLayer {
            val y = h / 2 - UP.toPx(); val to = LogoPlace.at ?: Rect(Offset(w / 2, y), size.width / 2); val p = home.value
            translationX = (to.center.x - w / 2) * p; translationY = -UP.toPx() + (to.center.y - y) * p
            val s = 1 + (to.width / size.width - 1) * p; scaleX = s; scaleY = s
        }) {
            val k = size.width / 481f; val away = 1 - join.value
            for ((path, side, tone) in listOf(Triple(LEFT, -1f, Color(0xFFD65C33)), Triple(RIGHT, 1f, Color(0xFF577E64)))) withTransform({ scale(k, k, Offset.Zero); translate(-17f + 190 * side * away, -30f + 60 * side * away) }) { drawPath(path, tone, join.value.coerceIn(0f, 1f)) }
            withTransform({ scale(k, k, Offset.Zero); translate(-17f, -30f); val at = Offset(258f, 270.5f); rotate(-35 * (1 - leaf.value), at); scale(leaf.value, leaf.value, at) }) { drawPath(LEAF, Color(0xFF577E64)) }
        }
        Column(Modifier.align(Alignment.Center).padding(top = 160.dp, start = 32.dp, end = 32.dp).graphicsLayer { alpha = words.value; translationY = 12.dp.toPx() * (1 - words.value) }.semantics(true) { if (bye) liveRegion = LiveRegionMode.Polite }, Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally) {
            Text(if (!bye) "Medsis" else if (reminds) "See you soon" else "Goodbye", style = Type.big, color = colours.ink, textAlign = TextAlign.Center)
            if (bye) Text(if (reminds) "I will still remind you." else "Take good care of yourself.", style = Type.text, color = colours.ink2, textAlign = TextAlign.Center)
        }
    }
}
