package app.medsis.phone.ui

import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.animation.*
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.unit.dp
import app.medsis.phone.Now
import app.medsis.phone.R
import app.medsis.rules.*
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin

/** What is taken at one time of the day. `state`: taken, missed, now or later. */
class Dose(val names: List<String>, val time: String, val food: Boolean, val state: String, val slot: DoseSlot? = null)
fun Now.doses() = slots.sortedBy { it.time }.map { s ->
    val o = offer(s, day, at)
    val late = day.answers["late:${s.id}"]
    Dose(s.medicines, s.time, s.food.isNotEmpty(), if (s.id in day.taken || late == "yes") "taken" else if (o == Offer.TAKE) "now" else if (o == Offer.MISSED || o == Offer.ANSWERED) "missed" else "later", s)
}
fun Update.dayDoses() = doses.orEmpty().sortedBy { it.time }.map { Dose(it.medicines.ifEmpty { listOf(it.name) }, it.time, it.icon?.endsWith(":meal") == true, if (it.state == "later" && minutes(at.substring(11, 16)) >= minutes(it.time)) "now" else it.state) }
private fun edge(state: String) = when (state) { "taken" -> Light.cared; "missed" -> Color(0xFFE9A91C); "now" -> Color(0xFF12B8B0); else -> Color.White }

const val DAY_W = 352f
const val DAY_H = 176f
/** Hills, trees and a house under the sky of this very minute, on 352 by 176. The sun, and later the moon, stands above the hour it is; each medicine stands at its own. Nothing is named, so it can also be a widget. */
internal fun DrawScope.dayScene(list: List<Dose>, at: Int, font: Typeface, looks: Map<String, String> = Mine.looks) {
    val clock = "%02d:%02d".format(java.util.Locale.ROOT, at / 60, at % 60)
    val part = partOf(clock)
    val a = air(part)
    val dark = part == "night"
    val from = if ((list.map { minutes(it.time) } + at).any { it < 300 }) 0 else 300
    fun x(m: Int) = 30 + (m - from) / (1440f - from) * (DAY_W - 60)
    val sun = Offset(x(at), 56 - 30 * sin(PI.toFloat() * (at - from) / (1440 - from)))
    val ground = DAY_H - 32
    val left = sun.x > DAY_W / 2
    // Room for the words in the corner away from the sun.
    fun clear(px: Float, py: Float) = py > 58 || if (left) px > 124 else px < DAY_W - 160
    drawRect(a.back, size = Size(DAY_W, DAY_H))
    clipRect(0f, 0f, DAY_W, DAY_H) {
        for ((r, k) in listOf(120f to .14f, 82f to .18f, 50f to .24f)) drawCircle(a.light.copy(alpha = k), r, sun)
        if (dark) listOf(30f to 24f, 76f to 46f, 118f to 18f, 164f to 40f, 206f to 16f, 262f to 30f, 318f to 20f, 336f to 58f).forEachIndexed { i, (px, py) -> if (abs(px - sun.x) > 26 && clear(px, py)) drawCircle(Color.White, if (i % 3 == 0) 2.1f else 1.3f, Offset(px, py)) }
        else for ((px, py, s) in listOf(Triple(DAY_W * .22f, 36f, 1f), Triple(DAY_W * .62f, 26f, .8f), Triple(DAY_W * .86f, 48f, .9f))) if (abs(px - sun.x) > 46 && clear(px, py)) {
            val cloud = Path().apply { op(box(px - 20 * s, py, 42 * s, 9 * s, 4.5f * s), box(px - 9 * s, py - 6 * s, 22 * s, 10 * s, 5 * s), PathOperation.Union) }
            drawPath(cloud, Color.White.copy(alpha = .7f))
        }
        if (dark) drawPath(Path().apply { op(oval(sun.x, sun.y, 15f), oval(sun.x + 7, sun.y - 5, 13f), PathOperation.Difference) }, a.light) else { drawCircle(a.light, 15f, sun); drawCircle(lerp(a.light, Color.White, .6f), 10f, sun) }
        fun hill(y: Float, k: Float, b: Float) = d("M-4 ${y}C${DAY_W * .2f} ${y - k} ${DAY_W * .35f} ${y - k} ${DAY_W * .5f} ${y - b}S${DAY_W * .85f} ${y + k * .3f} ${DAY_W + 4} ${y - k * .7f}V${DAY_H + 4}H-4z")
        fun tree(px: Float, py: Float, s: Float) { drawLine(lerp(a.near, Color.Black, .35f), Offset(px, py), Offset(px, py - 9 * s), 2.4f * s, StrokeCap.Round); lit(oval(px, py - 15 * s, 8 * s), lerp(a.far, a.near, .45f), 2 * s) }
        lit(hill(DAY_H * .62f, 20f, 2f), a.far, 5f)
        tree(DAY_W * .3f, DAY_H * .6f, 1f); tree(DAY_W * .345f, DAY_H * .615f, .8f); tree(DAY_W * .94f, DAY_H * .55f, .9f)
        translate(DAY_W * .56f, DAY_H * .52f) {
            lit(box(0f, 12f, 26f, 20f, 0f), if (dark) Color(0xFF8E7BE0) else Color(0xFFF3EDE6), 3f); lit(d("M-5 13L13 -2L31 13z"), Color(0xFFD65C33), 3f)
            // Its window is lit once the sun is down.
            drawPath(box(5f, 17f, 7f, 7f, 1.5f), if (dark || part == "evening") Color(0xFFFFD95C) else Color(0xFF4CA9D8)); drawPath(box(16f, 18f, 6f, 14f, 1.5f), Color(0xFF7A3B1D))
        }
        lit(hill(DAY_H * .8f, 9f, 6f), a.near, 5f)
        drawRect(lerp(a.near, Color.Black, .28f), Offset(0f, ground), Size(DAY_W, DAY_H - ground))
        drawLine(Color.White.copy(alpha = .35f), Offset(30f, ground), Offset(DAY_W - 30, ground), 4f, StrokeCap.Round); drawLine(Color.White, Offset(30f, ground), Offset(sun.x, ground), 4f, StrokeCap.Round)
        drawLine(Color.White.copy(alpha = .9f), Offset(sun.x, sun.y + 20), Offset(sun.x, ground), 2f, StrokeCap.Round, PathEffect.dashPathEffect(floatArrayOf(.5f, 6f)))
        drawCircle(Color.White, 6f, Offset(sun.x, ground)); drawCircle(a.back, 3.4f, Offset(sun.x, ground))
        fun words(t: String, px: Float, py: Float, size: Float, bold: Boolean, align: Paint.Align, c: Color) = drawContext.canvas.nativeCanvas.drawText(tr(t), px, py, Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = font; fontVariationSettings = "'wght' ${if (bold) 600 else 400}"; textSize = size; textAlign = align; color = c.toArgb() })
        for (m in listOf(360, 720, 1080, 1320)) { drawLine(Color.White.copy(alpha = .7f), Offset(x(m), ground + 6), Offset(x(m), ground + 9), 2f, StrokeCap.Round); words(clock12("%02d:00".format(java.util.Locale.ROOT, m / 60)).let { if (Nepali.on) it else it.replace(":00", "") }, x(m), ground + 23, if (Nepali.on) 10f else 12f, false, Paint.Align.CENTER, Color.White) }
        val ink = if (part == "morning" || part == "afternoon") Color(0xFF102E30) else Color.White
        val side = if (left) Paint.Align.LEFT else Paint.Align.RIGHT
        val corner = if (left) 16f else DAY_W - 52
        words(clock12(clock), corner, 30f, 19f, true, side, ink); words(cap(part), corner, 47f, 13f, false, side, ink)
        // Medicines that would touch stand above each other, each with a stem to its own minute.
        val lanes = mutableListOf<Float>()
        val put = list.flatMap { x -> x.names.map { x to it } }.map { (dose, name) -> val px = x(minutes(dose.time)); val lane = lanes.indexOfFirst { px - it >= 40 }.let { if (it < 0) lanes.size else it }; if (lane == lanes.size) lanes += px else lanes[lane] = px; Triple(dose, name, Offset(px, ground - 30 - lane.coerceAtMost(2) * 41)) }
        for ((dose, _, o) in put) { drawLine(Color.White, Offset(o.x, o.y + 17), Offset(o.x, ground), 2f); drawCircle(edge(dose.state), 3.5f, Offset(o.x, ground)) }
        for ((dose, name, o) in put) {
            drawCircle(edge(dose.state), 19f, o); drawCircle(Color.White, 16f, o)
            withTransform({ translate(o.x - 12.5f, o.y - 12.5f); scale(.25f, .25f, Offset.Zero) }) { medicine(name, looks[plainName(name)]) }
            val b = Offset(o.x + 13, o.y + 12)
            if (dose.state == "taken") { drawCircle(Light.cared, 8f, b); drawPath(Path().apply { moveTo(b.x - 3.5f, b.y); lineTo(b.x - .9f, b.y + 2.6f); lineTo(b.x + 3.7f, b.y - 2.4f) }, Color.White, style = Stroke(2f, cap = StrokeCap.Round, join = StrokeJoin.Round)) }
            if (dose.state == "missed") { drawCircle(edge("missed"), 8f, b); words("!", b.x, b.y + 4.5f, 12f, true, Paint.Align.CENTER, Color(0xFF102E30)) }
        }
    }
}
fun dayPicture(c: android.content.Context, now: Now): android.graphics.Bitmap = drawn(DAY_W.toInt() * 3, DAY_H.toInt() * 3) { scale(3f, 3f, Offset.Zero) { dayScene(now.doses(), minutes(now.at.substring(11, 16)), c.resources.getFont(R.font.rethink_sans)) } }

/** Medicines only. Closed it shows when, by picture; open it shows what, by name. */
@Composable fun DayCard(list: List<Dose>, at: String, looks: Map<String, String> = Mine.looks, tick: ((Dose) -> Unit)? = null) {
    if (list.isEmpty()) return
    var open by rememberSaveable { mutableStateOf(false) }
    val font = LocalContext.current.resources.getFont(R.font.rethink_sans)
    val turn by animateFloatAsState(if (open) 180f else 0f, label = "turn")
    val says = list.joinToString(". ") { x -> listOf(x.names.joinToString(), clock12(x.time), word(x)).joinToString { tr(it) } }
    Column(Modifier.fillMaxWidth().soft(RoundedCornerShape(22.dp)).clip(RoundedCornerShape(22.dp)).background(colours.raised)) {
        Box(Modifier.fillMaxWidth().aspectRatio(DAY_W / DAY_H).clickable { open = !open }.clearAndSetSemantics { contentDescription = tr("Medicines today") + ". " + says; role = Role.Button; onClick(tr(if (open) "Close" else "Open")) { open = !open; true } }) {
            Canvas(Modifier.fillMaxSize()) { scale(size.width / DAY_W, size.height / DAY_H, Offset.Zero) { dayScene(list, minutes(at.substring(11, 16)), font, looks) } }
            Box(Modifier.align(Alignment.TopEnd).padding(10.dp).size(32.dp).background(Color(0x55102E30), CircleShape), Alignment.Center) { Icon(Icons.down, null, Modifier.size(20.dp).rotate(turn), tint = Color.White) }
        }
        AnimatedVisibility(open, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) { DayList(list, at, looks, tick) }
    }
}
private fun word(x: Dose) = when (x.state) { "taken" -> "Taken"; "missed" -> "Missed"; "now" -> "Now"; else -> "Later" }
/** The same day from top to bottom, with names. Longer gaps are longer. Pressing one ticks or unticks it. */
@Composable fun DayList(list: List<Dose>, at: String, looks: Map<String, String> = Mine.looks, tick: ((Dose) -> Unit)? = null) {
    val rail = colours.main.copy(alpha = .25f)
    val clock = at.substring(11, 16)
    val after = list.indexOfFirst { it.time > clock }.let { if (it < 0) list.size else it }
    @Composable fun Here() = Row(Modifier.fillMaxWidth().heightIn(min = 42.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) { Box(Modifier.width(54.dp), Alignment.Center) { Sky(partOf(clock), size = 30.dp) }; Text("Now, ${clock12(clock)}", style = Type.smallStrong, color = colours.main); Box(Modifier.weight(1f).height(2.dp).background(colours.main.copy(alpha = .3f), CircleShape)) }
    Column(Modifier.fillMaxWidth()
        .drawBehind { drawRoundRect(rail, Offset(39.dp.toPx(), 22.dp.toPx()), Size(4.dp.toPx(), size.height - 44.dp.toPx()), CornerRadius(2.dp.toPx())) }
        .padding(start = 14.dp, end = 14.dp, top = 14.dp, bottom = 10.dp)) {
        list.forEachIndexed { i, x ->
            if (i > 0) Spacer(Modifier.height(((minutes(x.time) - minutes(list[i - 1].time)) / 15).coerceIn(0, 40).dp))
            if (i == after) Here()
            val touch = androidx.compose.ui.platform.LocalHapticFeedback.current
            val (ink0, back0) = when (x.state) { "taken" -> colours.cared to colours.cared.copy(alpha = .16f).compositeOver(colours.raised); "missed" -> colours.amber to Color(0x38FBB315).compositeOver(colours.raised); "now" -> colours.onMain to colours.main; else -> colours.ink2 to colours.wash.compositeOver(colours.raised) }
            val ink by animateColorAsState(ink0, tween(350), label = "ink"); val back by animateColorAsState(back0, tween(350), label = "back")
            val rim by animateColorAsState(if (x.state == "later") colours.main.copy(alpha = .18f).compositeOver(colours.raised) else edge(x.state), tween(350), label = "rim")
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).then(if (tick != null) Modifier.toggleable(x.state == "taken", role = Role.Checkbox) { touch.performHapticFeedback(if (x.slot == null || x.state == "later") androidx.compose.ui.hapticfeedback.HapticFeedbackType.Reject else if (it) androidx.compose.ui.hapticfeedback.HapticFeedbackType.Confirm else androidx.compose.ui.hapticfeedback.HapticFeedbackType.ToggleOff); tick(x) } else Modifier).heightIn(min = 62.dp).padding(vertical = 4.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                Box {
                    Box(Modifier.size(54.dp).background(rim, CircleShape).padding(3.dp).background(Color.White, CircleShape), Alignment.Center) { if (x.names.size == 1) Tablet(x.names[0], 34.dp, look = looks[plainName(x.names[0])]) else Row { for (n in x.names.take(2)) Tablet(n, 21.dp, look = looks[plainName(n)]) } }
                    if (x.state == "taken") Badge(20.dp, Modifier.align(Alignment.BottomEnd).offset(3.dp, 3.dp))
                }
                Column(Modifier.weight(1f)) { Text(x.names.joinToString(" and "), style = Type.strong, color = colours.ink); Small(clock12(x.time) + if (x.food) ", with food" else "") }
                Text(word(x), Modifier.background(back, CircleShape).padding(horizontal = 12.dp, vertical = 5.dp), style = Type.smallStrong, color = ink, maxLines = 1)
            }
        }
        if (after == list.size) Here()
    }
}
