package app.medsis.phone.ui

import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp

/** How things come and go, the same everywhere: they open where they stand and fade. The phone's "remove animations" setting switches all of it off. */
private val soft = spring<IntSize>(Spring.DampingRatioNoBouncy, Spring.StiffnessMediumLow)
private fun open(clip: Boolean) = expandVertically(soft, clip = clip) + fadeIn(tween(240, 60))
private fun shut(clip: Boolean) = shrinkVertically(spring(Spring.DampingRatioNoBouncy, Spring.StiffnessMedium), clip = clip) + fadeOut(tween(140))

/** Something that opens and closes. `clip` false: its shadow is not cut off at the sides. */
@Composable fun Unfold(on: Boolean, clip: Boolean = true, gap: Dp = 10.dp, content: @Composable ColumnScope.() -> Unit) =
    AnimatedVisibility(on, enter = open(clip), exit = shut(clip)) { Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(gap), content = content) }

/** Shows what is there, and lets it go gently when it is null. Another one, by its key, takes its place softly. It takes no room while there is nothing. */
@Composable fun <T : Any> Shown(value: T?, key: (T) -> Any = { it }, clip: Boolean = false, gap: Dp = 14.dp, content: @Composable ColumnScope.(T) -> Unit) {
    val last = remember { arrayOfNulls<Any>(1) } // what still has to be drawn while it leaves
    if (value != null) last[0] = value
    AnimatedVisibility(value != null, enter = open(clip), exit = shut(clip)) {
        @Suppress("UNCHECKED_CAST") (last[0] as T?)?.let { Swap(it, key, gap, content) }
    }
}
/** One thing in the place of another. */
@Composable fun <T : Any> Swap(value: T, key: (T) -> Any = { it }, gap: Dp = 14.dp, content: @Composable ColumnScope.(T) -> Unit) =
    AnimatedContent(value, Modifier.fillMaxWidth(), { (fadeIn(tween(240, 70)) togetherWith fadeOut(tween(120))) using SizeTransform(clip = false) { _, _ -> soft } }, label = "swap", contentKey = key) { v -> Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(gap)) { content(v) } }
/** A page that opens from a list, and goes back to it: `deep` comes in from the right, the list from the left. */
@Composable fun <T : Any> Pages(value: T, deep: (T) -> Boolean, content: @Composable ColumnScope.(T) -> Unit) =
    AnimatedContent(value, Modifier.fillMaxWidth(), { val side = if (deep(targetState)) 1 else -1; ((fadeIn(tween(220)) + slideInHorizontally(tween(300, easing = FastOutSlowInEasing)) { it / 7 * side }) togetherWith (fadeOut(tween(130)) + slideOutHorizontally(tween(200)) { -it / 10 * side })) using SizeTransform(clip = false) { _, _ -> soft } }, label = "pages") { v -> Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(14.dp)) { content(v) } }
/** A whole page or a dialog arrives: up a little and in. */
@Composable fun Modifier.arrive(rise: Dp = 18.dp, from: Float = 1f): Modifier {
    val p = remember { Animatable(0f) }
    LaunchedEffect(Unit) { p.animateTo(1f, spring(Spring.DampingRatioNoBouncy, Spring.StiffnessMediumLow)) }
    return graphicsLayer { alpha = p.value.coerceIn(0f, 1f); translationY = rise.toPx() * (1 - p.value); val s = from + (1 - from) * p.value; scaleX = s; scaleY = s }
}
/** A dialog grows out a little. */
@Composable fun Modifier.grow() = arrive(8.dp, .92f)
