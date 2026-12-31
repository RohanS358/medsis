package app.medsis.phone.ui

import androidx.compose.foundation.IndicationNodeFactory
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.runtime.Composable
import androidx.compose.ui.node.DelegatableNode
import androidx.compose.ui.node.DelegatingNode
import androidx.compose.ui.platform.LocalContext
import app.medsis.phone.Sounds
import kotlinx.coroutines.launch

/** Everything that can be pressed clicks: added once in MedsisTheme, to the ripple that shows the press. */
internal data class Clicks(val under: IndicationNodeFactory, val click: () -> Unit) : IndicationNodeFactory {
    override fun create(interactionSource: InteractionSource): DelegatableNode = Node(interactionSource, under.create(interactionSource), click)
    private class Node(val from: InteractionSource, under: DelegatableNode, val click: () -> Unit) : DelegatingNode() {
        init { delegate(under) }
        override fun onAttach() { coroutineScope.launch { from.interactions.collect { if (it is PressInteraction.Release) click() } } }
    }
}
/** For the few that show a press in their own way, without the ripple. */
@Composable fun clicking(go: () -> Unit): () -> Unit { val c = LocalContext.current; return { Sounds.click(c); go() } }
