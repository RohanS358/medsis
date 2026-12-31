package app.medsis.phone.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.runtime.*
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.border
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.medsis.phone.Now
import app.medsis.phone.NewVersion
import app.medsis.rules.*

/** What the screen can ask for. */
class Actions(
    val tablet: (DoseSlot, Boolean?) -> Unit, val habit: (Goal, Boolean?) -> Unit, val organ: (Organ) -> Unit,
    val list: () -> Unit, val unwell: () -> Unit, val upload: () -> Unit, val help: () -> Unit, val better: () -> Unit, val samples: () -> Unit = {}, val busy: Boolean = false, val clock: () -> Long = System::currentTimeMillis,
)

/** The game window: where the laptop has its talk box. */
@Composable fun Today(now: Now, act: Actions, offer: @Composable () -> Unit = {}) {
    val sh = LocalShell.current
    // "Later" puts a goal behind the others until the app is opened again.
    var later by rememberSaveable(now.today) { mutableStateOf(listOf<String>()) }
    Hello(now, act.list)
    if (now.damaged > 0) Text(if (now.damaged == 1) "One of your papers can't be opened any more. Please add it again." else "${now.damaged} of your papers can't be opened any more. Please add them again.", style = Type.strong, color = colours.amber)
    if (act.busy) Text("Reading the paper…", Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = Type.strong, color = colours.main)
    // What can't wait comes before everything. Anything else that Medsis brings up stands below the body, one at a time.
    val note = now.cards.firstOrNull { !it.key.startsWith("q:") } // a question waits until the card has nothing else
    Shown(note?.takeIf { it.level == "urgent" }, { it.key }) { NoteCard(it) }
    Shown(now.asking, { it.id }) { Asking(it) }
    // Someone else's danger waits only for her own, and for a tablet that is due.
    val busy = note?.level == "urgent" || now.asking != null || now.open.any { it.second == Offer.TAKE }
    Theirs(now.theirs.takeIf { !busy })
    if (now.noPapers || now.goals.isEmpty()) { NoGoals(now, act); Theirs(now.theirs.takeIf { busy }) }
    else {
        // With very large letters the body is long, so what to do now comes first.
        val large = LocalDensity.current.fontScale > 1.3f
        if (!large) Body(now, open = act.organ)
        Next(now, later, act) { later = later - it + it }
        Theirs(now.theirs.takeIf { busy })
        if (large) Body(now, open = act.organ)
        DayCard(now.doses(), now.at) { x -> tickDose(sh, x) }
        Shown(now.warnings.firstOrNull(), { it.id }) { Warn(it) }
        Shown(now.tip, { it.id }) { TipCard(it) }
    }
    Shown(note?.takeIf { it.level != "urgent" }, { it.key }) { NoteCard(it) }
    Shown(NewVersion.ready.takeIf { !busy && note == null }, { it }) { Newer(it) }
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
        if (now.resting) Picture("I feel better", Modifier.weight(1f), go = act.better) { Pic(Icons.unwell, size = 44.dp) } else Picture("Not well", Modifier.weight(1f), go = act.unwell) { Pic(Icons.unwell, colours.coral, size = 44.dp) }
        Picture("Add paper", Modifier.weight(1f), go = act.upload) { Pic(Icons.paper, size = 44.dp) }
        Picture("Help", Modifier.weight(1f), ink = colours.red, go = act.help) { Pic(Icons.phone, colours.raised, colours.red, 44.dp) }
    }
}
@Composable private fun Theirs(l: List<app.medsis.rules.Card>?) = Shown(l?.takeIf { it.isNotEmpty() }, { x -> x.map { it.key } }) { for (c in it) NoteCard(c) }
/** A newer Medsis waits. It comes after everything about her. */
@Composable private fun Newer(version: String) = Panel {
    val c = androidx.compose.ui.platform.LocalContext.current
    Text("A newer Medsis is ready", Modifier.semantics { heading() }, style = Type.strong, color = colours.ink); Small("Version $version. Your papers and settings stay.")
    Big("Update now", Modifier.fillMaxWidth()) { try { NewVersion.install(c) } catch (_: Exception) {} }
}
/** One short note at a time, answered with a tap. */
@Composable private fun NoteCard(c: app.medsis.rules.Card) {
    val sh = LocalShell.current
    val (ink, back) = when (c.level) { "urgent" -> colours.red to colours.redWash; "check" -> colours.amber to colours.amberWash; else -> colours.coral to colours.raised }
    Panel(back = back) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            when { c.key.startsWith("visit") -> Leaf(c.key.split(':')[1].drop(8).trimStart('0'), 48.dp); c.key.startsWith("own") -> Pic(Icons.bell, ink, size = 48.dp); c.key.startsWith("check") || c.key.startsWith("often") -> Pic(Icons.unwell, ink, size = 48.dp); c.key.startsWith("test") || c.key.startsWith("nofood") || c.key.startsWith("due") -> Pic(Icons.needle, ink, size = 48.dp); else -> Pic(if (c.level.isEmpty()) Icons.doctor else Icons.alert, ink, size = 48.dp) }
            Column(Modifier.weight(1f)) { Text(c.title, Modifier.semantics { heading() }, style = Type.strong, color = colours.ink); if (c.detail.isNotEmpty()) Text(c.detail, style = Type.small, color = colours.ink2, maxLines = if (c.level == "urgent") 8 else 2, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis) }
        }
        if (c.emergency) Big("Ambulance, ${sh.now.local.ambulance}", Modifier.fillMaxWidth(), Icons.phone, back = colours.red, ink = colours.raised) { sh.call(sh.now.local.ambulance) }
        for (row in c.answers.chunked(3)) Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { for ((id, label) in row) Big(label, Modifier.weight(1f).fillMaxHeight(), main = id == c.answers[0].first && !c.emergency) { sh.m.card(c, id).let { if (it.isNotEmpty()) sh.say(it) } } }
        if (c.go.startsWith("family:")) Big("See how they are", Modifier.fillMaxWidth(), Icons.eye) { sh.go(c.go) }
        else Row { if (c.refs.isNotEmpty() && c.go.isEmpty()) Quiet("Show me") { sh.source(c.refs) }; if (c.go.isNotEmpty()) Quiet(if (c.go == "medicines") "See both papers" else "My questions") { sh.go(if (c.go == "medicines") "meds" else "health:ask") } }
    }
}

/** Pressing the words opens everything of today, to tick or untick. */
@Composable private fun Hello(now: Now, list: () -> Unit) = FlowRow(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Arrangement.spacedBy(6.dp), itemVerticalAlignment = Alignment.CenterVertically) {
    Column(Modifier.clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button, onClickLabel = "Everything of today", onClick = list).widthIn(max = if (LocalDensity.current.fontScale > 1.3f) 400.dp else 156.dp)) {
        Row(Modifier.semantics(true) { heading() }, Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            if (now.streak > 0) Icon(Icons.flame, null, Modifier.size(30.dp), tint = colours.amber)
            Swap(if (now.resting) "Rest today" else if (now.streak == 0) "Hello${if (now.name.isEmpty()) "" else ", " + now.name}" else if (now.streak == 1) "1 day" else "${now.streak} days", gap = 0.dp) { Text(it, style = Type.big, color = colours.ink) }
        }
        Swap(if (now.resting) "Your streak is safe" else if (now.streak == 0) "${now.done} of ${now.goals.size} done today" else "in a row", gap = 0.dp) { Text(it, style = Type.small, color = colours.ink2) }
    }
    WeekThatOpens(now)
}
private fun End?.words() = when (this) { End.KEPT -> "done"; End.REST -> "rest day"; End.FORGIVEN -> "missed, forgiven"; End.MISSED -> "missed"; null -> "not over yet" }
/** The week, and the whole month growing out of it when it is pressed. */
@Composable private fun WeekThatOpens(now: Now) = Box {
    val open = remember { MutableTransitionState(false) }
    Box(Modifier.clip(RoundedCornerShape(14.dp)).clickable { open.targetState = true }.heightIn(min = 48.dp).padding(vertical = 3.dp), Alignment.Center) { Week(now) { open.targetState = true } }
    if (open.currentState || open.targetState) Popup(Alignment.TopEnd, onDismissRequest = { open.targetState = false }, properties = PopupProperties(focusable = true)) {
        val from = TransformOrigin(1f, 0f)
        AnimatedVisibility(open, enter = fadeIn(tween(140)) + scaleIn(spring(.82f, 420f), .45f, from), exit = fadeOut(tween(140)) + scaleOut(tween(170), .6f, from)) {
            // Room for the shadow, which would be cut off at the edge of the popup.
            Box(Modifier.padding(bottom = 16.dp).width((LocalConfiguration.current.screenWidthDp - 32).dp.coerceAtMost(420.dp))) { Month(now) { open.targetState = false } }
        }
    }
}
/** The score of a month: how many days were done, the longest row, and every day of it. */
@Composable internal fun Month(now: Now, close: () -> Unit) {
    val current = now.today.take(7)
    var month by rememberSaveable { mutableStateOf(current) }
    val days = now.ends.filter { it.key.startsWith(month) }.values
    val kept = days.count { it == End.KEPT }
    val of = days.count { it != End.REST }
    val best = longest(now.ends, month)
    Panel(Modifier.verticalScroll(rememberScrollState())) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Head(human(month), Modifier.weight(1f))
            fun move(n: Int) { month = addMonths("$month-01", n).take(7) }
            if (month > now.started.take(7)) Press(Icons.left, "Month before") { move(-1) }
            if (month < current) Press(Icons.right, "Month after") { move(1) }
            Press(Icons.close, "Close", onClick = close)
        }
        Row(Modifier.semantics(true) {}, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Pic(Icons.flame, if (kept > 0) colours.amber else colours.ink3, if (kept > 0) colours.amberWash else colours.wash, 52.dp)
            Column { Text(if (of == 0) "No day is over yet" else "$kept of $of ${if (of == 1) "day" else "days"}", style = Type.big, color = colours.ink); if (best > 0) Text(if (best == 1) "Longest: 1 day" else "Longest: $best days in a row", style = Type.small, color = colours.ink2) }
        }
        val first = java.time.LocalDate.parse("$month-01")
        val lead = first.dayOfWeek.value - 1
        val row = colours.cared.copy(alpha = .22f)
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row { for (d in 0..6) Text(weekday(d), Modifier.weight(1f).clearAndSetSemantics {}, style = Type.small, color = colours.ink3, textAlign = TextAlign.Center) }
            for (week in (0 until (lead + first.lengthOfMonth() + 6) / 7)) Row { for (i in 0..6) {
                val n = week * 7 + i - lead + 1
                fun end(n: Int) = now.ends["$month-${n.toString().padStart(2, '0')}"]
                if (n !in 1..first.lengthOfMonth()) Spacer(Modifier.weight(1f)) else {
                    val day = "$month-${n.toString().padStart(2, '0')}"
                    val end = end(n)
                    val before = end == End.KEPT && i > 0 && end(n - 1) == End.KEPT
                    val after = end == End.KEPT && i < 6 && end(n + 1) == End.KEPT
                    // Days done one after the other are joined by a band.
                    Box(Modifier.weight(1f).height(36.dp).drawBehind { if (before) drawRect(row, size = size.copy(width = size.width / 2)); if (after) drawRect(row, Offset(size.width / 2, 0f), size.copy(width = size.width / 2)) }
                        .clearAndSetSemantics { contentDescription = tr(listOfNotNull(human(day), end?.words).joinToString()) }, Alignment.Center) {
                        Box(Modifier.size(36.dp).background(if (end == End.KEPT) colours.cared else if (day == now.today) colours.teal.copy(alpha = .4f) else Color.Transparent, CircleShape)
                            .then(if (end == End.MISSED) Modifier.border(1.5.dp, colours.ink3.copy(alpha = .5f), CircleShape) else Modifier), Alignment.Center) {
                            Text("$n", style = if (end == End.KEPT || day == now.today) Type.smallStrong else Type.small, color = if (end == End.KEPT) colours.raised else if (end == null && day != now.today) colours.ink3 else colours.ink, maxLines = 1)
                            if (end == End.REST || end == End.FORGIVEN) Box(Modifier.align(Alignment.BottomCenter).padding(bottom = 3.dp).size(10.dp, 2.dp).background(colours.ink3))
                        }
                    }
                }
            } }
        }
    }
}
@Composable private fun Week(now: Now, open: () -> Unit) = Row(Modifier.clearAndSetSemantics { role = Role.Button; onClick("See the month") { open(); true }; contentDescription = tr("This week: " + now.week.filter { it.first <= now.today }.joinToString { tr("${human(it.first, false)} ${if (it.first < now.started) "before you started" else it.second.words()}") }) }, Arrangement.spacedBy(3.dp)) {
    now.week.forEachIndexed { i, (day, end) ->
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(weekday(i), style = if (day == now.today) Type.smallStrong else Type.small, color = if (day == now.today) colours.ink else colours.ink3)
            val c = when { end == End.KEPT -> colours.cared; day == now.today -> colours.teal.copy(alpha = .45f); else -> colours.main.copy(alpha = .1f) }
            Box(Modifier.size(20.dp).background(c, CircleShape), Alignment.Center) {
                if (end == End.KEPT) Icon(Icons.check, null, Modifier.size(14.dp), tint = colours.raised) else if (end == End.REST || end == End.FORGIVEN) Box(Modifier.size(8.dp, 2.dp).background(colours.ink3))
            }
        }
    }
}

/** How the card answers: plain, green for now, wholly green, amber for left out, or grey for put off. */
private enum class Tone { PLAIN, FORNOW, GREEN, NO, LATER }
@Composable private fun Card(tone: Tone = Tone.PLAIN, content: @Composable ColumnScope.() -> Unit) {
    val back by animateColorAsState(when (tone) { Tone.PLAIN -> colours.cared.copy(alpha = 0f); Tone.FORNOW -> colours.cared.copy(alpha = .15f); Tone.GREEN -> colours.cared; Tone.NO -> colours.amber.copy(alpha = .2f); Tone.LATER -> colours.main.copy(alpha = .12f) }, tween(400), label = "answer")
    // A little teal light, round, rising from the bottom, while something is still to do. An answer is one flat colour.
    val light by animateColorAsState(colours.teal.copy(alpha = if (tone == Tone.PLAIN) .34f else 0f), tween(400), label = "light")
    Surface(Modifier.fillMaxWidth().soft(RoundedCornerShape(22.dp)), RoundedCornerShape(22.dp), colours.raised, colours.ink) { Column(Modifier.drawBehind { val foot = Offset(size.width / 2, size.height); val r = size.width * .62f; scale(1f, size.height * 1.12f / r, foot) { drawCircle(Brush.radialGradient(listOf(light, light.copy(alpha = 0f)), foot, r), r, foot) } }.background(back).animateContentSize().padding(16.dp), Arrangement.spacedBy(14.dp)) { OnGreen(tone == Tone.GREEN) { content() } } }
}
@Composable private fun Told(icon: ImageVector, title: String, text: String) = Row(Modifier.semantics(true) { liveRegion = LiveRegionMode.Polite }, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) { Pic(icon); Column { Text(title, style = Type.title); if (text.isNotEmpty()) Text(text, style = Type.small, color = colours.ink2) } }

/** What was just pressed. It counts at once; the card only stays a moment longer, in the colour of the answer, before the next one comes. */
private class Said(val key: String, val tone: Tone, val title: String, val word: String, val icon: ImageVector, val art: @Composable () -> Unit)
@Composable private fun Scene(title: String, more: String, art: @Composable () -> Unit, buttons: @Composable RowScope.() -> Unit = {}) = Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) { art(); Column(Modifier.weight(1f).semantics(true) { liveRegion = LiveRegionMode.Polite }) { Text(title, style = Type.title, color = colours.ink); if (more.isNotEmpty()) Text(more, style = Type.small, color = colours.ink2) }; buttons() }
/** One thing at a time: a tablet that is due, then one that was missed, then the habits. A picture, a word, and one big button. When nothing is left, one small question. */
@Composable private fun Next(now: Now, later: List<String>, act: Actions, putOff: (String) -> Unit) {
    val touch = LocalHapticFeedback.current
    var said by remember { mutableStateOf<Said?>(null) }
    LaunchedEffect(said) { if (said != null) { Animatable(0f).animateTo(1f, tween(950, easing = LinearEasing)); said = null } }
    val dose = now.open.find { it.second == Offer.TAKE } ?: now.open.find { it.second == Offer.MISSED }
    val habit = now.habits.sortedBy { later.indexOf(it.id) }.firstOrNull()
    val key = said?.key ?: dose?.let { it.first.id + it.second } ?: habit?.id ?: "none"
    fun answer(tone: Tone, title: String, word: String, icon: ImageVector, art: @Composable () -> Unit, f: () -> Unit): () -> Unit = { if (tone == Tone.GREEN) touch.performHapticFeedback(HapticFeedbackType.Confirm); said = Said(key, tone, title, word, icon, art); f() }
    val next = now.open.find { it.second == Offer.WAIT || it.second == Offer.SOON }?.first
    val whole = now.done == now.goals.size
    val c = androidx.compose.ui.platform.LocalContext.current
    var was by remember { mutableStateOf(whole) }
    LaunchedEffect(whole) { if (whole && !was) { app.medsis.phone.Buzz.joy(c); app.medsis.phone.Sounds.done(c) }; was = whole }
    val tone = said?.tone ?: if (dose != null || habit != null) Tone.PLAIN else if (whole) Tone.GREEN else if (next != null) Tone.FORNOW else Tone.PLAIN
    AnimatedContent(key, transitionSpec = { (slideInHorizontally(spring(.8f, 380f)) { it } + fadeIn()) togetherWith (slideOutHorizontally { -it } + fadeOut()) }, label = "next") { shown -> if (shown == key) Card(tone) {
        val told = said
        when {
            told != null -> Scene(told.title, told.word, told.art) { Box(Modifier.size(56.dp), Alignment.Center) { Icon(told.icon, null, Modifier.size(30.dp), tint = colours.ink) } }
            dose != null -> {
                val (s, offer) = dose
                val name = s.medicines.joinToString(" and ")
                val art = @Composable { Tablets(s.medicines, 56.dp) }
                val took = answer(Tone.GREEN, name, "Taken", Icons.check, art) { act.tablet(s, true) }
                // Never "take it now" after the hour: a late nudge could lead to a double dose.
                if (offer == Offer.TAKE) Scene(name, clock12(s.time) + if (s.food.isNotEmpty()) ", with food" else "", art) { Round(Icons.check, "I took it", go = took) }
                else {
                    Row(Modifier.semantics(true) { liveRegion = LiveRegionMode.Polite }, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) { art(); Column(Modifier.weight(1f)) { Text(name, style = Type.title); Text("Missed at ${clock12(s.time)}", style = Type.smallStrong, color = colours.amber) } }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Big("Skipped", Modifier.weight(1f), main = false, onClick = answer(Tone.NO, name, "Skipped", Icons.cross, art) { act.tablet(s, false) }); Big("I took it", Modifier.weight(1f), Icons.check, onClick = took) }
                }
            }
            habit != null -> Scene(habit.title, "", { GoalArt(habit.id, 64.dp) }) {
                if (now.habits.size > 1) Round(Icons.right, "Later", false, 48.dp, answer(Tone.LATER, habit.title, "Later", Icons.right, { GoalArt(habit.id, 64.dp) }) { putOff(habit.id) })
                Round(Icons.check, "Done", go = answer(Tone.GREEN, habit.title, "Done", Icons.check, { GoalArt(habit.id, 64.dp, 1f) }) { act.habit(habit, true) })
            }
            else -> {
                if (next != null) Scene("All good", "${next.called} at ${clock12(next.time)}", { Tablets(next.medicines, 56.dp) })
                else Scene(if (whole) "All looked after" else "That's today", "See you tomorrow", { Box(Modifier.size(56.dp).background(colours.ink.copy(alpha = .16f), CircleShape), Alignment.Center) { Icon(Icons.check, null, Modifier.size(28.dp), tint = colours.ink) } })
                Ask(now, tone == Tone.GREEN)
            }
        }
    } }
}
/** As on the laptop: how she feels, and then one small question a day. */
@Composable private fun Ask(now: Now, green: Boolean) {
    val sh = LocalShell.current
    val feel = now.reminding.checkins && !now.resting && "feel" !in now.day.answers
    val q = if (feel) null else now.question
    if (!feel && q == null) return
    Box(Modifier.fillMaxWidth().height(1.dp).background(colours.ink.copy(alpha = .2f)))
    Text(q?.title ?: "How do you feel today?", Modifier.semantics { heading() }, style = Type.strong, color = colours.ink)
    if (q != null && q.detail.isNotEmpty()) Text(q.detail, style = Type.small, color = colours.ink2)
    if (feel) { @Composable fun Faces() = Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { for ((id, label) in listOf("good" to "Good", "okay" to "So-so", "bad" to "Not well")) Picture(label, Modifier.weight(1f), go = { sh.m.feel(id); if (id == "bad") sh.sheet("unwell") }) { Feeling(id, 44.dp) } }
        if (green) Plain { Faces() } else Faces() }
    else if (q != null) Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { for ((id, label) in q.answers) Big(label, Modifier.weight(1f).fillMaxHeight(), main = id == "yes" || id == "done") { sh.m.card(q, id); if (id == "yes") sh.go(when (q.go) { "strips" -> "meds:strips"; "family" -> "family"; "numbers" -> "health:adding"; else -> "health:${q.go}" }) } }
}
/** From the picture of the day: ticks, or takes the tick away. Never hours before its time. */
internal fun tickDose(sh: Shell, x: Dose) { val s = x.slot ?: return; val done = x.state == "taken"; if (done || mayTick(offer(s, sh.now.day, sh.now.at))) sh.m.tablet(s, if (done) null else true) else sh.say("From an hour before") }

@Composable private fun Warn(w: Warning) {
    val (ink, back) = if (w.level == Level.AMBER) colours.amber to colours.amberWash else colours.info to colours.infoWash
    Row(Modifier.fillMaxWidth().background(back, RoundedCornerShape(12.dp)).padding(14.dp).semantics(true) {}, Arrangement.spacedBy(12.dp)) {
        Icon(Icons.alert, null, Modifier.size(22.dp), tint = ink)
        Column { Text(w.title, style = Type.strong, color = colours.ink); Text(w.body, style = Type.small, color = colours.ink2) }
    }
}



@Composable private fun NoGoals(now: Now, act: Actions) = Card {
    Told(Icons.paper, if (now.noPapers) "Papers from a doctor?" else "Nothing to do yet", "")
    if (!act.busy) { Big("Add a paper", Modifier.fillMaxWidth(), Icons.paper, onClick = act.upload); if (now.noPapers) Quiet("Just try it, with Maya's sample papers", Modifier.fillMaxWidth(), act.samples) }
}
