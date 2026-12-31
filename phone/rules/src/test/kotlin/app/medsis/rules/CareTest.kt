package app.medsis.rules

import kotlin.test.*

class CareTest {
    private val today = Golden.TODAY
    private val spots = Golden.spots("maya")
    private val odd = oddOrgans(spots)
    private val goals = goalsFor(Golden.record("maya"), Golden.advice("maya"), Golden.docs("maya"), Golden.slots("maya"))
    private fun d(n: Int) = addDays(today, -n)
    private fun day(taken: Set<String> = emptySet(), vararg a: Pair<String, String>) = Day(today, taken, mapOf(*a))
    /** Four weeks, the last seven days different from the rest. */
    private fun weeks(now: Seen, before: Seen) = (1..28).associate { d(it) to if (it <= 7) now else before }
    private fun all(seen: Map<String, Seen> = emptyMap(), days: List<Day> = emptyList(), readings: List<Reading> = emptyList(), unwell: Boolean = false, g: List<Goal> = goals) = tips(g, spots, days, seen, readings, today, unwell)

    @Test fun `a tablet counts more than a leaflet, and half a walk is half`() {
        assertEquals(setOf("sugar", "fats"), odd)
        assertTrue(care(Organ.FATS, goals, day(setOf("night")), odd) > care(Organ.FATS, goals, day(a = arrayOf("habit:greens" to "yes")), odd))
        val half = care(Organ.HEART, goals, day(a = arrayOf("steps" to "1500", "stepgoal" to "3000")), odd)
        assertEquals(care(Organ.HEART, goals, day(a = arrayOf("steps" to "3000", "stepgoal" to "3000")), odd) / 2, half, .001f)
        assertEquals(0f, care(Organ.LUNGS, goals, day(), odd))
        for (o in Organ.entries) { val mine = goalsOf(o, goals); if (mine.isNotEmpty()) assertEquals(1f, care(o, goals, day(setOf("morning", "meal1", "meal2", "night"), *mine.filter { it.slots.isEmpty() }.map { it.id to "yes" }.toTypedArray()), odd), .001f, "everything done is all green: $o") }
    }
    @Test fun `sleep counts when it is known, and is left out when it is not`() {
        val tablet = setOf("morning")
        val none = care(Organ.HEART, goals, day(tablet), odd)
        assertTrue(care(Organ.HEART, goals, day(tablet, "sleep" to "450"), odd) > none)
        assertEquals(care(Organ.KIDNEYS, goals, day(tablet), odd), care(Organ.KIDNEYS, goals, day(tablet, "sleep" to "100"), odd))
        assertNull(Seen(300, by = "phone").sure); assertEquals(300, Seen(300, by = "watch").sure)
        val asked = Goal("habit:sleep", "Sleep enough", setOf(Organ.HEART)); assertTrue(isDone(asked, day(a = arrayOf("sleep" to "430")))); assertFalse(isDone(asked, day(a = arrayOf("sleep" to "300"))))
    }
    @Test fun `the night from a quiet phone`() {
        // Minutes since 18:00. Used until 22:30, a glance at 3:00, up at 6:15.
        val n = night(listOf(60..90, 200..270, 540..542, 735..760), 800)!!
        assertEquals("22:45" to "06:15", n.from to n.to); assertEquals(735 - 270 - 15 - 2, n.sleep); assertEquals("phone", n.by)
        assertNull(night(emptyList(), 900), "switched off all night"); assertNull(night(listOf(60..270), 700), "still asleep, or not picked up yet"); assertNull(night(listOf(60..70), 1080), "left in a drawer all day")
        assertNull(night((0..1000 step 100).map { it..it + 10 }, 1010), "in use all night: nothing to say")
        assertEquals(450, span("22:30", "06:00")); assertEquals("7 h 30 min", hours(450)); assertEquals("7 h", hours(420)); assertEquals("40 min", hours(40))
    }
    @Test fun `short nights beside a result out of range`() {
        val t = all(weeks(Seen(320, by = "watch"), Seen(440, by = "watch"))).single()
        assertEquals("Go to bed half an hour earlier tonight", t.title); assertEquals("You slept about 5 h 20 min a night this week", t.why[0]); assertTrue(t.why.any { "HbA1c" in it && "higher than the range" in it }); assertTrue(t.refs.isNotEmpty()); assertFalse(t.why.any { "estimate" in it })
        val p = all(weeks(Seen(320, by = "phone", late = 50), Seen())).single(); assertEquals("Put the phone away an hour before bed", p.title); assertTrue(p.why.any { "estimate" in it })
        assertEquals(emptyList(), all(weeks(Seen(450, by = "watch"), Seen(450, by = "watch")))); assertEquals(emptyList(), all((1..3).associate { d(it) to Seen(200, by = "watch") }), "three nights say nothing yet")
    }
    @Test fun `phone time only beside her own`() {
        assertEquals(emptyList(), all(weeks(Seen(screen = 600, late = 0), Seen(screen = 600, late = 0))), "a lot, but usual for her")
        assertEquals(emptyList(), all(weeks(Seen(screen = 600), Seen())), "nothing to compare with")
        val t = all(weeks(Seen(screen = 250), Seen(screen = 180))).single(); assertEquals("Stand up and walk a little each hour", t.title); assertEquals("About 4 h 10 min on the phone each day this week. Usually it is 3 h.", t.why[0])
        assertEquals("Take a break from the phone each hour", all(weeks(Seen(screen = 250), Seen(screen = 180)), g = goals.filter { it.id != "habit:walk" }).single().title, "nobody asked her to walk")
    }
    @Test fun `walking, and never when unwell`() {
        val days = (0..7).map { Day(d(it), answers = mapOf("steps" to "1200", "stepgoal" to "3000", "habit:sugar" to "yes", "habit:greens" to "yes")) }
        val t = all(days = days).single(); assertEquals("walk", t.id); assertEquals("You walked about 1,200 steps a day this week. Your goal is 3,000.", t.why[0]); assertTrue(t.why.any { "LDL" in it })
        assertEquals(emptyList(), all(days = days, unwell = true)); assertEquals(emptyList(), all(weeks(Seen(screen = 250), Seen(screen = 180)), unwell = true)); assertEquals(emptyList(), all(days = days, g = goals.filter { it.id != "habit:walk" }))
        assertEquals(emptyList(), all(days = days.map { it.copy(answers = it.answers + ("cardio" to "30")) }), "timed walks count too")
        assertEquals(setOf("habit:sugar", "habit:greens"), all(days = (0..7).map { Day(d(it)) }).map { it.id }.toSet(), "only what helps an organ out of range")
    }
    @Test fun `home numbers go to the clinic, before everything else`() {
        fun bp(v: Double, w: Double) = (1..4).map { Reading("Blood pressure", d(it), v, w) }
        val tired = weeks(Seen(320, by = "watch"), Seen(440, by = "watch"))
        val t = tipToday(all(tired, readings = bp(144.0, 88.0)), today)!!; assertTrue(t.clinic); assertEquals("Your last 4 readings at home are about 144/88", t.why[0])
        assertTrue(all(readings = bp(126.0, 78.0)).isEmpty()); assertTrue(all(readings = bp(150.0, 95.0).take(2)).isEmpty(), "two are too few")
        val sugar = (1..3).map { Reading("Blood sugar", d(it), 9.0) } + (10..14).map { Reading("Blood sugar", d(it), 6.0) }; assertEquals("glucose", all(readings = sugar).single().id)
        val kilos = listOf(Reading("Weight", d(5), 66.0), Reading("Weight", today, 68.5)); assertTrue(all(readings = kilos).isEmpty()); assertEquals("2.5 kg more within a week", all(readings = kilos, g = goals + Goal("habit:weigh", "Weigh yourself", setOf(Organ.HEART))).single().why[0])
        assertEquals("pulse", all(weeks(Seen(pulse = 74), Seen(pulse = 60))).single().id)
    }
    @Test fun `the screen's own list`() {
        val m = 60_000L
        assertEquals(listOf(0L..5 * m, 10 * m..12 * m, 20 * m..30 * m), uses(listOf(5 * m to false, 10 * m to true, 11 * m to true, 12 * m to false, 13 * m to false, 20 * m to true), 0, 30 * m))
        assertEquals(6, within(listOf(0L..5 * m, 10 * m..14 * m), 2 * m, 13 * m)); assertEquals(emptyList(), uses(emptyList(), 0, 9))
    }
    @Test fun `no suggestion touches a tablet`() {
        val everything = all(weeks(Seen(300, by = "phone", screen = 400, late = 60, pulse = 80), Seen(440, by = "watch", screen = 200, late = 0, pulse = 60)), (0..7).map { Day(d(it), answers = mapOf("steps" to "900", "stepgoal" to "3000")) }, (1..4).map { Reading("Blood pressure", d(it), 150.0, 95.0) })
        assertTrue(everything.size >= 6); assertTrue(everything.none { t -> Regex("tablet|dose|medicine|\\bmg\\b(?!/)", RegexOption.IGNORE_CASE).containsMatchIn(t.title) || t.id.startsWith("med:") })
        assertNotEquals(tipToday(everything.filter { !it.clinic }, today), tipToday(everything.filter { !it.clinic }, addDays(today, 1)))
    }
    @Test fun `medicines are called by name`() { val s = DoseSlot("meal1", "x", "08:30", listOf("Metformin 1000 mg", "Vitamin D3 2.5 mg"), "morning", listOf("Metformin 1000 mg")); assertEquals("Metformin and Vitamin D3", s.called); assertEquals("8:30 am, with food", s.small); assertEquals("50 mg, 8:30 am", s.copy(medicines = listOf("Losartan 50 mg"), food = emptyList()).small) }
    @Test fun `one small question a day`() {
        fun q(a: Map<String, Answer> = emptyMap(), day: String = "2026-12-29") = smallQuestion(a, emptyList(), 1, 1, true, day)
        assertEquals("q:remedy", q()!!.key); val said = mapOf("q:remedy" to Answer("no", "2026-12-29T10:00")); assertEquals(null, q(said)); assertEquals("q:reading:2026-12", q(said, "2026-12-30")!!.key)
    }
}
