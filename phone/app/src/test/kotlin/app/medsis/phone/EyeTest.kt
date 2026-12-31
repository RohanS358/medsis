package app.medsis.phone

import app.medsis.rules.*
import java.io.File
import javax.imageio.ImageIO
import kotlin.test.*

/** The real AI on the invented photos in tests/people and tests/photos. */
class EyeTest {
    companion object {
        private val eye = Eye { File("../../resources/eye/$it").readBytes() }
        internal fun photo(path: String, turn: Int = 0): Photo { val b = ImageIO.read(File("../../tests/$path")); var p = Photo(b.width, b.height, b.getRGB(0, 0, b.width, b.height, null, 0, b.width)); repeat(turn) { p = p.turned() }; return p }
        internal fun read(path: String, turn: Int = 0) = eye.read(photo(path, turn))
    }
    private fun parts(t: String) = Regex("""[\p{L}\p{M}\d][\p{L}\p{M}\d./]*""").findAll(t).map { it.value.trimEnd('.', '/') }.toList()
    private fun lost(want: String, got: String): List<String> { val g = parts(got).toMutableList(); return parts(want).filterNot { g.remove(it) } }
    private fun doc(path: String) = readPhotoText(asText(read(path)), path, path.substringAfterLast('/'))

    @Test fun `no word and no number of a whole page is lost`() { for (n in listOf("05", "07")) assertEquals(emptyList(), lost(File("../../tests/photos/$n-copied.md").readText(), asText(read("photos/$n.jpg"))), n) }
    @Test fun `a photo leads to the same record as the paper`() {
        val papers = Golden.maya()
        val photos = listOf("2026-05-12" to "photos/05.jpg", "2026-07-19" to "photos/07.jpg").toMap()
        val mixed = buildRecord(papers.map { d -> if ("laboratory" in d.title.lowercase()) d else photos[d.date]?.let(::doc) ?: d }, "2026-12-29")
        val real = buildRecord(papers, "2026-12-29")
        assertEquals(real.medicines.map { listOf(it.name, it.status, it.mg, it.how) }, mixed.medicines.map { listOf(it.name, it.status, it.mg, it.how) })
fun points(r: Record) = r.series.flatMap { s -> s.points.map { "${s.key} ${it.date} ${it.value} ${it.value2} ${it.flag}" } }.toSet()
        assertEquals(emptySet(), (points(real) - points(mixed)) + (points(mixed) - points(real)))
        assertEquals(real.disagreements.map { it.medicine }, mixed.disagreements.map { it.medicine })
    }
    @Test fun `sideways and upside down`() { val want = asText(read("people/tenzin_tb_remote/10_follow_up_card_2026-12-16.jpg")); for (turn in 1..3) assertTrue(lost(want, asText(read("people/tenzin_tb_remote/10_follow_up_card_2026-12-16.jpg", turn))).size <= 1, "turned $turn times") }
    @Test fun `handwriting, slips and a phone screen`() {
        fun has(path: String, vararg want: String) { val t = asText(read("people/$path.jpg")); for (w in want) assertContains(t, w) }
        has("sita_pregnancy/03_handwritten_prescription_2026-02-27", "1. Tab. Levothyroxine 50 mcg OD empty stomach", "2. Tab. Ferrous sulphate 200 mg BD", "3. Tab. Folic acid 400 mcg OD", "27/2/2026")
        has("bikram_heart_kidney/03_inr_slip_2025-12-04", "04 Dec 2025", "| INR | 1.7 |", "4 mg daily", "18 Dec 2025")
        has("bikram_heart_kidney/07_pharmacy_receipt_2026-05-06", "| Bisoprolol 2.5 | 30 | 210 |", "| Paracetamol 500 | 20 | 40 |")
        has("aarav_child_asthma/05_school_nurse_note", "(2 puffs) at 11.20"); has("aarav_child_asthma/09_rash_note_2026-08-24", "STOP amoxicillin", "No penicillins until tested")
        has("kamala_breast_cancer/06_phone_lab_message_2026-03-20", "| WBC | 0.9 LOW |", "| Platelets | 88 LOW |", "100.4 F")
        val rx = buildRecord(listOf(doc("people/sita_pregnancy/03_handwritten_prescription_2026-02-27.jpg").copy(personal = true)))
        assertEquals(listOf("Ferrous sulphate", "Folic acid", "Levothyroxine"), rx.medicines.map { it.name })
    }
    @Test fun nepali() { val t = asText(read("photos/nepali.jpg")); println("NEPALI\n$t"); val want = "जिल्ला अस्पतालमा तुरुन्तै कलेजोको जाँच आँखा अलि पहेँलो देखिन्छ ज्वरो छैन २०८३-०१-२०"; assertTrue(lost(want, t).size <= 3, "${lost(want, t)}") }
    @Test fun `nothing to read is nothing`() = assertEquals("", asText(eye.read(Photo(400, 300, IntArray(120000) { -1 }))))
}
private object Golden { fun maya() = kotlinx.serialization.json.Json { explicitNulls = false }.decodeFromString<List<Doc>>(File("../rules/src/test/resources/golden/maya.docs.json").readText()) }
