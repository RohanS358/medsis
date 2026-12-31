package app.medsis.rules

/** Words for a symptom -> its short name, and the advice in the papers that mentions it. Made from SYMPTOMS in src/main/history.ts. */
internal class Symptom(val name: String, said: String, advice: String?, /** Gets help at once even when the papers say nothing. */ val always: Boolean = false, val tapped: Boolean = false) { val said = Regex(said, I); val advice = advice?.let { Regex(it, I) } }
internal val SYMPTOMS = listOf(
    Symptom("Chest pain", """छाती.{0,12}दुख|numbness in my chest|chh?ati.{0,12}dukh|\b(stone|weight|squeez\w*|crush\w*|heavy|pressing) .{0,20}\b(on|in|over|under|behind) my (chest|heart|ribs?|breastbone)|(chest|heart)\b.{0,25}(pain|tight|pressure|hurt|ach|heavy|squeez)|(pain|tight\w*|pressure|ache|aching|squeezing) .{0,15}(chest|heart)\b(?! medicine)""", """chest pain""", always = true),
    Symptom("Trouble breathing", """सास.{0,12}(गाह्रो|फेर्न)|sas.{0,8}ferna|suffocat|(\bno|not get|can'?t get|cannot get)( any| enough)? air\b|\bair (does not|doesn'?t|won'?t|will not) (come|go) in|(trouble|difficult\w*|hard|struggl\w*|can'?t|cannot|can not|unable|not able)( \w+){0,3} breath|breathless|short(ness)? of breath|out of breath|gasping""", """Come back.*trouble breathing""", always = true),
    Symptom("Confusion", """confus(ed|ion)(?! about)""", """Come back.*confusion"""),
    Symptom("Fever", """\bfever""", """fever that returns"""),
    Symptom("Loss of sight", """(lost|losing|loss of|sudden\w*|gone|went|can'?t|cannot) .{0,25}(sight|vision|\bsee\b|blind|dark in)|(sight|vision) .{0,15}(gone|went|lost|disappear)|gone blind""", """loss of vision""", always = true),
    Symptom("Flashes or floaters", """floaters?|flash(es|ing)""", """floaters"""),
    Symptom("Swollen face or throat", """(face|lips?|tongue|throat)\b.{0,20}(swell|swoll|puff)|(swell|swoll|puff)\w* .{0,20}(face|lips?|tongue|throat)\b|rash .{0,15}(all over|everywhere|whole body)|widespread rash""", """swelling of the face""", always = true),
    Symptom("Shaking or sweating", """\bshak(ing|y)|trembl|sweat(ing|y)|sugar (is |feels )?(too |very )?low|low (blood )?sugar""", """something sugary"""),
    Symptom("Muscle ache", """muscle|weak(ness)? in my (legs?|arms?)|(calf|calves|thighs?|legs?|arms?|shoulders?)\b.{0,20}\b(ach|sore|cramp|pain|hurt)|(ach\w*|sore\w*|cramp\w*|pain\w*|weak\w*) .{0,12}\b(calf|calves|thighs?|legs?|arms?|shoulders?)""", """Report any muscle pain"""),
    Symptom("Swollen legs", """(ankles?|legs?|feet|foot).*(swell|swollen)|(swell|swollen).*(ankles?|legs?|feet|foot)""", """one leg becomes painful"""),
    Symptom("Sore or wound", """wound|blister|sore on my foot|cut on my (foot|toe)|not healing""", """wound that is not healing"""),
    Symptom("Vomiting", """vomit|throwing up|can'?t eat|cannot eat""", """if you are vomiting"""),
    Symptom("Cough", """cough""", """if it lasts longer"""),
    Symptom("Dizziness", """dizz|light-?headed|(room|everything|head) (is |was )?(spinning|turning)""", """losartan can cause dizziness"""),
    Symptom("Upset stomach", """upset stomach|stomach (ache|pain|upset)|loose (stool|motion)|diarrh|nausea""", """Metformin can upset the stomach"""),
    Symptom("Weakness on one side or slurred speech", """slurr|(can'?t|cannot|unable to) (speak|talk)\b|(one side|half) of my (body|face)|weak\w* .{0,10}one side|(face|mouth)\b.{0,15}(droop|crooked)|\b(arm|leg|side)\b.{0,20}(can'?t move|cannot move|paraly[sz]ed)|(can'?t|cannot) move my (arm|leg)""", null, always = true),
    Symptom("Sudden strong pain", """sudden\w*,?( and)?( very)? (strong|severe|terrible) pain(?! in my (left |right )?(knee|elbow|hand|foot|hip|thigh|lower leg|calf|heel|arm|forearm|shoulder|ear|tooth|jaw|throat|eye))""", null, always = true, tapped = true),
    Symptom("Fainted", """\bfainted|passed out|blacked out|lost consciousness|\bi collapsed""", null, always = true),
    Symptom("Heavy bleeding", """bleed\w*.{0,20}(a lot|heavily|won'?t stop|not stop|can'?t stop)|(heavy|heavily|a lot of) (blood\b|bleed)|(vomit|cough|throw)\w* (up )?blood""", null, always = true),
    Symptom("Took too many tablets", """\b(took|taken|swallowed|had).{0,20}(too many|too much|double|extra).{0,30}(tablet|pill|medicine|dose|insulin|metformin|losartan|atorvastatin)|swallowed (the|a) whole (strip|packet|bottle|box)""", null, always = true),
    Symptom("Bad fall", """bad fall|\bfell\b.{0,60}(can'?t|cannot|not able to) (get up|stand|move)|(can'?t|cannot) get up (from|off)|\bhit my head""", null, always = true),
    Symptom("A fall", """\ba fall\b|\bi (fell|slipped)\b(?! (asleep|ill|sick|in love|behind))""", null),
    Symptom("Headache", """head-?ache|migraine|\bhead\b.{0,12}(hurt|ach|pain|pound)""", null),
    Symptom("Tiredness", """tiredness|no energy|\b(i'?m|i am|i feel|feeling|i get)\b.{0,16}\b(tired|weak|exhausted)\b(?! of)""", null),
    Symptom("Poor sleep", """poor sleep|(can'?t|cannot|couldn'?t|could not|didn'?t|did not) sleep|sleep\w* (very )?(badly|poorly|bad)""", null),
    Symptom("Thirst", """thirst\b|\b(very|so|always|really) thirsty""", null),
)
/** Antibiotics in the penicillin family. General knowledge, included because of the allergy. */
private val PENICILLINS = Regex("""\b(penicillin\w*|amoxicillin|amoxycillin|amoxyclav|co-?amoxiclav|augmentin|ampicillin|cloxacillin|dicloxacillin|flucloxacillin|piperacillin)\b""", I)
fun penicillinIn(text: String) = PENICILLINS.find(text)?.value
/** "No fever today" is not a fever. */
private val NOT = Regex("""\b(no|not|without|never|don'?t have( any)?|haven'?t had( any)?)\s+(\w+\s+){0,2}?(fever|cough|chest pain|pain|rash|swelling|dizz\w+|breathless\w*|headache\w*)\b""", I)

data class Sign(val name: String, val urgent: Boolean, val watch: Watch?)
private fun adviceFor(s: Symptom, watches: List<Watch>, passages: List<Passage>) = s.advice?.let { a -> watches.find { a.containsMatchIn(it.text) } ?: passages.find { a.containsMatchIn(it.text) }?.let { Watch(it.text, false, ref(it)) } }

/** Every symptom that is named, most serious first, each with what the papers say about it, if anything. */
fun symptomsIn(text: String, watches: List<Watch>, passages: List<Passage>): List<Sign> {
    val said = NOT.replace(text, "")
    val found = SYMPTOMS.filter { it.said.containsMatchIn(said) }.map { s -> adviceFor(s, watches, passages).let { Sign(s.name, s.always || it?.urgent == true, it) } }
    val bad = found.any { it.name == "Bad fall" }
    val out = found.filterNot { bad && it.name == "A fall" }.sortedByDescending { it.urgent }
    val place = placeIn(said)
    // One sudden strong pain is one trouble, not also a headache.
    val sudden = if (out.none { it.name == "Chest pain" }) out.find { it.name == "Sudden strong pain" } else null
    if (sudden != null) return listOf(sudden) + out.filter { it !== sudden && it.urgent }
    // Shown exactly where: that is its name, and what the papers say about aching muscles, or about one leg, goes with it.
    if (place != null && (place.side.isNotEmpty() || place.kind.isNotEmpty()) && out.isNotEmpty() && out.all { it.name == "Muscle ache" })
        return listOf(Sign(placeName(place), false, (if (place.side.isNotEmpty() && Regex("leg|calf|thigh").containsMatchIn(place.part)) watches.find { it.text.contains("one leg becomes painful", true) } else null) ?: out[0].watch))
    if (out.isNotEmpty()) return out.filter { it.name != "Sudden strong pain" || out.size == 1 }
    return if (place != null) listOf(Sign(placeName(place), false, null)) else emptyList()
}
fun isDanger(name: String) = SYMPTOMS.any { it.always && it.name == name }
