package app.medsis.rules

/** Turns what is on the screen into what a person would say: the laptop's src/main/speech.ts, line for line. tests/spoken.json holds the two together. */
private val ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(' ')
private val TENS = listOf("", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety")
private val ORDINAL = mapOf(1 to "first", 2 to "second", 3 to "third", 5 to "fifth", 8 to "eighth", 9 to "ninth", 12 to "twelfth", 20 to "twentieth", 30 to "thirtieth")
private const val MONTH = "January|February|March|April|May|June|July|August|September|October|November|December"
private fun two(n: Int) = if (n < 20) ONES[n] else TENS[n / 10] + if (n % 10 > 0) "-" + ONES[n % 10] else ""
private fun nth(n: Int) = ORDINAL[n] ?: if (n < 20) ONES[n] + "th" else "${TENS[n / 10]}-${ORDINAL[n % 10] ?: (ONES[n % 10] + "th")}"
/** 148 -> "one forty-eight". A voice asked to say "138" can sound like "188". */
private fun pressure(n: Int) = if (n in 101..199) "one ${if (n % 100 < 10) "oh " else ""}${two(n % 100)}" else if (n < 100) two(n) else "$n"
private fun clock(h: Int, m: Int) = "${(h % 12).let { if (it == 0) 12 else it }}${if (m > 0) " ${if (m < 10) "oh " else ""}${two(m)}" else ""} ${if (h < 12) "A M" else "P M"}"

fun spoken(text: String): String = text
    .replace(Regex("""\b(\d{1,2}) ($MONTH)\b(?: 20(\d\d))?""")) { val (d, m, y) = it.destructured; "the ${nth(d.toInt())} of $m${if (y.isEmpty()) "" else ", twenty ${two(y.toInt())}"}" }
    .replace(Regex("""\b($MONTH) 20(\d\d)\b""")) { "${it.groupValues[1]}, twenty ${two(it.groupValues[2].toInt())}" }
    .replace(Regex("""\b([01]?\d|2[0-3]):([0-5]\d)(?: ?([ap])m)?\b""", I)) { val (h, m, half) = it.destructured; clock(if (half.isEmpty()) h.toInt() else h.toInt() % 12 + if (half.equals("p", true)) 12 else 0, m.toInt()) }
    .replace(Regex("""\s*(mL/min/1\.73 m2|mg/dL|mmol/L|mg/g|g/dL|U/L|mIU/L|mmHg)"""), "")
    .replace(Regex("""\b(\d{2,3})/(\d{2,3})\b""")) { "${pressure(it.groupValues[1].toInt())} over ${pressure(it.groupValues[2].toInt())}" }
    .replace(Regex("""(\d)\s*mg\b"""), "$1 milligrams").replace(Regex("""(\d)\s*kg\b"""), "$1 kilos").replace(Regex("""(\d)\s*%"""), "$1 percent").replace(Regex("""(\d) - (\d)"""), "$1 to $2")
    .replace("HbA1c", "H B A one C").replace(Regex("""\b(LDL|HDL|ALT|TSH)\b""")) { it.value.toList().joinToString(" ") }.replace(Regex("""\beGFR\b"""), "E G F R").replace(Regex("""\bDr\. (?:[A-Z]\. )?"""), "Doctor ")
    .replace(Regex("""["“”•]"""), "").replace(Regex("""\s*\(([^)]*)\)"""), ", $1,").replace(";", ",").replace(Regex(""",\s*([.,!?:])"""), "$1").replace(Regex("""\s+"""), " ").trim()
/** One sentence at a time, so the first is heard at once and Stop works straight away. */
fun sentences(text: String): List<String> = Regex("""[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]*""").findAll(spoken(text)).map { it.value.trim() }.filter { s -> s.any { it.isLetterOrDigit() } }.toList()
