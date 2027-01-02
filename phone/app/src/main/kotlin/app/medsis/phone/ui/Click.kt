package app.medsis.phone.ui

import androidx.compose.foundation.IndicationNodeFactory
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.runtime.Composable
import androidx.compose.ui.node.DelegatableNode
import androidx.compose.ui.node.DelegatingNode
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import app.medsis.phone.Buzz
import app.medsis.phone.Sounds
import kotlinx.coroutines.launch

/** What a press sounds and feels like, the same everywhere. */
internal fun pressed(c: android.content.Context) { Buzz.tap(c); Sounds.click(c) }
/** What a part of the screen asks to be felt, run on the motor directly. See Buzz. */
internal class Felt(private val c: android.content.Context) : HapticFeedback {
    override fun performHapticFeedback(hapticFeedbackType: HapticFeedbackType) = when (hapticFeedbackType) { HapticFeedbackType.Confirm -> Buzz.yes(c); HapticFeedbackType.Reject -> Buzz.no(c); HapticFeedbackType.SegmentFrequentTick, HapticFeedbackType.TextHandleMove -> Buzz.notch(c); else -> Buzz.tap(c) }
}
/** Everything that can be pressed clicks: added once in MedsisTheme, to the ripple that shows the press. */
internal data class Clicks(val under: IndicationNodeFactory, val click: () -> Unit) : IndicationNodeFactory {
    override fun create(interactionSource: InteractionSource): DelegatableNode = Node(interactionSource, under.create(interactionSource), click)
    private class Node(val from: InteractionSource, under: DelegatableNode, val click: () -> Unit) : DelegatingNode() {
        init { delegate(under) }
        override fun onAttach() { coroutineScope.launch { from.interactions.collect { if (it is PressInteraction.Release) click() } } }
    }
}
/** For the few that show a press in their own way, without the ripple. */
@Composable fun clicking(go: () -> Unit): () -> Unit { val c = LocalContext.current; return { pressed(c); go() } }
