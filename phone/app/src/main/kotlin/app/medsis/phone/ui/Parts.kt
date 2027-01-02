package app.medsis.phone.ui

import app.medsis.rules.tr
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import kotlinx.coroutines.launch
import androidx.compose.foundation.clickable
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.medsis.rules.Goal

/** The laptop's line icons (Lucide, ISC licence). */
private fun icon(vararg d: String): ImageVector = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f).apply {
    for (p in d) addPath(PathParser().parsePathString(p).toNodes(), stroke = SolidColor(Color.Black), strokeLineWidth = 1.7f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round)
}.build()
object Icons {
    val meal = icon("M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2", "M7 2v20", "M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2zm0 0v7")
    val heat = icon("M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0")
    val spin = icon("M20.341 6.484A10 10 0 0 1 10.266 21.85", "M3.659 17.516A10 10 0 0 1 13.74 2.152", "M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0", "M17 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0", "M3 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0")
    val moon = icon("M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401")
    val drop = icon("M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05", "M12.56 6.6A11 11 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97")
    val fruit = icon("M12 6.528V3a1 1 0 0 1 1-1", "M18.237 21A15 15 0 0 0 22 11a6 6 0 0 0-10-4.472A6 6 0 0 0 2 11a15.1 15.1 0 0 0 3.763 10 3 3 0 0 0 3.648.648 5.5 5.5 0 0 1 5.178 0A3 3 0 0 0 18.237 21")
    val oil = icon("M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7")
    val scale = icon("M9 5a3 3 0 1 0 6 0a3 3 0 1 0 -6 0", "M6.5 8a2 2 0 0 0-1.905 1.46L2.1 18.5A2 2 0 0 0 4 21h16a2 2 0 0 0 1.925-2.54L19.4 9.5A2 2 0 0 0 17.48 8Z")
    val gauge = icon("m12 14 4-4", "M3.34 19a10 10 0 1 1 17.32 0")
    val cup = icon("M5.116 4.104A1 1 0 0 1 6.11 3h11.78a1 1 0 0 1 .994 1.105L17.19 20.21A2 2 0 0 1 15.2 22H8.8a2 2 0 0 1-2-1.79z", "M6 12a5 5 0 0 1 6 0 5 5 0 0 0 6 0")
    val candy = icon("M10 7v10.9", "M14 6.1V17", "M16 7V3a1 1 0 0 1 1.707-.707 2.5 2.5 0 0 0 2.152.717 1 1 0 0 1 1.131 1.131 2.5 2.5 0 0 0 .717 2.152A1 1 0 0 1 21 8h-4", "M16.536 7.465a5 5 0 0 0-7.072 0l-2 2a5 5 0 0 0 0 7.07 5 5 0 0 0 7.072 0l2-2a5 5 0 0 0 0-7.07", "M8 17v4a1 1 0 0 1-1.707.707 2.5 2.5 0 0 0-2.152-.717 1 1 0 0 1-1.131-1.131 2.5 2.5 0 0 0-.717-2.152A1 1 0 0 1 3 16h4")
    val flame = icon("M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4")
    val home = icon("M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8", "M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z")
    val meds = icon("m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7", "m8.5 8.5 7 7")
    val health = icon("M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5", "M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27")
    val calendar = icon("M8 2v3", "M16 2v3", "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2z", "M3 9h18", "M8 13h.01", "M12 13h.01", "M16 13h.01", "M8 17h.01", "M12 17h.01", "M16 17h.01")
    val people = icon("M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M16 3.128a4 4 0 0 1 0 7.744", "M22 21v-2a4 4 0 0 0-3-3.87", "M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0")
    val settings = icon("M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915", "M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0")
    val download = icon("M12 15V3", "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "m7 10 5 5 5-5")
    val camera = icon("M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.500-3z", "M9 13a3 3 0 1 0 6 0a3 3 0 1 0 -6 0")
    val wifi = icon("M12 20h.01", "M2 8.820a15 15 0 0 1 20 0", "M5 12.859a10 10 0 0 1 14 0", "M8.500 16.429a5 5 0 0 1 7 0")
    val again = icon("m17 2 4 4-4 4", "M3 11v-1a4 4 0 0 1 4-4h14", "m7 22-4-4 4-4", "M21 13v1a4 4 0 0 1-4 4H3")
    val minus = icon("M5 12h14")
    val plus = icon("M5 12h14", "M12 5v14")
    val bin = icon("M10 11v6", "M14 11v6", "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6", "M3 6h18", "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2")
    val pencil = icon("M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z", "m15 5 4 4")
    val back = icon("m12 19-7-7 7-7", "M19 12H5")
    val close = icon("M18 6 6 18", "m6 6 12 12")
    val left = icon("m15 18-6-6 6-6")
    val right = icon("m9 18 6-6-6-6")
    val bell = icon("M10.268 21a2 2 0 0 0 3.464 0", "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326")
    val file = icon("M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z", "M14 2v5a1 1 0 0 0 1 1h5", "M10 9H8", "M16 13H8", "M16 17H8")
    val print = icon("M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2", "M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6", "M7 14h10a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-10a1 1 0 0 1 -1 -1v-6a1 1 0 0 1 1 -1z")
    val copy = icon("M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2z", "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2")
    val lock = icon("M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-7a2 2 0 0 1 2 -2z", "M7 11V7a5 5 0 0 1 10 0v4")
    val cloud = icon("M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9")
    val person = icon("M7 8a5 5 0 1 0 10 0a5 5 0 1 0 -10 0", "M20 21a8 8 0 0 0-16 0")
    val voice = icon("M3 10.5v3", "M7.500 7.500v9", "M12 3.500v17", "M16.500 7.500v9", "M21 10.500v3")
    val speak = icon("M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z", "M16 9a5 5 0 0 1 0 6", "M19.364 18.364a9 9 0 0 0 0-12.728")
    val doctor = icon("M11 2v2", "M5 2v2", "M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1", "M8 15a6 6 0 0 0 12 0v-3", "M18 10a2 2 0 1 0 4 0a2 2 0 1 0 -4 0")
    val leaf = icon("M11 20a10 10 0 0 0 10-10 25.9 25.9 0 0 0-1.04-7.281 1 1 0 0 0-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0 0 11 20", "M2 21a5 5 0 0 1 2.911-4.544C7.613 15.212 8.351 15.24 11 13")
    val good = icon("M15 10V9", "M16.472 15a6 6 0 0 1-8.943 0", "M9 10V9", "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0")
    val okay = icon("M15 10V9", "M8 16h8", "M9 10V9", "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0")
    val bad = icon("M15 10V9", "M9 10V9", "M9 16a5 5 0 0 1 6 0", "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0")
    val needle = icon("m18 2 4 4", "m17 7 3-3", "M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5", "m9 11 4 4", "m5 19-3 3", "m14 4 6 6")
    val chart = icon("M3 3v16a2 2 0 0 0 2 2h16", "m19 9-5 5-4-4-3 3")
    val cross = icon("M18 6 6 18", "m6 6 12 12")
    val down = icon("m6 9 6 6 6-6")
    val check = icon("M20 6 9 17l-5-5")
    val pill = icon("m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7", "m8.5 8.5 7 7")
    val device = icon("M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-16a2 2 0 0 1 2 -2z", "M12 18h.01")
    val walk = icon("M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0", "M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0", "M16 17h4", "M4 13h4")
    val phone = icon("M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384")
    val paper = icon("M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z", "M14 2v5a1 1 0 0 0 1 1h5", "M12 12v6", "m15 15-3-3-3 3")
    val unwell = icon("M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5", "M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27")
    val salad = icon("M19.496 12a2.5 2.5 0 0 0 .399-2.214A2 2 0 0 0 20.32 6.5 2 2 0 0 0 19 3a2 2 0 0 0-1.5.68 2 2 0 0 0-3.287.424 2.5 2.5 0 0 0-3.189 2.06A3 3 0 0 0 12 12l4-4", "M4 12a1 1 0 0 0-.99 1.133A9 9 0 0 0 12 21a9 9 0 0 0 8.99-7.867A1 1 0 0 0 20 12z", "M7 21h10", "M9.85 6.907A3.5 3.5 0 0 0 5.05 12")
    val noSugar = icon("M10 10v7.9", "M11.802 6.145a5 5 0 0 1 6.053 6.053", "M14 6.1v2.243", "m15.5 15.571-.964.964a5 5 0 0 1-7.071 0 5 5 0 0 1 0-7.07l.964-.965", "M16 7V3a1 1 0 0 1 1.707-.707 2.5 2.5 0 0 0 2.152.717 1 1 0 0 1 1.131 1.131 2.5 2.5 0 0 0 .717 2.152A1 1 0 0 1 21 8h-4", "m2 2 20 20", "M8 17v4a1 1 0 0 1-1.707.707 2.5 2.5 0 0 0-2.152-.717 1 1 0 0 1-1.131-1.131 2.5 2.5 0 0 0-.717-2.152A1 1 0 0 1 3 16h4")
    val salt = icon("M9 9h6l2 11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1z", "M9 9V6a3 3 0 0 1 6 0v3", "M11 5.500h.01", "M13 5.500h.01")
    val eye = icon("M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0", "M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0")
    val noSmoke = icon("M12 12H3a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h13", "M18 8c0-2.5-2-2.5-2-5", "m2 2 20 20", "M21 12a1 1 0 0 1 1 1v2a1 1 0 0 1-.5.866", "M22 8c0-2.5-2-2.5-2-5", "M7 12v4")
    val noWine = icon("M8 22h8", "M7 10h3m7 0h-1.343", "M12 15v7", "M7.307 7.307A12.3 12.3 0 0 0 7 10a5 5 0 0 0 7.391 4.391M8.638 2.981Q8.807 2.511 9 2h6c1.5 4 2 6 2 8q-.001.613-.145 1.198", "M2 2L22 22")
    val alert = icon("m21.73 18-8-14a2 2 0 0 0-3.480 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.730-3", "M12 9v4", "M12 17h.01")
    fun of(g: Goal) = of(g.id)
    fun of(id: String) = when (id.removePrefix("habit:")) { "walk" -> walk; "sugar" -> noSugar; "salt" -> salt; "feet" -> eye; "greens" -> salad; "smoke" -> noSmoke; "drink" -> noWine; "water" -> cup; "fluidlimit" -> drop; "oil" -> oil; "fruit" -> fruit; "sleep" -> moon; "bp" -> gauge; "glucose" -> needle; "weigh" -> scale; else -> if (id.startsWith("med:")) pill else doctor }
}

@Composable fun Pic(i: ImageVector, tint: Color = colours.main, back: Color = colours.wash, size: Dp = 44.dp) =
    Box(Modifier.size(size).background(back, CircleShape), contentAlignment = Alignment.Center) { Icon(i, null, Modifier.size(size * .48f), tint = tint) }

/** A faint glow under a surface instead of an outline. */
@Composable fun Modifier.soft(shape: androidx.compose.ui.graphics.Shape, high: Dp = 5.dp): Modifier = this.shadow(high, shape, ambientColor = Color(0xFF195A5F).copy(alpha = .28f), spotColor = Color(0xFF195A5F).copy(alpha = .28f))
/** The main colour with light on it. */
@Composable fun warmMain(): androidx.compose.ui.graphics.Brush = androidx.compose.ui.graphics.Brush.verticalGradient(listOf(androidx.compose.ui.graphics.lerp(colours.main, Color.White, .14f), colours.main))
/** Every button: at least 52 dp high, and grows with large letters. */
@Composable fun Big(label: String, modifier: Modifier = Modifier, icon: ImageVector? = null, main: Boolean = true, back: Color = if (main) colours.main else colours.wash, ink: Color = if (main) colours.onMain else colours.ink, onClick: () -> Unit) =
    Surface(clicking(onClick), modifier.heightIn(min = 54.dp).semantics { role = Role.Button }, shape = RoundedCornerShape(18.dp), color = back, contentColor = ink) {
        Row((if (main && back == colours.main) Modifier.background(warmMain()) else Modifier).fillMaxHeight().padding(horizontal = 16.dp, vertical = 10.dp), Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) { if (icon != null) Icon(icon, null, Modifier.size(20.dp)); Text(label, style = Type.strong, textAlign = TextAlign.Center) }
    }
/** A lesser button. Its soft fill says that it can be pressed. */
@Composable fun Quiet(label: String, modifier: Modifier = Modifier, onClick: () -> Unit) =
    Surface(clicking(onClick), modifier.heightIn(min = 48.dp).semantics { role = Role.Button }, shape = RoundedCornerShape(16.dp), color = colours.main.copy(alpha = .11f), contentColor = colours.main) { Box(Modifier.padding(horizontal = 18.dp, vertical = 8.dp), Alignment.Center) { Text(label, style = Type.strong, textAlign = TextAlign.Center) } }

// ---------- shared by every section ----------
/** What a section can ask of the app around it. */
class Shell(val m: app.medsis.phone.Medsis, val now: app.medsis.phone.Now, val say: (String) -> Unit, val source: (List<app.medsis.rules.Ref>) -> Unit, val go: (String) -> Unit, val sheet: (String) -> Unit, val upload: () -> Unit, val call: (String) -> Unit, val print: () -> Unit, val online: app.medsis.phone.Online?, val run: (suspend () -> Unit) -> Unit, val speak: ((List<String>) -> Unit)?, val face: () -> Unit = {})
val LocalShell = androidx.compose.runtime.staticCompositionLocalOf<Shell> { error("no shell") }

@Composable fun Head(text: String, modifier: Modifier = Modifier) = Text(text, modifier.semantics { heading() }, style = Type.title, color = colours.ink)
@Composable fun Small(text: String, color: Color = colours.ink2, modifier: Modifier = Modifier) = Text(text, modifier, style = Type.small, color = color)
@Composable fun Panel(modifier: Modifier = Modifier, back: Color = colours.raised, content: @Composable ColumnScope.() -> Unit) = Surface(modifier.fillMaxWidth().soft(RoundedCornerShape(22.dp)), RoundedCornerShape(22.dp), back.compositeOver(colours.raised), colours.ink) { Column(Modifier.animateContentSize(spring(Spring.DampingRatioNoBouncy, Spring.StiffnessMediumLow)).padding(16.dp), Arrangement.spacedBy(10.dp), content = content) }
/** One line with a picture. Pressing it does something, usually opening the paper it came from. */
@Composable fun RowLine(title: String, more: String = "", icon: ImageVector? = null, tint: Color = colours.main, back: Color = colours.wash, said: Boolean = false, end: (@Composable () -> Unit)? = null, onClick: (() -> Unit)? = null) =
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier).heightIn(min = 48.dp).padding(vertical = 4.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        if (icon != null) Pic(icon, tint, back, 38.dp)
        Column(Modifier.weight(1f)) { Text(title, style = Type.strong, color = if (said) colours.coral else colours.ink); if (more.isNotEmpty()) Small(more); if (said) Small("You said this", colours.coral) }
        end?.invoke()
    }
/** A heading that opens. */
@Composable fun Fold(title: String, start: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    var open by rememberSaveable(title) { mutableStateOf(start) }
    val turn by animateFloatAsState(if (open) 180f else 0f, label = "turn")
    Column(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button, onClickLabel = if (open) "Close" else "Open") { open = !open }.heightIn(min = 48.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) { Text(title, Modifier.weight(1f), style = Type.strong, color = colours.ink); Icon(Icons.down, null, Modifier.size(22.dp).rotate(turn), tint = colours.ink3) }
        Unfold(open, gap = 8.dp, content = content)
    }
}
/** One marker, which slides to the chosen part. The parts are equally wide, 4 dp apart. */
@Composable private fun Modifier.marked(at: Int, of: Int): Modifier {
    val x by animateFloatAsState(at.coerceAtLeast(0).toFloat(), spring(1f, 500f), label = "marker")
    val back = if (colours.dark) colours.main.copy(alpha = .2f) else colours.page
    return if (at < 0) this else drawBehind { val gap = 4.dp.toPx(); val one = (size.width - gap * (of - 1)) / of; drawRoundRect(back, Offset(x * (one + gap), 0f), Size(one, size.height), CornerRadius(13.dp.toPx())) }
}
/** The scroll of the page that is showing. */
val LocalScroll = staticCompositionLocalOf<ScrollState?> { null }
/** Parts of one place. The page comes in from the side of its tab, and starts at its top. */
@Composable fun Tabs(options: List<Pair<String, String>>, tab: String, set: (String) -> Unit, page: @Composable (String) -> Unit) {
    val scroll = LocalScroll.current
    val run = rememberCoroutineScope()
    val order = options.map { it.first }
    Choice(options, tab) { if (it != tab) { set(it); run.launch { scroll?.animateScrollTo(0) } } }
    AnimatedContent(tab, transitionSpec = {
        val side = if (order.indexOf(targetState) > order.indexOf(initialState)) 1 else -1
        (fadeIn(tween(180)) + slideInHorizontally(tween(260, easing = FastOutSlowInEasing)) { it / 8 * side }) togetherWith (fadeOut(tween(140)) + slideOutHorizontally(tween(160)) { -it / 12 * side }) using SizeTransform(clip = false) { _, _ -> snap() }
    }, label = "tab") { t -> Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(14.dp)) { page(t) } }
}
@Composable fun <T> Choice(options: List<Pair<T, String>>, value: T, modifier: Modifier = Modifier, set: (T) -> Unit) = Row(modifier.fillMaxWidth().background(colours.wash, RoundedCornerShape(16.dp)).padding(4.dp).marked(options.indexOfFirst { it.first == value }, options.size).height(IntrinsicSize.Min).selectableGroup(), Arrangement.spacedBy(4.dp)) {
    val touch = LocalHapticFeedback.current
    for ((v, label) in options) { val on = v == value; val ink by animateColorAsState(if (on) colours.main else colours.ink2, label = "ink")
        Box(Modifier.weight(1f).fillMaxHeight().heightIn(min = 44.dp).clip(RoundedCornerShape(13.dp)).selectable(on, role = Role.Tab) { if (!on) touch.performHapticFeedback(HapticFeedbackType.SegmentTick); set(v) }.padding(horizontal = 4.dp, vertical = 8.dp), Alignment.Center) { Text(label, style = Type.smallStrong, color = ink, textAlign = TextAlign.Center) } }
}
@Composable fun Switched(label: String, on: Boolean, more: String = "", set: (Boolean) -> Unit) { val touch = LocalHapticFeedback.current; Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).toggleable(on, role = Role.Switch) { touch.performHapticFeedback(if (it) HapticFeedbackType.ToggleOn else HapticFeedbackType.ToggleOff); set(it) }.heightIn(min = 52.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
    Column(Modifier.weight(1f)) { Text(label, style = Type.strong, color = colours.ink); if (more.isNotEmpty()) Small(more) }
    androidx.compose.material3.Switch(on, null)
} }
@Composable fun Field(label: String, value: String, modifier: Modifier = Modifier, hint: String = "", number: Boolean = false, phone: Boolean = false, end: (@Composable () -> Unit)? = null, set: (String) -> Unit) = androidx.compose.material3.TextField(value, set, modifier.fillMaxWidth(), trailingIcon = end, label = { Text(label) }, placeholder = if (hint.isEmpty()) null else ({ Text(hint) }), singleLine = true, shape = RoundedCornerShape(18.dp), colors = androidx.compose.material3.TextFieldDefaults.colors(focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent, disabledIndicatorColor = Color.Transparent, focusedContainerColor = colours.teal.copy(alpha = .16f).compositeOver(colours.raised), unfocusedContainerColor = colours.wash.compositeOver(colours.raised)),
    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = if (phone || number) androidx.compose.ui.text.input.KeyboardType.Phone else androidx.compose.ui.text.input.KeyboardType.Text))
/** Something written that can be changed where it stands. */
@Composable fun Inline(value: String, label: String, modifier: Modifier = Modifier, style: androidx.compose.ui.text.TextStyle = Type.strong, phone: Boolean = false, set: (String) -> Unit) = androidx.compose.foundation.text.BasicTextField(value, set, modifier.background(colours.main.copy(alpha = .11f), RoundedCornerShape(12.dp)).padding(horizontal = 12.dp, vertical = 10.dp).semantics { contentDescription = tr(label) }, textStyle = style.copy(color = colours.ink, textAlign = if (phone) TextAlign.End else TextAlign.Start), singleLine = true, cursorBrush = SolidColor(colours.main), keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = if (phone) androidx.compose.ui.text.input.KeyboardType.Phone else androidx.compose.ui.text.input.KeyboardType.Text))
@Composable fun Press(icon: ImageVector, label: String, tint: Color = colours.ink2, size: Dp = 20.dp, onClick: () -> Unit) = Box(Modifier.size(48.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = tr(label) }, Alignment.Center) { Icon(icon, null, Modifier.size(size), tint = tint) }
/** Asks once more before something is taken away. */
@Composable fun Sure(label: String, question: String, yes: String, icon: ImageVector? = Icons.bin, onYes: () -> Unit) {
    var sure by rememberSaveable(label) { mutableStateOf(false) }
    val touch = LocalHapticFeedback.current
    Swap(sure, gap = 0.dp) { asked -> if (!asked) Quiet(label) { touch.performHapticFeedback(HapticFeedbackType.LongPress); sure = true } else Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { Text(question, style = Type.text, color = colours.ink); Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Big(yes, Modifier.weight(1f), back = colours.redWash, ink = colours.red) { sure = false; onYes() }; Big("Keep", Modifier.weight(1f), main = false) { sure = false } } } }
}
