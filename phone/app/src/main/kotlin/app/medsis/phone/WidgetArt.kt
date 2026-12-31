package app.medsis.phone

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Paint
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.withTransform
import app.medsis.phone.ui.*
import app.medsis.rules.*

/** The widgets that are one picture. Drawn in dp, three pixels to each, in the colours of the home screen: light or dark. */
class WidgetArt(private val c: Context, private val now: Now) {
    private val font = c.resources.getFont(R.font.rethink_sans)
    private fun colour(id: Int) = Color(c.getColor(id))
    private val ink = colour(R.color.ink); private val ink2 = colour(R.color.ink2); private val green = colour(R.color.cared); private val main = colour(R.color.main); private val fire = colour(R.color.flame); private val page = colour(R.color.page)
    private val soft = Color(0xFF12B8B0).copy(alpha = .16f)
    private val alert = colour(R.color.odd)
    private fun picture(w: Int, h: Int, f: DrawScope.() -> Unit): Bitmap = drawn(w * 3, h * 3) { scale(3f, 3f, Offset.Zero, f) }
    /** Made smaller when it would be wider than `room`. */
    private fun DrawScope.words(t: String, x: Float, y: Float, size: Float, colour: Color = ink, bold: Boolean = false, align: Paint.Align = Paint.Align.CENTER, room: Float = 1000f) {
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = font; fontVariationSettings = "'wght' ${if (bold) 600 else 400}"; textSize = size; textAlign = align; color = colour.toArgb() }
        val s = tr(t); val w = p.measureText(s); if (w > room) p.textSize = size * room / w
        drawContext.canvas.nativeCanvas.drawText(s, x, y, p)
    }
    private fun DrawScope.ring(x: Float, y: Float, r: Float, part: Float, w: Float) { drawCircle(soft, r, Offset(x, y)); if (part > 0) drawArc(green, -90f, 360 * part.coerceAtMost(1f), false, Offset(x - r + w / 2, y - r + w / 2), Size(2 * r - w, 2 * r - w), style = Stroke(w, cap = StrokeCap.Round)) }
    private fun DrawScope.at(x: Float, y: Float, size: Float, f: DrawScope.() -> Unit) = withTransform({ translate(x, y); scale(size / 100f, size / 100f, Offset.Zero) }) { f() }
    private fun DrawScope.tick(x: Float, y: Float, s: Float, colour: Color) = drawPath(Path().apply { moveTo(x - 4 * s, y); lineTo(x - 1 * s, y + 3 * s); lineTo(x + 4.4f * s, y - 3 * s) }, colour, style = Stroke(2f * s, cap = StrokeCap.Round, join = StrokeJoin.Round))
    private val flame = d("M12 3q1 4 4 6.500t3 5.500a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.500-3-1.500-5q0-2 2.500-4")
    private fun DrawScope.flame(x: Float, y: Float, size: Float) = withTransform({ translate(x, y); scale(size / 24f, size / 24f, Offset.Zero) }) { drawPath(flame, fire.copy(alpha = .2f)); drawPath(flame, fire, style = Stroke(1.8f, cap = StrokeCap.Round, join = StrokeJoin.Round)) }

    fun body() = picture(150, 220) {
        withTransform({ translate(27f, 0f) }) { drawContext.canvas.save(); drawContext.canvas.scale(96f / size.width, 192f / size.height); person(now.build, now.organs()) { inkOf(now.look(it)) }; drawContext.canvas.restore() }
        words("${now.done} of ${now.goals.size} done today", 75f, 214f, 13f, ink, true, room = 146f)
    }
    fun ring() = picture(110, 110) { ring(55f, 55f, 51f, now.done.toFloat() / now.goals.size.coerceAtLeast(1), 8f); words("${now.done}/${now.goals.size}", 55f, 60f, 27f, ink, true); words("today", 55f, 78f, 12.5f, ink2) }
    fun streak() = picture(150, 150) {
        flame(18f, 8f, 48f); words("${now.streak}", 76f, 48f, 44f, ink, true, Paint.Align.LEFT, 70f); words(if (now.streak == 1) "day in a row" else "days in a row", 75f, 82f, 15f, ink2, room = 140f)
        now.week.forEachIndexed { i, (day, end) ->
            val x = 15f + i * 20; val today = day == now.today
            words(weekday(i), x, 108f, 12f, if (today) ink else ink2, today)
            drawCircle(if (end == End.KEPT) green else if (today) Color(0xFF12B8B0).copy(alpha = .45f) else main.copy(alpha = .14f), 8f, Offset(x, 124f))
            if (end == End.KEPT) tick(x, 124f, .9f, page) else if (end == End.REST || end == End.FORGIVEN) drawLine(ink2, Offset(x - 3, 124f), Offset(x + 3, 124f), 2f)
        }
    }
    fun steps() = picture(110, 110) { val goal = now.stepGoal ?: 0; val n = now.steps ?: 0
        ring(55f, 55f, 51f, if (goal > 0) n.toFloat() / goal else 0f, 8f); at(32f, 14f, 46f) { goal("walk") }; words("%,d".format(java.util.Locale.ROOT, n), 55f, 76f, 19f, ink, true, room = 80f); words(if (now.steps == null) "steps" else "of %,d".format(java.util.Locale.ROOT, goal), 55f, 90f, 11f, ink2, room = 64f) }
    fun month() = picture(280, 236) {
        val m = now.today.take(7); val first = java.time.LocalDate.parse("$m-01"); val lead = first.dayOfWeek.value - 1
        fun day(n: Int) = "$m-${n.toString().padStart(2, '0')}"
        words(human(m), 6f, 20f, 18f, ink, true, Paint.Align.LEFT); words("${now.ends.count { it.key.startsWith(m) && it.value == End.KEPT }}", 274f, 20f, 18f, ink, true, Paint.Align.RIGHT); flame(232f, 3f, 21f)
        for (i in 0..6) words(weekday(i), 20f + i * 40, 44f, 12f, ink2)
        for (n in 1..first.lengthOfMonth()) {
            val i = (lead + n - 1) % 7; val x = 20f + i * 40; val y = 64f + (lead + n - 1) / 7 * 31; val end = now.ends[day(n)]; val kept = end == End.KEPT
            if (kept && i < 6 && now.ends[day(n + 1)] == End.KEPT) drawRect(green.copy(alpha = .22f), Offset(x, y - 13), Size(40f, 26f))
            if (kept) drawCircle(green, 13f, Offset(x, y)) else if (day(n) == now.today) drawCircle(Color(0xFF12B8B0).copy(alpha = .4f), 13f, Offset(x, y)) else if (end == End.MISSED) drawCircle(ink2.copy(alpha = .5f), 12.5f, Offset(x, y), style = Stroke(1.2f))
            words("$n", x, y + 4.5f, 13f, if (kept) page else ink, kept || day(n) == now.today)
        }
    }
    fun numbers() = picture(320, 84) {
        val list = now.organs().map(now::look).filter { it.number.isNotEmpty() }.sortedByDescending { it.odd }.take(3)
        if (list.isEmpty()) words("No results yet", 160f, 46f, 16f, ink2)
        val w = 320f / list.size.coerceAtLeast(1)
        list.forEachIndexed { i, o -> val x = w * i + w / 2
            if (i > 0) drawLine(ink2.copy(alpha = .25f), Offset(w * i, 12f), Offset(w * i, 72f), 1f)
            words(SHORT[o.organ] ?: o.organ!!.label, x, 20f, 13f, ink2, room = w - 14); words(o.number, x - 6, 47f, 23f, ink, true, room = w - 30)
            val wide = Paint().apply { typeface = font; textSize = 23f; fontVariationSettings = "'wght' 600" }.measureText(o.number).coerceAtMost(w - 30)
            if (o.mark != null) words(if (!o.odd) "✓" else if (o.mark == "Higher") "↑" else "↓", x + wide / 2 + 4, 46f, 17f, if (o.odd) alert else green, true)
            words(o.unit, x, 66f, 12f, ink2) }
    }
    fun visit() = picture(210, 84) {
        val v = now.record.upcoming.find { it.id == "visit" && it.date >= now.today }
        if (v == null) { words("No visit planned", 105f, 47f, 16f, ink2, room = 200f); return@picture }
        val left = daysBetween(now.today, v.date)
        drawPath(box(8f, 12f, 58f, 60f, 14f), Color.White); drawPath(Path().apply { op(box(8f, 12f, 58f, 60f, 14f), Path().apply { addRect(androidx.compose.ui.geometry.Rect(8f, 12f, 66f, 29f)) }, PathOperation.Intersect) }, Color(0xFF195A5F)); drawPath(box(8f, 12f, 58f, 60f, 14f), Color(0xFF195A5F).copy(alpha = .25f), style = Stroke(1f))
        words(v.date.drop(8).trimStart('0'), 37f, 59f, 25f, Color(0xFF102E30), true); words(human(v.date.take(7)).take(3), 37f, 25f, 11.5f, Color.White, true)
        words(if (left == 0) "Today" else if (left == 1) "Tomorrow" else "$left days", 80f, 42f, 23f, ink, true, Paint.Align.LEFT, 126f); words(v.title.removePrefix("Visit to "), 80f, 61f, 13f, ink2, false, Paint.Align.LEFT, 126f)
    }
    /** The next one to take, as she pictured it. */
    fun next() = picture(120, 140) {
        val x = now.doses().let { l -> l.find { it.state == "now" } ?: l.find { it.state == "later" } }
        if (x == null) { drawCircle(green.copy(alpha = .16f), 36f, Offset(60f, 46f)); at(33f, 19f, 54f) { check() }; words("All taken", 60f, 106f, 16f, ink, true, room = 114f); words("See you tomorrow", 60f, 124f, 12f, ink2, room = 114f); return@picture }
        drawCircle(soft, 42f, Offset(60f, 45f)); val k = x.names.take(2); k.forEachIndexed { i, n -> at(if (k.size == 1) 30f else 18f + i * 30, 15f, if (k.size == 1) 60f else 52f) { medicine(n) } }
        words(called(x.names), 60f, 107f, 16f, ink, true, room = 116f); words(if (x.state == "now") "Now" else clock12(x.time), 60f, 125f, 13f, if (x.state == "now") green else ink2, x.state == "now")
    }
}
