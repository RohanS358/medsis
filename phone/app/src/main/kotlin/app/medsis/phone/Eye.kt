package app.medsis.phone

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import app.medsis.rules.*
import java.io.Closeable
import java.nio.FloatBuffer
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ImageDecoder
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import java.io.ByteArrayOutputStream
import java.io.File

/** What is to be read: one picture, with the pages of a scan below each other, all of one size. */
class Shot(val jpeg: ByteArray, val pages: Int = 1) {
    fun page(): Page { val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }; BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size, o); return Page(595.0, 595.0 * o.outHeight / max(1, o.outWidth)) }
    /** Each page by itself, as points. */
    fun photos(): Sequence<Photo> { val b = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size); val h = b.height / pages; return (0 until pages).asSequence().map { n -> Photo(b.width, h, IntArray(b.width * h).also { b.getPixels(it, 0, b.width, 0, n * h, b.width, h) }) } }
}
private fun jpeg(b: Bitmap) = ByteArrayOutputStream().also { b.compress(Bitmap.CompressFormat.JPEG, 88, it) }.toByteArray()
/** Any picture, turned the way the camera was held, and no larger than reading needs. */
fun shotOf(from: ImageDecoder.Source) = Shot(jpeg(ImageDecoder.decodeBitmap(from) { d, i, _ -> d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE; val k = 2200.0 / max(i.size.width, i.size.height); if (k < 1) d.setTargetSize(max(1, (i.size.width * k).toInt()), max(1, (i.size.height * k).toInt())) }))
/** A PDF that holds only pictures of pages. */
fun shotOf(pdf: ByteArray, dir: File): Shot {
    val f = File.createTempFile("scan", null, dir)
    val fd = try { f.writeBytes(pdf); ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY) } finally { f.delete() }
    PdfRenderer(fd).use { r ->
        if (r.pageCount > 4) throw Unreadable("This scan has many pages. Please take a photo of each page that matters.")
        val w = 1240; val h = 1754
        val all = Bitmap.createBitmap(w, h * r.pageCount, Bitmap.Config.ARGB_8888).also { it.eraseColor(Color.WHITE) }
        for (n in 0 until r.pageCount) r.openPage(n).use { p ->
            val k = min(w.toDouble() / p.width, h.toDouble() / p.height)
            val b = Bitmap.createBitmap((p.width * k).toInt(), (p.height * k).toInt(), Bitmap.Config.ARGB_8888).also { it.eraseColor(Color.WHITE); p.render(it, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY) }
            Canvas(all).drawBitmap(b, 0f, (n * h).toFloat(), null)
        }
        return Shot(jpeg(all), r.pageCount)
    }
}

/**
 * The small AI that reads the print on a photo, on the phone itself: nothing is sent anywhere. One model finds the lines, one reads English letters and one Nepali.
 * It only copies. What it read counts for nothing until the person has compared it with the photo. `open` gives a file of resources/eye (npm run eye).
 */
class Eye(private val open: (String) -> ByteArray) : Closeable {
    private val env = OrtEnvironment.getEnvironment().apply { setTelemetry(false) } // its part that sends is taken out in the manifest as well
    private fun model(name: String) = lazy { OrtSession.SessionOptions().use { o -> o.setIntraOpNumThreads(min(4, Runtime.getRuntime().availableProcessors())); env.createSession(open("$name.onnx"), o) } }
    private inner class Reader(name: String) {
        val it = model(name)
        /** The letters it knows, from the model's own settings: one on each line of the last list, some in quotes. */
        val known by lazy { open("$name.yml").decodeToString().substringAfter("character_dict:").lines().filter { l -> l.startsWith("  - ") }.map { l -> l.drop(4).let { c -> if (c.length > 2 && c[0] == '\'' && c.last() == '\'') c.substring(1, c.length - 1).replace("''", "'") else c } } }
    }
    private val find = model("find")
    private val english = Reader("english")
    private val nepali = Reader("nepali")

    /** Everything it can read, the right way up. Empty when there is no print. */
    fun read(photo: Photo): List<Print> {
        val first = places(photo)
        if (first.isEmpty()) return first
        // Lines that run up the page: the phone was held sideways. It can also be upside down, which only reading shows.
        val upright = first.count { it.h > 1.5 * it.w } * 2 <= first.size
        var turned = if (upright) photo else photo.turned()
        val one = words(turned, if (upright) first else places(turned))
        if (sure(one) > .8) return one
        turned = turned.turned().turned()
        val other = words(turned, places(turned))
        return if (sure(other) > sure(one) + .1) other else one
    }
    private fun sure(s: List<Print>) = s.sumOf { it.sure * it.text.length } / max(1, s.sumOf { it.text.length })

    private fun places(p: Photo): List<Print> {
        // Small print needs many points, and a phone has only so much memory.
        val k = min(1.0, 1280.0 / max(p.w, p.h))
        val w = max(32, (p.w * k / 32).roundToInt() * 32); val h = max(32, (p.h * k / 32).roundToInt() * 32)
        val mean = floatArrayOf(.406f, .456f, .485f); val spread = floatArrayOf(.225f, .224f, .229f)
        val x = FloatArray(3 * w * h)
        for (j in 0 until h) for (i in 0 until w) {
            // The average of the points that fall together, so thin letters do not vanish.
            val x0 = i * p.w / w; val x1 = max(x0 + 1, (i + 1) * p.w / w); val y0 = j * p.h / h; val y1 = max(y0 + 1, (j + 1) * p.h / h)
            var b = 0; var g = 0; var r = 0
            for (v in y0 until y1) for (u in x0 until x1) { val c = p.px[v * p.w + u]; b += c and 255; g += c shr 8 and 255; r += c shr 16 and 255 }
            val n = (x1 - x0) * (y1 - y0) * 255f
            val all = intArrayOf(b, g, r)
            for (c in 0..2) x[(c * h + j) * w + i] = (all[c] / n - mean[c]) / spread[c]
        }
        val likely = run(find.value, x, h, w) { t -> FloatArray(w * h).also { t.floatBuffer.get(it) } }
        // Back to the photo's own points. Width and height may have been rounded a little differently.
        val sx = p.w.toDouble() / w; val sy = p.h.toDouble() / h
        return places(likely, w, h, 1.0).map { it.copy(x = it.x * sx, y = it.y * sy, w = it.w * sx, h = it.h * sy) }
    }
    private fun words(p: Photo, at: List<Print>): List<Print> = at.mapNotNull { line ->
        val parts = pieces(p, line).map { word(p, it) }.filter { it.text.isNotBlank() }
        if (parts.isEmpty()) null else line.copy(text = parts.joinToString(" ") { it.text }, sure = sure(parts), least = parts.minOf { it.least })
    }.filter { it.sure > .4 }
    private fun word(p: Photo, s: Print): Print {
        val (x, w) = cut(p, s)
        fun by(r: Reader) = run(r.it.value, x, 48, w) { t -> @Suppress("UNCHECKED_CAST") letters((t.value as Array<Array<FloatArray>>)[0], r.known) }
        val en = by(english)
        // The Nepali one also knows our letters, though not as well.
        val best = if (en.second > .9) en else by(nepali).let { ne -> if (ne.second > en.second && ne.first.any { it in '\u0900'..'\u097F' }) ne else en }
        return s.copy(text = best.first, sure = best.second, least = best.third)
    }

    private fun <T> run(s: OrtSession, x: FloatArray, h: Int, w: Int, use: (OnnxTensor) -> T): T =
        OnnxTensor.createTensor(env, FloatBuffer.wrap(x), longArrayOf(1, 3, h.toLong(), w.toLong())).use { t -> s.run(mapOf(s.inputNames.first() to t)).use { use(it[0] as OnnxTensor) } }

    /** A whole picture, laid out for checking, and the lines to look at first. */
    fun copy(shot: Shot): Pair<String, List<String>> {
        val pages = shot.photos().map { read(it) }.toList()
        val text = pages.map(::asText).filter { it.isNotEmpty() }.joinToString("\n\n")
        if (text.length < 20) throw Unreadable("I could not read any print in this photo. Try again in brighter light, with the whole page in view.")
        return text to checkFirst(text, pages.flatten())
    }

    /** They hold some hundred megabytes while open, so they are open only while reading. */
    override fun close() { for (m in listOf(find, english.it, nepali.it)) if (m.isInitialized()) m.value.close() }
}
