package app.medsis.phone.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import app.medsis.rules.*

@Composable fun Meds(start: String = "meds") {
    var tab by rememberSaveable(start) { mutableStateOf(start) }
    Tabs(listOf("meds" to "My meds", "strips" to "Old strips", "reminders" to "Reminders"), tab, { tab = it }) { when (it) { "meds" -> Tablets(); "strips" -> Strips(); else -> Reminders() } }
}

@Composable private fun Tablets() {
    val sh = LocalShell.current
    val now = sh.now
    for (a in now.report.allergies) Panel(back = colours.redWash) { RowLine("Allergy: ${a.text}", icon = Icons.alert, tint = colours.red, back = colours.redWash) { sh.source(a.refs) } }
    val (takes, gone) = now.record.medicines.partition { it.status == "current" }
    if (now.slots.isNotEmpty()) Column(Modifier.fillMaxWidth().soft(RoundedCornerShape(22.dp)).clip(RoundedCornerShape(22.dp)).background(colours.raised)) { DayList(now.doses(), now.at) { tickDose(sh, it) } }
    if (takes.isEmpty()) Panel { Head("No medicines yet"); Big("Add a paper", Modifier.fillMaxWidth(), Icons.paper, onClick = sh.upload) }
    for (m in takes) Medicine(m)
    if (gone.isNotEmpty()) Fold("Not any more: ${gone.size}") { for (m in gone) Medicine(m) }
}
private fun organ(purpose: String) = when (purpose) { "for blood sugar" -> "Sugar"; "for blood pressure" -> "Blood pressure"; "for cholesterol" -> "Cholesterol"; "for the thyroid" -> "Thyroid"; else -> cap(purpose.removePrefix("for ")) }
/** The tablet, its name, when. Everything else opens with a tap. */
@Composable private fun Medicine(m: Medicine) {
    val sh = LocalShell.current
    val clash = sh.now.record.disagreements.filter { it.medicine == m.name }
    val waits = clash.any { it.id !in sh.now.closed }
    var open by rememberSaveable(m.name) { mutableStateOf(false) }
    Panel {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Box(Modifier.size(68.dp).clip(RoundedCornerShape(18.dp)).clickable(role = Role.Button) { sh.sheet("look:${m.name}") }.semantics { contentDescription = tr("Choose how ${m.name} looks") }) {
                Box(Modifier.size(64.dp).background(colours.wash, RoundedCornerShape(18.dp)), Alignment.Center) { Tablet(m.name, 50.dp, m.status != "current") }
                Box(Modifier.align(Alignment.BottomEnd)) { if (waits) Pic(Icons.alert, colours.raised, colours.amber, 24.dp) else Pic(Icons.pencil, colours.main, colours.raised, 24.dp) }
            }
          Row(Modifier.weight(1f).clip(RoundedCornerShape(16.dp)).clickable(onClickLabel = if (open) "Close" else "Its story") { open = !open }.heightIn(min = 60.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) { Text(m.name, style = Type.title, color = colours.ink, maxLines = 1); Small(listOf(m.mg?.let { "${num(it)} mg" } ?: "", if (m.status == "current") organ(m.purpose) else "${cap(m.status)} ${human(m.since, false)}").filter { it.isNotEmpty() }.joinToString(" · ")) }
            for (s in sh.now.slots.filter { x -> x.medicines.any { it.startsWith(m.name + " ") } }) Sky(s.part, s.food.any { it.startsWith(m.name + " ") }, 36.dp)
          }
        }
        Unfold(open) {
            for (d in clash) Clash(d, sh)
            Small("${cap(m.how)}. ${if (m.purpose.isEmpty()) "" else "What it is for is general knowledge, not from your papers."}", colours.ink3)
            for (e in m.events) RowLine(when (e.action) { "started" -> "Started ${dose(e.mg, e.how)}"; "changed" -> "Now ${dose(e.mg, e.how)}"; "confirmed" -> "Go on with ${e.mg?.let(::num)} mg"; "stopped" -> "Stopped"; "course" -> "Short course: ${dose(e.mg, e.how)}"; else -> "Listed as ${dose(e.mg, e.how)}, not checked" }, human(e.date), Icons.file) { sh.source(listOf(e.ref)) }
        }
    }
}
/** Two papers that say different things: which one to go by, why, and whether the doctor has been asked. */
@Composable private fun Clash(d: Disagreement, sh: Shell) {
    val q = sh.now.questions.find { it.id == d.id }
    if (q?.done == true) return RowLine("You asked your doctor about the paper that says ${d.a.text}.", q.answer, Icons.check) { sh.m.question(q.copy(done = false)) }
    Column(Modifier.fillMaxWidth().background(colours.amberWash, RoundedCornerShape(16.dp)).padding(14.dp), Arrangement.spacedBy(8.dp)) {
        Text(d.title, style = Type.strong, color = colours.amber)
        RowLine("Go by this one: ${d.b.text}", d.b.label, Icons.check, colours.cared) { sh.source(listOf(d.b.ref)) }
        RowLine("Not this one: ${d.a.text}", d.a.label, Icons.cross, colours.ink3) { sh.source(listOf(d.a.ref)) }
        Small(d.settled)
        if (q != null) Big("I have asked the doctor", Modifier.fillMaxWidth(), Icons.check, main = false) { sh.m.question(q.copy(done = true)) } else Big("Ask the doctor about this", Modifier.fillMaxWidth(), main = false) { sh.m.ask(d.ask) }
    }
}

@Composable private fun Strips() {
    val sh = LocalShell.current
    var text by rememberSaveable { mutableStateOf("") }
    Panel { Head("What is on the strip?"); Field("Printed on the strip", text, hint = "Amlodipine 5 mg") { text = it }; Big("Check", Modifier.fillMaxWidth()) { sh.m.strip(text); text = "" } }
    for ((title, icon, kinds) in listOf(Triple("Keep", Icons.check, listOf("current")), Triple("Ask the pharmacist", Icons.alert, listOf("old-dose", "unknown")), Triple("Take back", Icons.cross, listOf("stopped", "finished")))) {
        val mine = sh.now.strips.filter { it.verdict in kinds }
        if (mine.isNotEmpty()) Panel(Modifier.arrive()) { Head(title); for (s in mine) { RowLine(s.typed, s.title, icon, if (kinds[0] == "current") colours.cared else if (kinds[0] == "stopped") colours.red else colours.amber) { if (s.refs.isNotEmpty()) sh.source(s.refs) }; Small((if (s.guessed) "I read this as ${s.name}. Check the spelling. " else "") + s.body); Quiet("Remove ${s.typed}") { sh.m.removeStrip(s.typed) } } }
    }
}

@Composable private fun Reminders() {
    val sh = LocalShell.current
    val r = sh.now.reminding
    Panel {
        Switched("My tablets", r.tablets) { v -> sh.m.remind { it.copy(tablets = v) } }
        Switched("Visits and checks", r.visits) { v -> sh.m.remind { it.copy(visits = v) } }
        Switched("Ask how I am", r.checkins) { v -> sh.m.remind { it.copy(checkins = v) } }
        Switched("My daily goals", r.habits, "Morning and evening") { v -> sh.m.remind { it.copy(habits = v) } }
    }
    if (sh.now.slots.isNotEmpty()) Panel {
        Head("When do you take them?")
        for (s in sh.now.slots) RowLine(s.medicines.joinToString(", "), end = { Time(s.time) { t -> sh.m.remind { it.copy(times = it.times + (s.id to t)) } } })
        Small("Missed one? Don't take double.", colours.ink3)
    }
    if (sh.now.unclear.isNotEmpty()) Panel(back = colours.amberWash) { Small("Your papers don't say when to take: ${sh.now.unclear.joinToString("; ")}. Ask the clinic, then add it below.") }
    Panel {
        Head("Remind me to...")
        var text by rememberSaveable { mutableStateOf("") }
        var daily by rememberSaveable { mutableStateOf(false) }
        var date by rememberSaveable { mutableStateOf(sh.now.today) }
        var time by rememberSaveable { mutableStateOf("10:00") }
        Field("What", text, hint = "Call my daughter", end = { When(if (daily) "daily" else date, time, sh.now.today) { d, t -> daily = d == "daily"; if (!daily) date = d; time = t } }) { text = it }
        Big("Remind me", Modifier.fillMaxWidth(), Icons.bell) { val e = sh.m.addReminder(text, if (daily) "daily" else date, time); if (e.isEmpty()) { text = ""; sh.say("I will remind you") } else sh.say(e) }
        for (o in sh.now.own) RowLine(o.text, "${if (o.date == "daily") "Every day" else human(o.date, false)}, ${clock12(o.time)}", Icons.bell, colours.coral, end = { Press(Icons.bin, "Remove ${o.text}") { sh.m.deleteReminder(o.id) } })
    }
}
