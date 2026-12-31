package app.medsis.phone.ui

import app.medsis.rules.tr
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.snapping.rememberSnapFlingBehavior
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Surface
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import app.medsis.rules.addDays
import app.medsis.rules.addMonths
import app.medsis.rules.clock12
import app.medsis.rules.human
import kotlinx.coroutines.launch
import java.time.LocalDate
import kotlin.math.abs

fun partOf(time: String) = when (time.take(2).toInt()) { in 4..10 -> "morning"; in 11..15 -> "afternoon"; in 16..19 -> "evening"; else -> "night" }

/** A time as a small sky with the hour. Pressing it opens the wheels. */
@Composable fun Time(value: String, set: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Row(Modifier.clip(RoundedCornerShape(12.dp)).background(colours.wash).clickable(role = Role.Button, onClickLabel = "Change the time") { open = true }.padding(start = 6.dp, end = 14.dp, top = 6.dp, bottom = 6.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) { Sky(partOf(value), size = 36.dp); Text(clock12(value), style = Type.strong, color = colours.ink) }
    if (open) TimeWheels(value, { open = false }) { open = false; if (it != value) set(it) }
}
@Composable private fun TimeWheels(value: String, close: () -> Unit, set: (String) -> Unit) = Dialog(close) {
    var time by remember { mutableStateOf(value) }
    val part = partOf(time)
    Surface(Modifier.grow(), shape = RoundedCornerShape(20.dp), color = colours.raised, contentColor = colours.ink) { Column(horizontalAlignment = Alignment.CenterHorizontally) {
        // The sky follows the hour, so morning and night can't be mixed up.
        Box(Modifier.fillMaxWidth().height(110.dp), Alignment.Center) { Canvas(Modifier.fillMaxSize()) { scale(size.width / 100f, size.height / 100f, Offset.Zero) { sky(part) } }; Text(clock12(time), Modifier.background(Color(0x66102E30), CircleShape).padding(horizontal = 18.dp, vertical = 6.dp), style = Type.big, color = Color.White) }
        Row(Modifier.padding(horizontal = 12.dp, vertical = 14.dp).fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { for ((p, t) in listOf("morning" to "08:00", "afternoon" to "13:00", "evening" to "18:00", "night" to "21:00")) Picture(clock12(t).replace(":00", ""), Modifier.weight(1f), time == t, colours.page, go = { time = t }) { Sky(p, size = 44.dp) } }
        Wheels(time, Modifier.width(230.dp)) { time = it }
        Row(Modifier.fillMaxWidth().padding(18.dp), Arrangement.SpaceEvenly) { Round(Icons.cross, "Cancel", false, go = close); Round(Icons.check, "Set ${clock12(time)}") { set(time) } }
    } }
}
/** Flick it: each step is felt. */
@OptIn(ExperimentalFoundationApi::class)
@Composable private fun Wheel(words: List<String>, at: Int, name: String, modifier: Modifier, set: (Int) -> Unit) {
    val row = 48.dp
    val list = rememberLazyListState(at)
    val touch = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val now by remember { derivedStateOf { list.layoutInfo.let { l -> val mid = (l.viewportStartOffset + l.viewportEndOffset) / 2; l.visibleItemsInfo.minByOrNull { abs(it.offset + it.size / 2 - mid) }?.index ?: at } } }
    var ready by remember { mutableStateOf(false) }
    LaunchedEffect(now) { if (ready) { touch.performHapticFeedback(HapticFeedbackType.SegmentFrequentTick); set(now) } else ready = true }
    LaunchedEffect(at) { if (at != now && !list.isScrollInProgress) list.animateScrollToItem(at) }
    fun go(i: Int) { if (i in words.indices) scope.launch { list.animateScrollToItem(i) } }
    LazyColumn(modifier.height(row * 3).clearAndSetSemantics { contentDescription = tr(name); stateDescription = tr(words[now]); customActions = listOf(CustomAccessibilityAction(tr("Next")) { go(now + 1); true }, CustomAccessibilityAction(tr("Before")) { go(now - 1); true }) }, list, PaddingValues(vertical = row), flingBehavior = rememberSnapFlingBehavior(list)) {
        items(words.size) { i -> val d = abs(i - now); Box(Modifier.fillMaxWidth().height(row).clickable(remember { androidx.compose.foundation.interaction.MutableInteractionSource() }, null) { go(i) }.graphicsLayer { alpha = if (d == 0) 1f else .38f; val s = if (d == 0) 1f else .84f; scaleX = s; scaleY = s }, Alignment.Center) { Text(words[i], style = Type.title, color = colours.ink) } }
    }
}

/** One small calendar for the day and the time together, at the end of a field. `day`: a date, or "daily". */
@Composable fun When(day: String, time: String, today: String, set: (String, String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Row(Modifier.padding(end = 5.dp).heightIn(min = 46.dp).clip(RoundedCornerShape(14.dp)).background(colours.main.copy(alpha = .11f)).clickable(role = Role.Button) { open = true }.clearAndSetSemantics { contentDescription = tr("When") + ": " + tr("${if (day == "daily") "Every day" else human(day, false)}, ${clock12(time)}"); role = Role.Button; onClick { open = true; true } }.padding(start = 10.dp, end = 4.dp, top = 4.dp, bottom = 4.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Text(clock12(time), style = Type.smallStrong, color = colours.main, maxLines = 1)
        Leaf(if (day == "daily") "" else day.drop(8).trimStart('0'), 34.dp, if (day == "daily") Icons.again else null)
    }
    if (open) WhenDialog(day, time, today, { open = false }) { d, t -> open = false; set(d, t) }
}
@Composable private fun WhenDialog(day: String, time: String, today: String, close: () -> Unit, set: (String, String) -> Unit) = Dialog(close) {
    var d by remember { mutableStateOf(day) }
    var t by remember { mutableStateOf(time) }
    val daily = d == "daily"
    Surface(Modifier.grow(), shape = RoundedCornerShape(20.dp), color = colours.raised, contentColor = colours.ink) { Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp), Arrangement.spacedBy(8.dp)) {
        Choice(listOf(false to "One day", true to "Every day"), daily) { d = if (it) "daily" else today }
        Box(Modifier.graphicsLayer { alpha = if (daily) .35f else 1f }) { MonthGrid(if (daily) "" else d, today, false, 40.dp, !daily) { d = it } }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) { Sky(partOf(t), size = 60.dp); Wheels(t, Modifier.weight(1f)) { t = it } }
        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { Big("Cancel", Modifier.weight(.6f).fillMaxHeight(), main = false, onClick = close); Big("${if (daily) "Every day" else dayWord(d, today)}, ${clock12(t)}", Modifier.weight(1f).fillMaxHeight()) { set(d, t) } }
    } }
}
private fun dayWord(d: String, today: String) = when (d) { today -> "Today"; addDays(today, 1) -> "Tomorrow"; addDays(today, -1) -> "Yesterday"; else -> human(d, false) }
/** The next month comes from the right, the one before from the left. */
@Composable internal fun Months(month: String, gap: androidx.compose.ui.unit.Dp, content: @Composable ColumnScope.(String) -> Unit) = androidx.compose.animation.AnimatedContent(month, Modifier.fillMaxWidth(), { val side = if (targetState > initialState) 1 else -1; ((androidx.compose.animation.fadeIn() + androidx.compose.animation.slideInHorizontally { it / 4 * side }) togetherWith (androidx.compose.animation.fadeOut() + androidx.compose.animation.slideOutHorizontally { -it / 4 * side })) }, label = "month") { m -> Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(gap)) { content(m) } }
/** A month to press a day in. */
@Composable private fun MonthGrid(value: String, today: String, past: Boolean, high: androidx.compose.ui.unit.Dp?, may: Boolean = true, pick: (String) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(if (high == null) 8.dp else 2.dp)) {
    var month by remember { mutableStateOf(value.ifEmpty { today }.take(7)) }
    Row(verticalAlignment = Alignment.CenterVertically) { Press(Icons.left, "Month before") { month = addMonths("$month-01", -1).take(7) }; Text(human(month), Modifier.weight(1f), style = Type.strong, textAlign = TextAlign.Center); Press(Icons.right, "Month after") { month = addMonths("$month-01", 1).take(7) } }
    Months(month, if (high == null) 8.dp else 2.dp) { month ->
        val first = LocalDate.parse("$month-01")
        val lead = first.dayOfWeek.value - 1
        Row { for (x in 0..6) Text(weekday(x), Modifier.weight(1f).clearAndSetSemantics {}, style = Type.small, color = colours.ink3, textAlign = TextAlign.Center) }
        for (w in 0 until (lead + first.lengthOfMonth() + 6) / 7) Row { for (i in 0..6) { val n = w * 7 + i - lead + 1
            if (n !in 1..first.lengthOfMonth()) Spacer(Modifier.weight(1f)) else { val d = "$month-${n.toString().padStart(2, '0')}"; val on = may && if (past) d <= today else d >= today; val back by animateColorAsState(if (d == value) colours.main else Color.Transparent, label = "day")
                Box(Modifier.weight(1f).then(if (high == null) Modifier.aspectRatio(1f) else Modifier.height(high)).clip(CircleShape).clickable(on, role = Role.Button) { pick(d) }.semantics { contentDescription = tr(human(d)); selected = d == value }, Alignment.Center) { Box(Modifier.fillMaxHeight().aspectRatio(1f, true).background(back, CircleShape)); Text("$n", style = if (d == today) Type.strong else Type.text, color = if (d == value) colours.onMain else if (!on) colours.ink3.copy(alpha = .4f) else if (d == today) colours.main else colours.ink) } } } }
    }
}
/** Hour, minutes, and morning or evening. */
@Composable private fun Wheels(time: String, modifier: Modifier, set: (String) -> Unit) {
    val hour = time.take(2).toInt()
    Box(modifier, Alignment.Center) {
        Box(Modifier.fillMaxWidth().height(48.dp).background(colours.wash, RoundedCornerShape(10.dp)))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Wheel((1..12).map { "$it" }, (hour + 11) % 12, "Hour", Modifier.weight(1f)) { i -> set("%02d:%s".format((i + 1) % 12 + if (hour >= 12) 12 else 0, time.drop(3))) }
            Text(":", style = Type.title, color = colours.ink)
            Wheel((0..11).map { "%02d".format(it * 5) }, time.drop(3).toInt() / 5, "Minutes", Modifier.weight(1f)) { i -> set(time.take(3) + "%02d".format(i * 5)) }
            Wheel(listOf("am", "pm"), if (hour >= 12) 1 else 0, "Morning or evening", Modifier.weight(1f)) { i -> set("%02d:%s".format(hour % 12 + i * 12, time.drop(3))) }
        }
    }
}
@Composable fun DayPick(value: String, today: String = LocalDate.now().toString(), past: Boolean = false, set: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    fun say(d: String) = dayWord(d, today)
    Row(Modifier.clip(RoundedCornerShape(12.dp)).background(colours.wash).clickable(role = Role.Button, onClickLabel = "Change the day") { open = true }.padding(start = 6.dp, end = 14.dp, top = 6.dp, bottom = 6.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) { Leaf(value.drop(8).trimStart('0'), 36.dp); Text(say(value), style = Type.strong, color = colours.ink) }
    if (open) Dialog({ open = false }) { Surface(Modifier.grow(), shape = RoundedCornerShape(20.dp), color = colours.raised, contentColor = colours.ink) {
        Column(Modifier.padding(16.dp), Arrangement.spacedBy(8.dp)) {
            // Most days are one tap away.
            Row(Modifier.height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { for (n in if (past) listOf(0, -1, -7) else listOf(0, 1, 7)) { val d = addDays(today, n); Picture(if (abs(n) == 7) (if (past) "Last week" else "Next week") else say(d), Modifier.weight(1f), d == value, colours.page, go = { open = false; set(d) }) { Leaf(d.drop(8).trimStart('0'), 40.dp) } } }
            MonthGrid(value, today, past, null) { open = false; set(it) }
        }
    } }
}
/** A leaf of a calendar. */
@Composable fun Leaf(day: String, size: androidx.compose.ui.unit.Dp, icon: androidx.compose.ui.graphics.vector.ImageVector? = null) = Column(Modifier.size(size).clip(RoundedCornerShape(size * .28f)).background(Color.White), horizontalAlignment = Alignment.CenterHorizontally) { Box(Modifier.fillMaxWidth().height(size * .28f).background(Color(0xFF195A5F))); Box(Modifier.weight(1f), Alignment.Center) { if (icon != null) androidx.compose.material3.Icon(icon, null, Modifier.size(size * .45f), tint = Color(0xFF102E30)) else Text(day, style = Type.smallStrong, color = Color(0xFF102E30)) } }
