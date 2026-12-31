package app.medsis.rules

import java.time.LocalDate
import java.time.temporal.ChronoUnit
import kotlin.math.abs

/** Port of src/shared/dates.ts. */
private val MONTHS = listOf("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December")
internal val I = RegexOption.IGNORE_CASE

/** 500.0 -> "500", 7.5 -> "7.5" */
fun num(n: Double): String = if (n == Math.rint(n)) n.toLong().toString() else n.toString()

/** "2026-05-12" -> "12 May 2026"; "2026-05" -> "May 2026" */
fun human(iso: String, withYear: Boolean = true): String {
    val p = iso.split('-').map { it.toIntOrNull() ?: 0 }
    val m = p.getOrElse(1) { 0 }
    if (m == 0) return iso
    return listOfNotNull(p.getOrNull(2)?.takeIf { it != 0 }?.toString(), MONTHS[m - 1], if (withYear) p[0].toString() else null).joinToString(" ")
}
fun daysBetween(a: String, b: String): Int = ChronoUnit.DAYS.between(LocalDate.parse(a), LocalDate.parse(b)).toInt()
fun addDays(iso: String, n: Int): String = LocalDate.parse(iso).plusDays(n.toLong()).toString()
/** 31 January and one month is 3 March, as on the laptop, not 28 February. */
fun addMonths(iso: String, n: Int): String { val d = LocalDate.parse(iso); return d.withDayOfMonth(1).plusMonths(n.toLong()).plusDays(d.dayOfMonth - 1L).toString() }
fun monthNumber(name: String): Int = MONTHS.indexOfFirst { it.equals(name, true) } + 1
/** "19:00" -> "7:00 pm" */
fun clock12(t: String): String { val h = t.take(2).toInt() % 12; return "${if (h == 0) 12 else h}:${t.substring(3, 5)} ${if (t < "12") "am" else "pm"}" }
fun humanise(text: String): String = Regex("""\b\d{4}-\d{2}-\d{2}\b""").replace(text) { human(it.value) }

/** How long ago, or how long until: "7 weeks ago", "in 6 weeks". A bare month is counted in months. */
fun ago(iso: String, today: String): String {
    val full = iso.length > 7
    val n = if (full) daysBetween(iso, today) else 0
    val d = abs(n)
    val (y, m) = iso.split('-').map { it.toInt() }
    val (ty, tm) = today.split('-').map { it.toInt() }
    val months = if (full) (d / 30.4).toInt() else abs((ty - y) * 12 + tm - m)
    val past = if (full) n > 0 else iso < today.take(7)
    if (full && d < 2) return if (n == 0) "today" else if (n > 0) "yesterday" else "tomorrow"
    if (!full && months == 0) return "this month"
    val (k, unit) = when {
        full && d < 14 -> d to "day"
        full && d < 63 -> Math.round(d / 7.0).toInt() to "week"
        months < 24 -> months to "month"
        else -> months / 12 to "year"
    }
    val long = "$k $unit${if (k == 1) "" else "s"}"
    return if (past) "$long ago" else "in $long"
}
/** The same inside a sentence: "found February 2026" -> "found 10 months ago". Never for words quoted from a paper. */
fun fromToday(text: String, today: String): String = Regex("""\b(?:(\d{1,2}) )?([A-Z][a-z]+) (\d{4})\b""").replace(text) {
    val (d, name, y) = it.destructured
    val m = monthNumber(name)
    if (m == 0) it.value else ago("$y-${m.toString().padStart(2, '0')}${if (d.isEmpty()) "" else "-" + d.padStart(2, '0')}", today)
}

@kotlinx.serialization.Serializable data class Found(val iso: String, val at: Int, val unsure: Boolean)
private fun real(y: Int, m: Int, d: Int): String = if (y !in 1900..2069) "" else runCatching { LocalDate.of(y, m, d).toString() }.getOrDefault("")
private val DATE = Regex("""\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b|\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b|\b(\d{1,2})(?:st|nd|rd|th)?[-\s]+([A-Za-z]{3,9})\.?,?[-\s]+(\d{4})\b|\b([A-Za-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})\b""")
/** Dates as papers write them. 3/4/2026 is read day first (unless the paper is known to put the month first) and marked unsure. A Nepali year such as 2083 is left out. */
fun datesIn(text: String, monthFirst: Boolean = false): List<Found> = DATE.findAll(text).mapNotNull { m ->
    val g = m.groupValues
    fun n(i: Int) = g[i].toIntOrNull() ?: 0
    fun month(s: String): Int { val l = s.lowercase().let { if (it == "sept") "sep" else it }; return MONTHS.indexOfFirst { it.lowercase().startsWith(l) } + 1 }
    val numeric = g[4].isNotEmpty()
    val iso = when {
        g[1].isNotEmpty() -> real(n(1), n(2), n(3))
        numeric -> if (n(4) > 12 || (n(5) <= 12 && !monthFirst)) real(n(6), n(5), n(4)) else real(n(6), n(4), n(5))
        g[7].isNotEmpty() -> real(n(9), month(g[8]), n(7))
        else -> real(n(12), month(g[10]), n(11))
    }
    if (iso.isEmpty()) null else Found(iso, m.range.first, numeric && n(4) <= 12 && n(5) <= 12 && n(4) != n(5))
}.toList()
