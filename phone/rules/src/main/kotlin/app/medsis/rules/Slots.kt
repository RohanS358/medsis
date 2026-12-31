package app.medsis.rules

/** Port of slots in src/main/reminders.ts. Papers say "morning" and "with meals", never a time: these are starting points to change. */
val DEFAULT_TIMES = mapOf("morning" to "08:00", "meal1" to "08:30", "afternoon" to "13:00", "meal2" to "19:00", "evening" to "18:00", "night" to "21:00")
/** Later than this, a tablet reminder is dropped: "take your tablets" three hours late could lead to a double dose. */
const val LATE = 60
fun minutes(t: String) = t.take(2).toInt() * 60 + t.substring(3, 5).toInt()

private val NAMES = mapOf("morning" to "Morning", "meal1" to "With your first main meal", "afternoon" to "Afternoon", "meal2" to "With your second main meal", "evening" to "Evening", "night" to "Night")
private val DAY_PARTS = listOf("morning" to Regex("morning|breakfast"), "afternoon" to Regex("afternoon|midday|noon|lunch"), "evening" to Regex("evening|dinner|supper"), "night" to Regex("""night|\bbed"""))
/** "with meals" and "after food" count. "before meals" and "on an empty stomach" do not. */
private fun withMeal(how: String) = Regex("""\b(with|after|during)\b[^,;]*\b(meals?|food|breakfast|lunch|dinner|supper)\b""").containsMatchIn(how) && !Regex("""\b(not|without|empty|before)\b""").containsMatchIn(how)

fun slots(r: Record, times: Map<String, String> = DEFAULT_TIMES): Slots {
    val by = mutableMapOf<String, MutableList<String>>()
    val unclear = mutableListOf<String>()
    val food = mutableSetOf<String>()
    for (m in r.medicines.filter { it.status == "current" }) {
        fun has(re: String) = Regex(re).containsMatchIn(m.how)
        val often = if (has("""\bonce\b""")) 1 else if (has("""\btwice\b""")) 2 else if (has("""\bthree times\b""")) 3 else 0
        val text = "${m.name} ${m.mg?.let(::num) ?: ""} mg"
        val said = DAY_PARTS.filter { it.second.containsMatchIn(m.how) }.map { it.first }
        // As many times named as tablets a day, or it is not clear.
        val at = if (often > 0 && said.size == often) said else if (often == 1 && said == listOf("evening", "night")) listOf("night") else if (often == 2 && has("meal|food")) listOf("meal1", "meal2") else null
        if (at != null && withMeal(m.how)) food += text
        if (at != null) for (a in at) by.getOrPut(a) { mutableListOf() } += text else unclear += "${m.name} ${dose(m.mg, m.how)}" // never guess a time
    }
    return Slots(listOf("morning", "meal1", "afternoon", "evening", "meal2", "night").filter { it in by }.map { id ->
        val time = times[id] ?: DEFAULT_TIMES.getValue(id)
        // Meals have no fixed part of the day, so the time they are eaten decides.
        val part = if (id == "meal1" || id == "meal2") (if (time < "12:00") "morning" else if (time < "17:00") "afternoon" else "evening") else id
        DoseSlot(id, NAMES.getValue(id), time, by.getValue(id), part, by.getValue(id).filter { it in food })
    }.sortedBy { it.time }, unclear)
}
/** "Losartan and Metformin": how alerts, widgets and warnings call what is due. The strength stays with the time, in the small line. */
fun called(medicines: List<String>) = list(medicines.map { it.replace(Regex(""" [\d.,]* mg$"""), "") }.distinct())
val DoseSlot.called get() = called(medicines)
/** "50 mg, 8:00 am, with food" */
val DoseSlot.small get() = listOfNotNull(medicines.singleOrNull()?.let { Regex("""[\d.,]+ mg$""").find(it)?.value }, clock12(time), if (food.isNotEmpty()) "with food" else null).joinToString(", ")
