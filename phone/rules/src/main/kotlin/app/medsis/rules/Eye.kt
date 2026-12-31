package app.medsis.rules

import kotlin.math.*

/** Reading a photo of a paper, all but the AI itself (app/Eye.kt): where the lines of print are, and how what was read is laid out for the person to check. */
class Photo(val w: Int, val h: Int, val px: IntArray) {
    /** Turned to the right by a quarter, for a phone held sideways. */
    fun turned() = Photo(h, w, IntArray(px.size) { i -> val x = i % h; val y = i / h; px[(h - 1 - x) * w + y] })
}
/** One stretch of print on a photo, which may lie at an angle (in radians, to the right and down). `sure`: 0 to 1, on the whole; `least`: of its hardest letter. */
data class Print(val x: Double, val y: Double, val w: Double, val h: Double, val angle: Double, val text: String = "", val sure: Double = 0.0, val least: Double = 0.0)

/** From "how likely is print here", for each point, to the places of whole lines: patches, each in the smallest tilted box around it, a little larger. */
fun places(likely: FloatArray, w: Int, h: Int, scale: Double): List<Print> {
    val seen = BooleanArray(likely.size)
    val out = mutableListOf<Print>()
    val queue = IntArray(likely.size)
    for (start in likely.indices) {
        if (seen[start] || likely[start] <= .3f) continue
        var head = 0; var tail = 0; var sum = 0.0
        val left = HashMap<Int, Int>(); val right = HashMap<Int, Int>()
        queue[tail++] = start; seen[start] = true
        while (head < tail) {
            val i = queue[head++]; val x = i % w; val y = i / w
            sum += likely[i]
            left[y] = min(left[y] ?: x, x); right[y] = max(right[y] ?: x, x)
            for (dy in -1..1) for (dx in -1..1) { val a = x + dx; val b = y + dy; if (a in 0 until w && b in 0 until h) { val n = b * w + a; if (!seen[n] && likely[n] > .3f) { seen[n] = true; queue[tail++] = n } } }
        }
        if (tail < 12 || sum / tail < .6) continue
        val edge = left.flatMap { (y, x) -> listOf(x.toDouble() to y.toDouble(), x.toDouble() to y + 1.0) } + right.flatMap { (y, x) -> listOf(x + 1.0 to y.toDouble(), x + 1.0 to y + 1.0) }
        val b = smallestBox(edge)
        if (min(b.w, b.h) < 3) continue
        val more = b.w * b.h * 1.5 / (2 * (b.w + b.h)) // the AI marks only the heart of each line
        out += Print(b.x * scale, b.y * scale, (b.w + 2 * more) * scale, (b.h + 2 * more) * scale, b.angle)
    }
    return out
}
private fun hull(points: List<Pair<Double, Double>>): List<Pair<Double, Double>> {
    val p = points.distinct().sortedWith(compareBy({ it.first }, { it.second }))
    fun half(q: List<Pair<Double, Double>>) = mutableListOf<Pair<Double, Double>>().apply { for (c in q) { while (size > 1 && this[size - 2].let { a -> val b = last(); (b.first - a.first) * (c.second - a.second) - (b.second - a.second) * (c.first - a.first) <= 0 }) removeAt(size - 1); add(c) } }.dropLast(1)
    return half(p) + half(p.asReversed())
}
/** One side of the smallest box always lies along the outline. */
private fun smallestBox(points: List<Pair<Double, Double>>): Print {
    val h = hull(points)
    var best: Print? = null
    for ((i, a) in h.withIndex()) {
        val b = h[(i + 1) % h.size]
        // Always between -45 and 45 degrees, so that `w` runs along the lines of an upright page.
        val t = atan2(b.second - a.second, b.first - a.first).let { it - (PI / 2) * round(it / (PI / 2)) }
        val c = cos(t); val s = sin(t)
        val u = h.map { it.first * c + it.second * s }; val v = h.map { -it.first * s + it.second * c }
        val w = u.max() - u.min(); val g = v.max() - v.min(); val mu = (u.max() + u.min()) / 2; val mv = (v.max() + v.min()) / 2
        if (best == null || w * g < best.w * best.h) best = Print(mu * c - mv * s, mu * s + mv * c, w, g, t)
    }
    return best!!
}
/** The print in one place, straightened, `tall` points high, as the numbers the AI expects. Three colours, blue first. */
fun cut(p: Photo, s: Print, tall: Int = 48, least: Int = 320): Pair<FloatArray, Int> {
    val wide = (s.w / s.h * tall).roundToInt().coerceIn(8, 3200); val all = max(wide, least)
    val out = FloatArray(3 * tall * all); val c = cos(s.angle); val n = sin(s.angle)
    for (j in 0 until tall) for (i in 0 until wide) {
        val u = ((i + .5) / wide - .5) * s.w; val v = ((j + .5) / tall - .5) * s.h
        val x = (s.x + u * c - v * n - .5).coerceIn(0.0, p.w - 1.0); val y = (s.y + u * n + v * c - .5).coerceIn(0.0, p.h - 1.0)
        val x0 = x.toInt(); val y0 = y.toInt(); val x1 = min(x0 + 1, p.w - 1); val y1 = min(y0 + 1, p.h - 1); val fx = x - x0; val fy = y - y0
        val a = p.px[y0 * p.w + x0]; val b = p.px[y0 * p.w + x1]; val d = p.px[y1 * p.w + x0]; val e = p.px[y1 * p.w + x1]
        for (k in 0..2) { fun of(q: Int) = (q shr (8 * k) and 255).toDouble()
            out[(k * tall + j) * all + i] = (((of(a) * (1 - fx) + of(b) * fx) * (1 - fy) + (of(d) * (1 - fx) + of(e) * fx) * fy) / 127.5 - 1).toFloat() }
    }
    return out to all
}
/** A long line in pieces, each cut where there is no ink: read in one go, letters in the middle get lost.
 *  The AI learned from pieces 320 wide and 48 high. With 6.5 it lost none of 565 words on two photos of whole pages; with 10, eleven, and "52" became "5". */
fun pieces(p: Photo, s: Print, most: Double = 6.5): List<Print> {
    if (s.w / s.h <= most) return listOf(s)
    val (x, wide) = cut(p, s)
    // How far apart light and dark are in each column of points.
    val ink = DoubleArray(wide) { i -> var a = 2f; var b = -2f; for (j in 6 until 42) { val v = x[(48 + j) * wide + i]; a = min(a, v); b = max(b, v) }; (b - a).toDouble() }
    // The middle of the widest gap: between two words, not two letters.
    val empty = .35 * ink.max()
    val before = IntArray(wide); val behind = IntArray(wide)
    for (i in 1 until wide) before[i] = if (ink[i] < empty) before[i - 1] + 1 else 0
    for (i in wide - 2 downTo 0) behind[i] = if (ink[i] < empty) behind[i + 1] + 1 else 0
    val best = ((wide * .2).toInt()..(wide * .8).toInt()).maxBy { min(before[it], behind[it]) - ink[it] - 4 * abs(it - wide / 2.0) / wide }
    fun part(from: Double, to: Double): Print { val mid = ((from + to) / 2 - .5) * s.w; return s.copy(x = s.x + mid * cos(s.angle), y = s.y + mid * sin(s.angle), w = (to - from) * s.w) }
    val k = (best + .5) / wide
    return pieces(p, part(0.0, k), most) + pieces(p, part(k, 1.0), most)
}
/** The likeliest letter at each step; the same one twice in a row is one letter, and 0 is none. With it, how sure it is on the whole, and of the letter it is least sure of. */
fun letters(steps: Array<FloatArray>, known: List<String>): Triple<String, Double, Double> {
    val t = StringBuilder(); var before = 0; var sum = 0.0; var n = 0; var least = 1.0
    for (s in steps) { var k = 0; for (i in s.indices) if (s[i] > s[k]) k = i; if (k != 0 && k != before) { t.append(known.getOrElse(k - 1) { " " }); sum += s[k]; n++; least = min(least, s[k].toDouble()) }; before = k }
    return Triple(t.toString().trim(), if (n == 0) 0.0 else sum / n, if (n == 0) 0.0 else least)
}

// ---------- what was read, laid out ----------
private class Bit(val x: Double, val end: Double, val y: Double, val h: Double, val text: String)
private val SIDE = Regex("""^[^:]{2,30}\s*:\s*\S""")
/** The same plain layout in which the laptop's AI copies a photo: "# title", "## heading", "| cell | cell |", and every other line as it is. */
fun asText(seen: List<Print>): String {
    val found = seen.filter { it.text.isNotBlank() }.ifEmpty { return "" }
    // The page's own tilt: that of its long lines.
    val tilt = found.sortedByDescending { it.w / it.h }.take(max(1, found.size / 2)).map { it.angle }.sorted().let { it[it.size / 2] }
    val c = cos(-tilt); val s = sin(-tilt)
    val bits = found.map { val x = it.x * c - it.y * s; Bit(x - it.w / 2, x + it.w / 2, it.x * s + it.y * c, it.h, it.text.trim()) }.sortedBy { it.y }
    val usual = bits.map { it.h }.sorted()[bits.size / 2]
    val rows = mutableListOf<MutableList<Bit>>()
    for (b in bits) { val r = rows.lastOrNull(); if (r != null && abs(b.y - r.map { it.y }.average()) < .5 * min(b.h, r.minOf { it.h })) r += b else rows += mutableListOf(b) }
    // Words this close are one; columns are further apart.
    val lines = rows.map { r -> r.sortedBy { it.x }.fold(mutableListOf<Bit>()) { a, b -> val l = a.lastOrNull(); if (l != null && b.x - l.end < .4 * usual) a[a.size - 1] = Bit(l.x, max(l.end, b.end), l.y, max(l.h, b.h), "${l.text} ${b.text}") else a += b; a } }
    val wide = lines.maxOf { it.last().end } - lines.minOf { it[0].x }; val left = lines.minOf { it[0].x }
    val top = lines.withIndex().take(8).filter { (_, l) -> l.size == 1 && l[0].text.length < 70 }
    val title = (top.find { (_, l) -> KIND_OF_PAPER.containsMatchIn(l[0].text) } ?: top.filter { it.value[0].h > 1.25 * usual }.maxByOrNull { it.value[0].h })?.index ?: if (top.any { it.index == 0 && !SIDE.containsMatchIn(it.value[0].text) && datesIn(it.value[0].text).isEmpty() }) 0 else -1
    val out = mutableListOf<String>()
    var i = 0
    fun gap(k: Int) = k > 0 && lines[k][0].y - lines[k - 1][0].y > 2.6 * usual
    /** Not smaller than the rest, and plainly nearer to what follows than to what came before. */
    fun heads(k: Int): Boolean { val l = lines[k]; if (k == 0 || k == lines.size - 1 || l[0].h < .95 * usual || l[0].text.length > 80 || !l[0].text[0].isUpperCase() || l[0].text.any { it.isDigit() }) return false; val above = l[0].y - lines[k - 1][0].y; val below = lines[k + 1][0].y - l[0].y; return above > (if (lines[k + 1].size > 1) 1.05 else 1.15) * below && below < 2.2 * usual }
    while (i < lines.size) {
        val l = lines[i]; val t = l[0].text
        if (gap(i) && out.isNotEmpty()) out += ""
        when {
            l.size > 1 && l.all { SIDE.containsMatchIn(it.text) } -> out += l.map { it.text }
            l.size > 1 && i > title -> {
                // A table: until a line that begins at its left edge and has nothing beside it.
                var end = i + 1
                while (end < lines.size && !gap(end) && (lines[end].size > 1 && !lines[end].all { SIDE.containsMatchIn(it.text) } || lines[end][0].x > l[0].end)) end++
                val all = lines.subList(i, end)
                val cols = all.maxBy { it.size }
                fun col(b: Bit) = cols.indices.minBy { min(abs(cols[it].x - b.x), abs((cols[it].x + cols[it].end) / 2 - (b.x + b.end) / 2)) }
                val table = mutableListOf<MutableList<String>>()
                for (r in all) {
                    val into = if (table.isNotEmpty() && col(r[0]) != 0) table.last() else MutableList(cols.size) { "" }.also { table += it } // the rest of a long cell
                    for (b in r) { val k = col(b); into[k] = "${into[k]} ${b.text}".trim() }
                }
                out += table.map { r -> "| ${r.joinToString(" | ") { it.replace('|', '/') }} |" }
                i = end; continue
            }
            i == title -> out += "# " + l.joinToString(" ") { it.text }
            l.size == 1 && (t.length < 60 || heads(i)) && !SIDE.containsMatchIn(t) && datesIn(t).isEmpty() && !Regex("[.,;]$").containsMatchIn(t) &&
                (HEADING.containsMatchIn(t) || (l[0].h > 1.3 * usual || heads(i)) && i > title || i > title && t.count { it.isLetter() } > 3 && t == t.uppercase() && t.any { it in 'A'..'Z' } && t.none { it.isDigit() }) -> out += "## $t"
            else -> {
                val b = lines.getOrNull(i - 1)
                val said = l.joinToString(" ") { it.text }.replace(Regex("""^[•·●*]\s*"""), "- ")
                // The one before was full, so this is the rest of it.
                val goes = b != null && b.size == 1 && l.size == 1 && !gap(i) && out.isNotEmpty() && !out.last().startsWith("#") && !out.last().startsWith("|") && wide > 20 * usual && b[0].end - left > .8 * wide && !Regex("[.:!?]$").containsMatchIn(b[0].text) && !Regex("""^(\(?\d{1,2}[.)]\s|- )""").containsMatchIn(said) && !SIDE.containsMatchIn(said)
                if (goes) out[out.size - 1] = "${out.last()} $said" else out += said
            }
        }
        i++
    }
    return out.joinToString("\n")
}
/** The lines worth a second look: doses, starts and stops, and whatever the AI was not sure of. */
fun checkFirst(text: String, seen: List<Print>): List<String> {
    val shaky = seen.filter { it.least < .6 && it.text.length > 1 }.map { it.text.trim() }
    return text.split("\n").filter { it.isNotBlank() && !it.startsWith("#") }.filter { l -> Regex("""\d\s*(mg|ml|mcg|units?)\b(?!/)|stopped|started|increased|reduced|then stop""", I).containsMatchIn(l) || shaky.any { it in l } }
        .map { it.removeSurrounding("|").trim().replace(Regex("""\s*\|\s*"""), ", ") }
}

/** Port of readPhotoText in src/main/photo.ts: the text a person checked, back into lines with places, and from there like any paper. */
fun readPhotoText(text: String, id: String, file: String, page: Page = Page(595.0, 842.0)): Doc {
    val rows = text.split("\n").map { it.trim() }
    val lines = mutableListOf<Line>()
    var y = 40.0
    var blank = false
    fun put(h: Double, cells: List<String>, x: Double = 62.0) {
        y += if (blank) 30.0 else if (cells.size > 1) 19.5 else 14.5
        blank = false
        val at = cells.mapIndexed { i, c -> Cell(if (cells.size > 1) 68.0 + i * 120 else x, 0.0, 0.0, c) }
        lines += Line(1, at[0].x, y, if (cells.size > 1) 0.0 else cells[0].length * 5.0, h, cells.filter { it.isNotEmpty() }.joinToString(" "), at.filter { it.text.isNotEmpty() })
    }
    val start = rows.indexOfFirst { it.startsWith("# ") }
    val next = rows.withIndex().indexOfFirst { (i, l) -> i > start && l.isNotEmpty() }
    val after = rows.filterIndexed { i, l -> i > next && l.isNotEmpty() }.firstOrNull() ?: ""
    val two = start >= 0 && next > 0 && !Regex("""^(\||-)|^[^:]{2,30}:\s*\S|\d""").containsMatchIn(rows[next]) && rows[next].length < 60 && (!rows[next].startsWith("#") || Regex("^(Date|Patient):").containsMatchIn(after)) &&
        !(KIND_OF_PAPER.containsMatchIn(rows[start]) && !KIND_OF_PAPER.containsMatchIn(rows[next]))
    rows.forEachIndexed { i, l ->
        when {
            l.isEmpty() -> blank = true
            i == start -> put(if (two) 12.0 else 18.0, listOf(l.drop(2)))
            two && i == next -> put(18.0, listOf(l.replace(Regex("^#+ "), "")))
            Regex("^#+ ").containsMatchIn(l) -> put(12.0, listOf(l.replace(Regex("^#+ "), "")))
            l.startsWith("|") -> put(10.5, l.removePrefix("|").removeSuffix("|").split("|").map { it.trim() })
            else -> put(10.5, listOf(l.replace(Regex("^[-*•] "), "• ")), if (Regex("^[-*•] ").containsMatchIn(l)) 76.0 else 62.0)
        }
    }
    return buildDoc(lines, listOf(page), id, file).copy(photo = true)
}
