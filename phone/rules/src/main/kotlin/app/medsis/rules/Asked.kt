package app.medsis.rules

/** Turns what a paper recommends into goals. Rules only: an amount is taken only when the paper writes it, and every goal keeps the line it came from. */
data class WalkTarget(val steps: Int, val minutes: Int, /** The paper says to go up little by little. */ val slowly: Boolean, val ref: Ref?, /** The amount is from a leaflet, not from her doctor. */ val general: Boolean)
/** An ordinary walk is about 100 steps a minute. General knowledge. */
const val A_MINUTE = 100

private fun amount(t: String): Pair<Int?, Int?> {
    val steps = Regex("""(\d{1,3}(?:,\d{3})+|\d{4,5})(?:\s*(?:-|–|to)\s*[\d,]+)?\s*steps""", I).find(t)?.groupValues?.get(1)?.replace(",", "")?.toInt()
    val minutes = Regex("""(\d{1,3})(?:\s*(?:-|–|to)\s*\d{1,3})?\s*(?:min\b|mins\b|minutes?\b)""", I).find(t)?.groupValues?.get(1)?.toInt() ?: if (Regex("half an hour|half hour", I).containsMatchIn(t)) 30 else Regex("""(?:\b(\d)|\b(?:an|one))\s*(?:hours?|hrs?)\b""", I).find(t)?.let { (it.groupValues[1].toIntOrNull() ?: 1) * 60 }
    return steps?.takeIf { it in 500..30000 } to minutes?.takeIf { it in 5..180 }
}
private val WALK = Regex("""\bwalk(?!.*barefoot)|\bexercis|\bsteps\b""", I)
/** Her doctor's number first; without one, the number in a leaflet. Null: no paper names an amount. */
fun walkTarget(advice: List<Advice>, docs: List<Doc>): WalkTarget? {
    val own = advice.filter { it.habit == "walk" || WALK.containsMatchIn(it.text) }
    val slowly = own.any { Regex("slowly|gradual|little by little|build(ing)? up", I).containsMatchIn(it.text) }
    fun of(t: String, ref: Ref?, general: Boolean) = amount(t).let { (s, m) -> if (s == null && m == null) null else WalkTarget(s ?: (m!! * A_MINUTE), m ?: (s!! / A_MINUTE), slowly, ref, general) }
    return own.firstNotNullOfOrNull { of(it.text, it.refs.firstOrNull(), false) } ?: docs.filter { !it.personal }.asReversed().passages().filter { WALK.containsMatchIn(it.text) }.firstNotNullOfOrNull { of(it.text, ref(it), true) }
}
/** Steps for today. "Building up slowly" starts from her usual day and never passes the paper's number. */
fun stepsToday(target: WalkTarget?, usual: Int?): Int = when {
    target == null -> usual ?: START
    target.slowly -> minOf(target.steps, usual ?: START)
    else -> target.steps
}
/** For the first week, when no paper names an amount and her usual day is not known yet. Medsis's own choice. */
const val START = 3000

class More(val id: String, val title: String, re: String, val helps: Set<Organ>) { val re = Regex(re, I) }
/** Further things doctors ask for every day. "Limit your fluids" must never become "drink water", so limits have their own goal and come first. */
val MORE = listOf(
    More("fluidlimit", "Keep to your fluid limit", """(limit|restrict|reduce|less|not more than|no more than|maximum)\b.*\b(fluids?|water|drinks?)\b|\bfluid restriction""", setOf(Organ.HEART, Organ.KIDNEYS)),
    More("water", "Drink water", """\b(drink|plenty of|enough|intake of)\b.*\b(water|fluids?)\b|\b(water|fluids?)\b.*\b(litres?|liters?|glasses)\b""", setOf(Organ.KIDNEYS)),
    More("oil", "Easy on oil and fat", """\b(oily|fried|fatty|fat|ghee|butter|saturated)\b""", setOf(Organ.FATS, Organ.HEART)),
    More("fruit", "Eat fruit", """^(?!.*\b(avoid|limit|less|no)\b).*\bfruits?\b""", setOf(Organ.FATS)),
    More("sleep", "Sleep enough", """\bsleep\b.*\bhours?\b|\bhours?\b.*\bsleep\b""", setOf(Organ.HEART)),
    More("bp", "Measure blood pressure", """\b(check|measure|monitor|record|keep a (record|diary))\b.*\b(blood pressure|bp)\b""", setOf(Organ.HEART)),
    More("glucose", "Measure blood sugar", """\b(check|measure|monitor|record|test)\b.*\b(blood sugar|glucose|sugar level)""", setOf(Organ.SUGAR)),
    More("weigh", "Weigh yourself", """\b(weigh yourself|check your weight|(record|monitor) (your )?weight)""", setOf(Organ.HEART)),
)
private val DAILY = Regex("""\b(daily|every ?day|each day|(once|twice|three times) (a|per) day|every (morning|evening|night))\b""", I)
/** Goals from advice that is none of the usual habits. Anything a doctor asks for every day becomes a goal in the doctor's own words, so nothing is lost. */
fun moreGoals(advice: List<Advice>): List<Goal> = advice.filter { it.kind == "other" || it.kind == "habit" }.mapNotNull { a ->
    val m = MORE.find { it.re.containsMatchIn(a.text) }
    when {
        m != null -> Goal("habit:${m.id}", m.title, m.helps, ref = a.refs.firstOrNull())
        a.kind == "other" && DAILY.containsMatchIn(a.text) && a.icon != "phone" -> Goal("habit:own-${a.id}", a.text.removeSuffix("."), emptySet(), ref = a.refs.firstOrNull())
        else -> null
    }
}.distinctBy { it.id }
