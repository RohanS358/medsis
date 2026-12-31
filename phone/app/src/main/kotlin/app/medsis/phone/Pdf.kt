package app.medsis.phone

import app.medsis.rules.Cell
import app.medsis.rules.Line
import app.medsis.rules.Page
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.encryption.InvalidPasswordException
import com.tom_roush.pdfbox.text.PDFTextStripper
import com.tom_roush.pdfbox.text.TextPosition
import java.io.IOException
import java.security.MessageDigest
import java.text.Normalizer
import kotlin.math.abs
import kotlin.math.max

open class Unreadable(message: String) : Exception(message)
/** Only pictures of pages. The AI for photos can read those. */
class Scanned : Unreadable("This looks like a photo or scan. I can only read papers that contain real text.")
/** The same name for a paper as on the laptop. */
fun paperId(bytes: ByteArray) = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }.take(12)
const val BIGGEST = 25_000_000

/** Port of readPaper in src/main/pdf.ts: a PDF into lines with positions, measured from the top of the page. */
fun readLines(bytes: ByteArray): Pair<List<Line>, List<Page>> {
    val lines = mutableListOf<Line>()
    val pages = mutableListOf<Page>()
    try {
        PDDocument.load(bytes).use { pdf ->
            for (n in 1..pdf.numberOfPages) {
                val box = pdf.getPage(n - 1).cropBox
                pages += Page(box.width.toDouble(), box.height.toDouble())
                val letters = mutableListOf<TextPosition>()
                object : PDFTextStripper() { override fun processTextPosition(text: TextPosition) { letters += text } }.apply { startPage = n; endPage = n; getText(pdf) }
                lines += linesOf(letters, n)
            }
        }
    } catch (_: InvalidPasswordException) { throw Unreadable("This PDF is locked with a password. Please ask for a copy without one.") }
    catch (_: IOException) { throw Unreadable("This file is damaged, or it is not a PDF.") }
    catch (e: RuntimeException) { throw Unreadable("This file is damaged, or it is not a PDF.") }
    if (lines.isEmpty()) throw Scanned()
    return lines to pages
}

private class Piece(val x: Double, var end: Double, var h: Double, val text: StringBuilder)
private fun linesOf(letters: List<TextPosition>, page: Int): List<Line> {
    val rows = linkedMapOf<Double, MutableList<TextPosition>>()
    for (t in letters) { val y = t.yDirAdj.toDouble(); rows.getOrPut(rows.keys.find { abs(it - y) < 2 } ?: y) { mutableListOf() } += t }
    return rows.entries.sortedBy { it.key }.mapNotNull { (y, row) ->
        val pieces = mutableListOf<Piece>()
        var space = false
        for (t in row.sortedBy { it.xDirAdj }) {
            val s = (t.unicode ?: continue).let { if (it.any { c -> c in 'ﬀ'..'ﬆ' }) Normalizer.normalize(it, Normalizer.Form.NFKC) else it } // "ﬂ" printed as one letter
            if (s.isBlank()) { space = true; continue }
            val x = t.xDirAdj.toDouble()
            val h = t.textMatrix.scalingFactorY.toDouble() // as printed: fontSizeInPt leaves out how far the page itself is scaled
            val last = pieces.lastOrNull()
            val gap = if (last == null) 0.0 else x - last.end
            // A printed space holds words together. Without one, close words belong together and columns are further apart.
            if (last != null && gap < max(last.h, h) * if (space) 1.2 else .35) { if (space || gap > last.h * .08) last.text.append(' '); last.text.append(s); last.end = max(last.end, x + t.widthDirAdj); last.h = max(last.h, h) }
            else pieces += Piece(x, x + t.widthDirAdj, h, StringBuilder(s))
            space = false
        }
        if (pieces.isEmpty()) return@mapNotNull null
        val size = pieces.maxOf { it.h }
        Line(page, pieces[0].x, y - size, pieces.last().end - pieces[0].x, size, pieces.joinToString(" ") { it.text }, pieces.map { Cell(it.x, it.end - it.x, it.h, it.text.toString()) })
    }
}
