package app.medsis.phone.ui

import kotlinx.coroutines.launch
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.medsis.rules.tr

@Composable fun Settings(allow: @Composable () -> Unit = {}) {
    val sh = LocalShell.current
    val now = sh.now
    val l = now.local
    var name by rememberSaveable { mutableStateOf(now.name) }
    var code by rememberSaveable { mutableStateOf("") }
    Quiet("‹ Back") { sh.go("today") }
    Panel {
        var naming by rememberSaveable { mutableStateOf(false) }
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(84.dp)) {
                Box(Modifier.align(Alignment.Center).size(76.dp).clip(CircleShape).clickable(role = Role.Button, onClick = sh.face).semantics { contentDescription = tr("Choose a picture of you") }) { Avatar(now.name, 72.dp); Box(Modifier.align(Alignment.BottomEnd)) { Pic(Icons.camera, colours.main, colours.raised, 28.dp) } }
                androidx.compose.animation.AnimatedVisibility(Mine.face != null, Modifier.align(Alignment.TopEnd), enter = androidx.compose.animation.scaleIn() + androidx.compose.animation.fadeIn(), exit = androidx.compose.animation.scaleOut() + androidx.compose.animation.fadeOut()) {
                    Box(Modifier.size(40.dp).clip(CircleShape).clickable(role = Role.Button) { sh.m.face(null) }.semantics { contentDescription = tr("Remove the picture") }, Alignment.Center) { Pic(Icons.minus, colours.raised, colours.red, 26.dp) }
                }
            }
            Box(Modifier.weight(1f)) { Swap(naming, gap = 0.dp) { n -> Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
                if (n) { Inline(name, "Your name", Modifier.weight(1f), Type.title) { name = it }; Round(Icons.check, "Keep the name", size = 44.dp) { if (name.isNotBlank()) sh.m.rename(name) else name = now.name; naming = false } }
                else { Head(now.name, Modifier.weight(1f)); Press(Icons.pencil, "Change your name") { name = now.name; naming = true } }
            } } }
        }
    }
    Panel {
        val o = sh.online
        Head(if (o == null) "Nothing goes over the internet" else "Online, if you want it")
        if (o == null) Small("Everything stays on this phone. Family you added get their part over your home Wi-Fi.")
        else {
            val state by o.state.collectAsState()
            if (now.linked) RowLine(when (state) { "synced" -> "Everything is saved online too"; "offline" -> "No internet now. I will catch up later."; "full" -> "The online copy is full. Everything is still safe here."; else -> "Saving online…" }, now.email, Icons.cloud)
            else { Small("For your laptop and your family. Locked: only you hold the key."); Big(if (now.email.isEmpty()) "Link my Google account" else "Link Google again", Modifier.fillMaxWidth(), Icons.cloud) { sh.run { val r = o.link(); if (r == "restore") sh.sheet("restore") else if (r.isNotEmpty()) code = r else sh.say("Linked again") } } }
            if (code.isNotEmpty()) { Head("Write this down"); Small("On a new phone or laptop you need this recovery code together with Google. Without it nobody can open your copy, not even us."); SelectionContainer { Text(code, style = Type.big, color = colours.main) }; Big("I have written it down", Modifier.fillMaxWidth()) { code = "" } }
            if (now.linked) {
                Quiet("Save online now") { sh.run { o.sync() } }
                Sure("Stop saving online", "This phone keeps everything. The online copy stays as it is now.", "Stop") { sh.run { o.unlink() } }
                Sure("I lost a phone or laptop", "This signs out all your other devices from the online copy. Link the ones you still have again.", "Sign out the others") { sh.run { o.others(); sh.say("Your other devices are signed out") } }
                Sure("Delete my online copy", "This phone keeps everything. The online copy can't be brought back.", "Delete it") { sh.run { o.deleteOnline(); sh.say("The online copy is gone") } }
            }
        }
    }
    Panel {
        Head("Looking after you")
        val r = now.reminding
        Switched("Remind me of my tablets", r.tablets) { v -> sh.m.remind { it.copy(tablets = v) } }; Switched("Visits and checks", r.visits) { v -> sh.m.remind { it.copy(visits = v) } }
        Switched("Ask how I am", r.checkins) { v -> sh.m.remind { it.copy(checkins = v) } }; Switched("My daily goals", r.habits) { v -> sh.m.remind { it.copy(habits = v) } }
        Switched("Sounds", l.sounds) { v -> sh.m.look { it.copy(sounds = v) } }
        if (now.linked) Small("If your laptop is linked too, both will remind you of tablets. Tick it on one, and look before you take a second one.", colours.amber)
        var number by rememberSaveable { mutableStateOf(l.ambulance) }
        Row(Modifier.fillMaxWidth().heightIn(min = 52.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) { Text("Ambulance number", Modifier.weight(1f), style = Type.strong, color = colours.ink); Inline(number, "Ambulance number", Modifier.width(120.dp), phone = true) { n -> number = n; n.filter { it.isDigit() || it in "+ " }.trim().let { x -> if (x.isNotEmpty()) sh.m.look { it.copy(ambulance = x) } } } }
    }
    allow()
    Panel {
        Head("How it looks")
        Small("Language"); Choice(listOf("en" to "English", "ne" to "नेपाली"), l.lang) { v -> sh.m.look { it.copy(lang = v) } }
        Small("Letters"); Choice(listOf(.9f to "Small", 1f to "Medium", 1.2f to "Large", 1.4f to "Very large"), l.size) { v -> sh.m.look { it.copy(size = v) } }
        Small("Colours"); Choice(listOf("light" to "Light", "dark" to "Dark", "system" to "Auto"), l.theme) { v -> sh.m.look { it.copy(theme = v) } }
        Small("Lock Medsis with the phone's own lock"); Choice(listOf(0 to "Never", 5 to "After 5 min", 30 to "After 30 min"), l.lock) { v -> sh.m.look { it.copy(lock = v) } }
    }
    val here = androidx.compose.ui.platform.LocalContext.current
    if (app.medsis.phone.Chatting.fits(here) || app.medsis.phone.Chatting.here) Panel {
        val chat = app.medsis.phone.Chatting; val scope = androidx.compose.runtime.rememberCoroutineScope()
        Head("Free talk")
        if (chat.here) { Small("Medsis can chat with you about anything. It runs on this phone, and nothing you say leaves it. Your medicines and results still come only from your papers."); Sure("Remove it", "This frees 0.8 GB. Medsis still answers, in fixed sentences.", "Remove") { chat.remove(here) } }
        else { Small("A small AI lets Medsis chat with you about anything. It is fetched once from huggingface.co, 0.8 GB, and then works without the internet.")
            if (chat.coming >= 0) { Bar(chat.coming / 100f); Quiet("Stop, ${chat.coming} percent is here") { chat.stop() } }
            else Big("Get it, 0.8 GB", Modifier.fillMaxWidth(), Icons.download) { scope.launch { val wrong = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { chat.fetch(here) }; if (wrong.isNotEmpty()) sh.say(wrong) } } }
    }
    Panel { RowLine("Show me what you can do", icon = Icons.leaf) { sh.m.look { it.copy(tour = true) } } }
    Panel { Head("Everything of mine"); Sure("Delete everything", "This removes your papers and notes from this phone. It can't be undone.${if (now.email.isNotEmpty()) " Your online copy stays, unless you delete that first." else ""}", "Delete everything") { sh.m.wipe() } }
    Small("Medsis is not medical advice. In an emergency, call ${l.ambulance}. The reading voice is for non-commercial use only.", colours.ink3)
}
