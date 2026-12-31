package app.medsis.phone.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.medsis.phone.Now
import app.medsis.rules.*

/** How far today's care has come. The words above it say the same. */
@Composable fun Bar(part: Float) { val shown by androidx.compose.animation.core.animateFloatAsState(part, androidx.compose.animation.core.tween(700), label = "bar"); LinearProgressIndicator({ shown }, Modifier.fillMaxWidth().height(8.dp).clip(CircleShape).clearAndSetSemantics {}, color = colours.cared, trackColor = colours.wash, gapSize = 0.dp, drawStopIndicator = {}) }

private fun picture(t: Tip) = when (t.id) { "sleep" -> Icons.moon; "late", "screen" -> Icons.device; "bp" -> Icons.gauge; "glucose" -> Icons.needle; "weight" -> Icons.scale; "pulse" -> Icons.unwell; "walk" -> Icons.walk; else -> Icons.of(t.id) }
/** One suggestion: what to do, and the strongest reason. Pressing it shows the rest. */
@Composable fun TipCard(t: Tip) { val sh = LocalShell.current; Panel { TipLines(t) { sh.m.look { it.copy(tipped = sh.now.today) } } } }
@Composable fun TipLines(t: Tip, away: (() -> Unit)? = null) {
    val sh = LocalShell.current
    var open by rememberSaveable(t.id) { mutableStateOf(false) }
    Column {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f).clip(androidx.compose.foundation.shape.RoundedCornerShape(12.dp)).clickable(role = androidx.compose.ui.semantics.Role.Button, onClickLabel = "Why?") { open = !open }.heightIn(min = 48.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) { Pic(picture(t)); Column(Modifier.weight(1f)) { Text(t.title, style = Type.strong, color = colours.ink); Small(t.why[0]) } }
            if (away != null) Press(Icons.close, "Put this away", onClick = away)
        }
        Unfold(open) { Column(Modifier.padding(top = 4.dp).fillMaxWidth().background(colours.wash, RoundedCornerShape(14.dp)).padding(14.dp), Arrangement.spacedBy(6.dp)) { for (w in t.why.drop(1)) Text(w, style = Type.text, color = colours.ink); Small("A suggestion from Medsis, not from your doctor."); if (t.refs.isNotEmpty()) Quiet("Show the paper") { sh.source(t.refs) } } }
    }
}

/** The last seven days as small bars. A day that is not known has only a dot. */
@Composable private fun Seven(values: List<Int?>) { val most = (values.maxOfOrNull { it ?: 0 } ?: 0).coerceAtLeast(1)
    Row(Modifier.height(32.dp).clearAndSetSemantics {}, Arrangement.spacedBy(3.dp), Alignment.Bottom) { values.forEachIndexed { i, v -> Box(Modifier.width(6.dp).height(if (v == null) 3.dp else (32 * v / most).coerceAtLeast(3).dp).background(if (v == null) colours.ink3.copy(alpha = .3f) else if (i == values.lastIndex) colours.main else colours.main.copy(alpha = .4f), CircleShape)) } }
}
/** What the phone and a watch saw, beside the results from the papers. */
@Composable fun DaysPanel() {
    val sh = LocalShell.current
    val now = sh.now
    val days = (6 downTo 0).map { addDays(now.today, -it) }
    val s = now.seen[now.today]
    fun List<Int?>.known() = any { it != null }
    Panel {
        Head("Your days")
        RowLine(s?.sleep?.let { "Slept ${if (s.sure == null) "about " else ""}${hours(it)}" } ?: "How did you sleep?", when (s?.by) { "phone" -> "Estimated. Tap to correct it."; "watch" -> "From your watch"; "you" -> "You said this"; else -> "Tap to write it down" }, Icons.moon, end = { days.map { now.seen[it]?.sleep }.let { if (it.known()) Seven(it) } }) { sh.sheet("night") }
        val screen = days.map { now.seen[it]?.screen }
        if (screen.known()) RowLine("${hours(s?.screen ?: 0)} on the phone today", s?.late?.takeIf { it >= 10 }?.let { "${hours(it)} after 11 last night" } ?: "", Icons.device, end = { Seven(screen) })
        else RowLine("Phone time", "Tap to switch it on in Settings", Icons.device) { sh.go("settings") }
        if (now.steps != null) RowLine("%,d steps".format(java.util.Locale.ROOT, now.steps), now.stepGoal?.let { "Today's goal: %,d".format(java.util.Locale.ROOT, it) } ?: "", Icons.walk, end = { Seven(days.map { sh.m.store.answer("steps:$it")?.toIntOrNull() }) })
        s?.pulse?.let { RowLine("Pulse at rest: $it", "From your watch", Icons.unwell, end = { Seven(days.map { d -> now.seen[d]?.pulse }) }) }
        Small("Sleep, phone time and pulse stay on this phone.", colours.ink3)
    }
}
/** Two times instead of a question about hours. */
@Composable fun NightSheet(now: Now, close: () -> Unit) {
    val sh = LocalShell.current
    val s = now.seen[now.today]
    fun five(t: String, or: String) = if (t.isEmpty()) or else "%s:%02d".format(java.util.Locale.ROOT, t.take(2), t.drop(3).toInt() / 5 * 5)
    var from by rememberSaveable { mutableStateOf(five(s?.from ?: "", "22:00")) }
    var to by rememberSaveable { mutableStateOf(five(s?.to ?: "", "06:00")) }
    val n = span(from, to)
    Sheet("Last night") {
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) { Text("Fell asleep", style = Type.strong, color = colours.ink); Time(from) { from = it } }
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) { Text("Woke up", style = Type.strong, color = colours.ink); Time(to) { to = it } }
        Text(if (n in 30..960) hours(n) else "Please check the two times", style = Type.title, color = if (n in 30..960) colours.main else colours.amber)
        if (n in 30..960) Big(if (s?.by == "phone") "That's right" else "Save", Modifier.fillMaxWidth(), Icons.check) { sh.m.slept(now.today, Seen(n, from, to, "you")); close() }
    }
}
