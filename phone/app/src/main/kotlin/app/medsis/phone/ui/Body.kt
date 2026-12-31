package app.medsis.phone.ui

import app.medsis.rules.tr
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.medsis.phone.Now
import app.medsis.rules.Organ
import app.medsis.rules.care
import app.medsis.rules.green
import app.medsis.rules.UOrgan
import app.medsis.rules.organ
import androidx.compose.ui.graphics.drawscope.Stroke as Line

val Organ.label get() = when (this) { Organ.EYES -> "Eyes"; Organ.THYROID -> "Thyroid"; Organ.LUNGS -> "Lungs"; Organ.HEART -> "Heart"; Organ.LIVER -> "Liver"; Organ.SUGAR -> "Blood sugar"; Organ.FATS -> "Blood vessels"; Organ.KIDNEYS -> "Kidneys"; Organ.FEET -> "Feet"
    Organ.BRAIN -> "Brain"; Organ.EARS -> "Ears"; Organ.TEETH -> "Teeth"; Organ.STOMACH -> "Stomach"; Organ.GUT -> "Bowel"; Organ.GALL -> "Gallbladder"; Organ.SPLEEN -> "Spleen"; Organ.BONES -> "Bones"
    Organ.JOINTS -> "Joints"; Organ.BLOOD -> "Blood"; Organ.BLADDER -> "Bladder"; Organ.PROSTATE -> "Prostate"; Organ.WOMB -> "Womb"; Organ.SKIN -> "Skin"; Organ.NERVES -> "Nerves" }
/** The last real result, which nothing in the game changes: "LDL cholesterol 109 mg/dL, higher than the range on the paper". */
fun Now.result(o: Organ) = spots.find { it.id == o.id }
/** An organ as it is shown, for her own body and for what family sees of it. */
fun Now.look(o: Organ): UOrgan { val g = green(o, goals, day); return (result(o)?.let(::organ) ?: UOrgan(o.id)).copy(done = g.done, of = g.of, care = care(o, goals, day, odd)) }
val UOrgan.organ get() = Organ.entries.find { it.id == id }
/** Everything the Summary knows about, and everything with a goal. */
fun Now.organs() = Organ.entries.filter { result(it) != null || green(it, goals, day).of > 0 }

private val paths = mutableMapOf<String, Path>()
private fun path(d: String) = paths.getOrPut(d) { PathParser().parsePathString(d).toPath() }
private fun DrawScope.mirrored(both: Boolean, draw: DrawScope.() -> Unit) { draw(); if (both) withTransform({ scale(-1f, 1f, Offset(100f, 0f)) }) { draw() } }
private fun line(w: Float) = Line(w, cap = StrokeCap.Round, join = StrokeJoin.Round)

/** The laptop's figure, from styles.css: pale skin, thin lines, and organs in one flat colour each. The body keeps the light colours in every theme. */
private fun over(a: Float) = Light.main.copy(alpha = a).compositeOver(Color.White)
private val skinTone = over(.13f)
private val lineTone = over(.3f)
private val hairTone = over(.5f)
/** What an organ looks like now: red out of range, teal when nothing is judged, as on the laptop. In range is a paler green than there, so that looking after it still shows. Its result, in words, stays as it is. */
internal fun inkOf(o: UOrgan?) = lerp(when (o?.mark) { null -> Light.main; "Inside" -> Light.cared.copy(alpha = .45f).compositeOver(Color.White); else -> Light.red }, Light.cared, o?.care ?: 0f)
/** The figure the papers describe: a woman, a man, or neither when they do not say. */
internal val Now.build get() = buildOf(sex)
internal fun buildOf(sex: String) = when (sex) { "Female" -> WOMAN; "Male" -> MAN; else -> PERSON }
/** The whole silhouette as one shape. */
private val whole = mutableMapOf<Build, Path>()
private fun silhouette(b: Build) = whole.getOrPut(b) {
    val mirror = androidx.compose.ui.graphics.Matrix().apply { translate(200f, 0f); scale(-1f, 1f) }
    b.skin.fold(Path()) { a, d -> val p = path(d); val m = Path().apply { addPath(p); transform(mirror) }; Path.combine(PathOperation.Union, Path.combine(PathOperation.Union, a, p), m) }
}
/** A flat shape with a hard band of light on its left and of shade on its right, `by` wide. No outline and no gradient. */
internal fun DrawScope.lit(p: Path, base: Color, by: Float = p.getBounds().let { minOf(it.width, it.height) * .13f }) {
    drawPath(p, lerp(base, Color.White, .38f))
    clipPath(p) {
        translate(by * .8f, by * .35f) { drawPath(p, base) }
        translate(-by, -by * .3f) { clipPath(p, ClipOp.Difference) { translate(by, by * .3f) { drawPath(p, shade(base)) } } }
    }
}
/** Shade leans to violet, and on yellow and orange to red: never to grey. */
private val SHADE = Color(0xFF3A1488)
private fun shade(c: Color) = if (c.red > c.blue + .4f && c.green > .45f) lerp(c, Color(0xFFE0302E), .42f) else lerp(c, SHADE, .34f)
/** Light in three hard rings. */
internal fun DrawScope.glow(at: Offset, r: Float, c: Color, a: Float) { for (k in listOf(1f, .72f, .45f)) drawCircle(c.copy(alpha = a * .42f), r * k, at) }
private fun DrawScope.hair(d: String?) { if (d != null) mirrored(true) { drawPath(path(d), hairTone) } }
private fun DrawScope.skin(b: Build, head: Boolean = true) {
    if (head) hair(b.behind)
    for ((d, w) in LIMBS) mirrored(true) { drawPath(path(d), skinTone, style = line(w)) }
    drawPath(silhouette(b), skinTone)
}
internal val SORE = Color(0xFFD97F6C)
private fun DrawScope.features(b: Build) { for (d in b.lines) mirrored(true) { drawPath(path(d), lineTone, style = line(.9f)) }; drawPath(path(MIDDLE_LINE), lineTone, style = line(.9f)); hair(b.hair) }
private fun DrawScope.organ(o: Organ, ink: Color) { for (s in PLACES.getValue(o).strokes) mirrored(s.both) {
    val p = path(s.d)
    val tone = when (s.ink) { Ink.FILL, Ink.TUBE -> ink; Ink.SOFT -> lerp(ink, skinTone, .5f); Ink.DEEP -> lerp(ink, Color.Black, .35f); else -> skinTone }
    if (s.ink == Ink.FILL || (s.ink == Ink.SOFT && s.width == 0f)) drawPath(p, tone)
    if (s.width > 0) drawPath(p, tone, style = line(s.width))
} }
/** The figure with these organs in it, back to front. `between` is drawn on the skin and behind the organs. The skin shows as an edge around it all. */
internal fun DrawScope.person(b: Build, organs: Collection<Organ>, between: DrawScope.() -> Unit = {}, ink: (Organ) -> Color) = scale(size.width / 200f, size.height / 400f, Offset.Zero) {
    if (Organ.SKIN in organs) { val edge = ink(Organ.SKIN); for ((d, w) in LIMBS) mirrored(true) { drawPath(path(d), edge, style = line(w + 3.6f)) }; drawPath(silhouette(b), edge, style = line(3.6f)) }
    skin(b); features(b); between()
    for (o in PLACES.keys) if (o in organs) organ(o, ink(o))
}
/** One part of the figure, close up, with organs and sore places marked. `x`, `y` and `w` are on the picture of 200 by 400. */
internal fun DrawScope.region(b: Build, x: Float, y: Float, w: Float, organs: List<Organ>, sore: List<Pair<Offset, Float>> = emptyList()) = withTransform({ scale(size.width / w, size.height / w, Offset.Zero); translate(-x, -y) }) {
    skin(b, y < 40f); features(b)
    for (o in organs) organ(o, SORE)
    for ((at, r) in sore) glow(at, r * 1.15f, SORE, .7f)
}
/** The figure with a few organs looked after, for the tour. */
internal fun DrawScope.cared(a: Float) { skin(PERSON); features(PERSON); val ink = lerp(skinTone, Light.cared, a); for (o in listOf(Organ.LUNGS, Organ.KIDNEYS, Organ.HEART)) organ(o, ink) }
private fun DrawScope.body(b: Build, list: List<UOrgan>, between: DrawScope.() -> Unit = {}, ink: (Organ) -> Color) = person(b, list.mapNotNull { it.organ }, between, ink)
private val bounds = mutableMapOf<Organ, androidx.compose.ui.geometry.Rect>()
/** One organ alone, cut out of the figure and as large as fits. Of a long one only its beginning. */
internal fun DrawScope.alone(o: Organ, ink: Color) {
    val r = bounds.getOrPut(o) { PLACES.getValue(o).strokes.flatMap { s -> val b = path(s.d).getBounds(); if (s.both) listOf(b, androidx.compose.ui.geometry.Rect(200 - b.right, b.top, 200 - b.left, b.bottom)) else listOf(b) }.reduceOrNull { a, b -> androidx.compose.ui.geometry.Rect(minOf(a.left, b.left), minOf(a.top, b.top), maxOf(a.right, b.right), maxOf(a.bottom, b.bottom)) } ?: androidx.compose.ui.geometry.Rect(0f, 0f, 200f, 400f) }
    val long = r.height > r.width * 2
    val w = (if (long) r.width else maxOf(r.width, r.height)) * 1.14f
    val top = if (long) r.top - w * .05f else r.center.y - w / 2
    withTransform({ clipRect(); scale(size.width / w, size.height / w, Offset.Zero); translate(-(r.center.x - w / 2), -top) }) { organ(o, ink) }
}
@Composable private fun Figure(b: Build, list: List<UOrgan>, modifier: Modifier, between: DrawScope.() -> Unit = {}) {
    // The phone's "remove animations" setting is respected by Compose.
    val shown = Organ.entries.associateWith { o -> animateColorAsState(inkOf(list.find { it.id == o.id }), tween(900), label = o.label) }
    Canvas(modifier) { body(b, list, between) { shown.getValue(it).value } }
}

@Composable fun Body(now: Now, modifier: Modifier = Modifier, open: (Organ) -> Unit) = Body(now.build, now.organs().map(now::look), modifier, open)
/** The body, and beside it what is known about each organ and what is done for it today. With very large letters the words go below. */
@Composable internal fun Body(b: Build, list: List<UOrgan>, modifier: Modifier = Modifier, open: (Organ) -> Unit) {
    val organs = list.filter { it.organ != null }.sortedBy { PLACES.getValue(it.organ!!).y }
    val (left, right) = organs.partition { PLACES.getValue(it.organ!!).left }
    if (LocalDensity.current.fontScale > 1.3f) Column(modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        Figure(b, list, Modifier.size(140.dp, 280.dp))
        for (o in organs) Label(o, TextAlign.Start, Modifier.fillMaxWidth(), open)
    } else BoxWithConstraints(modifier.fillMaxWidth()) {
      // As large as the screen allows: what to do now stays in sight below, and each side keeps room for its words. The person fills only the middle of the picture, so the words may stand over its empty edges.
      val high = minOf(LocalConfiguration.current.screenHeightDp.dp * .45f, (maxWidth - 176.dp) / .39f).coerceAtLeast(284.dp)
      val ends = remember { androidx.compose.runtime.mutableStateMapOf<Organ, Offset>() } // where the words of each organ end, towards the body
      var figure by remember { androidx.compose.runtime.mutableStateOf(androidx.compose.ui.geometry.Rect.Zero) }
      val at = { o: Organ, p: Offset -> ends[o] = p }
      // A thin line from each value to its organ, on the skin and behind the organs, as on the laptop. It draws itself once.
      val drawn = remember { androidx.compose.animation.core.Animatable(0f) }
      androidx.compose.runtime.LaunchedEffect(Unit) { drawn.animateTo(1f, tween(900, 250)) }
      val line = if (colours.dark) Dark.main.copy(alpha = .55f) else Light.main.copy(alpha = .28f)
      Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min).heightIn(min = high + 8.dp), Arrangement.Center, Alignment.CenterVertically) {
        Column(Modifier.weight(1f).fillMaxHeight(), Arrangement.SpaceEvenly, Alignment.End) { for (o in left) Label(o, TextAlign.End, Modifier, open, at) }
        Figure(b, list, Modifier.width(high * .39f).requiredSize(high / 2, high).onGloballyPositioned { val p = it.positionInRoot(); figure = androidx.compose.ui.geometry.Rect(p, androidx.compose.ui.geometry.Size(it.size.width.toFloat(), it.size.height.toFloat())) }) { if (figure.width > 0) for (o in organs) { val from = (ends[o.organ!!] ?: continue) - figure.topLeft; leader(from * (200f / figure.width), 200f / figure.width * density, o.organ!!, line, drawn.value) } }
        Column(Modifier.weight(1f).fillMaxHeight(), Arrangement.SpaceEvenly, Alignment.Start) { for (o in right) Label(o, TextAlign.Start, Modifier, open, at) }
      }
    }
}
/** First level, then slanting to the organ. Measured on the picture of 200 by 400; `dp` is one dp there. */
private fun DrawScope.leader(from: Offset, dp: Float, o: Organ, colour: Color, part: Float) {
    val place = PLACES.getValue(o)
    val to = Offset(place.x, place.y)
    val side = if (place.left) 1 else -1
    val start = from + Offset(side * 4 * dp, 0f)
    val knee = Offset(start.x + side * minOf(12 * dp, kotlin.math.abs(to.x - start.x) / 2), start.y)
    val a = (knee - start).getDistance(); val b = (to - knee).getDistance(); val gone = (a + b) * part
    if (gone <= 0) return
    // One path, so the corner is not darker than the rest.
    drawPath(Path().apply { moveTo(start.x, start.y); if (gone <= a) lineTo(start.x + side * gone, start.y) else { lineTo(knee.x, knee.y); val p = androidx.compose.ui.geometry.lerp(knee, to, ((gone - a) / b.coerceAtLeast(1f)).coerceAtMost(1f)); lineTo(p.x, p.y) } }, colour, style = line(1.2f * dp))
}
/** Today's progress: a dash for each goal, green when it is done. */
@Composable private fun Dots(s: UOrgan) = Row(Modifier.padding(top = 3.dp), Arrangement.spacedBy(3.dp), Alignment.CenterVertically) {
    for (i in 0 until s.of) { val c by animateColorAsState(if (i < s.done) colours.cared else colours.cared.copy(alpha = .22f), tween(500), label = "dot"); Box(Modifier.size(width = 10.dp, height = 3.dp).background(c, CircleShape)) }
}
internal val SHORT = mapOf(Organ.HEART to "Pressure", Organ.SUGAR to "Sugar", Organ.FATS to "Cholesterol")
/** Only what is needed at a glance: a short name, an arrow, the number and its unit below, and today's progress. The rest is one tap away. `at` tells where the line to the organ begins. */
@Composable private fun Label(x: UOrgan, align: TextAlign, modifier: Modifier, open: (Organ) -> Unit, at: (Organ, Offset) -> Unit = { _, _ -> }) {
    val o = x.organ!!
    val todo = if (x.of == 0) "nothing to do" else "${x.done} of ${x.of} done today"
    // Level with the number, or with the name where there is none, at the side of the body.
    fun Modifier.begins() = onGloballyPositioned { val p = it.positionInRoot(); at(o, Offset(p.x + if (align == TextAlign.End) it.size.width else 0, p.y + it.size.height / 2f)) }
    Column(
        modifier.clip(RoundedCornerShape(12.dp)).clickable { open(o) }.heightIn(min = 48.dp).padding(horizontal = 3.dp, vertical = 2.dp)
            .clearAndSetSemantics { contentDescription = tr("${o.label}, $todo" + if (x.value.isNotEmpty()) ". ${x.label}: ${x.value}${if (x.odd) ", ${x.mark!!.lowercase()} than the range on the paper" else if (x.mark != null) ", in range" else ""}" else ""); onClick("See more") { open(o); true } },
        Arrangement.Center, if (align == TextAlign.End) Alignment.End else Alignment.Start,
    ) {
        val none = x.number.isEmpty()
        Row(if (none) Modifier.begins() else Modifier, Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
            Text(SHORT[o] ?: o.label, style = Type.small, color = colours.ink2, textAlign = align, maxLines = 1)
            if (x.mark != null) Text(if (!x.odd) "✓" else if (x.mark == "Higher") "↑" else "↓", style = Type.smallStrong, color = if (x.odd) colours.red else colours.cared)
        }
        if (!none) {
            Text(x.number, Modifier.begins(), style = Type.title, color = colours.ink, maxLines = 1)
            if (x.unit.isNotEmpty()) Text(x.unit, style = Type.small.copy(fontSize = androidx.compose.ui.unit.TextUnit(12f, androidx.compose.ui.unit.TextUnitType.Sp), lineHeight = androidx.compose.ui.unit.TextUnit(14f, androidx.compose.ui.unit.TextUnitType.Sp)), color = colours.ink2, maxLines = 1)
        }
        if (x.of > 0) Dots(x)
    }
}
/** The bare body for pointing at, with the chosen place lit. Only what lies on the skin is coloured. */
internal fun DrawScope.figure(b: Build, front: Boolean, back: String, chosen: Path?) = scale(size.width / 200f, size.height / 400f, Offset.Zero) {
    skin(b)
    if (chosen != null) drawPath(Path.combine(PathOperation.Intersect, silhouette(b), chosen), SORE.copy(alpha = .95f))
    if (front) features(b) else { drawPath(path(back), lineTone, style = line(1.1f)); hair(b.back) }
}
