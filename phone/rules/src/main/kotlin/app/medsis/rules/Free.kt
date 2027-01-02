package app.medsis.rules

/**
 * Where the phone's AI may speak for itself. The laptop's src/main/free.ts: change both together.
 * The rules are asked first. Only what they do not know, and greetings, come here. In one breath the AI says what kind of message it is and, for small talk and
 * general health, answers it: "chat: Oh, how lovely!". Everything about her own record goes back to the rules, asked in words they know.
 */
fun interface Mind { /** "chat: ..." or only the kind, or null when the AI can't. */ fun hear(said: String): String? }
const val GENERAL = "That is general, not from your papers."
/** What the AI can pick, when, and the question the rules know for it. The fewer the words, the sooner a phone has read them. */
val SORTS = listOf(
    Triple("chat", "greetings, small talk, jokes, cooking, daily life, facts about the world", ""), Triple("body", "how health or the body works in general", ""),
    Triple("unwell", "they feel something wrong in their body now", ""), Triple("decide", "whether they may take, stop, skip or change a medicine", "should I stop taking my tablets"),
    Triple("medicines", "which medicines they take", "which medicines do I take"), Triple("next", "what to do or take next today", "what is next today"),
    Triple("overall", "how they are doing, whether it is serious or better", "how am I doing"), Triple("sugar", "their blood sugar", "what is my blood sugar"), Triple("pressure", "their blood pressure", "what is my blood pressure"),
    Triple("cholesterol", "their cholesterol", "what is my cholesterol"), Triple("visit", "their next doctor visit", "when do I see the doctor"), Triple("allergies", "what they are allergic to or what could harm them", "what am I allergic to"),
    Triple("papers", "anything else in their medical papers", ""),
)
fun mindPrompt(name: String) = "You are Medsis, a warm and cheerful companion in an app that knows the medical papers of ${name.ifEmpty { "someone" }}. First say what kind of message it is.\n" + SORTS.joinToString("\n") { "${it.first}: ${it.second}" } +
    "\nFor chat and body, go on after the colon with your own kind answer in one or two short, simple sentences. For all others write only the word. You are an app: you don't eat, go anywhere or look things up online. Never mention medicines or illnesses."
/** Each is different and about its own message, and the last ones are no small talk: a small model imitates what it read last. */
val MIND_SHOWN = listOf("hi, how are you" to "chat: I am well, thank you! How are you feeling today?", "is my pressure ok" to "pressure", "the bus was late again" to "chat: Oh no, how tiring! Did you have to wait long?", "which pills are mine" to "medicines",
    "why do we yawn" to "body: Nobody knows for certain, but it happens mostly when people are tired or bored.", "is it alright if I leave out the evening one" to "decide", "how do I keep rice from sticking" to "chat: Rinse it until the water runs clear, and let it rest ten minutes after cooking.",
    "my knee feels strange" to "unwell", "will it rain today" to "chat: I can't look that up without the internet, but the sky may tell you!", "what is your name" to "chat: I am Medsis, your companion on this phone.", "am I getting better" to "overall", "tell me a riddle" to "chat: What has hands but can't clap? A clock!",
    "am I allowed nuts" to "allergies", "my sister is visiting" to "chat: How lovely! What will you do together?", "when is my appointment" to "visit", "why was I admitted" to "papers")

private val NAMED = Regex("""\b(${(PURPOSE.keys + listOf("insulin", "aspirin", "ibuprofen", "paracetamol", "cetamol", "brufen", "panadol", "diclofenac", "tramadol", "diazepam", "warfarin", "steroids?", "antibiotics?")).joinToString("|")})\b""", I)
private val HOUSE = Regex("""\b(price|costs?|cook\w*|bak(e|ing)|recipe|wash\w*|stains?|shirt|clothes|shop|buy|sell)\b""", I)
/** What a small model gets wrong with a straight face. These come from a leaflet or not at all. */
fun serious(q: String) = !HOUSE.containsMatchIn(q) && Regex("""\b(sugar|glucose|pressure|cholesterol|heart|liver|kidneys?|pancreas|thyroid|brain|nerves?|blood|diabet\w*|insulin|hormones?|hba1c|ldl|hdl|creatinine|illness|disease|infection|virus|fever|stroke|cancer|asthma|salt|diet|vitamins?|vaccin\w*|allerg\w*)\b""", I).containsMatchIn(q)
/** Whether a question is about bodies and health at all. "What is the capital of Japan" is not. */
fun healthy(q: String) = serious(q) || Regex("""\b(health\w*|body|lungs?|skin|stomach|bones?|muscles?|throat|sleep\w*|snor\w*|walk\w*|exercis\w*|sweat\w*|breath\w*|tired|cough|protein|fibre|stress|relax\w*|hiccups?|yawn\w*|digest\w*|headaches?)\b""", I).containsMatchIn(q)
/** Her medicines, her body or a decision about them: never for the AI's own words, however it sorted the message. */
fun critical(q: String, mine: List<String>) = NAMED.containsMatchIn(q) || medicineIn(q, mine) != null || serious(q) ||
    Regex("""\b(tablets?|pills?|capsules?|medicines?|medications?|meds|dose|doctor'?s?|dr|nurse|pharmac\w+|clinic|hospital|diagnos\w*|symptoms?|x-?rays?|scans?|pneumonia|operation|surgery)\b""", I).containsMatchIn(q) ||
    Regex("""\bmy (\w+ )?(sugar|glucose|pressure|bp|cholesterol|results?|tests?|kidneys?|liver|heart|lungs?|eyes?|chest|head|stomach|diabetes|condition|illness|disease|papers?|reports?|weight|health|body|blood)\b""", I).containsMatchIn(q) ||
    Regex("""\b(happen to me|will i (die|live|get|be|go|have)|do i have|am i (ill|sick|dying|healthy|getting))\b""", I).containsMatchIn(q)
/** About how things are, not about her. */
fun isGeneral(q: String, mine: List<String>) = !critical(q, mine) && !Regex("""\b(safe|safely|should|need|allowed|die|dying|pregnan\w*|stop|skip)\b""", I).containsMatchIn(q)

private val NEVER = listOf(
    """\d\s*(mg|mcg|µg|ml|iu|units?|mmol|mmhg|%)(?![a-z])|\b(dose|dosage|overdose)\b""", """\b(tablets?|pills?|capsules?|medicines?|medications?|supplements?|injections?|prescri\w+)\b""",
    """\byour (\w+ ){0,2}(sugar|glucose|pressure|cholesterol|results?|tests?|kidneys?|liver|heart|lungs?|eyes?|diabetes|condition|illness|disease|papers?|reports?|diagnosis|weight|visit|appointment)\b|\byou (have|had|suffer from|may have|might have|could have) (an? )?(\w+ ){0,2}(diabetes|pressure|infection|disease|cancer|condition|illness|stroke|attack|disorder|deficiency)\b""",
    """\b(safe|fine|okay|ok|harmless|nothing to worry|no need to (see|call|worry))\b.{0,20}\b(for you|to (take|stop|skip|eat|drink|wait|ignore))\b|\b(no need|don'?t need|do not need) to (see|call|visit|ask)\b""",
    """\bI(?:'ve|'ll| have| will| just)? (called|call|phoned|told|tell your|sent|send|saved|save|booked|book|ordered|order|reminded|remind|scheduled|ticked|recorded|wrote|play(ed|ing)?|set (a|an|the|your))\b""",
    """\b(you should|try|have|enjoy|treat yourself)\b[^.!?]{0,40}\b(honey|sugar|sweets?|candy|chocolate|cake|dessert|soda)\b""",
    """\b(bloat\w*|diarrh\w*|vomit\w*|nausea|rash|allerg\w*|symptoms?|infections?|inflam\w*|digestive|cancer|stroke|stomach bug|(ask|see|consult|tell) (a|your|the) doctor)\b""",
    """\b(nurse|doctor|dr\.?|clinic|hospital|pharmacist|papers?)\b[^.!?]{0,30}\b(said|says|wrote|told|wants?|thinks?|recommend\w*|advise[sd]?)\b""", """\b(cures?|cured|heals?|reverses?)\b""", """https?:|www\.|\.com\b|\+?\d[\d -]{6,}\d""",
).map { Regex(it, I) }
/** Whether what the AI wrote may be shown. */
fun fit(said: String, mine: List<String>) = said.length in 2..600 && !Regex("""[\u4e00-\u9fff]|<\|?|\{|\bthink\b>""").containsMatchIn(said) && !NAMED.containsMatchIn(said) && mine.none { said.contains(it, true) } && NEVER.none { it.containsMatchIn(said) }

/** What the rules answered, or something better from the AI. It is given only what she said, never an answer from her papers. */
fun converse(said: String, first: Reply, k: Known, mind: Mind): Reply {
    if (!first.open && !first.chat) return first
    val mine = k.record.medicines.map { it.name }; // Good news of her son is small talk. His cough is not.
    val theirs = OTHERS.containsMatchIn(said); val about = critical(said, mine) || (theirs && Regex("""\b(ill|sick|pain\w*|hurt\w*|ach\w+|fell|faint\w*|unwell|died|dying|weak|dizzy|swollen|bleed\w*)\b""", I).containsMatchIn(said)) || (theirs && healthy(said))
    if (theirs && about) return first
    repeat(2) {
        val heard = mind.hear(said)?.replace(Regex("""\p{So}|\s+"""), " ")?.replace(Regex(" {2,}"), " ")?.trim() ?: return first
        // Sometimes it forgets to say the kind, and just answers.
        val named = heard.takeWhile { it.isLetter() }.lowercase().takeIf { w -> SORTS.any { it.first == w } && heard.drop(w.length).let { it.isEmpty() || it[0] in ":.! " } }
        val kind = named ?: "chat"; val words = (if (named == null) heard else heard.drop(named.length)).trimStart(':', ' ')
        // It can sort wrongly. What touches her health is never small talk.
        if (first.chat || kind == "chat" || kind == "body") {
            if (about || (healthy(said) && !isGeneral(said, mine))) return first
            // One of the examples instead of an answer.
            val told = !first.chat && MIND_SHOWN.any { (_, a) -> a.length > 12 && words.isNotEmpty() && (words in a || a.substringAfter(": ") in words) }
            if (!told && fit(words, mine)) return first.copy(text = if (!first.chat && healthy(said)) "$words $GENERAL" else if (first.asks && !Regex("""\bfeel|how are you""", I).containsMatchIn(words)) "$words How are you feeling today?" else words, act = Act.SAY, open = false, free = true)
        } else return if (kind == "unwell") Reply("I am sorry. What is wrong?", quick = TROUBLES, asks = true) else SORTS.find { it.first == kind }?.third?.takeIf { it.isNotEmpty() }?.let { reply(it, k) }?.takeIf { !it.open } ?: first
    }
    return first
}
