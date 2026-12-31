package app.medsis.rules

import kotlinx.serialization.json.Json

/**
 * The laptop's src/shared/nepali.ts, line for line, with the same phrases (resources/nepali/phrases.json). NepaliTest holds the two together.
 * The rules keep working in English; only what is shown is turned into Nepali. A phrase that is not in the file stays in English.
 */
object Nepali {
    @Volatile var on = false
    private val phrases by lazy { Translator(Json.decodeFromString<Map<String, String>>(Nepali::class.java.getResource("/phrases.json")!!.readText())) }
    fun say(s: String) = phrases(s)
}
/** Everything on its way to the screen goes through this. */
fun tr(s: String) = if (Nepali.on) Nepali.say(s) else s

class Translator(private val exact: Map<String, String>) {
    private class Shape(val re: Regex, val names: List<String>, val ne: String, val quoted: List<Boolean>, val words: Int)
    private val known = object : LinkedHashMap<String, String>() { override fun removeEldestEntry(e: MutableMap.MutableEntry<String, String>) = size > 5000 }
    private val shapes = exact.entries.filter { HOLES.containsMatchIn(it.key) }.map { (en, ne) ->
        val names = HOLES.findAll(en).map { it.groupValues[1] }.toList()
        val plain = en.split(HOLES)
        Shape(Regex("^" + plain.mapIndexed { i, p -> (if (p.isEmpty()) "" else Regex.escape(p)) + (names.getOrNull(i)?.let { "(${HOLE[it[0]]})" } ?: "") }.joinToString("") + "$", RegexOption.DOT_MATCHES_ALL), names, ne, plain.dropLast(1).map { it.endsWith('"') }, plain.sumOf { it.length })
    }.sortedByDescending { it.words }

    operator fun invoke(text: String): String {
        if (!LATIN.containsMatchIn(text)) return text
        return synchronized(known) { known.getOrPut(text) {
            val mid = text.trim()
            text.takeWhile { it.isWhitespace() } + say(mid.replace(SPACE, " ")) + text.takeLastWhile { it.isWhitespace() }
        } }
    }
    private fun whole(s: String): String? {
        exact[s]?.let { return it }
        if (ONLY_DATE.matches(s)) return dates(s)
        next@ for (x in shapes) {
            val m = x.re.find(s) ?: continue
            val said = HashMap<String, String>()
            for ((i, name) in x.names.withIndex()) {
                val v = m.groupValues[i + 1]
                if (name[0] in "xq" && !x.quoted[i] && NEW_SENTENCE.containsMatchIn(v)) continue@next
                said[name] = when (name[0]) { 'd' -> dates(v); 'x' -> say(v); else -> v }
            }
            return HOLES.replace(x.ne) { said.getValue(it.groupValues[1]) }
        }
        return null
    }
    /** Splits, and keeps what it split at. */
    private fun cut(s: String, at: Regex): List<String> { val out = mutableListOf<String>(); var from = 0; for (m in at.findAll(s)) { out += s.substring(from, m.range.first); out += m.value; from = m.range.last + 1 }; return out + s.substring(from) }
    private fun join(p: List<String>, f: (String) -> String) = p.mapIndexed { i, x -> if (i % 2 == 1) (if (x == " and ") " र " else x) else f(x) }.joinToString("")
    private fun say(s: String): String {
        if (!LATIN.containsMatchIn(s) || (QUOTE.matches(s) && !INNER.containsMatchIn(s.substring(1, s.length - 1)))) return s
        val medicines = cut(s, NEXT_MEDICINE)
        if (medicines.size > 1 && MEDICINE.containsMatchIn(s) && !NEW_SENTENCE.containsMatchIn(s)) return join(medicines, ::say)
        val noted = cut(s, AFTER_NOTE)
        if (noted.size > 1 && noted.filterIndexed { i, _ -> i % 2 == 0 }.all { NOTED.matches(it) }) return join(noted, ::say)
        whole(s)?.let { return it }
        if (s.endsWith('.')) whole(s.dropLast(1))?.let { return if (it.last() in "।?!") it else "$it।" }
        val parts = SENTENCE.findAll(s).map { it.value }.toList()
        if (parts.size > 1 && parts.joinToString("") == s) return parts.joinToString("") { p -> val end = p.takeLastWhile { it.isWhitespace() }; say(p.dropLast(end.length)) + end }
        val list = cut(s, LIST)
        if (list.size > 1 && !Regex("[\"“(]").containsMatchIn(s) && list.filterIndexed { i, _ -> i % 2 == 0 }.all { whole(it) != null }) return join(list) { whole(it)!! }
        return dates(s)
    }
    companion object {
        private const val MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"
        private val MONTH_NE = "जनवरी|फेब्रुअरी|मार्च|अप्रिल|मे|जुन|जुलाई|अगस्ट|सेप्टेम्बर|अक्टोबर|नोभेम्बर|डिसेम्बर".split('|')
        private const val DATE = "(?:\\d{1,2} )?(?:$MONTHS)(?: \\d{4})?|\\d{1,2}:\\d\\d (?:am|pm)"
        private val HOLE = mapOf('n' to "\\d+(?:[.,/]\\d+)*", 'd' to DATE, 'q' to ".+?", 'x' to ".+?")
        private val HOLES = Regex("\\{([ndqx]\\d?)\\}")
        private val LATIN = Regex("[A-Za-z]"); private val SPACE = Regex("\\s+"); private val ONLY_DATE = Regex("(?:$DATE)")
        private val NEW_SENTENCE = Regex("(?<!\\bDr|\\b[A-Z])[.!?][\"”]?\\s+(?=[\"“]?[A-Z])")
        private val NEXT_MEDICINE = Regex("(?:, | and )(?=[A-Z][A-Za-z-]+ [\\d.]+ mg\\b)"); private val MEDICINE = Regex("^[A-Z][A-Za-z-]+ [\\d.]+ mg\\b")
        private val AFTER_NOTE = Regex("(?<=\\))(?:, | and )(?=[A-Z])"); private val NOTED = Regex("[A-Z][A-Za-z-]+ \\([^()]*\\)")
        private val QUOTE = Regex("[\"“].*[\"”]", RegexOption.DOT_MATCHES_ALL); private val INNER = Regex("[\"”].*[\"“]", RegexOption.DOT_MATCHES_ALL)
        private val SENTENCE = Regex("(?:[\"“][^\"”]*[\"”]|\\bDr\\. |\\b[A-Z]\\. |[^.!?\"“]|[.!?](?!\\s))+[.!?]*[\"”]?\\s*|[.!?]\\s*")
        private val LIST = Regex(", | and | · |; ")
        private val SHORT = Regex("^(\\d{1,2}) (Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$")
        fun dates(s: String) = Regex("\\b(\\d{1,2}):(\\d\\d) (am|pm)\\b").replace(s) { val (h, m, half) = it.destructured; val t = h.toInt() % 12 + (if (half == "pm") 12 else 0); "${if (t < 4) "राति" else if (t < 12) "बिहान" else if (t < 16) "दिउँसो" else if (t < 20) "बेलुका" else "राति"} $h:$m" }
            .replace(Regex("\\b(?:$MONTHS)\\b")) { MONTH_NE[MONTHS.split('|').indexOf(it.value)] }
            .replace(SHORT) { m -> "${m.groupValues[1]} ${MONTH_NE[MONTHS.split('|').indexOfFirst { it.startsWith(m.groupValues[2]) }]}" }
    }
}
