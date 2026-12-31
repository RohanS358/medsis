package app.medsis.phone

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.medsis.phone.ui.*
import app.medsis.rules.*

/** "Remind me later", from a notification: a small card over whatever is open, to choose when. Nothing is marked done here. */
class LaterActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val key = intent.getStringExtra("key") ?: return finish()
        val m = Home.get(this)
        val last = m.latest(key)
        setContent { MedsisTheme { Box(Modifier.fillMaxSize().clickable(remember { MutableInteractionSource() }, null) { finish() }.safeDrawingPadding().padding(16.dp), Alignment.BottomCenter) {
            Surface(Modifier.fillMaxWidth().clickable(remember { MutableInteractionSource() }, null) {}, RoundedCornerShape(32.dp), colours.raised, colours.ink) { Column(Modifier.padding(20.dp), Arrangement.spacedBy(14.dp)) {
                Head("Remind me at")
                LaterChoices(m.at(), last) { m.later(key, it); Alerts.quiet(this@LaterActivity, key); finish() }
                if (last != null) Small("A tablet waits until ${clock12(last.drop(11))} at most.", colours.ink3)
            } }
        } } }
    }
}
/** Minutes that still fit, and, where nothing is too late, a time of her own. `last`: a tablet is only put off within its hour. */
@Composable fun LaterChoices(now: String, last: String?, set: (String) -> Unit) {
    val minutes = (if (last != null) listOf(10L, 20, 30, 45) else listOf(15L, 30, 60, 120)).map { it to plusMinutes(now, it) }.filter { (_, t) -> if (last != null) t <= last else t.take(10) == now.take(10) }
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { for ((n, t) in minutes) Picture(if (n < 60) "$n min" else "${n / 60} h", Modifier.weight(1f), back = colours.page, go = { set(t) }) { Sky(partOf(t.drop(11)), size = 44.dp) } }
    if (minutes.isEmpty()) Small("There is no time left to put it off.")
    if (last == null) { val t = plusMinutes(now, 60).let { if (it.take(10) == now.take(10)) it.drop(11).take(4) + "0" else "23:55" }; Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) { Time(t) { x -> if ("${now.take(10)}T$x" > now) set("${now.take(10)}T$x") }; Small("Another time today") } }
}
