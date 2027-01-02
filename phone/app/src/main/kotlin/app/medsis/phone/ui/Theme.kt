package app.medsis.phone.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import app.medsis.phone.R

/** The laptop's colours, from src/renderer/src/styles.css. `cared` is the green of an organ looked after today. */
class Colours(
    val page: Color, val side: Color, val raised: Color, val ink: Color, val ink2: Color, val ink3: Color, val line: Color, val wash: Color, val main: Color, val onMain: Color, val teal: Color,
    val coral: Color, val red: Color, val redWash: Color, val amber: Color, val amberWash: Color, val info: Color, val infoWash: Color, val cared: Color, val dark: Boolean = false,
)
internal val Light = Colours(
    page = Color(0xFFF5F2E9), side = Color(0xFFEDE7DA), raised = Color.White, ink = Color(0xFF102E30), ink2 = Color(0xFF41595A), ink3 = Color(0xFF4E6364), line = Color(0x26195A5F), wash = Color(0x0F195A5F), main = Color(0xFF195A5F), onMain = Color.White, teal = Color(0xFF12B8B0),
    coral = Color(0xFF9A4633), red = Color(0xFFA42528), redWash = Color(0x17DC3C3D), amber = Color(0xFF7D5202), amberWash = Color(0x21FBB315), info = Color(0xFF2B6CA8), infoWash = Color(0x142B6CA8), cared = Color(0xFF23853A),
)
internal val Dark = Colours(
    page = Color(0xFF0F2628), side = Color(0xFF143134), raised = Color(0xFF17383B), ink = Color(0xFFF3EDE6), ink2 = Color(0xFFC3D0CE), ink3 = Color(0xFFA8BCBB), line = Color(0x1FF3EDE6), wash = Color(0x0FF3EDE6), main = Color(0xFF12B8B0), onMain = Color(0xFF0B2B2D), teal = Color(0xFF12B8B0),
    coral = Color(0xFFF0AB9B), red = Color(0xFFF79A9B), redWash = Color(0x33DC3C3D), amber = Color(0xFFF0B429), amberWash = Color(0x1AFBB315), info = Color(0xFF8FC1EE), infoWash = Color(0x1F8FC1EE), cared = Color(0xFF6FD072), dark = true,
)
private fun between(a: Colours, b: Colours, t: Float): Colours { if (t == 0f) return a; if (t == 1f) return b; fun m(f: (Colours) -> Color) = androidx.compose.ui.graphics.lerp(f(a), f(b), t)
    return Colours(m { it.page }, m { it.side }, m { it.raised }, m { it.ink }, m { it.ink2 }, m { it.ink3 }, m { it.line }, m { it.wash }, m { it.main }, m { it.onMain }, m { it.teal }, m { it.coral }, m { it.red }, m { it.redWash }, m { it.amber }, m { it.amberWash }, m { it.info }, m { it.infoWash }, m { it.cared }, t > .5f) }
/** On something wholly green: every ink is the one that can be read on it. */
private fun Colours.onGreen() = Colours(page, side, raised, onMain, onMain, onMain, onMain.copy(alpha = .3f), onMain.copy(alpha = .2f), onMain, cared, teal, onMain, onMain, redWash, onMain, amberWash, onMain, infoWash, onMain, dark)
@Composable fun OnGreen(on: Boolean = true, content: @Composable () -> Unit) = if (on) { val c = Local.current.onGreen(); CompositionLocalProvider(Local provides c, androidx.compose.material3.LocalContentColor provides c.ink, content = content) } else content()
/** Back to the usual colours, for a white tile on green. */
@Composable fun Plain(content: @Composable () -> Unit) = CompositionLocalProvider(Local provides Light, androidx.compose.material3.LocalContentColor provides Light.ink, content = content)
private val Local = staticCompositionLocalOf { Light }
val colours: Colours @Composable get() = Local.current

@OptIn(ExperimentalTextApi::class)
private fun font(w: Int) = Font(R.font.rethink_sans, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w)))
private val Rethink = FontFamily(font(400), font(500), font(600))
private fun style(size: Int, height: Int, weight: Int) = TextStyle(fontFamily = Rethink, fontSize = size.sp, lineHeight = height.sp, fontWeight = FontWeight(weight))
/** Four sizes, no more. */
object Type { val big = style(28, 34, 600); val title = style(19, 25, 600); val text = style(17, 24, 400); val strong = style(17, 23, 600); val small = style(15, 20, 400); val smallStrong = style(15, 20, 600) }

@Composable fun MedsisTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    val night by androidx.compose.animation.core.animateFloatAsState(if (dark) 1f else 0f, androidx.compose.animation.core.tween(450), label = "theme")
    val c = between(Light, Dark, night)
    val scheme = (if (dark) darkColorScheme() else lightColorScheme()).copy(primary = c.main, onPrimary = c.onMain, background = c.page, onBackground = c.ink, surface = c.raised, onSurface = c.ink, onSurfaceVariant = c.ink2, surfaceContainerLow = c.page, surfaceContainerHigh = c.raised, surfaceContainerHighest = c.raised, outline = c.ink3, error = c.red)
    CompositionLocalProvider(Local provides c) { MaterialTheme(scheme, typography = Typography(bodyLarge = Type.text, bodyMedium = Type.text, labelLarge = Type.strong, titleLarge = Type.title)) { val at = androidx.compose.ui.platform.LocalContext.current; val under = androidx.compose.foundation.LocalIndication.current; val clicks = androidx.compose.runtime.remember(at, under) { if (under is androidx.compose.foundation.IndicationNodeFactory) Clicks(under) { pressed(at) } else under }; val felt = androidx.compose.runtime.remember(at) { Felt(at) }; CompositionLocalProvider(androidx.compose.foundation.LocalIndication provides clicks, androidx.compose.ui.platform.LocalHapticFeedback provides felt, content = content) } }
}
