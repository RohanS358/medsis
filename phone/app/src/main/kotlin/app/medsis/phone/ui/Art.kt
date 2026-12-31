package app.medsis.phone.ui

import app.medsis.rules.tr
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.medsis.rules.Organ

/** The pictures of Medsis: flat, bright shapes with hard bands of light and shade, round ends, small dashes of shine, and no outlines. Each is drawn, so it is sharp at any size and needs no files. */
internal fun DrawScope.on100(f: DrawScope.() -> Unit) = scale(size.width / 100f, size.height / 100f, Offset.Zero, f)
private fun c(v: Long) = Color(v)

/** A small dash of light on something round. */
internal fun DrawScope.shine(x: Float, y: Float, x2: Float, y2: Float, w: Float = 5f, a: Float = .8f) = drawLine(Color.White.copy(alpha = a), Offset(x, y), Offset(x2, y2), w, StrokeCap.Round)
internal fun oval(x: Float, y: Float, r: Float) = Path().apply { addOval(Rect(Offset(x, y), r)) }
internal fun box(x: Float, y: Float, w: Float, h: Float, r: Float) = Path().apply { addRoundRect(RoundRect(x, y, x + w, y + h, CornerRadius(r))) }

private val FAR = d("M-4 74C18 56 40 60 58 72C74 82 90 76 104 66V104H-4z"); private val NEAR = d("M-4 90C20 86 44 70 70 77C86 81 96 85 104 87V104H-4z")
internal data class Air(val back: Color, val light: Color, val far: Color, val near: Color)
internal fun air(part: String) = when (part) { "morning" -> Air(c(0xFFFFC94D), c(0xFFFFF3B0), c(0xFFF5892F), c(0xFFD93A72)); "afternoon" -> Air(c(0xFF4CC3F0), c(0xFFFFE45C), c(0xFF52CF8E), c(0xFF1E9C86)); "evening" -> Air(c(0xFFE8456F), c(0xFFFFB03A), c(0xFF9437B8), c(0xFF4B2A9E)); else -> Air(c(0xFF34219A), c(0xFFFFE9A8), c(0xFF5B45D0), c(0xFF1D1060)) }
/** The sky when a tablet is taken: a low sun, a high one, a setting one, a moon. Rings of light over two hills. */
internal fun DrawScope.sky(part: String) {
    val (back, light, far, near) = air(part)
    val at = when (part) { "morning" -> Offset(34f, 54f); "afternoon" -> Offset(50f, 34f); "evening" -> Offset(66f, 58f); else -> Offset(52f, 36f) }
    drawRect(back, size = Size(100f, 100f))
    for ((r, a) in listOf(46f to .16f, 33f to .22f, 22f to .3f)) drawCircle(light.copy(alpha = a), r, at)
    if (part == "night") {
        for ((x, y) in listOf(18f to 24f, 82f to 18f, 80f to 50f, 24f to 52f)) drawCircle(Color.White, 2f, Offset(x, y))
        drawPath(Path().apply { op(oval(at.x, at.y, 16f), oval(at.x + 8f, at.y - 5f, 14f), PathOperation.Difference) }, light)
    } else { drawCircle(light, 14f, at); drawCircle(lerp(light, Color.White, .6f), 9f, at) }
    lit(FAR, far, 5f); lit(NEAR, near, 5f)
}
@Composable fun Sky(part: String, meal: Boolean = false, size: Dp = 56.dp, done: Boolean = false) = Box(Modifier.size(size)) {
    Canvas(Modifier.fillMaxSize().clip(RoundedCornerShape(size * .28f))) { on100 { sky(part) } }
    if (meal) Box(Modifier.align(Alignment.BottomStart).padding(size * .06f).size(size * .32f).background(Color.White.copy(alpha = .92f), CircleShape), Alignment.Center) { Icon(Icons.meal, null, Modifier.size(size * .2f), tint = c(0xFF195A5F)) }
    if (done) Badge(size * .36f, Modifier.align(Alignment.BottomEnd).offset(4.dp, 4.dp))
}
/** Done. */
@Composable fun Badge(size: Dp, modifier: Modifier = Modifier) { val s = remember { Animatable(.4f) }; LaunchedEffect(Unit) { s.animateTo(1f, spring(.7f, Spring.StiffnessMedium)) }; Box(modifier.size(size).scale(s.value).background(colours.raised, CircleShape).padding(1.5.dp).background(colours.cared, CircleShape), Alignment.Center) { Icon(Icons.check, null, Modifier.size(size * .6f), tint = colours.raised) } }

/** A thin ring that fills with the goal, around its picture. */
@Composable fun Ring(part: Float, size: Dp = 64.dp, content: @Composable BoxScope.() -> Unit) {
    val p by animateFloatAsState(part, tween(900, easing = FastOutSlowInEasing), label = "ring")
    val fill = colours.teal.copy(alpha = .16f)
    val ink = colours.cared
    Box(Modifier.size(size), Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) { val w = this.size.width * .06f; val i = w / 2; val s = Size(this.size.width - w, this.size.height - w); drawCircle(fill); if (p > 0) drawArc(ink, -90f, 360f * p, false, Offset(i, i), s, style = Stroke(w, cap = StrokeCap.Round)) }
        content()
    }
}
private val foot by lazy { PathParser().parsePathString(FOOT).toPath() }
internal fun d(s: String) = PathParser().parsePathString(s).toPath()
private val SHOE = d("M20 42Q22 38 27 39Q30 45 38 46Q46 46 51 42Q57 53 69 56Q82 59 83 68V70H20z"); private val SOLE = d("M18 70H85Q86 79 77 79H27Q18 79 18 70z")
private val LEAF1 = d("M48 80Q20 70 24 34Q54 34 56 62Q56 74 48 80z"); private val LEAF2 = d("M52 82Q46 54 78 44Q86 72 62 82Q56 84 52 82z")
private val SHAKER = d("M38 40H62L69 76Q70 82 64 82H36Q30 82 31 76z"); private val SALT = d("M34 60H66L69 76Q70 82 64 82H36Q30 82 31 76z"); private val CAP = d("M36 38V32Q36 20 50 20Q64 20 64 32V38Q64 41 61 41H39Q36 41 36 38z")
private val GLASS = d("M32 24H68L64 74Q63 80 57 80H43Q37 80 36 74z"); private val WATER = d("M33.500 42H66.500L64 74Q63 80 57 80H43Q37 80 36 74z"); private val DROP = d("M50 18Q76 46 76 60A26 24 0 0 1 24 60Q24 46 50 18z")
private val HEART = d("M50 82C24 64 16 50 18 36C21 20 41 18 50 33C59 18 79 20 82 36C84 50 76 64 50 82z"); private val WINE = d("M30 18H70Q74 50 50 54Q26 50 30 18z"); private val POUR = d("M29 34H71Q68 52 50 54Q32 52 29 34z")
private val BLUE = c(0xFF3DB2F2); private val PINK = c(0xFFE8456F); private val VIOLET = c(0xFF7A4FD6); private val ORANGE = c(0xFFF5892F); private val YELLOW = c(0xFFFFC93C); private val GREEN = c(0xFF2FB97C); private val PALE = c(0xFFE9DFFF); private val DEEP = c(0xFF34219A)
/** A bright little picture for each goal. A quiet arrow down means "less of this", a bar across means "none". */
internal fun DrawScope.goal(id: String): Boolean {
    when (id.removePrefix("habit:")) {
        "walk" -> { lit(SHOE, PINK); lit(SOLE, PALE, 3f); for (x in listOf(43f, 50f, 57f)) drawLine(YELLOW, Offset(x, 47f + (x - 43f) * .35f), Offset(x - 4f, 54f + (x - 43f) * .35f), 3.6f, StrokeCap.Round); shine(27f, 48f, 27f, 56f, 4f) }
        "sugar" -> for ((x, y, k) in listOf(Triple(19f, 51f, BLUE), Triple(52f, 51f, VIOLET), Triple(35.5f, 19f, PINK))) { lit(box(x, y, 30f, 30f, 7f), k); shine(x + 8f, y + 8f, x + 14f, y + 8f, 4f) }
        "salt" -> { lit(SHAKER, PALE); drawPath(SALT, Color.White); drawLine(c(0xFFB9A3EE), Offset(35f, 60f), Offset(65f, 60f), 3f, StrokeCap.Round); lit(CAP, BLUE); for (x in listOf(43f, 50f, 57f)) drawCircle(DEEP, 2f, Offset(x, 29f)) }
        "greens" -> { lit(LEAF1, GREEN); lit(LEAF2, c(0xFF8EDB62)); drawLine(c(0xFF17805F), Offset(32f, 43f), Offset(48f, 70f), 3f, StrokeCap.Round); drawLine(c(0xFF4FA83E), Offset(72f, 52f), Offset(58f, 74f), 3f, StrokeCap.Round) }
        "fruit" -> { lit(oval(50f, 58f, 27f), PINK); drawLine(c(0xFF7A3B1D), Offset(50f, 32f), Offset(54f, 19f), 5f, StrokeCap.Round); lit(d("M56 26Q62 12 78 16Q74 30 56 26z"), GREEN, 3f); shine(35f, 50f, 33f, 58f) }
        "feet" -> { val m = Matrix().apply { scale(3.3f, 3.3f); translate(-103f, -368.500f) }; lit(Path().apply { addPath(foot); transform(m) }, ORANGE) }
        "water" -> { lit(GLASS, PALE); lit(WATER, BLUE); shine(43f, 52f, 44f, 64f, 4f); drawCircle(Color.White.copy(alpha = .7f), 2.6f, Offset(55f, 58f)); drawCircle(Color.White.copy(alpha = .7f), 1.8f, Offset(52f, 68f)) }
        "fluidlimit" -> { lit(DROP, BLUE); shine(35f, 58f, 38f, 68f) }
        "oil" -> { lit(DROP, YELLOW); shine(35f, 58f, 38f, 68f) }
        "glucose" -> { lit(DROP, PINK); shine(35f, 58f, 38f, 68f) }
        "bp" -> { lit(HEART, PINK); drawPath(d("M20 51H37L43 40L52 62L58 51H80"), Color.White, style = Stroke(4.5f, cap = StrokeCap.Round, join = StrokeJoin.Round)) }
        "weigh" -> { lit(box(18f, 20f, 64f, 62f, 14f), VIOLET); drawPath(box(31f, 29f, 38f, 21f, 10f), Color.White); drawLine(PINK, Offset(50f, 46f), Offset(57f, 35f), 4f, StrokeCap.Round); shine(27f, 58f, 27f, 68f, 4f, .5f) }
        "smoke" -> { lit(box(14f, 52f, 56f, 14f, 4f), Color.White, 4f); lit(box(14f, 52f, 20f, 14f, 4f), ORANGE, 4f); drawRect(PINK, Offset(66f, 52f), Size(7f, 14f)); drawPath(d("M72 43Q64 36 72 29T72 16"), c(0xFFB9A3EE), style = Stroke(5f, cap = StrokeCap.Round)); none() }
        "drink" -> { drawLine(PALE, Offset(50f, 52f), Offset(50f, 80f), 5f); drawLine(PALE, Offset(37f, 82f), Offset(63f, 82f), 6f, StrokeCap.Round); lit(WINE, PALE); lit(POUR, PINK); none() }
        "sleep" -> { lit(Path().apply { op(oval(46f, 52f, 30f), oval(62f, 42f, 25f), PathOperation.Difference) }, YELLOW, 5f); for ((x, y, r) in listOf(Triple(66f, 32f, 4f), Triple(78f, 48f, 3f), Triple(62f, 50f, 2.4f))) drawCircle(VIOLET, r, Offset(x, y)) }
        else -> return false
    }
    return true
}
private fun DrawScope.none() { drawLine(Color.White, Offset(20f, 20f), Offset(80f, 84f), 12f, StrokeCap.Round); drawLine(DEEP, Offset(20f, 20f), Offset(80f, 84f), 6f, StrokeCap.Round) }
private val LESS = setOf("habit:sugar", "habit:salt", "habit:oil", "habit:fluidlimit")
private val DRAWN = setOf("walk", "sugar", "salt", "greens", "fruit", "feet", "water", "fluidlimit", "oil", "glucose", "bp", "weigh", "smoke", "drink", "sleep").map { "habit:$it" }
@Composable fun GoalArt(id: String, size: Dp = 64.dp, part: Float = 0f) = Ring(part, size) {
    val k = colours
    if (id in DRAWN) Canvas(Modifier.size(size * .8f)) { on100 { goal(id) } } else Icon(Icons.of(id), null, Modifier.size(size * .42f), tint = k.main)
    if (id in LESS) Box(Modifier.align(Alignment.BottomEnd).size(size * .3f).background(k.raised, CircleShape), Alignment.Center) { Icon(Icons.down, null, Modifier.size(size * .22f), tint = k.ink2) }
}
/** For the widgets: a picture drawn outside any screen. */
internal fun drawn(w: Int, h: Int, f: DrawScope.() -> Unit): android.graphics.Bitmap { val b = ImageBitmap(w, h); androidx.compose.ui.graphics.drawscope.CanvasDrawScope().draw(androidx.compose.ui.unit.Density(1f), androidx.compose.ui.unit.LayoutDirection.Ltr, Canvas(b), Size(w.toFloat(), h.toFloat()), f); return b.asAndroidBitmap() }

private val FACES = mapOf("good" to (GREEN to "M34 58Q50 76 66 58"), "okay" to (YELLOW to "M36 64H64"), "bad" to (PINK to "M35 69Q50 53 65 69"))
internal fun DrawScope.face(id: String) { val (tint, mouth) = FACES.getValue(id); lit(oval(50f, 50f, 44f), tint, 8f); for (x in listOf(36f, 64f)) drawLine(DEEP, Offset(x, 38f), Offset(x, 45f), 7f, StrokeCap.Round); drawPath(d(mouth), DEEP, style = Stroke(6f, cap = StrokeCap.Round)); shine(21f, 34f, 27f, 25f) }
internal fun DrawScope.check() { drawCircle(Light.cared.copy(alpha = .18f), 50f, Offset(50f, 50f)); drawPath(d("M31 52L45 66L70 37"), Light.cared, style = Stroke(8f, cap = StrokeCap.Round, join = StrokeJoin.Round)) }
/** For the large widget: a ring for each organ, filled by today's care, with its name below. */
internal fun ringsPicture(c: android.content.Context, list: List<app.medsis.rules.UOrgan>, places: Int = 4): android.graphics.Bitmap = drawn(places * 64 * 3, 70 * 3) { scale(3f, 3f, Offset.Zero) { list.forEachIndexed { i, o ->
    val x = i * 64f + 32
    drawCircle(Color(0xFF12B8B0).copy(alpha = .16f), 25f, Offset(x, 26f))
    val green = Color(c.getColor(app.medsis.phone.R.color.cared))
    if (o.care > 0) drawArc(green, -90f, 360 * o.care, false, Offset(x - 23.5f, 2.5f), Size(47f, 47f), style = Stroke(3.2f, cap = StrokeCap.Round))
    drawContext.canvas.run { save(); translate(x - 15, 11f); androidx.compose.ui.graphics.drawscope.CanvasDrawScope().draw(androidx.compose.ui.unit.Density(1f), androidx.compose.ui.unit.LayoutDirection.Ltr, this, Size(30f, 30f)) { alone(o.organ!!, inkOf(o)) }; restore() }
    drawContext.canvas.nativeCanvas.drawText(tr(SHORT[o.organ] ?: o.organ!!.label), x, 65f, android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { typeface = c.resources.getFont(app.medsis.phone.R.font.rethink_sans); textSize = 11f; textAlign = android.graphics.Paint.Align.CENTER; color = c.getColor(app.medsis.phone.R.color.ink2) })
} } }
/** Troubles, shown on the same figure as everywhere: the part of the body it is about, with what hurts marked. */
@Composable fun Feeling(id: String, size: Dp = 64.dp) {
    val k = colours
    if (id in FACES) return Canvas(Modifier.size(size)) { on100 { face(id) } }
    val b = LocalShell.current.now.build
    Box(Modifier.size(size).clip(RoundedCornerShape(size * .28f)).background(k.wash)) {
        Canvas(Modifier.fillMaxSize()) { when (id) {
            "chest" -> region(b, 52f, 52f, 96f, listOf(Organ.HEART), listOf(Offset(107f, 112f) to 24f))
            "breath" -> region(b, 52f, 52f, 96f, listOf(Organ.LUNGS))
            "stomach" -> region(b, 56f, 112f, 88f, emptyList(), listOf(Offset(103f, 148f) to 20f))
            "feet" -> region(b, 62f, 328f, 76f, listOf(Organ.FEET), listOf(Offset(83f, 372f) to 12f, Offset(117f, 372f) to 12f))
            else -> region(b, 66f, -2f, 68f, emptyList(), if (id == "fever") listOf(Offset(100f, 24f) to 24f) else if (id == "dizzy") listOf(Offset(100f, 16f) to 15f) else emptyList())
        } }
        val mark = when (id) { "fever" -> Icons.heat; "dizzy" -> Icons.spin; "tired" -> Icons.moon; else -> null }
        if (mark != null) Box(Modifier.align(Alignment.BottomEnd).padding(size * .06f).size(size * .34f).background(k.raised, CircleShape), Alignment.Center) { Icon(mark, null, Modifier.size(size * .22f), tint = k.coral) }
    }
}

/** A picture that is a button, with one or two words below. */
@Composable fun Picture(label: String, modifier: Modifier = Modifier, on: Boolean = false, back: Color = colours.raised, ink: Color = colours.ink, count: Int = 0, go: () -> Unit, art: @Composable () -> Unit) {
    val press = remember { MutableInteractionSource() }
    val down by press.collectIsPressedAsState()
    val s by animateFloatAsState(if (down) .97f else 1f, spring(.8f, Spring.StiffnessMedium), label = "press")
    val edge by animateColorAsState(if (on) colours.teal.copy(alpha = .26f).compositeOver(colours.raised) else back, label = "back")
    Box(modifier.fillMaxHeight().scale(s)) {
        Column(Modifier.fillMaxWidth().fillMaxHeight().soft(RoundedCornerShape(20.dp)).clip(RoundedCornerShape(20.dp)).background(edge).clickable(press, null, role = Role.Button, onClick = go).padding(horizontal = 6.dp, vertical = 12.dp), Arrangement.spacedBy(8.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) { art(); Text(label, style = Type.smallStrong, color = ink, textAlign = TextAlign.Center) }
        if (count > 0) Text("$count", Modifier.align(Alignment.TopEnd).padding(top = 8.dp, end = 11.dp), style = Type.smallStrong, color = colours.ink2)
    }
}
/** A round button with a picture and no words. What it does is told to anyone who can't see it. */
@Composable fun Round(icon: ImageVector, says: String, main: Boolean = true, size: Dp = 56.dp, go: () -> Unit) {
    val press = remember { MutableInteractionSource() }
    val down by press.collectIsPressedAsState()
    val s by animateFloatAsState(if (down) .93f else 1f, spring(.7f, Spring.StiffnessMedium), label = "press")
    Box(Modifier.size(size).scale(s).clip(CircleShape).background(if (main) warmMain() else SolidColor(colours.wash)).clickable(press, null, onClick = go).clearAndSetSemantics { contentDescription = tr(says); role = Role.Button; onClick { go(); true } }, Alignment.Center) { Icon(icon, null, Modifier.size(size * .42f), tint = if (main) colours.onMain else colours.ink2) }
}
