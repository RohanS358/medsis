package app.medsis.phone.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.medsis.phone.Now
import app.medsis.rules.*

@Composable fun Sheet(title: String, content: @Composable ColumnScope.() -> Unit) = Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(start = 20.dp, end = 20.dp, bottom = 28.dp), Arrangement.spacedBy(14.dp)) {
    Text(title, Modifier.semantics { heading() }, style = Type.big, color = colours.ink); content()
}
private val SLOT = mapOf("morning" to "Morning", "meal1" to "First meal", "afternoon" to "Afternoon", "meal2" to "Second meal", "evening" to "Evening", "night" to "Night")

/** One goal, ticked or not. A tablet has a tick for each time of day, and only while it may still be answered. Pressing its words shows where it comes from. */
@Composable private fun GoalRow(g: Goal, now: Now, act: Actions, why: Boolean) {
    var open by rememberSaveable(g.id) { mutableStateOf(false) }
    val more: (() -> Unit)? = if (why && g.ref != null) ({ open = !open }) else null
    Column {
        if (g.id == "habit:walk" && counted(now.day)) RowLine("%,d of %,d steps".format(now.steps ?: 0, now.stepGoal ?: 0), now.walk?.let { "${it.minutes} minutes, ${if (it.general) "from your leaflet" else "from your doctor"}" } ?: "Your usual day, and a little more", end = { GoalArt(g.id, 48.dp, partOf(g, now.day)) }, onClick = more)
        else if (g.slots.isEmpty()) Tick(g.title, "", isDone(g, now.day), Icons.of(g), art = { GoalArt(g.id, 48.dp, partOf(g, now.day)) }, info = more) { act.habit(g, if (it) true else null) }
        else for (s in now.slots.filter { it.id in g.slots }) TabletRow(g.title, s, now, more) { act.tablet(s, it) }
        androidx.compose.animation.AnimatedVisibility(open && more != null) { Column(Modifier.fillMaxWidth().background(colours.wash, RoundedCornerShape(14.dp)).padding(14.dp), Arrangement.spacedBy(4.dp)) {
            val d = now.docs.find { it.id == g.ref!!.docId }
            Text("“${humanise(g.ref!!.quote)}”", style = Type.text, color = colours.ink)
            if (d != null) Text(if (g.general) "General advice from a leaflet, not from your doctor: ${d.title}" else "${d.author.ifEmpty { d.org }}, ${human(d.date)}", style = Type.small, color = colours.ink2)
        } }
    }
}
@Composable fun TabletRow(title: String, s: DoseSlot, now: Now, info: (() -> Unit)? = null, tablet: (Boolean?) -> Unit) {
    val o = offer(s, now.day, now.at)
    val no = o == Offer.MISSED || now.day.answers["late:${s.id}"] == "no"
    Tick(title, "${SLOT[s.id]}, ${clock12(s.time)}${if (no) ". Missed" else ""}", s.id in now.day.taken, Icons.pill, mayTick(o) || s.id in now.day.taken, { Box(Modifier.size(48.dp), Alignment.Center) { Tablet(title.substringBefore(" and "), 42.dp) } }, info) { tablet(if (it) true else null) }
}
/** `info`: pressing the words tells more, and only the circle at the end ticks. Without it the whole row ticks. */
@Composable fun Tick(title: String, more: String, done: Boolean, icon: androidx.compose.ui.graphics.vector.ImageVector, on: Boolean = true, art: (@Composable () -> Unit)? = null, info: (() -> Unit)? = null, set: (Boolean) -> Unit) {
    @Composable fun RowScope.Words() { if (art != null) art() else Pic(if (done) Icons.check else icon, if (done) colours.raised else colours.main, if (done) colours.cared else colours.wash, 40.dp); Column(Modifier.weight(1f)) { Text(title, style = Type.strong, color = colours.ink); if (more.isNotEmpty()) Text(more, style = Type.small, color = colours.ink2) } }
    val touch = androidx.compose.ui.platform.LocalHapticFeedback.current
    val put: (Boolean) -> Unit = { touch.performHapticFeedback(if (it) androidx.compose.ui.hapticfeedback.HapticFeedbackType.Confirm else androidx.compose.ui.hapticfeedback.HapticFeedbackType.ToggleOff); set(it) }
    val fill by androidx.compose.animation.animateColorAsState(if (done) colours.cared else colours.main.copy(alpha = .2f), label = "tick")
    val mark by androidx.compose.animation.core.animateFloatAsState(if (done) 1f else 0f, androidx.compose.animation.core.spring(.6f, 500f), label = "mark")
    @Composable fun Circle() = if (done || on) Box(Modifier.size(28.dp).background(fill, CircleShape), Alignment.Center) { if (mark > 0f) Icon(Icons.check, null, Modifier.size(18.dp * mark), tint = colours.raised) } else Text("Later", style = Type.small, color = colours.ink3)
    if (info == null) Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).toggleable(done, enabled = on, role = Role.Checkbox, onValueChange = put).heightIn(min = 56.dp).padding(vertical = 4.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) { Words(); Circle() }
    else Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).clickable(role = Role.Button, onClickLabel = "Why?", onClick = info).heightIn(min = 56.dp).padding(vertical = 4.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) { Words() }
        if (on) Box(Modifier.size(48.dp).clip(CircleShape).toggleable(done, role = Role.Checkbox, onValueChange = put).semantics { contentDescription = tr(title) }, Alignment.Center) { Circle() } else Circle()
    }
}

@Composable fun OrganSheet(o: Organ, now: Now, act: Actions) {
    val share = green(o, now.goals, now.day)
    Sheet(o.label) {
        if (share.of > 0) Text(if (share.done == share.of) "Looked after today" else "${share.done} of ${share.of} done today", style = Type.strong, color = if (share.done == share.of) colours.cared else colours.ink2)
        if (share.of > 0) Bar(care(o, now.goals, now.day, now.odd))
        now.result(o)?.let { r ->
            Column(Modifier.fillMaxWidth().background(colours.raised, RoundedCornerShape(14.dp)).padding(16.dp).semantics(true) {}) {
                Text("Your last result", style = Type.small, color = colours.ink3)
                Text(r.value, style = Type.title, color = colours.ink)
                r.mark?.let { m -> Text(if (m.`is` == "Inside") "✓ In the range on the paper" else "${if (m.`is` == "Higher") "↑ Higher" else "↓ Lower"} than the range on the paper", style = Type.smallStrong, color = if (m.`is` == "Inside") colours.cared else colours.red) }
                Text("${r.label}, ${r.more}", style = Type.small, color = colours.ink2)
            }
        }
        now.tips.firstOrNull { o in it.organs }?.let { TipLines(it) }
        val (tablets, habits) = goalsOf(o, now.goals).partition { it.slots.isNotEmpty() }
        if (tablets.isNotEmpty()) Panel { Head("Prescription"); for (g in tablets) GoalRow(g, now, act, true) }
        val slept = sleepCounts(o, now.goals, now.day)
        if (habits.isNotEmpty() || slept) Panel { Head("Every day"); for (g in habits) GoalRow(g, now, act, true); if (slept) RowLine("Slept ${hours(now.day.answers.getValue("sleep").toInt())}", "Most adults need 7 hours or more", end = { GoalArt("habit:sleep", 48.dp, sleepPart(now.day)) }) }
    }
}
@Composable fun ListSheet(now: Now, act: Actions) = Sheet("Today") {
    if (now.slots.isNotEmpty()) Panel { Head("Prescription"); for (s in now.slots) TabletRow(s.medicines.joinToString(" and "), s, now) { act.tablet(s, it) } }
    val habits = now.goals.filter { it.slots.isEmpty() }
    if (habits.isNotEmpty()) Panel { Head("Every day"); for (g in habits) GoalRow(g, now, act, false) }
}
