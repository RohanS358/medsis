package app.medsis.phone.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.medsis.rules.tr

/** What the person chose for this phone: how each medicine looks, and a picture of themselves. Read wherever a picture is drawn, also in widgets and alerts. */
object Mine {
    /** "Metformin" to "oval:white" or "capsule:orange:white". */
    var looks by mutableStateOf(emptyMap<String, String>())
    var face by mutableStateOf<ImageBitmap?>(null)
}

/** The papers do not say what a medicine looks like, so until the person who takes it has chosen, it is a bottle. */
val SHAPES = listOf("round" to "Round", "oval" to "Long", "capsule" to "Capsule", "gel" to "Soft gel", "syrup" to "Syrup", "drops" to "Drops", "inhaler" to "Inhaler", "needle" to "Injection", "cream" to "Cream", "sachet" to "Powder", "patch" to "Patch", "jar" to "Bottle")
val TINTS = linkedMapOf("white" to 0xFFE6E3F0, "yellow" to 0xFFFFC93C, "orange" to 0xFFF5892F, "red" to 0xFFD93A3F, "pink" to 0xFFF07FA8, "purple" to 0xFF7A4FD6, "blue" to 0xFF2F9BE8, "teal" to 0xFF17A79F, "green" to 0xFF2FB97C, "brown" to 0xFFA0643C).mapValues { Color(it.value) }
private val PALE = TINTS.getValue("white")
private val STEEL = Color(0xFF8E93A8)
private val PAINT = listOf(0xFF2F9BE8, 0xFFE8456F, 0xFF7A4FD6, 0xFFF5892F, 0xFF2FB97C, 0xFFE9A91C)
private val DOSE = Regex(""" [\d.,]* mg$""")
/** "Metformin 1000 mg" is Metformin on every page. */
fun plainName(name: String) = name.replace(DOSE, "")
internal fun paintOf(name: String) = (plainName(name).lowercase().fold(7) { a, x -> a * 31 + x.code } and 0x7fffffff) % PAINT.size

private val JAR = box(22f, 32f, 56f, 58f, 13f); private val NECK = box(33f, 24f, 34f, 14f, 3f); private val LID = box(27f, 9f, 46f, 19f, 6f)
private val GEL = d("M50 27C76 27 91 38 91 50S76 73 50 73S9 62 9 50S24 27 50 27z"); private val GLEAM = d("M30 40C40 33 58 33 68 37C58 42 42 42 32 47z")
private val HALF1 = d("M27 32H50V68H27A18 18 0 0 1 27 32z"); private val HALF2 = d("M50 32H73A18 18 0 0 1 73 68H50z")
private val DROPPER = d("M42 4Q50 -2 58 4V24H42z"); private val PUMP = d("M36 30H74V84Q74 92 66 92H20Q12 92 12 84V70Q12 64 18 64H36z")
private val TUBE = d("M26 8H74L66 70H34z"); private val PACKET = d("M22 14L30 20L38 14L46 20L54 14L62 20L70 14L78 20V88H22z")
private fun DrawScope.sticker(x: Float, y: Float, w: Float, h: Float, t: Color) { drawRect(Color.White, Offset(x, y), Size(w, h)); drawLine(t, Offset(x + 7, y + h * .36f), Offset(x + w - 14, y + h * .36f), 4f, StrokeCap.Round); drawLine(lerp(t, Color.White, .5f), Offset(x + 7, y + h * .7f), Offset(x + w * .55f, y + h * .7f), 4f, StrokeCap.Round) }
private fun dark(t: Color) = lerp(t, Color(0xFF3A1488), .3f)
/** A medicine on a square of 100, by what was chosen for it. */
internal fun DrawScope.medicine(name: String, look: String? = Mine.looks[plainName(name)]) {
    val (shape, tint, other) = ((look ?: "jar").split(':') + listOf("", "")).take(3)
    val t = TINTS[tint] ?: Color(PAINT[paintOf(name)])
    val c = Offset(50f, 50f)
    fun DrawScope.score(y1: Float, y2: Float) = drawLine(dark(t), Offset(50f, y1), Offset(50f, y2), 3.5f, StrokeCap.Round)
    when (shape) {
        "round" -> { lit(oval(50f, 50f, 35f), t, 8f); score(24f, 76f); shine(27f, 40f, 33f, 30f) }
        "oval" -> rotate(-32f, c) { lit(box(9f, 32f, 82f, 36f, 18f), t, 7f); score(38f, 62f); shine(24f, 41f, 38f, 41f) }
        "capsule" -> rotate(-32f, c) { lit(HALF1, t, 7f); lit(HALF2, TINTS[other] ?: PALE, 7f); drawLine(dark(t), Offset(50f, 33f), Offset(50f, 67f), 2f); shine(24f, 41f, 40f, 41f) }
        "gel" -> rotate(-32f, c) { lit(GEL, t, 9f); drawPath(GLEAM, Color.White.copy(alpha = .75f)) }
        "syrup" -> { drawPath(box(38f, 20f, 24f, 16f, 2f), lerp(t, Color.Black, .3f)); lit(box(24f, 32f, 52f, 60f, 12f), t, 8f); lit(box(34f, 8f, 32f, 16f, 5f), PALE, 5f); sticker(24f, 50f, 52f, 26f, t); shine(33f, 41f, 41f, 41f) }
        "drops" -> { lit(DROPPER, TINTS.getValue("pink"), 4f); lit(box(35f, 22f, 30f, 14f, 4f), PALE, 4f); lit(box(27f, 36f, 46f, 56f, 12f), t, 8f); sticker(27f, 54f, 46f, 24f, t); shine(36f, 45f, 43f, 45f) }
        "inhaler" -> { lit(box(40f, 6f, 30f, 34f, 7f), PALE, 5f); lit(PUMP, t, 8f); drawPath(box(12f, 70f, 9f, 16f, 3f), lerp(t, Color.Black, .35f)); shine(45f, 42f, 45f, 56f) }
        "needle" -> rotate(40f, c) { drawLine(STEEL, Offset(50f, 80f), Offset(50f, 97f), 3f, StrokeCap.Round); lit(box(38f, 24f, 24f, 54f, 5f), PALE, 5f); drawPath(box(41f, 46f, 18f, 29f, 3f), t); for (y in listOf(36f, 46f, 56f, 66f)) drawLine(STEEL, Offset(54f, y), Offset(59f, y), 2f, StrokeCap.Round); drawPath(box(46f, 8f, 8f, 20f, 2f), STEEL); lit(box(35f, 3f, 30f, 8f, 4f), t, 3f) }
        "cream" -> { lit(TUBE, t, 8f); drawPath(box(24f, 4f, 52f, 8f, 2f), lerp(t, Color.Black, .25f)); lit(box(37f, 70f, 26f, 22f, 5f), PALE, 5f); drawLine(Color.White, Offset(39f, 34f), Offset(60f, 34f), 5f, StrokeCap.Round); drawLine(Color.White.copy(alpha = .7f), Offset(41f, 46f), Offset(55f, 46f), 4f, StrokeCap.Round) }
        "sachet" -> { lit(PACKET, t, 8f); sticker(22f, 42f, 56f, 28f, t); shine(31f, 30f, 41f, 30f) }
        "patch" -> rotate(-32f, c) { lit(box(8f, 30f, 84f, 40f, 20f), t, 7f); drawPath(box(35f, 34f, 30f, 32f, 5f), Color.White.copy(alpha = .55f)); for ((x, y) in listOf(43f to 43f, 57f to 43f, 50f to 50f, 43f to 57f, 57f to 57f)) drawCircle(dark(t), 2f, Offset(x, y)) }
        else -> { drawPath(NECK, lerp(t, Color.Black, .35f)); lit(JAR, t, 9f); lit(LID, Color(0xFFE9DFFF), 6f); for (x in listOf(40f, 50f, 60f)) drawLine(Color(0xFFB9A3EE), Offset(x, 15f), Offset(x, 22f), 3f, StrokeCap.Round); sticker(22f, 51f, 56f, 23f, t); shine(33f, 41f, 41f, 41f) }
    }
}
@Composable fun Tablet(name: String, size: Dp = 56.dp, faded: Boolean = false, look: String? = Mine.looks[plainName(name)]) = Canvas(Modifier.size(size).graphicsLayer { alpha = if (faded) .45f else 1f }) { on100 { medicine(name, look) } }
/** More than one at a time stand behind each other. */
@Composable fun Tablets(names: List<String>, size: Dp) = Box { names.take(3).forEachIndexed { i, n -> Box(Modifier.padding(start = size * .65f * i)) { Tablet(n, size) } } }

/** How it looks: first the shape, then the colour. Each press is kept at once, and shows everywhere. */
@Composable fun LookSheet(name: String, set: (String) -> Unit, close: () -> Unit) {
    val now = Mine.looks[name]
    val (shape, tint, other) = ((now ?: "jar").split(':') + listOf("", "")).take(3)
    fun keep(k: String = shape, a: String = tint, b: String = other) = set(listOf(k, a.ifEmpty { "white" }, if (k == "capsule") b.ifEmpty { "white" } else "").joinToString(":").trimEnd(':'))
    @Composable fun Colours(at: String, pick: (String) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(12.dp)) { for (row in TINTS.entries.chunked(5)) Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) { for ((id, c) in row) Box(Modifier.size(48.dp).clip(CircleShape).selectable(id == at, role = Role.RadioButton) { pick(id) }.then(if (id == at) Modifier.border(3.dp, colours.main, CircleShape) else Modifier).padding(5.dp).background(c, CircleShape).border(1.dp, Color.Black.copy(alpha = .1f), CircleShape).semantics { contentDescription = tr(id) }) } }
    Sheet(name) {
        Box(Modifier.fillMaxWidth().background(colours.raised, RoundedCornerShape(22.dp)).padding(18.dp), Alignment.Center) { Tablet(name, 120.dp) }
        Head("What does it look like?")
        for (row in SHAPES.chunked(4)) Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) { for ((id, label) in row) Picture(label, Modifier.weight(1f), now != null && id == shape, go = { keep(k = id) }) { Tablet(name, 44.dp, look = "$id:$tint:$other") } }
        Head("Its colour"); Colours(tint) { keep(a = it) }
        if (shape == "capsule") { Head("The other half"); Colours(other) { keep(b = it) } }
        Small("Look at the medicine itself. This picture is only yours, it does not come from your papers.", colours.ink3)
        Big("Done", Modifier.fillMaxWidth(), Icons.check, onClick = close)
    }
}
