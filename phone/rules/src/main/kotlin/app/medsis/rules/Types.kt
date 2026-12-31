package app.medsis.rules

import kotlinx.serialization.Serializable

/** The same shapes, with the same names, as src/shared/types.ts on the laptop: the two are compared in the tests, and share what is stored. */

/** Where a piece of information came from. kind "paper": docId and lines. kind "you": entryId. */
@Serializable data class Ref(val kind: String, val quote: String, val docId: String = "", val lines: List<Int> = emptyList(), val entryId: Long = 0)
@Serializable data class Cell(val x: Double, val w: Double = 0.0, val h: Double = 0.0, val text: String)
@Serializable data class Line(val page: Int, val x: Double, val y: Double, val w: Double, val h: Double, val text: String, val cells: List<Cell>)
@Serializable data class Row(val cells: List<String>, val lines: List<Int>)
@Serializable data class Table(val header: List<String>, val rows: List<Row>, val cols: List<Double> = emptyList(), val mids: List<Double> = emptyList())
/** The smallest thing we cite: a sentence, a bullet or a table row. */
@Serializable data class Passage(val id: String, val docId: String, val section: String, val text: String, val lines: List<Int>)
@Serializable data class Section(val title: String, val lines: List<Int>, val passages: List<Passage>, val tables: List<Table>)
@Serializable data class Page(val w: Double, val h: Double)
@Serializable data class Doc(
    val id: String, val file: String, val title: String, val org: String, val date: String, val author: String,
    /** False for general leaflets that carry no patient name. */
    val personal: Boolean,
    /** Its date could be read two ways, like 3/4/2026. */
    val unsure: Boolean = false, val photo: Boolean = false,
    /** This paper, or all the others, write 03/14/2026. */
    val monthFirst: Boolean = false,
    val pages: List<Page>, val lines: List<Line>, val sections: List<Section>,
)

@Serializable data class MedEvent(val date: String, val action: String, val mg: Double?, val how: String, val ref: Ref, val by: String)
@Serializable data class OldDose(val mg: Double, val until: String, val ref: Ref)
@Serializable data class Medicine(
    val name: String, /** current, stopped or finished */ val status: String, val mg: Double?, val how: String,
    /** General meaning, not from the papers. Always labelled as such. */
    val purpose: String, val since: String, val events: List<MedEvent>, val oldDoses: List<OldDose>,
)
@Serializable data class Side(val label: String, val text: String, val ref: Ref)
@Serializable data class Disagreement(val id: String, val medicine: String, val title: String, val a: Side, val b: Side, val settled: String, val settledBy: Ref, val ask: String)
@Serializable data class Point(val date: String, val value: Double, val value2: Double? = null, val where: String, val ref: Ref, val flag: String? = null)
@Serializable data class Says(val text: String, val date: String, val ref: Ref)
@Serializable data class Series(val key: String, val label: String, val unit: String, val range: String, val points: List<Point>, val doctorSays: Says? = null)
@Serializable data class Upcoming(val id: String, val title: String, val `when`: String, val date: String, val note: String, val ref: Ref)
@Serializable data class Watch(val text: String, val urgent: Boolean, val ref: Ref)
@Serializable data class Allergy(val name: String, val reaction: String, val ref: Ref)
@Serializable data class Listed(val name: String, val text: String, val date: String, val ref: Ref)
@Serializable data class Record(
    val medicines: List<Medicine>, val disagreements: List<Disagreement>, val series: List<Series>, val upcoming: List<Upcoming>,
    val watches: List<Watch>, val allergies: List<Allergy>, val listed: List<Listed>,
)
@Serializable data class Advice(
    val id: String, /** job, report, visit, habit or other */ val kind: String, val text: String, val by: String, val date: String, val icon: String, val more: String, val refs: List<Ref>,
    val done: Boolean? = null, val own: Boolean? = null, val what: String? = null, val strips: Boolean? = null, val habit: String? = null, val kept: String? = null,
)
@Serializable data class DoseSlot(val id: String, val name: String, val time: String, val medicines: List<String>, val part: String, val food: List<String>)
@Serializable data class Slots(val slots: List<DoseSlot>, val unclear: List<String>)
@Serializable data class Mark(val `is`: String, val critical: Boolean)
@Serializable data class Spot(val id: String, val label: String, val value: String, val more: String, val series: Series? = null, val refs: List<Ref>, val mark: Mark? = null)

/** What was answered to a question, and when. */
data class Answer(val answer: String, val at: String)
