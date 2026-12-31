package app.medsis.rules

import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals

/** The laptop wrote down what its rules make of the sample papers (phone/golden.ts). The phone must say the same. */
internal object Golden {
    private val json = Json { explicitNulls = false }
    private fun <T> read(name: String, s: kotlinx.serialization.KSerializer<T>) = json.decodeFromString(s, javaClass.getResource("/golden/$name.json")!!.readText())
    fun docs(who: String) = read("$who.docs", ListSerializer(Doc.serializer()))
    fun record(who: String) = read("$who.record", Record.serializer())
    fun advice(who: String) = read("$who.advice", ListSerializer(Advice.serializer()))
    fun slots(who: String) = read("$who.slots", Slots.serializer())
    @Serializable data class Aim(val id: String, val title: String, val slots: List<String>)
    fun goals(who: String) = read("$who.goals", ListSerializer(Aim.serializer()))
    fun spots(who: String) = read("$who.spots", ListSerializer(Spot.serializer()))
    @Serializable data class Dates(val text: String, val found: List<Found>)
    fun dates() = read("dates", ListSerializer(Dates.serializer()))
    @Serializable data class Copied(val text: String, val doc: Doc)
    fun photos() = read("photos", ListSerializer(Copied.serializer()))
    const val TODAY = "2026-12-29"
}
class GoldenTest {
    private val people = listOf("maya", "hari", "aarav", "bikram", "kamala", "sita", "tenzin")
    @Test fun `later papers light up other organs`() {
        val d = Golden.docs("maya").first { it.personal }
        fun paper(vararg said: String) = d.copy(sections = listOf(Section("Diagnosis", emptyList(), said.map { Passage("x", d.id, "Diagnosis", it, listOf(0)) }, emptyList())))
        val none = Record(emptyList(), emptyList(), emptyList(), emptyList(), emptyList(), emptyList(), emptyList())
        fun named(vararg said: String) = moreSpots(none, listOf(paper(*said)), Golden.TODAY, emptyList()).map { it.id }.toSet()
        assertEquals(setOf("stomach", "blood", "joints"), named("Gastritis. No peptic ulcer.", "Iron deficiency anaemia", "Osteoarthritis of the right knee"))
        assertEquals(setOf("womb", "skin", "gall"), named("Uterine fibroid", "Eczema, both hands", "Gallstones"))
        assertEquals(emptySet(), named("No diabetic retinopathy.", "Risk of stroke discussed", "Family history of glaucoma", "Asthma?"))
        fun blood(v: Double) = none.copy(series = listOf(Series("hb", "Haemoglobin", "g/dL", "12 - 15", listOf(Point("2026-12-01", v, null, "Laboratory", Ref("paper", "Haemoglobin $v"))))))
        assertEquals(listOf("blood" to "Lower"), moreSpots(blood(9.8), emptyList(), Golden.TODAY, emptyList()).map { it.id to it.mark!!.`is` }); assertEquals(emptyList(), moreSpots(blood(13.0), emptyList(), Golden.TODAY, emptyList()))
    }
    @Test fun `who the papers are about`() {
        assertEquals(listOf("52", "Female"), aboutPatient(Golden.docs("maya")).let { listOf(it.age, it.sex) }); assertEquals(listOf("61", "Male"), aboutPatient(Golden.docs("hari")).let { listOf(it.age, it.sex) })
        val paper = Golden.docs("hari").first { it.personal }
        fun sex(top: String) = aboutPatient(listOf(paper.copy(lines = listOf(paper.lines[0].copy(text = top))))).sex
        assertEquals(listOf("Male", "Female", "Female", "", ""), listOf("Age/Sex: 40/M", "Age / Sex : 33 Yrs / Female", "Gender : F", "Age/Sex : 61 Y", "Sexual health clinic").map(::sex))
    }
    @Test fun `dates are read the same`() = Golden.dates().forEach { assertEquals(it.found, datesIn(it.text), it.text) }
    @Test fun `papers are read the same`() {
        val all = people.map(Golden::docs)
        assertEquals(53, all.sumOf { it.size })
        for (docs in all) for ((d, mine) in docs.zip(together(docs.map { buildDoc(it.lines, it.pages, it.id, it.file) }))) {
            assertEquals(d.sections.map { it.title }, mine.sections.map { it.title }, d.file)
            for ((a, b) in d.sections.zip(mine.sections)) assertEquals(a, b, d.file)
            assertEquals(d, mine, d.file)
        }
    }
    @Test fun `photos that were checked are read the same`() = Golden.photos().forEach { (text, doc) ->
        val mine = readPhotoText(text, doc.id, doc.file)
        assertEquals(doc.sections, mine.sections, doc.file); assertEquals(doc.copy(lines = emptyList()), mine.copy(lines = emptyList()))
    }
    @Test fun `medicines, results and dates are the same`() = people.forEach { who ->
        val a = Golden.record(who)
        val b = buildRecord(Golden.docs(who), Golden.TODAY)
        assertEquals(a.medicines, b.medicines); assertEquals(a.disagreements, b.disagreements); assertEquals(a.series, b.series); assertEquals(a.upcoming, b.upcoming); assertEquals(a.watches, b.watches); assertEquals(a, b)
    }
    @Test fun `advice is the same`() = people.forEach { assertEquals(Golden.advice(it), readAdvice(Golden.record(it), Golden.docs(it), Golden.TODAY, emptyMap())) }
    @Test fun `tablet times are the same`() = people.forEach { assertEquals(Golden.slots(it), slots(Golden.record(it))) }
    @Test fun `goals are the same`() = people.forEach { who -> assertEquals(Golden.goals(who), goalsFor(Golden.record(who), Golden.advice(who), Golden.docs(who), Golden.slots(who)).map { Golden.Aim(it.id, it.title, it.slots) }) }
    @Test fun `organs are the same`() = people.forEach { who ->
        val all = Golden.spots(who)
        val first = spots(Golden.record(who), Golden.docs(who), Golden.TODAY)
        // The other organs carry shorter labels here, as the page names them already.
        val more = moreSpots(Golden.record(who), Golden.docs(who), Golden.TODAY, first)
        assertEquals(all.take(first.size), first, who)
        assertEquals(all.drop(first.size).map { it.copy(label = "") }, more.map { it.copy(label = "") }, who)
    }
}
