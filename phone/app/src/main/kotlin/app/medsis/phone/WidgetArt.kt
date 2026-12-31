package app.medsis.phone

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Paint
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.withTransform
import app.medsis.phone.ui.*
import app.medsis.rules.*

/** The room a widget has on the home screen, in dp. Everything in it grows with it, up to half as large again; what is left over is spread evenly. */
class Room(val w: Int, val h: Int, wide: Int, high: Int) {
    val s = minOf(w / wide.toFloat(), h / high.toFloat()).coerceIn(.6f, 1.5f)
    companion object {
        /** The one margin of every widget. */ const val EDGE = 16
        /** What each was drawn for. */
        val MADE_FOR = mapOf("small" to (160 to 80), "large" to (330 to 160), "day" to (330 to 165), "now" to (330 to 84), "feel" to (330 to 84), "next" to (150 to 160), "list" to (330 to 250), "habits" to (330 to 250), "body" to (150 to 230), "organs" to (330 to 88), "ring" to (120 to 120), "streak" to (160 to 160), "month" to (310 to 260), "steps" to (120 to 120), "numbers" to (330 to 96), "visit" to (230 to 96), "help" to (76 to 76))
        fun nameOf(k: Class<*>) = k.simpleName.removeSuffix("Widget").lowercase()
        fun of(k: Class<*>, w: Int = 0, h: Int = 0) = MADE_FOR.getValue(nameOf(k)).let { (a, b) -> if (w > 0 && h > 0) Room(w, h, a, b) else Room(a, b, a, b) }
    }
}
/** The widgets that are one picture. Drawn in dp, three pixels to each, in the colours of the home screen: light or dark. */
class WidgetArt(private val c: Context, private val now: Now, private val room: Room) {
    private val font = c.resources.getFont(R.font.rethink_sans)
    private fun colour(id: Int) = Color(c.getColor(id))
    private val ink = colour(R.color.ink); private val ink2 = colour(R.color.ink2); private val green = colour(R.color.cared); private val main = colour(R.color.main); private val fire = colour(R.color.flame); private val page = colour(R.color.page)
    private val soft = Color(0xFF12B8B0).copy(alpha = .16f)
    private val alert = colour(R.color.odd)
    /** Fills what is inside the margins. `top` is already taken by something else. W and H are what is left, in the measure of the design. */
    private fun picture(top: Float = 0f, f: DrawScope.(W: Float, H: Float) -> Unit): Bitmap {
        val k = room.s * 3; val w = (room.w / room.s - 2 * Room.EDGE).coerceAtLeast(20f); val h = (room.h / room.s - 2 * Room.EDGE - top).coerceAtLeast(20f)
        return drawn((w * k).toInt(), (h * k).toInt()) { scale(k, k, Offset.Zero) { f(w, h) } }
    }
    private fun wide(t: String, size: Float, bold: Boolean = false) = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = font; fontVariationSettings = "'wght' ${if (bold) 600 else 400}"; textSize = size }.measureText(tr(t))
    /** Something of `w` by `h` in the middle of the room, as large as fits. */
    private fun DrawScope.middle(W: Float, H: Float, w: Float, h: Float, f: DrawScope.() -> Unit) { val k = minOf(W / w, H / h); withTransform({ translate((W - w * k) / 2, (H - h * k) / 2); scale(k, k, Offset.Zero) }) { f() } }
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

    /** The figure is 144 wide in its picture of 200 by 400. */
    fun body() = picture { W, H ->
        val high = minOf(H - 22, W * 400 / 144); val wide = high / 2; val top = (H - high - 22) / 2
        withTransform({ translate((W - wide) / 2, top) }) { drawContext.canvas.save(); drawContext.canvas.scale(wide / size.width, high / size.height); person(now.build, now.organs()) { inkOf(now.look(it)) }; drawContext.canvas.restore() }
        words("${now.done} of ${now.goals.size} done today", W / 2, top + high + 17, 13f, ink, true, room = W)
    }
    fun ring() = picture { W, H -> middle(W, H, 110f, 110f) { ring(55f, 55f, 55f, now.done.toFloat() / now.goals.size.coerceAtLeast(1), 8.5f); words("${now.done}/${now.goals.size}", 55f, 60f, 29f, ink, true); words("today", 55f, 79f, 13.5f, ink2) } }
    fun steps() = picture { W, H -> middle(W, H, 110f, 110f) { val goal = now.stepGoal ?: 0; val n = now.steps ?: 0
        ring(55f, 55f, 55f, if (goal > 0) n.toFloat() / goal else 0f, 8.5f); at(33f, 12f, 44f) { goal("walk") }; words("%,d".format(java.util.Locale.ROOT, n), 55f, 73f, 20f, ink, true, room = 82f); words(if (now.steps == null) "steps" else "of %,d".format(java.util.Locale.ROOT, goal), 55f, 88f, 12f, ink2, room = 66f) } }
    fun streak() = picture { W, H -> middle(W, H, 134f, 128f) {
        val n = "${now.streak}"; val x = (134 - 44 - 6 - wide(n, 46f, true)) / 2
        flame(x, 0f, 44f); words(n, x + 50, 39f, 46f, ink, true, Paint.Align.LEFT, 84f); words(if (now.streak == 1) "day in a row" else "days in a row", 67f, 66f, 15f, ink2, room = 130f)
        now.week.forEachIndexed { i, (day, end) ->
            val at = 9f + i * 116f / 6; val today = day == now.today
            words(weekday(i), at, 97f, 12f, if (today) ink else ink2, today)
            drawCircle(if (end == End.KEPT) green else if (today) Color(0xFF12B8B0).copy(alpha = .45f) else main.copy(alpha = .14f), 8.4f, Offset(at, 115f))
            if (end == End.KEPT) tick(at, 115f, .9f, page) else if (end == End.REST || end == End.FORGIVEN) drawLine(ink2, Offset(at - 3, 115f), Offset(at + 3, 115f), 2f)
        }
    } }
    /** The days fill the whole room: seven columns, and as many rows as the month has weeks. */
    fun month() = picture { W, H ->
        val m = now.today.take(7); val first = java.time.LocalDate.parse("$m-01"); val lead = first.dayOfWeek.value - 1; val rows = (lead + first.lengthOfMonth() + 6) / 7
        val high = (H - 46) / rows; val r = minOf(high * .44f, W / 7 * .42f, 15f); val step = (W - 2 * r) / 6
        fun day(n: Int) = "$m-${n.toString().padStart(2, '0')}"
        val kept = "${now.ends.count { it.key.startsWith(m) && it.value == End.KEPT }}"
        words(human(m), 0f, 16f, 18f, ink, true, Paint.Align.LEFT); words(kept, W, 16f, 18f, ink, true, Paint.Align.RIGHT); flame(W - wide(kept, 18f, true) - 25, -1f, 21f)
        for (i in 0..6) words(weekday(i), r + i * step, 40f, 12f, ink2)
        for (n in 1..first.lengthOfMonth()) {
            val i = (lead + n - 1) % 7; val x = r + i * step; val y = 46 + ((lead + n - 1) / 7 + .5f) * high; val end = now.ends[day(n)]; val good = end == End.KEPT
            if (good && i < 6 && now.ends[day(n + 1)] == End.KEPT) drawRect(green.copy(alpha = .22f), Offset(x, y - r), Size(step, 2 * r))
            if (good) drawCircle(green, r, Offset(x, y)) else if (day(n) == now.today) drawCircle(Color(0xFF12B8B0).copy(alpha = .4f), r, Offset(x, y)) else if (end == End.MISSED) drawCircle(ink2.copy(alpha = .5f), r - .6f, Offset(x, y), style = Stroke(1.2f))
            words("$n", x, y + 4.7f, 13.5f, if (good) page else ink, good || day(n) == now.today)
        }
    }
    /** Equal columns over the whole width; the number and its arrow stand in the middle together. */
    fun numbers() = picture { W, H ->
        val list = now.organs().map(now::look).filter { it.number.isNotEmpty() }.sortedByDescending { it.odd }.take(3); val y = H / 2
        if (list.isEmpty()) words("No results yet", W / 2, y + 5, 16f, ink2)
        val w = W / list.size.coerceAtLeast(1)
        list.forEachIndexed { i, o -> val x = w * (i + .5f)
            if (i > 0) drawLine(ink2.copy(alpha = .25f), Offset(w * i, y - 28), Offset(w * i, y + 28), 1f)
            words(SHORT[o.organ] ?: o.organ!!.label, x, y - 18, 13f, ink2, room = w - 10)
            val mark = if (o.mark == null) "" else if (!o.odd) "✓" else if (o.mark == "Higher") "↑" else "↓"; val more = if (mark.isEmpty()) 0f else 5 + wide(mark, 17f, true); val n = wide(o.number, 24f, true).coerceAtMost(w - 14 - more); val left = x - (n + more) / 2
            words(o.number, left, y + 9, 24f, ink, true, Paint.Align.LEFT, n + .5f); if (mark.isNotEmpty()) words(mark, left + n + 5, y + 8, 17f, if (o.odd) alert else green, true, Paint.Align.LEFT)
            words(o.unit, x, y + 28, 12f, ink2, room = w - 10) }
    }
    fun visit() = picture { W, H ->
        val v = now.record.upcoming.find { it.id == "visit" && it.date >= now.today }
        if (v == null) { words("No visit planned", W / 2, H / 2 + 5, 16f, ink2, room = W); return@picture }
        val left = daysBetween(now.today, v.date); val t = H / 2 - 31; val leaf = box(0f, t, 60f, 62f, 14f); val x = 74f
        drawPath(leaf, Color.White); drawPath(Path().apply { op(leaf, Path().apply { addRect(androidx.compose.ui.geometry.Rect(0f, t, 60f, t + 18)) }, PathOperation.Intersect) }, Color(0xFF195A5F)); drawPath(leaf, Color(0xFF195A5F).copy(alpha = .25f), style = Stroke(1f))
        words(v.date.drop(8).trimStart('0'), 30f, t + 49, 26f, Color(0xFF102E30), true); words(human(v.date.take(7)).take(3), 30f, t + 13.5f, 11.5f, Color.White, true)
        words(if (left == 0) "Today" else if (left == 1) "Tomorrow" else "$left days", x, H / 2 + 2, 24f, ink, true, Paint.Align.LEFT, W - x); words(v.title.removePrefix("Visit to "), x, H / 2 + 21, 14f, ink2, false, Paint.Align.LEFT, W - x)
    }
    /** The next one to take, as she pictured it. */
    fun next() = picture { W, H ->
        val x = now.doses().let { l -> l.find { it.state == "now" } ?: l.find { it.state == "later" } }
        val r = minOf((H - 46) / 2, W / 2, 52f); val top = (H - 2 * r - 46) / 2; val y = top + r; val under = top + 2 * r
        drawCircle(if (x == null) green.copy(alpha = .16f) else soft, r, Offset(W / 2, y))
        if (x == null) { at(W / 2 - r * .75f, y - r * .75f, r * 1.5f) { check() }; words("All taken", W / 2, under + 24, 17f, ink, true, room = W); words("See you tomorrow", W / 2, under + 42, 13f, ink2, room = W); return@picture }
        val k = x.names.take(2); val one = if (k.size == 1) r * 1.42f else r * 1.1f; k.forEachIndexed { i, n -> at(W / 2 - one / 2 + if (k.size == 1) 0f else (i - .5f) * r * .75f, y - one / 2, one) { medicine(n) } }
        words(called(x.names), W / 2, under + 24, 17f, ink, true, room = W); words(if (x.state == "now") "Now" else clock12(x.time), W / 2, under + 42, 14f, if (x.state == "now") green else ink2, x.state == "now")
    }
    /** A ring for each organ, filled by today's care, with its name below, spread over the whole width. With `days` the streak is the last of them. `top`: what stands above. */
    fun rings(list: List<UOrgan>, days: Boolean = false, top: Float = 0f) = picture(top) { W, H ->
        val n = list.size + if (days) 1 else 0; val cell = W / n.coerceAtLeast(1); val r = minOf((cell - 8) / 2, (H - 18) / 2, 34f); val y = (H - 2 * r - 18) / 2 + r
        val said = list.map { SHORT[it.organ] ?: it.organ!!.label }; val size = said.minOfOrNull { 12f * minOf(1f, (cell - 4) / wide(it, 12f)) } ?: 12f // all alike
        fun name(t: String, x: Float, bold: Boolean = false) = words(t, x, y + r + 15, size, if (bold) ink else ink2, bold, room = cell - 3)
        list.forEachIndexed { i, o -> val x = cell * (i + .5f); ring(x, y, r, o.care, r * .13f)
            withTransform({ translate(x - r * .6f, y - r * .6f) }) { drawContext.canvas.run { save(); CanvasDrawScope().draw(androidx.compose.ui.unit.Density(1f), androidx.compose.ui.unit.LayoutDirection.Ltr, this, Size(r * 1.2f, r * 1.2f)) { alone(o.organ!!, inkOf(o)) }; restore() } }
            name(said[i], x) }
        if (days) { val x = cell * (n - .5f); drawCircle(fire.copy(alpha = .13f), r, Offset(x, y)); flame(x - r * .55f, y - r * .58f, r * 1.1f); name("${now.streak} ${if (now.streak == 1) "day" else "days"}", x, true) }
    }
    /** The scene is as wide as the widget and stands at its foot. In a taller one the sky goes on above it. */
    fun day(): Bitmap { val k = room.w / DAY_W * 3; val rest = room.h * 3 - DAY_H * k // a low, wide one shows the middle of the scene
        return drawn(room.w * 3, room.h * 3) { withTransform({ translate(0f, if (rest > 0) rest else rest / 2); scale(k, k, Offset.Zero) }) { dayScene(now.doses(), minutes(now.at.substring(11, 16)), font, above = (rest / k).coerceAtLeast(0f)) } } }
}
