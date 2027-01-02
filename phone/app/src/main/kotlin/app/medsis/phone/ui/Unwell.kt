package app.medsis.phone.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.medsis.rules.*

/** The same feelings as on the laptop. The two that can't wait stay on top, in red. */
private val FEELINGS = listOf(Triple("chest", "Chest pain", "I have chest pain"), Triple("breath", "Hard to breathe", "I have trouble breathing"), Triple("dizzy", "Dizzy", "I feel dizzy"), Triple("tired", "Very tired", "I feel very tired"), Triple("fever", "Fever", "I have a fever"), Triple("stomach", "Upset stomach", "I have an upset stomach"), Triple("feet", "Swollen feet", "My feet are swollen"))
@Composable fun UnwellSheet(tell: (String) -> Unit, /** She said already that something hurts. */ where: Boolean = false) {
    var pain by rememberSaveable { mutableStateOf(where) }
    Pages(pain, { it }) { p -> if (p) Sheet("Where does it hurt?") { PainMap(tell); Quiet("‹ Back") { pain = false } }
    else Sheet("What is wrong?") {
        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { for ((id, label, say) in FEELINGS.take(2)) Picture(label, Modifier.weight(1f), ink = colours.red, go = { tell(say) }) { Feeling(id, 84.dp) } }
        Big("Pain somewhere", Modifier.fillMaxWidth(), Icons.person) { pain = true }
        for (row in (FEELINGS.drop(2) + Triple("okay", "Just not myself", "")).chunked(3)) Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { for ((id, label, say) in row) Picture(label, Modifier.weight(1f), go = { tell(say) }) { Box(Modifier.height(72.dp), Alignment.Center) { Feeling(id, if (id == "okay") 58.dp else 72.dp) } } }
    } }
}

/** Areas on the right half of the 200 by 400 picture; the left half mirrors them. From src/renderer/src/Pain.tsx. */
private val ARMS = listOf("shoulder" to "121,69 156,69 156,104 137,104 129,86", "arm" to "137,104 156,104 162,139 141,139", "elbow" to "141,139 164,139 169,158 143,158", "forearm" to "143,158 169,158 178,186 150,186", "hand" to "149,186 186,186 186,226 149,226")
private val SIDES = mapOf(true to ARMS + listOf("hip" to "100,200 140,200 140,222 100,222", "thigh" to "100,222 140,222 136,276 100,276", "knee" to "100,276 138,276 138,304 100,304", "lower leg" to "100,304 138,304 134,360 100,360", "foot" to "100,360 138,360 138,400 100,400"),
    false to ARMS + listOf("hip" to "100,200 140,200 140,226 100,226", "thigh" to "100,226 140,226 136,284 100,284", "calf" to "100,284 138,284 134,356 100,356", "heel" to "100,356 138,356 138,400 100,400"))
private val MIDDLE = mapOf(true to listOf("head" to "74,0 126,0 126,52 74,52", "throat" to "80,52 120,52 121,69 79,69", "chest" to "79,69 121,69 129,86 137,104 136,130 64,130 63,104 71,86", "upper belly" to "64,130 136,130 137,160 63,160", "lower belly" to "63,160 137,160 140,200 60,200"),
    false to listOf("head" to "74,0 126,0 126,48 74,48", "neck" to "80,48 120,48 121,69 79,69", "upper back" to "79,69 121,69 129,86 137,104 136,138 64,138 63,104 71,86", "lower back" to "64,138 136,138 140,200 60,200"))
private const val BACK_LINES = "M100 66V196M86 92Q80 108 90 122M114 92Q120 108 110 122M100 200V214M84 212Q92 222 100 214M116 212Q108 222 100 214M78 286Q83 290 88 286M112 286Q117 290 122 286"
private val FACE = listOf("head", "eye", "ear", "tooth", "jaw", "face")
private class Area(val name: String, val points: List<Offset>) {
    fun has(p: Offset): Boolean { var inside = false; var j = points.size - 1; for (i in points.indices) { val a = points[i]; val b = points[j]; if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside; j = i }; return inside }
    val path get() = Path().apply { points.forEachIndexed { i, p -> if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) }; close() }
}
private fun read(s: String, flip: Boolean = false) = s.split(' ').map { val (x, y) = it.split(',').map { n -> n.toFloat() }; Offset(if (flip) 200 - x else x, y) }
/** Press the place, then how it feels. Facing the picture is like facing a person: her left side is on the right. Seen from behind, left is left. */
@Composable private fun PainMap(tell: (String) -> Unit) {
    var front by rememberSaveable { mutableStateOf(true) }
    var place by rememberSaveable { mutableStateOf("") }
    val areas = remember(front) { MIDDLE.getValue(front).map { Area(it.first, read(it.second)) } + SIDES.getValue(front).flatMap { (n, p) -> listOf(Area("${if (front) "left" else "right"} $n", read(p)), Area("${if (front) "right" else "left"} $n", read(p, true))) } }
    Choice(listOf(true to "Front", false to "Back"), front) { front = it; place = "" }
    val head = place in FACE
    val b = LocalShell.current.now.build
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        Row(Modifier.width(230.dp), Arrangement.SpaceBetween) { Small(if (front) "Your right" else "Your left"); Small(if (front) "Your left" else "Your right") }
        Canvas(Modifier.size(200.dp, 400.dp).pointerInput(front) { detectTapGestures { t -> areas.find { it.has(Offset(t.x * 200 / size.width, t.y * 400 / size.height)) }?.let { place = it.name } } }
            .semantics { contentDescription = tr("Your body, ${if (front) "from the front" else "from behind"}. ${place.ifEmpty { "Nothing chosen" }}"); customActions = areas.map { a -> CustomAccessibilityAction(tr(a.name)) { place = a.name; true } } }) { figure(b, front, BACK_LINES, areas.find { it.name == if (head) "head" else place }?.path) }
    }
    if (place.isEmpty()) return Text("Press the place on the body.", style = Type.strong, color = colours.ink)
    Column(Modifier.arrive(), Arrangement.spacedBy(14.dp)) {
    Head(cap(place))
    if (head && front) for (r in FACE.chunked(3)) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { for (f in r) Big(cap(f), Modifier.weight(1f), main = f == place) { place = f } }
    Small("What kind of pain?")
    for (row in KINDS.chunked(2)) Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { for ((id, label) in row) if (id == "sudden") Big(label, Modifier.weight(1f).fillMaxHeight(), Icons.alert, back = colours.redWash, ink = colours.red) { tell(painSentence(place, id)) } else Big(label, Modifier.weight(1f).fillMaxHeight(), main = false) { tell(painSentence(place, id)) } }
    }
}

/** The numbers first. It never claims that someone knows. `talk`: someone to listen. 1166 is Nepal's suicide prevention helpline. */
@Composable fun HelpSheet(e: Episode?, talk: Boolean = false) {
    val sh = LocalShell.current
    val now = sh.now
    val people = now.contacts.filter { it.phone.isNotEmpty() }
    val c = androidx.compose.ui.platform.LocalContext.current
    LaunchedEffect(e?.id) { app.medsis.phone.Alerts.hush(c); app.medsis.phone.Sounds.still(); app.medsis.phone.Buzz.alarm(c) }
    Sheet(if (talk) "You are not alone" else if (e != null && e.what != "Asked for help") "Call now" else "Call for help") {
        if (e != null && e.what != "Asked for help") Text("${e.what} can be serious. Don't wait, and don't go alone.", style = Type.text, color = colours.red)
        if (talk) { Text(DARK_WORDS, style = Type.text, color = colours.ink); Big("Someone who listens, 1166", Modifier.fillMaxWidth().heightIn(min = 64.dp), Icons.phone, main = false) { sh.call("1166") } }
        Big("Ambulance, ${now.local.ambulance}", Modifier.fillMaxWidth().heightIn(min = 72.dp), Icons.phone, back = colours.red, ink = colours.raised) { sh.call(now.local.ambulance) }
        for (c in people) Big("${c.name}, ${c.phone}", Modifier.fillMaxWidth().heightIn(min = 64.dp), Icons.phone, main = false) { sh.call(c.phone) }
        Small("The number opens in your phone. Press call there.")
        if (people.isEmpty()) Quiet("Add someone in my family") { sh.sheet(""); sh.go("family") }
        if (e != null) { Told(e, now); Asking(e); Sure("That was a mistake", "Take it back?", "Yes, take it back", null) { sh.m.mistake(e.id); sh.sheet("") } }
    }
}
@Composable private fun Told(e: Episode, now: app.medsis.phone.Now) { for (c in now.contacts.filter { if (e.urgent) it.shares.warnings else it.shares.history }) { val t = now.told[c.id]?.get("e${e.id}"); Small(if (!t.isNullOrEmpty()) "${c.name} answered: $t" else if (t != null) "It has reached ${c.name}." else if (now.linked) "On its way to ${c.name}. Until it arrives, call." else "${c.name} sees it when their phone is on your Wi-Fi. Until then, please call.") } }
/** The small questions after she said something is wrong: one at a time, each can be skipped. */
@Composable fun Asking(e: Episode) {
    val sh = LocalShell.current
    AnimatedContent(nextQuestion(e)?.id, label = "question") { id ->
        val q = nextQuestion(e)
        if (id != null && q?.id == id) Panel(back = colours.side) { Head(q.title); for (row in q.answers.chunked(2)) Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { for ((a, label) in row) Big(label, Modifier.weight(1f).fillMaxHeight(), main = false) { sh.m.answer(e.id, id, a) } }; if (id != "help") Quiet("Skip") { sh.m.answer(e.id, id, "skip") } }
    }
}
@Composable fun TroubleSheet(e: Episode) {
    val sh = LocalShell.current
    Sheet(e.what) {
        Text("I wrote it down for your doctor. Today is a rest day, and your streak is safe.", style = Type.text, color = colours.ink)
        symptomsIn(e.said, sh.now.record.watches, sh.now.docs.passages()).firstNotNullOfOrNull { it.watch }?.let { w -> Panel(back = colours.amberWash) { Small("Your papers say"); RowLine("“${w.text}”") { sh.source(listOf(w.ref)) } } }
        Asking(e); Told(e, sh.now)
        if (nextQuestion(e) == null) Small("I will ask you again how it is.")
        Big("Done", Modifier.fillMaxWidth()) { sh.sheet("") }
        Sure("That was a mistake", "Take it back?", "Yes, take it back", null) { sh.m.mistake(e.id); sh.sheet("") }
    }
}
