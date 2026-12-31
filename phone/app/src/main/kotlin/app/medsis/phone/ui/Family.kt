package app.medsis.phone.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.medsis.phone.Seal
import app.medsis.phone.Wifi
import app.medsis.phone.plainCode
import app.medsis.rules.*

private val SHARES = listOf<Triple<String, String, Pair<(Shares) -> Boolean, (Shares, Boolean) -> Shares>>>(
    Triple("Warnings", "Danger signs, and things to check", Pair({ it.warnings }, { s, v -> s.copy(warnings = v) })), Triple("Meds", "What you take now, and your allergies", Pair({ it.medicines }, { s, v -> s.copy(medicines = v) })),
    Triple("Reminders", "Meds ticked or missed, and your own reminders", Pair({ it.reminders }, { s, v -> s.copy(reminders = v) })), Triple("Numbers", "Blood tests, blood pressure, weight", Pair({ it.results }, { s, v -> s.copy(results = v) })),
    Triple("Doctor visits", "Dates and what to do before", Pair({ it.visits }, { s, v -> s.copy(visits = v) })), Triple("About me", "How you feel, habits, family", Pair({ it.history }, { s, v -> s.copy(history = v) })),
)
/** Who shares with whom. `open`: "sees:5" for what a contact sees, Seal.addressee of a code for how that person is, or nothing for the list. */
@Composable fun Family(open: String = "") {
    val sh = LocalShell.current
    val context = LocalContext.current
    var busy by remember { mutableStateOf(false) }
    fun look() { if (!busy) { busy = true; sh.run { try { Wifi.collect(context, sh.m, true); sh.online?.sync() } finally { busy = false } } } }
    val contact = sh.now.contacts.find { "sees:${it.id}" == open }
    val person = sh.now.update(open)
    if (contact != null || person != null) androidx.activity.compose.BackHandler { sh.go("family") }
    if (contact != null) { Quiet("‹ Back") { sh.go("family") }; Head("What ${contact.name} sees"); Small("This and nothing else."); UpdateView(sh.m.updateFor(contact), null) { sh.sheet("organ:${it.name}") } }
    else if (person != null) Person(person.first, person.second, open, busy, ::look)
    else Everyone(busy, ::look)
}
/** Everyone in one list. Each direction is the choice of the one who shares, so two entries are never taken for the same person. */
@Composable private fun Everyone(busy: Boolean, look: () -> Unit) {
    val sh = LocalShell.current
    var add by rememberSaveable { mutableStateOf("") } // "pick", "mine", "theirs"
    var edit by rememberSaveable { mutableStateOf(-1L) }
    Swap(add) { now -> when (now) {
        "" -> Big("Add someone", Modifier.fillMaxWidth(), Icons.plus) { add = "pick" }
        "mine" -> ContactForm(null) { add = "" }
        "theirs" -> CodeForm(look) { add = "" }
        else -> {
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(10.dp)) { Picture("They see how I am", Modifier.weight(1f), go = { add = "mine" }) { Pic(Icons.people, size = 52.dp) }; Picture("I see how they are", Modifier.weight(1f), go = { add = "theirs" }) { Pic(Icons.eye, size = 52.dp) } }
            Quiet("Cancel", Modifier.fillMaxWidth()) { add = "" }
        }
    } }
    Swap(sh.now.people to sh.now.contacts, { (people, contacts) -> people to contacts.map { it.id } }) { (people, contacts) ->
        Unfold(add.isEmpty() && people.isEmpty() && contacts.isEmpty(), false) { Panel { Head("Nobody is here yet"); Small("You choose what they see. They choose what you see.") } }
        for (p in people) key(p) { Entry(p, busy, look) }
        for (c in contacts) key(c.id) { Swap(edit == c.id, gap = 0.dp) { now -> if (now) ContactForm(c) { edit = -1 } else ContactEntry(c) { edit = c.id } } }
        if (contacts.isNotEmpty() && sh.online == null) Small("They get this over your home Wi-Fi, locked with their code. Nothing goes over the internet. Away from home, please call.", colours.ink3)
        else if (contacts.isNotEmpty() && !sh.now.linked) Panel(back = colours.infoWash) { Small("Nothing is sent yet. To reach your family's phone or laptop, link Google in Settings. They link theirs too."); Quiet("Open Settings") { sh.go("settings") } }
    }
}
/** Someone who shares with her. A danger sign turns it red until it is answered or over. */
@Composable private fun Entry(code: String, busy: Boolean, look: () -> Unit) {
    val sh = LocalShell.current
    val who = Seal.addressee(code)
    val u = sh.now.update(who)?.second
    val state = u?.let { stateOf(it) }
    val answer = u?.takeIf { it.urgent().isEmpty() }?.dangers()?.takeIf { l -> l.isNotEmpty() && l.all { it.reply.isNotEmpty() } }?.first()?.reply
    val back by animateColorAsState(if (answer != null) colours.amberWash else state?.back ?: colours.raised, label = "back")
    Panel(back = back) { Swap<Any>(u ?: code, { it is Update }, 10.dp) { x ->
        if (x is Update) {
            Row(Modifier.semantics(true) {}, Arrangement.spacedBy(14.dp), Alignment.CenterVertically) { Avatar(x.from, 48.dp, null); Column(Modifier.weight(1f)) { Head(x.from); if (answer != null) Text("You answered: $answer", style = Type.strong, color = colours.amber) else if (state != null) Text(state.word, style = Type.strong, color = state.ink); Small(updated(x)) } }
            Big("See how they are", Modifier.fillMaxWidth(), Icons.eye) { sh.go("family:$who") }
        } else {
            RowLine("Waiting for the first update", sh.now.local.problems[code]?.ifEmpty { null } ?: "It comes by itself.", Icons.person, colours.coral)
            Big(if (busy) "Looking…" else "Look again", Modifier.fillMaxWidth(), Icons.wifi, main = false, onClick = look)
            Sure("Remove this person", "Remove them and their update from this phone?", "Remove") { sh.m.store.removePerson(code); sh.m.refresh() }
        }
    } }
}
/** Someone who may see hers, and exactly what. */
@Composable private fun ContactEntry(c: Contact, edit: () -> Unit) {
    val sh = LocalShell.current
    Panel {
        RowLine(c.name, listOf(c.relation, c.phone).filter { it.isNotEmpty() }.joinToString(", "), Icons.person, colours.coral, end = { Press(Icons.pencil, "Change ${c.name}", onClick = edit) })
        val on = SHARES.filter { it.third.first(c.shares) }.map { it.first.lowercase() }
        Small((if (on.size == SHARES.size) "Sees everything" else if (on.isEmpty()) "Sees nothing yet" else "Sees ${on.joinToString()}") + (c.seenAt?.let { ". Last update ${human(it.take(10), false)}" } ?: ""))
        if (c.phone.isNotEmpty()) Big("Call ${c.name}", Modifier.fillMaxWidth(), Icons.phone) { sh.call(c.phone) }
        var note by rememberSaveable(c.id) { mutableStateOf("") }
        Field("Write to ${c.name}", note) { note = it }
        Unfold(note.isNotBlank()) { Big("Send", Modifier.fillMaxWidth()) { sh.m.note(c.id, note); note = ""; sh.say(if (sh.now.linked) "On its way" else "Saved. They get it on your Wi-Fi.") } }
        for (n in sh.now.notes.filter { it.contactId == c.id }.takeLast(3)) { val t = sh.now.told[c.id]?.get("n${n.id}"); RowLine("“${n.text}”", if (t == null) "Has not arrived yet" else if (t.isEmpty()) "It has reached ${c.name}" else "${c.name} answered: $t") }
        Big("See what they see", Modifier.fillMaxWidth(), main = false) { sh.go("family:sees:${c.id}") }
        Fold("Invitation code") { Small("${c.name} types this in their Medsis. Tell them in person or on a call."); SelectionContainer { Text(c.code, style = Type.title, color = colours.main) } }
        Sure("Stop sharing with ${c.name}", "Stop sharing? What they already have can't be taken back.", "Stop") { sh.m.deleteContact(c.id) }
    }
}
/** To see someone else's: only with the code they gave. */
@Composable private fun CodeForm(look: () -> Unit, close: () -> Unit) {
    val sh = LocalShell.current
    var code by rememberSaveable { mutableStateOf("") }
    Panel {
        Head("I see how they are"); Small("Ask them for the invitation code. It is in their Medsis, under Family.")
        Field("Invitation code", code, hint = "ABCD-EFGH-…") { code = it }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Big("Connect", Modifier.weight(1f)) {
                val x = plainCode(code)
                if (x.length != 32) sh.say("The code has 32 letters and numbers. This one has ${x.length}.")
                else if (sh.now.contacts.any { plainCode(it.code) == x }) sh.say("This code is from your own Medsis. Ask them for theirs.")
                else { sh.m.store.addPerson(x); sh.m.refresh(); close(); look() }
            }
            Big("Cancel", Modifier.weight(1f), main = false, onClick = close)
        }
        Small("Both of you on the same Wi-Fi, with Medsis open. I find their phone or laptop by myself.", colours.ink3)
    }
}
/** How one of them is: only to look at, and to answer a warning. */
@Composable private fun Person(code: String, u: Update, who: String, busy: Boolean, look: () -> Unit) {
    val sh = LocalShell.current
    val context = LocalContext.current
    val problem = sh.now.local.problems[code]?.ifEmpty { null }
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        Quiet("‹ Back") { sh.go("family") }
        Row(Modifier.clip(CircleShape).clickable(role = Role.Button, onClick = look).heightIn(min = 48.dp).padding(horizontal = 10.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) { androidx.compose.material3.Icon(Icons.wifi, null, Modifier.size(18.dp), tint = if (problem == null) colours.cared else colours.ink3); Small(if (busy) "Looking…" else "Check now") }
    }
    LaunchedEffect(u.alerts, sh.now.today) { sh.m.saw(who, u) }
    // An old update must not look like today's.
    Shown(problem) { Panel(back = colours.infoWash) { Small("$it. This is from ${at(u.at)}.") } }
    UpdateView(u, { item, words -> sh.run { if (sh.now.linked) sh.online!!.reply(code, item, words) else Wifi.reply(sh.m, code, item, words); sh.m.answered(code, item, words); sh.say("Sent to ${u.from}"); Wifi.collect(context, sh.m) } }) { sh.sheet("theirs:$who:${it.name}") }
    Sure("Remove ${u.from}", "Remove them and their update from this phone?", "Remove") { sh.go("family"); sh.m.store.removePerson(code); sh.m.refresh() }
}
@Composable private fun ContactForm(c: Contact?, close: () -> Unit) {
    val sh = LocalShell.current
    var name by rememberSaveable { mutableStateOf(c?.name ?: "") }
    var relation by rememberSaveable { mutableStateOf(c?.relation ?: "") }
    var phone by rememberSaveable { mutableStateOf(c?.phone ?: "") }
    var shares by remember { mutableStateOf(c?.shares ?: Shares()) }
    Panel {
        Field("Name", name) { name = it }; Field("Who they are to you", relation, hint = "Daughter") { relation = it }; Field("Phone", phone, phone = true) { phone = it }
        Head("What they may see"); for ((label, more, f) in SHARES) Switched(label, f.first(shares), more) { shares = f.second(shares, it) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Big("Save", Modifier.weight(1f)) { if (name.isBlank()) sh.say("Please write their name") else { sh.m.contact(Contact(c?.id ?: 0, name, relation, phone, shares, c?.code ?: "", null)); close() } }; Big("Cancel", Modifier.weight(1f), main = false, onClick = close) }
    }
}

private fun at(t: String) = "${human(t.take(10))} at ${clock12(t.drop(11))}"
@Composable private fun updated(u: Update) = "Updated ${if (u.at.take(10) == LocalShell.current.now.today) "" else human(u.at.take(10), false) + ", "}${clock12(u.at.drop(11))}"
private fun said(p: UPoint) = num(p.value) + (p.value2?.let { "/${num(it)}" } ?: "")
private fun up(r: UResult): String {
    val a = r.points.first()
    val b = r.points.last()
    return if (a === b) human(b.date) else "${if (b.value < a.value) "Down" else if (b.value > a.value) "Up" else "The same"} from ${said(a)}, ${human(b.date)}"
}
private fun series(r: UResult) = Series("", r.label, r.unit, r.range, r.points.map { Point(it.date, it.value, it.value2, "", Ref("paper", "")) })
private class State(val word: String, val ink: Color, val back: Color)
/** How someone is, in a few words. */
@Composable private fun stateOf(u: Update): State {
    val me = u.about
    val late = u.doses.orEmpty().count { it.state == "missed" }
    return when {
        u.dangers().isNotEmpty() || u.urgent().isNotEmpty() -> State("Has a warning sign", colours.red, colours.redWash)
        me?.resting == true || me?.mood == "bad" -> State("Not well today", colours.amber, colours.amberWash)
        u.alerts.isNotEmpty() -> State("Something to check", colours.amber, colours.amberWash)
        late > 0 -> State("$late not ticked today", colours.amber, colours.amberWash)
        me?.mood == "good" -> State("Feels good today", colours.cared, colours.raised)
        me?.mood == "okay" -> State("Feels so-so today", colours.ink, colours.raised)
        u.at.take(10) != LocalShell.current.now.today -> State("Nothing new today", colours.ink, colours.raised)
        else -> State("No trouble told today", colours.ink, colours.raised)
    }
}
/** One update as a summary, in the look of Health: what needs attention, the body, and a picture for each part. The same for "See what they see". `organ`: where a tap on an organ leads. */
@Composable private fun UpdateView(u: Update, reply: ((String, String) -> Unit)?, organ: (Organ) -> Unit = {}) {
    @Composable fun Answers(item: String, said: String) { if (said.isNotEmpty() || reply != null) Swap(said, gap = 10.dp) { if (it.isNotEmpty()) RowLine("You answered: $it", icon = Icons.check) else for (w in REPLIES) Big(w, Modifier.fillMaxWidth(), main = w == REPLIES[0]) { reply?.invoke(item, w) } } }
    val me = u.about
    val danger = u.dangers()
    val before = u.episodes - danger.toSet()
    val state = stateOf(u)
    val back by animateColorAsState(state.back, label = "back")
    @Composable fun Chip(icon: androidx.compose.ui.graphics.vector.ImageVector, t: String, c: Color) = Row(Modifier.background(colours.wash, CircleShape).padding(horizontal = 12.dp, vertical = 6.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) { androidx.compose.material3.Icon(icon, null, Modifier.size(16.dp), tint = c); Text(t, style = Type.smallStrong, color = c) }
    Panel(back = back) {
        Row(Modifier.semantics(true) {}, Arrangement.spacedBy(14.dp), Alignment.CenterVertically) { Avatar(u.from, 56.dp, null); Column(Modifier.weight(1f)) { Head(u.from); Text(state.word, style = Type.strong, color = state.ink); Small(updated(u)) }; if (me != null && me.mood in listOf("good", "okay", "bad")) Feeling(me.mood, 44.dp) }
        if (me != null && (me.of > 0 || me.steps != null)) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { if (me.of > 0) { Chip(Icons.check, "${me.done} of ${me.of} today", colours.cared); Chip(Icons.flame, "${me.streak} ${if (me.streak == 1) "day" else "days"}", colours.amber) }; me.steps?.let { Chip(Icons.walk, "%,d steps".format(java.util.Locale.ROOT, it), colours.main) } }
    }
    Shown(danger.takeIf { it.isNotEmpty() }, { l -> l.map { it.id } }) { for (e in it) Panel(back = colours.redWash) { Head(e.what); Small("“${e.said}”, ${at(e.at)}"); if (e.story.isNotEmpty()) Small(e.story); if (e.quiet) Text("Medsis asked how they are and got no answer.", style = Type.strong, color = colours.ink); Small("Call now. If you can't reach them, get local medical help."); Answers("e${e.id}", e.reply) } }
    Shown(u.alerts.sortedBy { it.level != "urgent" }.takeIf { it.isNotEmpty() }) { for (a in it) Panel(back = if (a.level == "urgent") colours.redWash else colours.amberWash) { Head(a.title); Small(a.body) } }
    Shown(u.notes.take(3).takeIf { it.isNotEmpty() }, { l -> l.map { it.id } }) { for (n in it) Panel { Head("${u.from} says"); Text("“${n.text}”", style = Type.text, color = colours.ink); Small(at(n.at)); Answers("n${n.id}", n.reply) } }
    if (u.shares.medicines) Panel(back = if (u.allergies.isEmpty()) colours.raised else colours.redWash) { if (u.allergies.isEmpty()) RowLine("No allergy recorded", icon = Icons.alert); for (a in u.allergies) RowLine("Allergy: $a", icon = Icons.alert, tint = colours.red, back = colours.redWash) }
    val organs = u.organs()
    if (organs.isNotEmpty()) Body(buildOf(me?.sex ?: ""), organs, open = organ)
    DayCard(u.dayDoses(), u.at, me?.looks ?: emptyMap())
    val takes = u.medicines.filter { it.status == "current" }
    val gone = u.medicines.filter { it.status != "current" }
    class Part(val id: String, val title: String, val icon: androidx.compose.ui.graphics.vector.ImageVector, val count: Int, val inside: @Composable () -> Unit)
    val parts = listOf(
        Part("ill", "Illnesses", Icons.unwell, me?.conditions?.size ?: 0) { for (f in me!!.conditions) RowLine(f.text, f.more) },
        Part("meds", "Medicines", Icons.pill, takes.size) {
            for (m in takes) Row(Modifier.fillMaxWidth().heightIn(min = 52.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) { Tablet(m.name, 40.dp, look = me?.looks?.get(m.name)); Column(Modifier.weight(1f)) { Text(m.name, style = Type.strong, color = colours.ink); Small("${dose(m.mg, m.how)}. ${cap(m.purpose)}") } }
            for (d in u.disagreements) RowLine(d.title, d.settled, Icons.alert, colours.amber, colours.amberWash)
            if (gone.isNotEmpty()) Fold("Not any more: ${gone.size}") { for (m in gone) RowLine(m.name, "${cap(m.status)} ${human(m.since)}") }
        },
        Part("numbers", "Numbers", Icons.chart, u.results.size) { for (r in u.results) { val p = r.points.last(); RowLine("${r.label}: ${said(p)} ${r.unit}", up(r) + (r.doctorSays?.let { ". “${it.text}”" } ?: ""), end = { Flag(against(series(r))?.let { Mark(it, false) }) }) } },
        Part("next", "Coming up", Icons.calendar, u.upcoming.size) { for (x in u.upcoming) RowLine(x.title, "${x.`when`}. ${x.note}", Icons.calendar) },
        Part("papers", "Reports", Icons.file, me?.papers?.size ?: 0) { for (f in me!!.papers) RowLine(f.text, f.more, Icons.file); Small("Only the list. The papers themselves stay with them.", colours.ink3) },
        Part("said", "Doctor said", Icons.doctor, me?.said?.size ?: 0) { for (t in me!!.said) RowLine("“$t”"); Small(me.saidBy) },
        Part("felt", "Troubles", Icons.bad, before.size) { for (e in before) RowLine(e.what, "${at(e.at)}. ${if (e.mistake) "Pressed by mistake." else e.story}", Icons.unwell, colours.coral) },
        Part("ask", "To ask", Icons.person, u.questions.size) { for (q in u.questions) RowLine(q) },
        Part("wrote", "Their notes", Icons.pencil, u.history.size) { for (h in u.history) RowLine(line(h.category, h.data)) },
        Part("bell", "Reminders", Icons.bell, u.reminders.size) { for (r in u.reminders) RowLine(r.text, "${if (r.date == "daily") "Every day" else human(r.date)} at ${clock12(r.time)}", Icons.bell) },
    ).filter { it.count > 0 || (it.id == "meds" && gone.size + u.disagreements.size > 0) }
    var open by rememberSaveable { mutableStateOf("") }
    for (row in parts.chunked(3)) {
        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { for (p in row) Picture(p.title, Modifier.weight(1f), open == p.id, count = p.count, go = { open = if (open == p.id) "" else p.id }) { Pic(p.icon, size = 44.dp) }; repeat(3 - row.size) { Spacer(Modifier.weight(1f)) } }
        Shown(row.find { it.id == open }, { it.id }) { Panel { it.inside() } }
    }
    if (u.shares == Shares(false, false, false, false, false, false)) Small("Nothing is shared.")
    Small("Copied by rules from ${u.from}'s papers and notes. It is not medical advice.", colours.ink3)
}
/** One organ of someone else: only to look at. */
@Composable fun TheirSheet(u: Update, o: Organ) {
    val x = u.organs().find { it.id == o.id } ?: return
    val r = u.results.find { r -> x.number.isNotEmpty() && r.unit == x.unit && said(r.points.last()) == x.number }
    Sheet(o.label) {
        Panel {
            if (x.value.isEmpty()) Small("No result shared.") else {
                Small("The last result", colours.ink3); Text(x.value, style = Type.title, color = colours.ink)
                if (x.mark != null) Text(if (!x.odd) "✓ In the range on the paper" else "${if (x.mark == "Higher") "↑ Above" else "↓ Below"} the range on the paper", style = Type.smallStrong, color = if (x.odd) colours.red else colours.cared)
                Small("${x.label}, ${x.more}")
            }
            if (r != null && r.points.size > 1) Plot(series(r), emptyList(), u.at.take(10))
        }
        r?.doctorSays?.let { Panel { RowLine("“${it.text}”", "The doctor, ${human(it.date)}", Icons.doctor) } }
        if (x.of > 0) Panel { Text("${x.done} of ${x.of} done today", style = Type.strong, color = colours.ink); Bar(x.care) }
    }
}

