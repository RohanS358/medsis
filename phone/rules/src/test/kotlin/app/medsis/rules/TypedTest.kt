package app.medsis.rules

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals

/** The same made-up entries went through the laptop (phone/golden.ts). The phone must warn, sort and sum up the same way. */
class TypedTest {
    @Serializable data class Q(val key: String, val text: String, val why: String)
    @Serializable data class Found1(val name: String, val urgent: Boolean, val advice: String)
    @Serializable data class Heard(val text: String, val found: List<Found1>)
    @Serializable data class Typed(val entries: List<Entry>, val alerts: List<Alert>, val suggestions: List<Suggestion>, val episodes: List<Episode>, val stories: List<String>, val questions: List<Q>, val strips: List<StripResult>, val signs: List<Heard>)
    @Serializable data class F(val text: String, val more: String, val refs: List<Ref>, val own: Boolean, val urgent: Boolean)
    @Serializable data class A(val text: String, val more: String, val refs: List<Ref>, val own: Boolean, val urgent: Boolean, val job: String, val done: Boolean)
    @Serializable data class D(val kind: String, val title: String, val more: String, val refs: List<Ref>)
    @Serializable data class R(val about: List<String>, val papers: String, val saidBy: String, val said: List<F>, val allergies: List<F>, val attention: List<F>, val conditions: List<F>, val takes: List<F>, val past: List<F>, val remedies: List<F>, val checks: List<F>, val family: List<F>, val habits: List<F>, val home: List<F>, val advice: List<A>, val days: Map<String, List<D>>)
    private val json = Json { explicitNulls = false }
    private inline fun <reified T> read(name: String) = json.decodeFromString<T>(javaClass.getResource("/golden/$name.json")!!.readText())
    private val t = read<Typed>("typed")
    private val r = Golden.record("maya")
    private val docs = Golden.docs("maya")
    private val alerts = findAlerts(t.entries, r, docs)

    @Test fun `warnings and offers`() { assertEquals(t.alerts, alerts); assertEquals(t.suggestions, suggest(t.entries, r, docs)) }
    @Test fun `danger signs in hundreds of sentences`() = t.signs.forEach { h -> assertEquals(h.found, symptomsIn(h.text, r.watches, docs.passages()).map { Found1(it.name, it.urgent, it.watch?.text ?: "") }, h.text) }
    @Serializable data class Harm(val text: String, val many: Boolean, val dark: Boolean)
    @Test fun `too many tablets, and not wanting to live`() { val all = read<List<Harm>>("harm"); all.forEach { assertEquals(it, Harm(it.text, tooMany(it.text), dark(it.text))) }; assertEquals(15, all.count { it.many }); assertEquals(13, all.count { it.dark }) }
    @Test fun `old strips`() = t.strips.forEach { assertEquals(it, judgeStrip(it.typed, r)) }
    @Test fun stories() = assertEquals(t.stories, t.episodes.map(::story))
    @Test fun questions() = assertEquals(t.questions, questionsFor(r, docs, alerts, Golden.slots("maya").slots, Golden.TODAY).map { Q(it.id, it.text, it.why) }.sortedBy { it.key })
    @Test fun `the summary`() {
        val a = read<R>("report")
        val b = report(r, docs, t.entries, alerts, t.episodes, Golden.advice("maya"), emptySet(), Golden.TODAY)
        fun f(l: List<Fact>) = l.map { F(it.text, it.more, it.refs, it.own, it.urgent) }
        for ((x, y) in listOf(a.about to b.about, a.papers to b.papers, a.saidBy to b.saidBy, a.said to f(b.said), a.allergies to f(b.allergies), a.attention to f(b.attention), a.conditions to f(b.conditions), a.takes to f(b.takes), a.past to f(b.past), a.remedies to f(b.remedies), a.checks to f(b.checks), a.family to f(b.family), a.habits to f(b.habits), a.home to f(b.home))) assertEquals<Any>(x, y)
        assertEquals(a.advice, b.advice.map { A(it.fact.text, it.fact.more, it.fact.refs, it.fact.own, false, it.job ?: "", it.done) })
        assertEquals(a.days, dayItems(r, docs, t.entries, t.episodes, listOf(Reminder(1, "Call the clinic", "2027-01-05", "10:00"))).mapValues { (_, l) -> l.map { D(it.kind, it.title, it.more, it.refs) } })
    }
    @Serializable data class U(val shares: Shares, val update: Update)
    @Test fun `family sees the same, and only what was chosen`() = read<List<U>>("updates").forEachIndexed { i, u ->
        val slots = slots(r).slots
        val mine = buildUpdate(Contact(i + 1L, "", "", "", u.shares, "", null), "Maya", "2026-12-29T10:00", emptyMap(), r, alerts, emptyList(), emptyList(), t.entries, emptySet(), u.update.questions, slots, true, setOf("morning"), emptyList())
        // The phone adds its own `about` later (Medsis.updateFor). The laptop's must be readable here, and hold nothing that was not chosen.
        assertEquals(u.update.copy(about = null), mine)
        val about = u.update.about!!
        if (i == 0) assertEquals(listOf("126/78", "mmHg"), about.organs.first { it.id == "heart" }.let { listOf(it.number, it.unit) })
        if (i == 1) assertEquals(0, about.organs.size + about.conditions.size + about.said.size + about.papers.size + about.looks.size)
        if (i == 1) assertEquals(0, mine.medicines.size + mine.alerts.size + mine.results.size + mine.history.size + mine.questions.size + mine.doses!!.sumOf { it.medicines.size })
    }
    @Test fun `notes come one after another, and an answer is remembered`() {
        val e = Episode(5, 10, "Chest pain", true, "2026-12-29T09:00", "I have chest pain", "", checkAt = "2026-12-29T09:10", over = null)
        fun at(now: String, answers: Map<String, Answer> = emptyMap(), episodes: List<Episode> = listOf(e)) = cards(r, alerts, episodes, listOf(Reminder(1, "Call Asha", "daily", "09:00")), Golden.advice("maya"), answers, emptySet(), true, now)
        val first = at("2026-12-29T09:10").first(); assertEquals("How are you now?", first.title); assertEquals(true, first.emergency)
        assertEquals(emptyList(), at("2026-12-29T09:10").filter { it.title == "Get help about: Chest pain" }, "not said twice")
        assertEquals("later:2026-12-29T09:30", kept("own:1:2026-12-29", "later", "2026-12-29T09:10"))
        assertEquals(1, at("2026-12-29T09:20").count { it.key.startsWith("own:") }); assertEquals(0, at("2026-12-29T09:20", mapOf("own:1:2026-12-29" to Answer("later:2026-12-29T09:30", ""))).count { it.key.startsWith("own:") })
        val eve = at("2027-02-08T18:30", mapOf("test:2027-02-09" to Answer("09:00", "")), emptyList()); assertEquals(1, eve.count { it.title == "Your visit is tomorrow" }); assertEquals(1, eve.count { it.key.startsWith("nofood:") })
        assertEquals("2026-12-29T09:50", nextCheck(true, 2, "2026-12-29T09:10")); assertEquals("2026-12-29T18:00", nextCheck(false, 0, "2026-12-29T09:10")); assertEquals("help", nextQuestion(e)!!.id)
    }
}
