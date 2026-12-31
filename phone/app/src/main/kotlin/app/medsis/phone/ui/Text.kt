package app.medsis.phone.ui

import android.content.Context
import android.graphics.Typeface
import android.graphics.fonts.Font
import android.os.Build
import androidx.compose.material3.LocalTextStyle
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import app.medsis.phone.R
import app.medsis.rules.Nepali
import app.medsis.rules.tr
import org.json.JSONObject

/** Every text on every screen: in Nepali, if she chose that. */
@Composable fun Text(text: String, modifier: Modifier = Modifier, color: Color = Color.Unspecified, style: TextStyle = LocalTextStyle.current, textAlign: TextAlign? = null, maxLines: Int = Int.MAX_VALUE, overflow: TextOverflow = TextOverflow.Clip) =
    androidx.compose.material3.Text(tr(text), modifier, color, style = if (Nepali.on) nepali(LocalContext.current, style) else style, textAlign = textAlign, maxLines = maxLines, overflow = overflow)

/** The app's own letters, and for Nepali the font named in resources/nepali/font.json. Android 9 can't mix two fonts, so there Nepali uses the phone's. */
private val made = HashMap<Int, FontFamily>()
private var larger = 0f
private fun setting(c: Context) = c.assets.open("font.json").bufferedReader().use { JSONObject(it.readText()) }
private fun nepali(c: Context, s: TextStyle): TextStyle {
    if (larger == 0f) larger = setting(c).optDouble("larger", 1.0).toFloat()
    return s.copy(fontFamily = letters(c, s.fontWeight ?: FontWeight.Normal), fontSize = if (s.fontSize.isSp) s.fontSize * larger else s.fontSize, lineHeight = if (s.lineHeight.isSp) s.lineHeight * larger else s.lineHeight)
}
private fun letters(c: Context, w: FontWeight): FontFamily? = if (Build.VERSION.SDK_INT < 29) null else made.getOrPut(w.weight) { FontFamily(typeface(c, w.weight)) }
/** The same letters for what is drawn outside any screen, like the widgets. */
internal fun typeface(c: Context, weight: Int): Typeface = if (Build.VERSION.SDK_INT < 29) Typeface.create(c.resources.getFont(R.font.rethink_sans), weight, false) else {
    val name = setting(c).getString(if (weight >= 600) "bold" else "regular")
    val latin = Font.Builder(c.resources, R.font.rethink_sans).setWeight(weight).setFontVariationSettings("'wght' $weight").build()
    Typeface.CustomFallbackBuilder(android.graphics.fonts.FontFamily.Builder(latin).build()).addCustomFallback(android.graphics.fonts.FontFamily.Builder(Font.Builder(c.assets, name).build()).build()).setSystemFallback("sans-serif").build()
}
/** Monday is 0. */
fun weekday(i: Int) = if (Nepali.on) listOf("सो", "मं", "बु", "बि", "शु", "श", "आ")[i] else "MTWTFSS"[i].toString()
