package app.medsis.rules

/** Port of src/shared/places.ts: where it hurts and how. The picture of the body writes these words, and the rules read them. */
val PARTS = listOf("upper belly", "lower belly", "upper back", "lower back", "lower leg", "forearm", "shoulder", "stomach", "elbow", "throat", "finger", "thigh", "ankle", "wrist", "tooth", "teeth", "belly", "chest", "knee", "back", "neck", "hand", "heel", "calf", "foot", "feet", "head", "face", "skin", "rib", "toe", "hip", "ear", "eye", "jaw", "arm", "leg")
val KINDS = listOf("dull" to "Dull ache", "sharp" to "Sharp, stabbing", "burning" to "Burning", "pressing" to "Pressing, tight", "throbbing" to "Throbbing", "numb" to "Numb, tingling", "sudden" to "Sudden and very strong")
private const val FEELS = "dull|sharp|burning|pressing|throbbing|sudden, very strong"
/** A place and a kind, as a sentence that could have been said. */
fun painSentence(place: String, kind: String) = if (kind == "numb") "I have numbness in my $place" else "I have a ${if (kind == "sudden") "sudden, very strong" else kind} pain in my $place"

data class HurtPlace(val part: String, val side: String, val kind: String, val how: String)
private fun how(w: String) = if (w.startsWith("itch", true)) "itching" else if (w.startsWith("numb", true) || w.startsWith("tingl", true)) "numbness" else if (w.startsWith("sw", true)) "swelling" else "pain"
private val PART = PARTS.joinToString("|")
private val HURTS = Regex("""\b(?:(left|right) )?($PART)(?:e?s)?\b (?:is |are |has been |have been |keeps? |still |really |very )*(hurt\w*|ach\w+|sore|painful|pain|itch\w*|numb\w*|swollen|swelling)""", I)
private val PAIN_IN = Regex("""\b(?:($FEELS) )?(pain|ache|itching|swelling|numbness|tingling) in (?:my |the )?(?:(left|right) )?($PART)(?:e?s)?\b""", I)
fun placeIn(said: String): HurtPlace? {
    PAIN_IN.find(said)?.groupValues?.let { return HurtPlace(it[4].lowercase(), it[3].lowercase(), it[1].lowercase(), how(it[2])) }
    return HURTS.find(said)?.groupValues?.let { HurtPlace(it[2].lowercase(), it[1].lowercase(), "", how(it[3])) }
}
fun cap(s: String) = s.take(1).uppercase() + s.drop(1)
/** "Left knee pain": the same words again find the same trouble. */
fun placeName(p: HurtPlace) = cap(listOf(p.side, p.part, p.how).filter { it.isNotEmpty() }.joinToString(" "))
/** For the doctor: "Burning pain, left foot". Nothing if it was only named in general. */
fun placeWords(p: HurtPlace?) = if (p != null && (p.kind.isNotEmpty() || p.side.isNotEmpty() || p.how != "pain")) "${cap(listOf(p.kind, p.how).filter { it.isNotEmpty() }.joinToString(" "))}, ${listOf(p.side, p.part).filter { it.isNotEmpty() }.joinToString(" ")}" else ""
