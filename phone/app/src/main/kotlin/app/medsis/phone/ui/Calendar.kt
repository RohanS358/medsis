package app.medsis.phone.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.medsis.rules.*
import java.time.LocalDate
import java.time.format.TextStyle
import java.util.Locale

@Composable private fun tint(kind: String) = when (kind) { "visit" -> colours.teal; "urgent" -> colours.red; "own", "felt" -> colours.coral; "number" -> colours.info; else -> colours.ink3 }
private fun icon(kind: String) = when (kind) { "visit" -> Icons.doctor; "urgent" -> Icons.alert; "own" -> Icons.bell; "felt" -> Icons.unwell; "number" -> Icons.chart; else -> Icons.file }
internal val End.words get() = when (this) { End.KEPT -> "Goals done"; End.REST -> "Rest day"; End.FORGIVEN -> "Missed, forgiven"; End.MISSED -> "Missed" }

@Composable fun Calendar() {
    val sh = LocalShell.current
    val now = sh.now
    var month by rememberSaveable { mutableStateOf(now.today.take(7)) }
    val visit = now.record.upcoming.find { it.id == "visit" }
    val away = visit?.let { daysBetween(now.today, it.date) } ?: -1
    Panel {
        Row(verticalAlignment = Alignment.CenterVertically) { Head(human(month), Modifier.weight(1f)); fun move(n: Int) { month = addMonths("$month-01", n).take(7); }; Press(Icons.left, "Month before") { move(-1) }; Press(Icons.right, "Month after") { move(1) } }
        if (visit != null && away >= 0) Row(Modifier.clip(CircleShape).background(colours.teal.copy(alpha = .2f)).clickable(role = androidx.compose.ui.semantics.Role.Button, onClickLabel = "Get ready for it") { month = visit.date.take(7); sh.sheet("day:${visit.date}") }.heightIn(min = 46.dp).padding(start = 6.dp, end = 16.dp, top = 6.dp, bottom = 6.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Pic(Icons.doctor, colours.onMain, colours.main, 34.dp); Text(if (away > 1) "$away days" else if (away == 1) "Tomorrow" else "Today", style = Type.smallStrong, color = colours.ink); Text(visit.title.removePrefix("Visit to "), Modifier.weight(1f, false), style = Type.small, color = colours.ink2, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis); Text(human(visit.date, false).let { "${it.substringBefore(' ')} ${it.substringAfter(' ').take(3)}" }, style = Type.small, color = colours.ink2, maxLines = 1)
        }
        Months(month, 10.dp) { month ->
        val first = LocalDate.parse("$month-01")
        val lead = first.dayOfWeek.value - 1
        Row { for (d in 0..6) Text(weekday(d), Modifier.weight(1f).clearAndSetSemantics {}, style = Type.small, color = colours.ink3, textAlign = TextAlign.Center) }
        for (week in (0 until (lead + first.lengthOfMonth() + 6) / 7)) Row { for (i in 0..6) {
            val n = week * 7 + i - lead + 1
            if (n !in 1..first.lengthOfMonth()) Spacer(Modifier.weight(1f)) else {
                val d = "$month-${n.toString().padStart(2, '0')}"
                val items = now.days[d] ?: emptyList()
                val end = now.ends[d]
                Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(if (d == now.today) colours.teal.copy(alpha = .3f) else Color.Transparent).clickable { sh.sheet("day:$d") }
                    .clearAndSetSemantics { contentDescription = tr(listOfNotNull(human(d), end?.words, *items.map { it.title }.toTypedArray()).joinToString()); onClick { sh.sheet("day:$d"); true } }.heightIn(min = 48.dp).padding(vertical = 5.dp), Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally) {
                    Text("$n", Modifier.background(if (end == End.KEPT) colours.cared else Color.Transparent, CircleShape).padding(horizontal = 6.dp), style = if (end == End.KEPT) Type.smallStrong else Type.small, color = if (end == End.KEPT) colours.raised else colours.ink)
                    Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) { for (k in items.map { it.kind }.distinct().take(3)) Box(Modifier.size(6.dp).background(tint(k), CircleShape)) }
                }
            }
        } }
        }
    }
    val later = now.record.upcoming.filter { it !== visit }
    if (later.isNotEmpty()) Panel { Head("Coming up"); for (u in later) RowLine(u.title, "${u.`when`}. ${u.note}", if (u.title.contains("vaccin", true)) Icons.needle else if (u.id == "eyes") Icons.eye else Icons.calendar) { sh.source(listOf(u.ref)) } }
}
/** One day, over whatever is open. For today it also comes up by itself once, when the day is nearly over. */
@Composable fun DaySheet(day: String, close: () -> Unit) {
    val sh = LocalShell.current
    val now = sh.now
    val today = day == now.today
    val past = day < now.today
    val evening = today && now.at.drop(11) >= app.medsis.phone.CLOSING
    val items = now.days[day] ?: emptyList()
    val mood = now.answers["feel:$day"]?.answer
    val ticked = now.taken[day] ?: 0
    Sheet(if (evening) "How was today?" else if (today) "Today" else LocalDate.parse(day).dayOfWeek.getDisplayName(TextStyle.FULL, Locale.ENGLISH)) {
        Small(human(day) + if (today) "" else ", ${ago(day, now.today)}")
        if (today) { Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) { for ((id, label) in listOf("good" to "Good", "okay" to "So-so", "bad" to "Not well")) Picture(label, Modifier.weight(1f), mood == id, go = { sh.m.feel(id); if (id == "bad") sh.sheet("unwell") }) { Feeling(id, 56.dp) } } }
        else if (mood != null) RowLine(when (mood) { "good" -> "You felt good"; "okay" -> "You felt so-so"; else -> "You did not feel well" }, icon = when (mood) { "good" -> Icons.good; "okay" -> Icons.okay; else -> Icons.bad })
        if (evening && now.goals.isNotEmpty()) Panel { Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) { Ring(now.done.toFloat() / now.goals.size, 56.dp) { Text("${now.done}/${now.goals.size}", style = Type.smallStrong, color = colours.ink) }; Column { Text(if (now.done == now.goals.size) "All looked after" else "${now.done} of ${now.goals.size} done today", style = Type.strong, color = colours.ink); Small(if (now.streak == 0) "Tomorrow is a new day" else "${now.streak} ${if (now.streak == 1) "day" else "days"} in a row") } } }
        else now.ends[day]?.let { RowLine(it.words, if (ticked > 0) "$ticked tablet ${if (ticked == 1) "time" else "times"} ticked" else "", if (it == End.KEPT) Icons.check else Icons.home, if (it == End.KEPT) colours.cared else colours.ink3) }
        for (x in items) RowLine(x.title, x.more, icon(x.kind), tint(x.kind), onClick = if (x.refs.isEmpty()) null else ({ sh.source(x.refs) }))
        val visit = now.record.upcoming.find { it.id == "visit" && it.date == day }
        if (visit != null && !past) { Small("Get ready"); for (t in visit.note.split(Regex("""(?<=\.)\s+""")).filter { it.isNotEmpty() } + "Bring all your medicines.") RowLine(t, icon = Icons.check) }
        if (past && items.isEmpty() && mood == null && now.ends[day] == null) Small("Nothing written down for this day.")
        if (today || past) {
            var kind by rememberSaveable { mutableStateOf("Blood pressure") }
            var value by rememberSaveable(day) { mutableStateOf("") }
            Small("Did you measure something?"); Choice(listOf("Blood pressure" to "Pressure", "Blood sugar" to "Sugar", "Weight" to "Weight"), kind) { kind = it }
            Field(kind, value, hint = when (kind) { "Blood pressure" -> "126/78"; "Weight" -> "67"; else -> "110" }) { value = it }
            if (value.isNotBlank()) Big("Save", Modifier.fillMaxWidth()) { val e = sh.m.entry(null, "reading", mapOf("kind" to kind, "value" to value, "when" to day)); if (e.isEmpty()) { value = ""; sh.say("Written down") } else sh.say(e) }
        } else {
            var text by rememberSaveable(day) { mutableStateOf("") }
            var time by rememberSaveable { mutableStateOf("10:00") }
            var on by rememberSaveable(day) { mutableStateOf(day) }
            Field("Remind me on this day", text, hint = "Call the clinic", end = { When(on, time, now.today) { d, t -> on = d; time = t } }) { text = it }
            if (text.isNotBlank()) Big("Remind me", Modifier.fillMaxWidth(), Icons.bell) { val e = sh.m.addReminder(text, on, time); if (e.isEmpty()) { text = ""; sh.say("I will remind you") } else sh.say(e) }
        }
        if (today) Big("Done", Modifier.fillMaxWidth(), Icons.check, onClick = close)
    }
}
