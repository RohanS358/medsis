package app.medsis.phone.ui

import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** A flat piece of a picture on 320 by 200. `w` 0: filled, otherwise a line that wide. */
private class Bit(val d: String, c: Long, val w: Float) { val ink = Color(c); val path by lazy { d(d) } }
/** Each picture in groups, which arrive one just after the other. The same pieces are in phone/ui.html. */
private val ART: Map<String, List<List<Bit>>> by lazy { mapOf(
    "papers" to listOf(listOf(Bit("M75.7 52.1L130 38.6A8 8 0 0 1 139.7 44.4L158.1 118.2A8 8 0 0 1 152.3 127.9L98 141.4A8 8 0 0 1 88.3 135.6L69.9 61.8A8 8 0 0 1 75.7 52.1z", 0xFFFFFFFF, 0f), Bit("M124.2 40L130 38.6A8 8 0 0 1 139.7 44.4L158.1 118.2A8 8 0 0 1 152.3 127.9L146.5 129.3z", 0xFFE6F1F0, 0f), Bit("M84.4 62.3L101.9 58A4 4 0 0 1 106.7 60.9L106.7 60.9A4 4 0 0 1 103.8 65.7L86.4 70.1A4 4 0 0 1 81.5 67.2L81.5 67.2A4 4 0 0 1 84.4 62.3z", 0xFF12B8B0, 0f), Bit("M87.8 80L122.7 71.3A3 3 0 0 1 126.4 73.5L126.4 73.5A3 3 0 0 1 124.2 77.2L89.3 85.9A3 3 0 0 1 85.6 83.7L85.6 83.7A3 3 0 0 1 87.8 80z", 0xFFC5D9D8, 0f), Bit("M90.7 91.7L119.8 84.4A3 3 0 0 1 123.5 86.6L123.5 86.6A3 3 0 0 1 121.3 90.2L92.2 97.5A3 3 0 0 1 88.5 95.3L88.5 95.3A3 3 0 0 1 90.7 91.7z", 0xFFC5D9D8, 0f), Bit("M96.5 115L129.5 106.7A3 3 0 0 1 133.1 108.9L133.1 108.9A3 3 0 0 1 131 112.6L98 120.8A3 3 0 0 1 94.3 118.6L94.3 118.6A3 3 0 0 1 96.5 115z", 0xFFC5D9D8, 0f), Bit("M99.4 126.6L120.8 121.3A3 3 0 0 1 124.4 123.5L124.4 123.5A3 3 0 0 1 122.2 127.1L100.9 132.4A3 3 0 0 1 97.2 130.3L97.2 130.3A3 3 0 0 1 99.4 126.6z", 0xFFC5D9D8, 0f)), listOf(Bit("M190 38.6L244.3 52.1A8 8 0 0 1 250.1 61.8L231.7 135.6A8 8 0 0 1 222 141.4L167.7 127.9A8 8 0 0 1 161.9 118.2L180.3 44.4A8 8 0 0 1 190 38.6z", 0xFFFFFFFF, 0f), Bit("M238.5 50.7L244.3 52.1A8 8 0 0 1 250.1 61.8L231.7 135.6A8 8 0 0 1 222 141.4L216.2 140z", 0xFFE6F1F0, 0f), Bit("M192.9 51.7L210.3 56A4 4 0 0 1 213.3 60.9L213.3 60.9A4 4 0 0 1 208.4 63.8L190.9 59.5A4 4 0 0 1 188 54.6L188 54.6A4 4 0 0 1 192.9 51.7z", 0xFF12B8B0, 0f), Bit("M187.6 68.9L222.5 77.6A3 3 0 0 1 224.7 81.3L224.7 81.3A3 3 0 0 1 221 83.4L186.1 74.7A3 3 0 0 1 183.9 71.1L183.9 71.1A3 3 0 0 1 187.6 68.9z", 0xFFC5D9D8, 0f), Bit("M184.7 80.6L213.8 87.8A3 3 0 0 1 215.9 91.4L215.9 91.4A3 3 0 0 1 212.3 93.6L183.2 86.4A3 3 0 0 1 181 82.7L181 82.7A3 3 0 0 1 184.7 80.6z", 0xFFC5D9D8, 0f), Bit("M178.8 103.8L211.8 112.1A3 3 0 0 1 214 115.7L214 115.7A3 3 0 0 1 210.4 117.9L177.4 109.7A3 3 0 0 1 175.2 106L175.2 106A3 3 0 0 1 178.8 103.8z", 0xFFC5D9D8, 0f), Bit("M175.9 115.5L197.3 120.8A3 3 0 0 1 199.5 124.4L199.5 124.4A3 3 0 0 1 195.8 126.6L174.5 121.3A3 3 0 0 1 172.3 117.7L172.3 117.7A3 3 0 0 1 175.9 115.5z", 0xFFC5D9D8, 0f)), listOf(Bit("M132 36L188 36A8 8 0 0 1 196 44L196 120A8 8 0 0 1 188 128L132 128A8 8 0 0 1 124 120L124 44A8 8 0 0 1 132 36z", 0xFFFFFFFF, 0f), Bit("M182 36L188 36A8 8 0 0 1 196 44L196 120A8 8 0 0 1 188 128L182 128z", 0xFFE6F1F0, 0f), Bit("M138 48L156 48A4 4 0 0 1 160 52L160 52A4 4 0 0 1 156 56L138 56A4 4 0 0 1 134 52L134 52A4 4 0 0 1 138 48z", 0xFF12B8B0, 0f), Bit("M137 66L173 66A3 3 0 0 1 176 69L176 69A3 3 0 0 1 173 72L137 72A3 3 0 0 1 134 69L134 69A3 3 0 0 1 137 66z", 0xFFC5D9D8, 0f), Bit("M137 78L167 78A3 3 0 0 1 170 81L170 81A3 3 0 0 1 167 84L137 84A3 3 0 0 1 134 81L134 81A3 3 0 0 1 137 78z", 0xFFC5D9D8, 0f), Bit("M137 90L175 90A3 3 0 0 1 178 93L178 93A3 3 0 0 1 175 96L137 96A3 3 0 0 1 134 93L134 93A3 3 0 0 1 137 90z", 0xFFF0A81C, 0f), Bit("M137 102L171 102A3 3 0 0 1 174 105L174 105A3 3 0 0 1 171 108L137 108A3 3 0 0 1 134 105L134 105A3 3 0 0 1 137 102z", 0xFFC5D9D8, 0f), Bit("M137 114L159 114A3 3 0 0 1 162 117L162 117A3 3 0 0 1 159 120L137 120A3 3 0 0 1 134 117L134 117A3 3 0 0 1 137 114z", 0xFFC5D9D8, 0f)), listOf(Bit("M70 104L122 104L134 118L250 118A10 10 0 0 1 260 128L260 172A10 10 0 0 1 250 182L70 182A10 10 0 0 1 60 172L60 114A10 10 0 0 1 70 104z", 0xFF12B8B0, 0f), Bit("M236 118L250 118A10 10 0 0 1 260 128L260 172A10 10 0 0 1 250 182L236 182z", 0xFF0D8A84, 0f), Bit("M74 130L74 160", 0xFF9FE0DC, 5f))),
    "goals" to listOf(emptyList(), listOf(Bit("M30 44L84 44A14 14 0 0 1 98 58L98 122A14 14 0 0 1 84 136L30 136A14 14 0 0 1 16 122L16 58A14 14 0 0 1 30 44z", 0xFFFFFFFF, 0f), Bit("M25 64A9 9 0 0 1 43 64A9 9 0 0 1 25 64z", 0xFF23853A, 0f), Bit("M30 64L33 67.5L38.5 60.5", 0xFFFFFFFF, 2.8f), Bit("M53 61L81 61A3 3 0 0 1 84 64L84 64A3 3 0 0 1 81 67L53 67A3 3 0 0 1 50 64L50 64A3 3 0 0 1 53 61z", 0xFFC5D9D8, 0f), Bit("M25 90A9 9 0 0 1 43 90A9 9 0 0 1 25 90z", 0xFF23853A, 0f), Bit("M30 90L33 93.5L38.5 86.5", 0xFFFFFFFF, 2.8f), Bit("M53 87L85 87A3 3 0 0 1 88 90L88 90A3 3 0 0 1 85 93L53 93A3 3 0 0 1 50 90L50 90A3 3 0 0 1 53 87z", 0xFFC5D9D8, 0f), Bit("M25 116A9 9 0 0 1 43 116A9 9 0 0 1 25 116z", 0xFF23853A, 0f), Bit("M30 116L33 119.5L38.5 112.5", 0xFFFFFFFF, 2.8f), Bit("M53 113L75 113A3 3 0 0 1 78 116L78 116A3 3 0 0 1 75 119L53 119A3 3 0 0 1 50 116L50 116A3 3 0 0 1 53 113z", 0xFFC5D9D8, 0f)), listOf(Bit("M228 90A34 34 0 0 1 296 90A34 34 0 0 1 228 90z", 0xFFFFFFFF, 0f), Bit("M262 64A26 26 0 1 1 236.5 85", 0xFF23853A, 8f), Bit("M250 90L259 99L275 81", 0xFF23853A, 7f))),
    "meds" to listOf(listOf(Bit("M90 158L80 174M150 158L160 174", 0xFF195A5F, 9f), Bit("M60 106A60 60 0 0 1 180 106A60 60 0 0 1 60 106z", 0xFF195A5F, 0f), Bit("M73 106A47 47 0 0 1 167 106A47 47 0 0 1 73 106z", 0xFFFFFFFF, 0f), Bit("M120 59A47 47 0 0 1 120 153z", 0xFFE6F1F0, 0f), Bit("M120 74L120 106L140 119", 0xFF195A5F, 7f), Bit("M114 106A6 6 0 0 1 126 106A6 6 0 0 1 114 106z", 0xFFF0A81C, 0f)), listOf(Bit("M70 58A22 22 0 0 1 102 38z", 0xFFF0A81C, 0f), Bit("M170 58A22 22 0 0 0 138 38z", 0xFFF0A81C, 0f)), listOf(Bit("M212 76L254 76A6 6 0 0 1 260 82L260 90A6 6 0 0 1 254 96L212 96A6 6 0 0 1 206 90L206 82A6 6 0 0 1 212 76z", 0xFF195A5F, 0f), Bit("M208 100L258 100A10 10 0 0 1 268 110L268 166A10 10 0 0 1 258 176L208 176A10 10 0 0 1 198 166L198 110A10 10 0 0 1 208 100z", 0xFF12B8B0, 0f), Bit("M246 100L258 100A10 10 0 0 1 268 110L268 166A10 10 0 0 1 258 176L246 176z", 0xFF0D8A84, 0f), Bit("M198 118L268 118L268 152L198 152z", 0xFFFFFFFF, 0f), Bit("M211 126L245 126A3 3 0 0 1 248 129L248 129A3 3 0 0 1 245 132L211 132A3 3 0 0 1 208 129L208 129A3 3 0 0 1 211 126z", 0xFFC5D9D8, 0f), Bit("M211 138L233 138A3 3 0 0 1 236 141L236 141A3 3 0 0 1 233 144L211 144A3 3 0 0 1 208 141L208 141A3 3 0 0 1 211 138z", 0xFFC5D9D8, 0f)), listOf(Bit("M46 82Q37 106 46 130M31 74Q17 106 31 138", 0xFFF0A81C, 6f))),
    "unwell" to listOf(listOf(Bit("M104 60Q84 100 104 140M82 46Q50 100 82 154M216 60Q236 100 216 140M238 46Q270 100 238 154", 0xFFE58A7C, 8f)), listOf(Bit("M134 18L186 18A16 16 0 0 1 202 34L202 166A16 16 0 0 1 186 182L134 182A16 16 0 0 1 118 166L118 34A16 16 0 0 1 134 18z", 0xFF195A5F, 0f), Bit("M134 28L186 28A9 9 0 0 1 195 37L195 163A9 9 0 0 1 186 172L134 172A9 9 0 0 1 125 163L125 37A9 9 0 0 1 134 28z", 0xFFFFFFFF, 0f), Bit("M176 28L186 28A9 9 0 0 1 195 37L195 163A9 9 0 0 1 186 172L176 172z", 0xFFE6F1F0, 0f)), listOf(Bit("M138 132A22 22 0 0 1 182 132A22 22 0 0 1 138 132z", 0xFFC93A3D, 0f), Bit("M160 110A22 22 0 0 1 160 154z", 0xFFA42528, 0f), Bit("M151 123q3 -3 5 0l2 4l-3 3q2 5 7 7l3 -3l4 2q3 2 0 5q-5 4 -13 -3t-5 -15z", 0xFFFFFFFF, 0f))),
    "yours" to listOf(listOf(Bit("M134 18L186 18A16 16 0 0 1 202 34L202 166A16 16 0 0 1 186 182L134 182A16 16 0 0 1 118 166L118 34A16 16 0 0 1 134 18z", 0xFF195A5F, 0f), Bit("M134 28L186 28A9 9 0 0 1 195 37L195 163A9 9 0 0 1 186 172L134 172A9 9 0 0 1 125 163L125 37A9 9 0 0 1 134 28z", 0xFFFFFFFF, 0f), Bit("M176 28L186 28A9 9 0 0 1 195 37L195 163A9 9 0 0 1 186 172L176 172z", 0xFFE6F1F0, 0f)), listOf(Bit("M146 92L146 83A14 14 0 0 1 174 83L174 92", 0xFF195A5F, 7f), Bit("M146 90L174 90A8 8 0 0 1 182 98L182 116A8 8 0 0 1 174 124L146 124A8 8 0 0 1 138 116L138 98A8 8 0 0 1 146 90z", 0xFFF0A81C, 0f), Bit("M160 90L174 90A8 8 0 0 1 182 98L182 116A8 8 0 0 1 174 124L160 124z", 0xFFD18D0B, 0f), Bit("M155.5 105A4.5 4.5 0 0 1 164.5 105A4.5 4.5 0 0 1 155.5 105z", 0xFF195A5F, 0f), Bit("M160 106L160 114", 0xFF195A5F, 4f)), listOf(Bit("M45 76A13 13 0 0 1 71 76A13 13 0 0 1 45 76z", 0xFF12B8B0, 0f), Bit("M58 63A13 13 0 0 1 58 89z", 0xFF0D8A84, 0f), Bit("M34 122A24 26 0 0 1 82 122A5 5 0 0 1 77 127L39 127A5 5 0 0 1 34 122z", 0xFF12B8B0, 0f), Bit("M58 96A24 26 0 0 1 82 122A5 5 0 0 1 77 127L58 127z", 0xFF0D8A84, 0f)), listOf(Bit("M249 76A13 13 0 0 1 275 76A13 13 0 0 1 249 76z", 0xFF12B8B0, 0f), Bit("M262 63A13 13 0 0 1 262 89z", 0xFF0D8A84, 0f), Bit("M238 122A24 26 0 0 1 286 122A5 5 0 0 1 281 127L243 127A5 5 0 0 1 238 122z", 0xFF12B8B0, 0f), Bit("M262 96A24 26 0 0 1 286 122A5 5 0 0 1 281 127L262 127z", 0xFF0D8A84, 0f))),
) }
private class Step(val art: String, val title: String, val text: String, val icon: ImageVector, val place: String, val back: Long, val disc: Long)
private val STEPS = listOf(
    Step("papers", "Give me your papers", "Reports, prescriptions, hospital letters. I put them in order.", Icons.file, "Papers", 0xFFDFF4F2, 0xFFC4EBE8),
    Step("goals", "A little care each day", "It turns green as you look after it. Good days make a streak.", Icons.home, "Today", 0xFFDFF4F2, 0xFFC4EBE8),
    Step("meds", "I remind you of your meds", "You choose the times. It rings until you answer.", Icons.bell, "Reminders", 0xFFFDEECB, 0xFFFBDF9F),
    Step("unwell", "Not feeling well?", "Tell me. If it is dangerous, I show you who to call.", Icons.home, "Today", 0xFFFBE4DF, 0xFFF6CDC5),
    Step("yours", "It stays yours", "All is locked on this phone. Your family sees only what you choose.", Icons.people, "Family", 0xFFFDEECB, 0xFFFBDF9F),
)
@Composable private fun TourPicture(s: Step, number: String) {
    val t = remember { Animatable(0f) }
    LaunchedEffect(Unit) { t.animateTo(1f, tween(800, easing = LinearEasing)) }
    val measure = rememberTextMeasurer()
    Canvas(Modifier.fillMaxWidth().aspectRatio(1.6f).clipToBounds().background(Color(s.back))) { withTransform({ scale(size.width / 320, size.height / 200, Offset.Zero) }) {
        drawCircle(Color(s.disc), 92f, Offset(160f, 112f))
        ART.getValue(s.art).forEachIndexed { i, bits ->
            val p = FastOutSlowInEasing.transform(((t.value * 800 - i * 90) / 440).coerceIn(0f, 1f))
            withTransform({ translate(0f, 14 * (1 - p)) }) {
                if (s.art == "goals" && i == 0) withTransform({ translate(101f, 6f); scale(.95f, .95f, Offset.Zero); translate(-38f, -2f) }) { cared(p) }
                for (b in bits) drawPath(b.path, b.ink, p, if (b.w > 0) Stroke(b.w, cap = StrokeCap.Round, join = StrokeJoin.Round) else androidx.compose.ui.graphics.drawscope.Fill)
                if (s.art == "unwell" && i == 1) { val l = measure.measure(number.take(4), TextStyle(Color(0xFF195A5F), (30 / fontScale / density).sp, FontWeight(700))); drawText(l, topLeft = Offset(160 - l.size.width / 2f, 72 - l.size.height / 2f), alpha = p) }
            }
        }
    } }
}
/** What Medsis can do, one thing at a time, as on the laptop (Tour.tsx). */
@Composable fun TourCard(name: String, number: String, close: () -> Unit) {
    var at by rememberSaveable { mutableIntStateOf(0) }
    val last = at == STEPS.lastIndex
    Surface(Modifier.padding(16.dp).widthIn(max = 460.dp).fillMaxWidth(), RoundedCornerShape(28.dp), colours.raised, colours.ink) { Column {
        AnimatedContent(at, Modifier.weight(1f, false).verticalScroll(rememberScrollState()), transitionSpec = { val side = if (targetState > initialState) 1 else -1; (fadeIn(tween(240, 60)) + slideInHorizontally(tween(300)) { it / 8 * side }) togetherWith fadeOut(tween(120)) using SizeTransform(clip = false) }, label = "tour") { i -> val s = STEPS[i]; Column(horizontalAlignment = Alignment.CenterHorizontally) {
            TourPicture(s, number)
            Column(Modifier.padding(start = 20.dp, end = 20.dp, top = 18.dp).semantics { liveRegion = LiveRegionMode.Polite }, Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally) {
                Text(if (i == 0) "Hello, $name. This is what I can do." else if (i == STEPS.lastIndex) "You can see this again in Settings." else "${i + 1} of ${STEPS.size}", style = Type.small, color = colours.ink3, textAlign = TextAlign.Center)
                Text(s.title, Modifier.semantics { heading() }, style = Type.big.copy(fontSize = 24.sp, lineHeight = 30.sp), textAlign = TextAlign.Center)
                Text(s.text, Modifier.heightIn(min = 72.dp), style = Type.text, color = colours.ink2, textAlign = TextAlign.Center)
                Row(Modifier.background(colours.wash, CircleShape).padding(horizontal = 14.dp, vertical = 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) { Small("You find it here:"); Icon(s.icon, null, Modifier.size(18.dp), tint = colours.main); Text(s.place, style = Type.smallStrong) }
            }
        } }
        Row(Modifier.fillMaxWidth().padding(vertical = 14.dp), Arrangement.spacedBy(7.dp, Alignment.CenterHorizontally)) { for (i in STEPS.indices) { val w by animateDpAsState(if (i == at) 24.dp else 8.dp, label = "dot"); Box(Modifier.size(w, 8.dp).background(if (i == at) colours.main else colours.main.copy(alpha = .22f), CircleShape)) } }
        Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, bottom = 20.dp).height(IntrinsicSize.Min), Arrangement.spacedBy(10.dp)) {
            Big(if (at == 0) "Skip the tour" else "Back", Modifier.weight(1f).fillMaxHeight(), main = false) { if (at == 0) close() else at-- }
            Big(if (last) "Let's start" else "Next", Modifier.weight(1f).fillMaxHeight()) { if (last) close() else at++ }
        }
    } }
}
