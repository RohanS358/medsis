package app.medsis.rules

import kotlin.math.abs
import kotlin.math.min

/** Port of buildDoc in src/main/pdf.ts: lines with positions -> title, date, sections, tables and citable passages. */
private enum class Kind { SKIP, HEADING, TEXT }
private val M = RegexOption.MULTILINE
private val HEADING = Regex("""^(rx|℞|(provisional |final )?diagnos[ie]s|(known |drug )*allerg(y|ies)|(current |regular |discharge |new |home )?(medicines?|medications?|drugs|treatment|prescription)|advice|plan|vitals?|vital signs|(past |medical |family |social )*history|investigations?|(on |physical )?examination|findings|assessment|impression|results?|follow[- ]?up|(chief |presenting )?complaints?|summary|procedures?|recommendations?)( (list|given|advised|signs|on discharge|at discharge|started|stopped|on admission|notes?))?\s*:?$""", I)
private val NAMED = Regex("""^(patient('?s)?( name| id| no\.?)?|pt\.? name|name( of patient)?|mrn|uhid|hospital no\.?|reg(istration|d)?\.? no\.?|age ?/ ?sex)\s*[:\-]""", I)
private val KIND_OF_PAPER = Regex("""\b(prescription|report|summary|letter|visit note|consultation|certificate|record|referral|discharge)\b""", I)

fun buildDoc(lines: List<Line>, pages: List<Page>, id: String, file: String): Doc {
    val all = lines.joinToString("\n") { it.text }
    // Papers that name their parts plainly need no guessing. Everyone else's are worked out from how a paper usually looks.
    return if (Regex("""^Date: \d{4}-\d{2}-\d{2}""", M).containsMatchIn(all) && lines.any { it.h >= 16 } && lines.any { it.h >= 11.5 && it.h < 16 }) plainDoc(lines, pages, id, file) else anyDoc(lines, pages, id, file)
}

private fun plainDoc(lines: List<Line>, pages: List<Page>, id: String, file: String): Doc {
    val body = lines.filter { it.h >= 9 }
    val titleAt = body.indexOfFirst { it.h >= 16 }
    val all = body.joinToString("\n") { it.text }
    val doc = Doc(
        id, file, title = body[titleAt].text, org = if (titleAt > 0) body[titleAt - 1].text else "", pages = pages, lines = lines, sections = emptyList(),
        date = datesIn(Regex("""^Date: (\d{4}-\d{2}-\d{2})""", M).find(all)?.groupValues?.get(1) ?: "").firstOrNull()?.iso ?: "",
        author = Regex("""^(?:Seen|Prescribed|Discharged|Reported|Given) by: (.+?)(?:,|$)""", M).find(all)?.groupValues?.get(1) ?: "",
        personal = Regex("^Patient: ", M).containsMatchIn(all),
    )
    val top = lines.indexOfFirst { it === body[titleAt] }
    val about = Regex("^(Date|Patient|(Seen|Prescribed|Discharged|Reported|Given) by): ")
    return sections(doc, lines.mapIndexed { i, l -> if (l.h < 9 || i <= top || about.containsMatchIn(l.text)) Kind.SKIP else if (l.h >= 11.5) Kind.HEADING else Kind.TEXT }, false)
}

/** A paper from any clinic. What can't be told for certain is left empty, and the app says so. */
private fun anyDoc(lines: List<Line>, pages: List<Page>, id: String, file: String): Doc {
    fun one(l: Line) = l.cells.size == 1
    fun letters(s: String) = s.replace(Regex("[^A-Za-z]"), "")
    fun at(l: Line) = lines.indexOfFirst { it === l }
    val cells = lines.flatMap { l -> l.cells.map { it.text } }
    val top = lines.take(8).filter { one(it) && it.text.length < 70 }
    val largest = top.fold(null as Line?) { a, l -> if (a == null || l.h > a.h) l else a }
    val titled = top.find { KIND_OF_PAPER.containsMatchIn(it.text) } ?: largest
    // The day it was written: named as such, or the only date near the top. Never a birthday or a coming visit.
    class On(val d: Found, val line: Int, val before: String)
    val never = Regex("""birth|dob|born|follow|next|review|valid|expir|due|appointment|admi(ssion|tted)""", I)
    val found = lines.flatMapIndexed { i, l -> l.cells.flatMap { c -> datesIn(c.text).map { On(it, i, c.text.take(it.at)) } } }.filterNot { never.containsMatchIn(it.before) }
    val named = found.find { Regex("""(date|dated|visit|discharged?|reported|report)( on| date)?\s*[:\-]?\s*$""", I).containsMatchIn(it.before) }
    val near = found.filter { it.line < 12 }
    val date = (named ?: if (near.map { it.d.iso }.toSet().size == 1) near[0] else null)?.d
    val said = Regex("""^(?:consultant|doctor|physician|(?:seen|prescribed|discharged|reported|signed) by)\s*[:\-]\s*(.+?)(?:,|$)""", I)
    val dr = Regex("""^(Dr\.? .{2,40}?)(?:,|$)""")
    val doc = Doc(
        id, file, title = titled?.text ?: file.replace(Regex("""\.\w+$"""), ""), org = top.find { it !== titled && at(it) < at(titled!!) }?.text ?: "", pages = pages, lines = lines, sections = emptyList(),
        date = date?.iso ?: "", unsure = date?.unsure ?: false, author = cells.firstNotNullOfOrNull { said.find(it)?.groupValues?.get(1) } ?: cells.firstNotNullOfOrNull { dr.find(it)?.groupValues?.get(1) } ?: "",
        personal = cells.any { NAMED.containsMatchIn(it) },
    )
    val start = if (titled != null) at(titled) else -1
    return sections(doc, lines.mapIndexed { i, l ->
        val next = lines.getOrNull(i + 1)
        val words = l.text.trim()
        when {
            i <= start -> Kind.SKIP
            !one(l) || words.length > 60 || datesIn(words).isNotEmpty() || Regex("[.,;]$").containsMatchIn(words) -> Kind.TEXT
            HEADING.containsMatchIn(words) || (letters(words).length > 3 && words == words.uppercase() && words.none { it in '0'..'9' }) || (next != null && one(next) && l.h > next.h * 1.05 && letters(words).length > 3) -> Kind.HEADING
            else -> Kind.TEXT
        }
    }, true)
}

private fun sections(doc: Doc, kinds: List<Kind>, any: Boolean): Doc {
    val out = mutableListOf<Pair<String, MutableList<Int>>>()
    doc.lines.forEachIndexed { i, l ->
        when (kinds[i]) {
            Kind.SKIP -> {}
            Kind.HEADING -> out += l.text.replace(Regex("""\s*:$"""), "") to mutableListOf()
            Kind.TEXT -> { if (out.isEmpty()) out += "About this paper" to mutableListOf(); out.last().second += i }
        }
    }
    return doc.copy(sections = out.mapIndexed { n, (title, lines) -> fillSection(doc, title, lines, n, any) })
}

private class Growing(val header: MutableList<String>, val cols: List<Double>, val mids: List<Double>, val rows: MutableList<Pair<MutableList<String>, MutableList<Int>>> = mutableListOf())
private class Part(val text: String, val line: Int)
private val BULLET = Regex("""^[•\-–]\s*""")
private val NUMBERED = Regex("""^\(?\d{1,2}[.)]\s+(?=\S)""")
private val PAIR = Regex("""^[^:]{2,30}\s*:\s*\S""")

private fun fillSection(doc: Doc, title: String, at: List<Int>, n: Int, any: Boolean): Section {
    val wide = doc.lines.maxOfOrNull { it.x + it.w }?.coerceAtLeast(0.0) ?: 0.0
    val passages = mutableListOf<Passage>()
    val tables = mutableListOf<Growing>()
    fun add(text: String, lines: List<Int>) { if (text.isNotBlank()) passages += Passage("${doc.id}:$n:${passages.size}", doc.id, title, text.trim(), lines.toList()) }
    var table: Growing? = null
    // Headings are often centred over their column, so elsewhere the nearest edge or middle decides.
    fun place(t: Growing, c: Cell): Int {
        if (!any) return t.cols.indexOfLast { c.x >= it - 3 }.coerceAtLeast(0)
        val mid = c.x + c.w / 2
        val far = t.cols.mapIndexed { i, x -> min(abs(x - c.x), abs(t.mids[i] - mid)) }
        return far.indexOf(far.min())
    }
    fun fill(t: Growing, cells: MutableList<String>, l: Line) { for (c in l.cells) { val p = place(t, c); cells[p] = "${cells[p]} ${c.text}".trim() } }
    val para = mutableListOf<Part>()
    fun flush() { if (para.isNotEmpty()) sentences(para).forEach { add(it.first, it.second) }; para.clear() }

    at.forEachIndexed { k, i ->
        val l = doc.lines[i]
        val prev = if (k > 0) doc.lines[at[k - 1]] else null
        val gap = if (prev != null && prev.page == l.page) l.y - prev.y else 99.0
        val bullet = BULLET.containsMatchIn(l.text)
        // "Name: ...   Date: ..." side by side is not a table.
        if (any && l.cells.size >= 2 && l.cells.all { PAIR.containsMatchIn(it.text) }) { flush(); table = null; for (c in l.cells) add(c.text, listOf(i)); return@forEachIndexed }
        table?.let { t ->
            if (gap < 16 && !bullet && l.x >= t.cols[0] - 1) { // a wrapped cell
                val row = t.rows.lastOrNull()
                fill(t, row?.first ?: t.header, l)
                row?.second?.add(i)
                return@forEachIndexed
            }
        }
        if (gap > 25) table = null // a new table under the first
        if (l.cells.size >= 2 && !bullet) {
            flush()
            val t = table
            if (t == null) {
                val next = at.getOrNull(k + 1)?.let { doc.lines[it] }
                val cols = l.cells.map { it.x }.toMutableList()
                val header = l.cells.map { it.text }.toMutableList()
                if (next != null && next.x < cols[0] - 5) { cols.add(0, next.x); header.add(0, "") }
                val more = cols.size - l.cells.size
                table = Growing(header, cols, cols.mapIndexed { j, x -> l.cells.getOrNull(j - more)?.let { it.x + it.w / 2 } ?: x }).also { tables += it }
            } else {
                val cells = MutableList(t.cols.size) { "" }
                fill(t, cells, l)
                t.rows += cells to mutableListOf(i)
            }
            return@forEachIndexed
        }
        table = null
        if (bullet) { flush(); para += Part(l.text.replace(BULLET, ""), i) }
        else {
            // Elsewhere a new line is a new thing, unless the one before it was full.
            if (any && (NUMBERED.containsMatchIn(l.text) || (prev != null && prev.x + prev.w < wide * .8))) flush()
            para += Part(if (any) l.text.replace(NUMBERED, "") else l.text, i)
        }
    }
    flush()
    for (t in tables) for ((cells, lines) in t.rows) add(cells.mapIndexed { j, c -> if (j == 0 || c.isEmpty()) c else "${t.header[j]}: $c" }.filter { it.isNotEmpty() }.joinToString("; "), lines)
    return Section(title, at.toList(), passages, tables.map { t -> Table(t.header, t.rows.map { Row(it.first, it.second) }, t.cols, t.mids) })
}

private val STOP = Regex("""(?<!\b(?:Dr|Mr|Mrs|Ms|No|Tab|Cap|Inj|Syp|Syr|Ref|Pt|St|[A-Z]))\.(?=\s+[A-Z0-9])""")
/** Split a paragraph into sentences, remembering which printed lines each one touches. */
private fun sentences(para: List<Part>): List<Pair<String, List<Int>>> {
    val joined = para.joinToString(" ") { it.text }
    val out = mutableListOf<Pair<String, List<Int>>>()
    var start = 0
    for (end in STOP.findAll(joined).map { it.range.first + 1 } + joined.length) {
        val lines = mutableListOf<Int>()
        var at = 0
        for (p in para) { if (at < end && at + p.text.length > start) lines += p.line; at += p.text.length + 1 }
        val text = joined.substring(start, end).trim()
        if (Regex("""^\d+\.$""").matches(text)) continue // "1." belongs to the sentence after it
        out += text.replace(Regex("""^\d+\. """), "") to lines
        start = end
    }
    return out
}
