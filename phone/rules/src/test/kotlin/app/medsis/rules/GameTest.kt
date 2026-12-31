package app.medsis.rules

import kotlin.test.*

class GameTest {
    private val today = Golden.TODAY
    private val docs = Golden.docs("maya")
    private val slots = Golden.slots("maya")
    private val spots = Golden.spots("maya")
    private val goals = goalsFor(Golden.record("maya"), Golden.advice("maya"), docs, slots)
    private val tablets = setOf("morning", "meal1", "meal2", "night")
    private fun goal(id: String) = goals.first { it.id == id }
    private fun day(date: String, taken: Set<String>, vararg yes: String, more: Map<String, String> = emptyMap()) = Day(date, taken, yes.associate { "habit:$it" to "yes" } + more)

    @Test fun `Maya has eight goals, from her doctor and a leaflet`() {
        assertEquals(setOf("med:Losartan", "med:Metformin", "med:Atorvastatin", "habit:walk", "habit:sugar", "habit:salt", "habit:feet", "habit:greens"), goals.map { it.id }.toSet())
        assertEquals(listOf("meal1", "meal2"), goal("med:Metformin").slots)
        assertEquals(setOf(Organ.HEART, Organ.SUGAR, Organ.FATS), goal("habit:walk").helps)
        assertEquals(setOf("habit:feet", "habit:greens"), goals.filter { it.general }.map { it.id }.toSet())
        assertTrue(goals.all { it.ref != null }, "each says where it comes from")
    }
    @Test fun `organs turn green with their goals`() {
        val d = day(today, setOf("night"), "greens")
        assertEquals(Share(2, 3), green(Organ.FATS, goals, d))
        assertEquals(Share(3, 3), green(Organ.FATS, goals, d.copy(answers = d.answers + ("cardio" to "10"))))
        assertEquals(Share(0, 0), green(Organ.LUNGS, goals, d))
        assertEquals(goals.count { Organ.HEART in it.helps || Organ.SUGAR in it.helps }, green(Organ.EYES, goals, d).of)
        assertFalse(isDone(goal("med:Metformin"), day(today, setOf("meal1"))), "both doses")
    }
    @Test fun `a day counts at two thirds`() {
        fun end(d: Day) = settle(goals, d, mapOf(addDays(today, -1) to End.MISSED))
        assertEquals(End.KEPT, end(day(today, tablets, "walk", "sugar", "salt")))
        assertEquals(End.MISSED, end(day(today, tablets, "walk", "sugar")))
        assertEquals(End.KEPT, end(day(today, tablets - "night", "walk", "sugar", "salt", "feet")), "one missed tablet does not end a good day, so there is no reason to tick it falsely")
        assertFalse(settledTablets(slots.slots, day(today, tablets - "night"), "${today}T21:30"), "but the day is not good before its last tablet is taken or missed"); assertTrue(settledTablets(slots.slots, day(today, tablets - "night"), "${today}T22:01"))
    }
    @Test fun `rest, forgiveness and the streak`() {
        fun d(n: Int) = addDays(today, -n)
        assertEquals(End.REST, settle(goals, day(today, emptySet(), more = mapOf("feel" to "bad")), emptyMap()))
        assertEquals(End.REST, settle(emptyList(), Day(today), emptyMap()), "nothing to do is not a failure")
        assertEquals(End.FORGIVEN, settle(goals, Day(today), emptyMap()))
        assertEquals(End.MISSED, settle(goals, Day(today), mapOf(d(6) to End.FORGIVEN)))
        assertEquals(End.FORGIVEN, settle(goals, Day(today), mapOf(d(7) to End.FORGIVEN)))
        assertEquals(End.KEPT, settle(goals, Day(today), mapOf(today to End.KEPT)), "settled once, also if the clock goes back")
        assertEquals(3, streak(mapOf(d(1) to End.KEPT, d(2) to End.REST, d(3) to End.KEPT, d(4) to End.FORGIVEN, d(5) to End.KEPT, d(6) to End.MISSED, d(7) to End.KEPT), today))
        assertEquals(0, streak(emptyMap(), today))
        val month = mapOf("2026-11-30" to End.KEPT, "2026-12-01" to End.KEPT, "2026-12-02" to End.REST, "2026-12-03" to End.KEPT, "2026-12-04" to End.MISSED, "2026-12-05" to End.KEPT, "2026-12-07" to End.KEPT)
        assertEquals(2, longest(month, "2026-12"), "a rest day joins, a missed or unknown day ends, and only this month counts"); assertEquals(0, longest(month, "2026-10"))
    }
    @Test fun `never a late tablet, never twice`() {
        val night = slots.slots.first { it.id == "night" }
        fun at(t: String, d: Day = Day(today)) = offer(night, d, t)
assertEquals(Offer.WAIT, at("${today}T19:59")); assertEquals(Offer.SOON, at("${today}T20:00")); assertEquals(Offer.SOON, at("${today}T20:59")); assertEquals(Offer.TAKE, at("${today}T21:00")); assertEquals(Offer.TAKE, at("${today}T22:00")); assertEquals(Offer.MISSED, at("${today}T22:01")); assertFalse(mayTick(Offer.WAIT)); assertTrue(mayTick(Offer.MISSED)); assertFalse(mayTick(Offer.CLOSED))
        assertEquals(Offer.ANSWERED, at("${today}T21:05", Day(today, setOf("night")))); assertEquals(Offer.ANSWERED, at("${today}T22:30", Day(today, answers = mapOf("late:night" to "no"))))
        assertEquals(Offer.CLOSED, at("${addDays(today, 1)}T00:00"))
    }
    @Test fun `warnings fit the risk`() {
        val good = tablets
        fun d(n: Int, taken: Set<String> = good, vararg yes: String = arrayOf("walk"), more: Map<String, String> = emptyMap()) = day(addDays(today, -n), taken, *yes, more = more)
        fun warn(vararg days: Day) = warnings(goals, spots, days.toList(), today)
        assertEquals(emptyList(), warn(d(0, emptySet()), d(1), d(2), d(3)), "today is not over")
        assertEquals("missed:morning:$today", warnings(goals, spots, listOf(d(0, emptySet())), today, setOf("morning")).single().id, "missed by itself after the hour")
        warn(d(0, emptySet()), d(1, good - "night"), d(2)).single().let { assertEquals(Level.BLUE, it.level); assertContains(it.body, "Don't take two") }
        warn(d(0, emptySet()), d(1, good - "night"), d(2, good - "night")).single().let { assertEquals(Level.AMBER, it.level); assertContains(it.body, "phone your clinic or pharmacist") }
        assertEquals(emptyList(), warn(d(0, emptySet())), "days before the app was here are not missed")
        assertEquals("A short walk today?", warn(d(0, emptySet(), *emptyArray()), d(1, good, *emptyArray()), d(2, good, *emptyArray()), d(3, good, *emptyArray())).single().title)
        assertEquals(emptyList(), warn(d(0, emptySet(), *emptyArray()), d(1, good, *emptyArray()), d(2, good, *emptyArray(), more = mapOf("feel" to "bad")), d(3, good, *emptyArray())), "a day unwell is not held against her")
        // Cholesterol is out of range, blood pressure is not judged: the night tablet comes before the morning one.
        assertEquals(listOf("night", "morning"), warn(d(0, emptySet()), d(1, good - "night" - "morning")).map { it.id.split(':')[1] })
        assertFalse("walk" in nextHabits(goals, spots, day(today, emptySet(), more = mapOf("feel" to "bad"))).map { it.id.removePrefix("habit:") })
    }
    @Test fun `steps`() {
        assertNull(stepGoal(List(6) { 4000 }, null)); assertEquals(4200, stepGoal(listOf(9000, 4000, 4000, 100, 4000, 4000, 4000), null))
        assertEquals(3500, stepGoal(List(7) { 6000 }, 3000)); assertEquals(8000, stepGoal(List(7) { 15000 }, null))
        val s = StepCount().read(5000); assertEquals(0, s.today); assertEquals(300, s.read(5300).today); assertEquals(420, s.read(5300).read(120).today, "the phone was restarted")
        val walk = goal("habit:walk"); assertTrue(isDone(walk, Day(today, answers = mapOf("steps" to "4200", "stepgoal" to "4200")))); assertFalse(isDone(walk, Day(today, answers = mapOf("steps" to "9000"))), "no goal yet")
    }
    private fun said(t: String, habit: String? = null) = Advice("x", if (habit != null) "habit" else "other", t, "Dr", today, "doctor", "", listOf(Ref("paper", t, "d", listOf(1))), habit = habit)
    @Test fun `the amount of walking comes from the paper`() {
        val maya = walkTarget(Golden.advice("maya"), docs)!!; assertEquals(30, maya.minutes); assertEquals(3000, maya.steps); assertTrue(maya.general, "her doctor names no number, the leaflet does"); assertTrue(maya.slowly)
        for ((t, steps, minutes) in listOf(Triple("Walk at least 8,000 steps a day.", 8000, 80), Triple("Brisk walking for 45 minutes, 5 days a week", 4500, 45), Triple("Exercise 20-30 min daily", 2000, 20), Triple("Walk half an hour every evening", 3000, 30), Triple("Walk for 1 hour daily", 6000, 60), Triple("Aim for 10000 steps", 10000, 100))) { val w = walkTarget(listOf(said(t, "walk")), docs)!!; assertEquals(steps to minutes, w.steps to w.minutes, t); assertFalse(w.general) }
        assertNull(walkTarget(listOf(said("Walk daily", "walk")), emptyList())); assertEquals(START, stepsToday(null, null))
        assertEquals(3000, stepsToday(maya, 5000), "never past the paper"); assertEquals(1500, stepsToday(maya, 1500)); assertEquals(8000, stepsToday(maya.copy(steps = 8000, slowly = false), 2000))
    }
    @Test fun `other advice becomes goals too, and a limit never turns into its opposite`() {
        fun ids(t: String) = moreGoals(listOf(said(t))).map { it.id }
        assertEquals(listOf("habit:water"), ids("Drink 2 litres of water a day.")); assertEquals(listOf("habit:fluidlimit"), ids("Limit fluids to 1.5 litres a day")); assertEquals(listOf("habit:fluidlimit"), ids("Drink no more than 1 litre of water daily")); assertEquals(listOf("habit:oil"), ids("Avoid fried and oily food")); assertEquals(listOf("habit:bp"), ids("Check your blood pressure at home every morning")); assertEquals(emptyList(), ids("Avoid fruit juice"))
        assertEquals("Do the breathing exercise twice a day", moreGoals(listOf(said("Do the breathing exercise twice a day."))).single().title); assertEquals(emptyList(), ids("Keep this letter safe"))
    }
    @Test fun `counted walking is never asked about`() { val d = Day(today, answers = mapOf("steps" to "1200", "stepgoal" to "3000")); assertTrue(nextHabits(goals, spots, d).none { it.id == "habit:walk" }); assertTrue(nextHabits(goals, spots, Day(today)).any { it.id == "habit:walk" }); assertEquals(.4f, partOf(goal("habit:walk"), d)); assertTrue(isDone(goal("habit:walk"), d.copy(answers = d.answers + ("steps" to "3000")))) }
}
