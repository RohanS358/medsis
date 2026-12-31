package app.medsis.rules

import kotlin.math.min

/** The numbers here are Medsis's own choice, not medical advice, and can be lowered by hand. */
const val MOST_STEPS = 8000
/** Steps for a day, from the last days. Null in the first week, while the phone learns what is usual. `last` is the goal before. */
fun stepGoal(days: List<Int>, last: Int?): Int? {
    if (days.size < 7) return null
    val s = days.sorted()
    val usual = if (s.size % 2 == 1) s[s.size / 2].toDouble() else (s[s.size / 2 - 1] + s[s.size / 2]) / 2.0
    return min(min((Math.round(usual * 1.05 / 100) * 100).toInt(), MOST_STEPS), last?.plus(500) ?: MOST_STEPS)
}
/** The phone's counter runs from its last start and goes back to 0 then. `sensor`: what it said last time; null before the first reading. */
data class StepCount(val sensor: Long? = null, val today: Int = 0) {
    fun read(now: Long) = StepCount(now, today + when { sensor == null -> 0; now >= sensor -> (now - sensor).toInt(); else -> now.toInt() })
    fun newDay() = copy(today = 0)
}
