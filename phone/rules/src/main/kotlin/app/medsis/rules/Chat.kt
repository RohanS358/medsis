package app.medsis.rules

/**
 * Talking with her: greetings, how she feels, tablets she took, numbers she measured, reminders, her people, and the app itself.
 * The laptop's src/main/companion.ts, for one sentence at a time. Null when none of it fits. Danger was looked at before.
 */
private const val PILLS = "(?:tablets?|pills?|capsules?|medicines?|medications?|meds|doses?)"
private const val FEEL = "(today )?(i'?m |i am |i feel |i'?m feeling |i am feeling |feeling )"
private const val RELATIVES = "daughter|son|husband|wife|sister|brother|mother|father|niece|nephew|friend|neighbou?r|chhori|chhora|didi|dai|bahini|bhai|carer|nurse"
private val FACES = listOf("Good" to "I feel good", "So-so" to "I feel so-so", "Not well" to "I don't feel well")
/** Help stands first: what no rule understood may still be serious. */
internal val TROUBLES = listOf("It is urgent" to "help me", "Pain somewhere" to "I have pain somewhere", "Dizzy" to "I feel dizzy", "Headache" to "I have a headache", "Tired" to "I feel tired", "Stomach" to "I have an upset stomach")
private val PAGES = listOf("""setting|password|profile|account""" to "settings", """strip""" to "meds:strips", """tablet|medicine|pill|\bmeds\b|reminder""" to "meds", """paper|document|report|photo""" to "health:papers", """number|result|chart""" to "health:numbers", """question""" to "health:ask", """visit|calendar|appointment""" to "calendar", """family|people|contact""" to "family", """health|history|about me|summary""" to "health", """today|home""" to "today")

internal fun chat(q: String, k: Known): Reply? {
    fun has(re: String) = Regex(re, I).containsMatchIn(q)
    val asks = QUESTION.containsMatchIn(q)
    val hour = k.at.substring(11, 13).toInt()
    val hello = if (hour < 5) "Hello" else if (hour < 12) "Good morning" else if (hour < 17) "Good afternoon" else "Good evening"
    val to = if (k.name.isEmpty()) "" else ", ${k.name}"

    // ---- being a friend
    if (has("""^((hi+|hello|hey+|hiya|ok(ay)?|and|namaste|good (morning|afternoon|evening)|नमस्ते)( there| medsis)?[, !.]*)*(how are you|how'?s it going|how do you do|what'?s up|सन्चै|कस्तो छ तिमीलाई)( doing| today| medsis)*[?!. ]*$""")) return Reply("I am here and well, thank you. How are you$to?", quick = FACES, asks = true, chat = true)
    if (has("""^(hi+|hello|hey+|hiya|namaste|namaskar|good (morning|afternoon|evening)|नमस्ते|नमस्कार)( (there|medsis|again|friend))?[!., ]*$""")) return if (k.mood.isNotEmpty()) Reply("$hello$to. ${ahead(k)}", chat = true) else Reply("$hello$to. How are you feeling today?", quick = FACES, asks = true, chat = true)
    if (has("""^(ok(ay)?[, ]+)?(thanks?( you)?|dhanyabad|dhanyabaad|धन्यवाद)( (so|very) much| a lot| medsis)*[!. ]*$""")) return Reply("Always. I am here if you need me.", chat = true)
    if (has("""^(bye|good ?bye|good ?night|see you)( medsis)?[!. ]*$""")) return Reply("Rest well$to. ${ahead(k)}", chat = true)
    if (has("""^(ok(ay)?|yes|no|fine|alright|all right|sure|nothing|never ?mind)[!. ]*$""")) return Reply("All right. Tell me anything, whenever you like.")
    if (has("""^(who are you|what (can|do) you do|what can i (say|ask|do)( here)?|how does this work|what is your name|are you (a )?(real|robot|human|ai))[?!. ]*$""")) return Reply("I am Medsis. I know your papers, and I keep an eye on your day. Just talk to me. For example:", quick = listOf("How am I doing?" to "How am I doing?", "What is next today?" to "What is next today?", "I took my tablets" to "I took my tablets", "My sugar" to "What is my blood sugar?"))
    if (has("""\b(i love you|you are (great|good|nice|amazing|the best|so (good|kind|helpful)))\b""")) return Reply("That makes me happy. I am here if you need me.")
    if (has("""\b(what time is it|what'?s the time|the time now)\b""")) return Reply("It is ${clock12(k.at.drop(11))}.")
    if (has("""\b(what day is (it|today)|what'?s the date|today'?s date|what is the date)\b""")) return Reply("Today is ${human(k.today)}.")

    // ---- how she is
    if (has("""^$FEEL?(not |un)(so |very |too |feeling |really )*(good|well|great|ok|okay|fine)\b.{0,12}$|^i (don'?t|do not) feel (so |very |too )?(good|well|great|ok|okay)\b.{0,12}$|^(i'?m |i am |i feel |i'?m feeling )(very |really |so )?(bad|sick|ill|terrible|awful|unwell)( today| now)?[!. ]*$""")) return Reply("I am sorry. What is wrong?", Act.MOOD, TROUBLES, "bad", true)
    if (has("""^$FEEL(so-?so|so so|okay|ok|all ?right)( today| now)?[!. ]*$|^(so-?so|so so)[!. ]*$""")) return Reply("Thank you for telling me. Is something bothering you? You can just say it.", Act.MOOD, TROUBLES, "okay", true)
    if (has("""^$FEEL(very |really |so |much |quite |doing |pretty )*(good|well|great|fine|better|happy|wonderful|सन्चै)( today| now| thanks?( you)?)*[!. ]*$|^(very |pretty |i'?m doing )?(good|great|well|wonderful)( thanks?( you)?)?[!. ]*$""")) return Reply("That makes me happy. ${ahead(k)}", Act.MOOD, what = "good")
    if (!asks && has("""\b(i'?m|i am|i feel|feeling)\b.{0,16}\b(lonely|alone|sad|worried|scared|afraid|anxious|depressed|stressed|upset|unhappy|bored)\b(?!.*\b(about|that|because)\b.*\b(tablet|sugar|pressure|medicine|test|result))""")) return Reply("I am sorry today feels heavy. " + if (k.contacts.isEmpty()) "I am here, and you can tell me more." else "Would a familiar voice help?", Act.MOOD, if (k.contacts.isEmpty()) emptyList() else listOf("Call ${k.contacts[0].name}" to "Call ${k.contacts[0].name}"), "bad", k.contacts.isEmpty())

    // ---- her day
    if (has("""\bwhat('?s| is| should i do| do i have( to do)?| do i do)\b.{0,12}\b(next|today|now)\b(?!.*(visit|appointment|eye|check|test))|^my day[?. ]*$|\bhow many.*(done|left)\b|\bmy goals?\b""")) return Reply(next(k))

    // ---- tablets
    val current = k.record.medicines.filter { it.status == "current" }.map { it.name }
    if (has("""\b(miss|missed|forget|forgot|skipped|didn'?t take|did not take|haven'?t taken|have not taken|not sure|(don'?t|can'?t|do not|cannot) (remember|recall|know))\b""") && (has("""\b$PILLS\b""") || medicineIn(q, current) != null)) return Reply("That's all right. Don't take double. The pharmacist can tell you what to do now.", Act.DOCTOR)
    took(q, k)?.let { return it }
    Regex("""\b(running (out|low)|ran out|run out|almost (finished|gone|out)|nearly (finished|gone|out))\b""", I).find(q)?.let { if (has("""\b$PILLS\b""") || medicineIn(q, current) != null) return Reply("Shall I remind you to get more?", Act.REMIND, what = "${addDays(k.today, 1)}|10:00|Get more ${medicineIn(q, current)?.lowercase() ?: "tablets"}") }

    // ---- numbers she measured
    val numbers = if (PAST.containsMatchIn(q) || has("""\b(should be|target|goal)\b""")) emptyList() else numbersIn(q)
    for ((kind, value, note) in numbers) {
        val alert = readingAlert(mapOf("kind" to kind, "value" to value, "note" to note), k.record, k.docs)
        val mine = !asks || (alert != null && has("""^(my|i|today|this morning|just)\b"""))
        if (!mine && alert?.level != "urgent") continue
        val said = alert?.let { "${it.title}. ${it.body}" } ?: if (kind == "Weight") "Thank you. I wrote it down: $value kg." else "Thank you for measuring. I wrote it down: ${lower(kind)} $value."
        return Reply(said, if (mine) Act.READING else if (alert?.emergency == true) Act.CALL else Act.SAY, what = "$kind|$value|$note", urgent = alert?.level == "urgent")
    }

    // ---- reminders and her people. These ask first.
    if (has("""\b(remind|reminder|alarm|alert|notify)\b""") && !has("""\b(ask|tell) (the |my )?(doctor|dr)\b""")) {
        if (has("""\b$PILLS\b""") && !has("""\b(buy|get|call|collect|pharmac)""")) return Reply("You can choose the times here.", Act.OPEN, what = "meds:reminders")
        val r = reminderIn(q, k.at) ?: return Reply("Tell me the time as well, for example \"remind me to call the clinic tomorrow at 10\".", asks = true)
        return Reply("Shall I remind you? ${r.text}, ${if (r.date == "daily") "every day" else human(r.date)} at ${clock12(r.time)}.", Act.REMIND, what = "${r.date}|${r.time}|${r.text}")
    }
    if (has("""\b(remember to|remind me to|i want to|i need to|please)?\s*(ask|tell) (the |my )?(doctor|dr)\b""") && !asks) return Reply("Shall I put this on your list for the doctor?", Act.DOCTOR)
    fun who(t: String) = k.contacts.find { c -> listOf(c.name, c.relation).any { it.isNotBlank() && Regex("(?<![\\p{L}])${Regex.escape(it)}(?![\\p{L}])", I).containsMatchIn(t) } } ?: if (has("""\bfamily\b""")) k.contacts.firstOrNull() else null
    Regex("""^(?:please |can you |could you |will you )*(tell|let|ask|message|inform|text)\s+(?:my )?(\p{L}+)\s*(.*)$""", I).find(q)?.let { m ->
        val (verb, name, more) = m.destructured
        if (!Regex("me|us|you|it|the", I).matches(name) && (who(name) != null || Regex("family|$RELATIVES", I).matches(name))) {
            val c = who(name) ?: return Reply("I don't know how to reach them yet. You can add them here.", Act.OPEN, what = "family")
            val rest = more.replace(Regex("""^(know )?(that )?""", I), "").trimEnd('?', '.', ' ')
            if (rest.isEmpty()) return Reply("What shall I tell ${c.name}?", asks = true)
            val words = if (verb.equals("ask", true)) "Please ${rest.replace(Regex("""^(to|if)\s+""", I), "")}" else rest.replaceFirstChar { it.uppercase() }
            return Reply("Shall I send this to ${c.name}? $words", Act.NOTE, what = "${c.id}|$words")
        }
    }
    if (has("""^(please |i want to |can you |can i )*(call|phone|ring|talk to|speak to)\b""") && (who(q) != null || has("""\b(family|$RELATIVES)\b"""))) return who(q)?.takeIf { it.phone.isNotEmpty() }?.let { Reply("Here is the number.", Act.DIAL, what = it.phone) } ?: Reply("I don't have a number yet. You can add it here.", Act.OPEN, what = "family")

    // ---- the app itself
    if (has("""\b(bigger|larger|too small|increase)\b.{0,20}\b(letters?|text|words?|font|writing)\b|\b(letters?|text|words?|font|writing)\b.{0,20}\b(bigger|larger|too small)\b""")) return Reply("Is this better?", Act.LOOK, what = "up")
    if (has("""\bsmaller\b.{0,20}\b(letters?|text|font|writing)\b|\b(letters?|text|font|writing)\b.{0,20}\b(smaller|too big)\b""")) return Reply("Is this better?", Act.LOOK, what = "down")
    if (has("""\b(dark|night) mode\b|\btoo bright\b""")) return Reply("Softer now.", Act.LOOK, what = "dark")
    if (has("""\blight mode\b|\btoo dark to read\b""")) return Reply("Brighter now.", Act.LOOK, what = "light")
    if (has("""^(please |can you )*(open|go to|take me to|show me) """)) PAGES.find { has(it.first) }?.let { if (has("""\b(open|go to|take me to|page)\b""")) return Reply("Here it is.", Act.OPEN, what = it.second) }
    return null
}

/** What is next, in a sentence. */
private fun ahead(k: Known) = k.slots.find { offer(it, k.day, k.at) in listOf(Offer.TAKE, Offer.SOON, Offer.WAIT) }?.let { "Next: ${list(it.medicines)} at ${clock12(it.time)}." } ?: if (k.slots.isNotEmpty()) "Nothing more to do today." else "Nothing to do right now."

private val SAID_TOOK = Regex("""\b(took|taken|swallowed|had|ate|eaten)\b""", I)
/**
 * Tablets she took. Only a plain sentence ticks: her usual ones, by name or time of day, that may be ticked now. Any other word in it, like "two", "instead" or "old",
 * ticks nothing and asks. Too many was found before, as a danger.
 */
private fun took(q: String, k: Known): Reply? {
    if (QUESTION.containsMatchIn(q) || PAST.containsMatchIn(q) || !SAID_TOOK.containsMatchIn(q)) return null
    val m = medicineIn(q, k.record.medicines.map { it.name })?.let { n -> k.record.medicines.first { it.name == n } }
    val pills = Regex("""\b$PILLS\b""", I)
    if (m == null && !pills.containsMatchIn(q)) return null
    if (m != null && m.status != "current") return Reply("Please don't take any more ${m.name.lowercase()}. ${if (m.status == "stopped") "It was stopped." else "It was only for a short time, and that is over."} Call your pharmacist or the clinic today, and tell them you took it.", Act.DOCTOR)
    var rest = q.lowercase().replace(Regex("""\b(\w+) ?mg\b"""), " ? ")
    if (m != null) rest = rest.replace(Regex("""\b${Regex.escape(m.name.lowercase())}\b"""), " ").let { if (it == rest.lowercase() && !pills.containsMatchIn(q)) " ? " else it }
    val plain = Regex("""^[\s,.!]*((yes|ok|okay|i|i've|i'?m|have|just|already|now|took|taken|swallowed|had|ate|eaten|my|the|today|this|in|with|for|at|all|it|of|them|$PILLS|morning|afternoon|evening|night|breakfast|lunch|dinner|food|water|meal)[\s,.!]*)*$""").matches(rest)
    val part = listOf("morning" to "morning|breakfast", "afternoon" to "afternoon|lunch", "evening" to "evening|dinner", "night" to "night").filter { Regex("""\b(${it.second})\b""", I).containsMatchIn(q) }.map { it.first }
    val open = k.slots.filter { s -> mayTick(offer(s, k.day, k.at)) && s.id !in k.day.taken && (m == null || s.medicines.any { it.startsWith(m.name) }) && (part.isEmpty() || s.part in part) }
    if (!plain) return Reply("I want to be sure, so I have not ticked anything. Was that more than you usually take at one time?", quick = listOf("Yes, more" to "I took too many tablets", "No, my usual" to "I took my ${m?.name?.lowercase() ?: "tablets"}"))
    // With no time named, only those of the last hour: one that was missed this morning is not meant at night.
    val last = open.lastOrNull() ?: return Reply("I have nothing waiting to be ticked right now.")
    val which = if (part.isNotEmpty() || Regex("""\ball\b""", I).containsMatchIn(q)) open else open.filter { minutes(last.time) - minutes(it.time) <= 60 }
    // One tick stands for all of a time of day, so one medicine alone is only ticked when it is alone there.
    if (m != null && which.any { it.medicines.size > 1 }) return Reply("Well done. ${list(which.first { it.medicines.size > 1 }.medicines)} belong together. Did you take them all?", quick = listOf("Yes, all" to "I took my tablets"))
    return Reply("Well done. I ticked ${list(which.flatMap { it.medicines })}.", Act.TICK, what = which.joinToString("|") { it.id })
}

/** Numbers with what they are: kind, value, and the unit if it was said. */
private fun numbersIn(q: String): List<Triple<String, String, String>> {
    val out = mutableListOf<Triple<String, String, String>>()
    val bp = Regex("""\b(\d{2,3})\s*(?:/|over|by)\s*(\d{2,3})\b""", I).find(q)
    if (bp != null) { val (hi, lo) = bp.destructured; if (hi.toInt() in 50..280 && lo.toInt() >= 25 && lo.toInt() < hi.toInt()) out += Triple("Blood pressure", "$hi/$lo", "") }
    val rest = if (bp == null) q else q.replace(bp.value, "")
    val unit = if (Regex("mmol", I).containsMatchIn(q)) "mmol/L" else if (Regex("""\bmg""", I).containsMatchIn(q)) "mg/dL" else ""
    val not = """(?![\d.]*\d)(?! ?(times|days|spoons?|cups?|teaspoons?|grams?|g\b|kg|%|percent|rupees?|years?|hours?))"""
    if (!Regex("""tea|coffee|spoon|drink|\beat|price|rupee""", I).containsMatchIn(q)) Regex("""\b(?:sugar|glucose)\b[^\d]{0,30}(\d{1,3}(?:\.\d+)?)$not""", I).find(rest)?.let { out += Triple("Blood sugar", it.groupValues[1], unit) }
    Regex("""\b(?:weigh|weight)\b[^\d]{0,20}(\d{2,3}(?:\.\d+)?)\b""", I).find(rest)?.let { out += Triple("Weight", it.groupValues[1], "") }
    return out
}

/** "remind me to call the clinic tomorrow at 10" -> what, which day, what time. Null if there is no time to be sure of. From parseReminder in src/main/reminders.ts. */
fun reminderIn(said: String, now: String): Reminder? {
    val q = said.lowercase(); val today = now.take(10)
    fun has(re: String) = Regex(re).containsMatchIn(q)
    val t = Regex("""\b(?:at|by|around)\s+(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|o'?clock)?""").find(q) ?: Regex("""\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)""").find(q)
    val time = if (t != null) {
        var h = t.groupValues[1].toInt(); val min = t.groupValues[2].ifEmpty { "00" }; val half = t.groupValues[3]
        if (h < 12 && (half.startsWith("p") || (!half.startsWith("a") && (has("""\b(evening|afternoon|tonight|night)\b""") || h < 7)))) h += 12 // "at 5" is five in the afternoon
        if (half.startsWith("a") && h == 12) h = 0
        if (h > 23 || min.toInt() > 59) return null
        "${"$h".padStart(2, '0')}:$min"
    } else if (has("""\bmorning\b""")) "08:00" else if (has("""\bafternoon\b""")) "14:00" else if (has("""\b(evening|tonight)\b""")) "18:00" else if (has("""\b(at|every) night\b""")) "21:00" else return null
    val day = listOf("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday").indexOfFirst { has("""\b$it\b""") } + 1
    var date = if (has("""\b(every ?day|daily|every (morning|evening|night|afternoon))\b""")) "daily" else if (has("""\btomorrow\b""")) addDays(today, 1) else if (day > 0) addDays(today, ((day - java.time.LocalDate.parse(today).dayOfWeek.value + 7) % 7).let { if (it == 0) 7 else it }) else today
    if (date == today && time <= now.substring(11, 16)) date = addDays(today, 1)
    val text = listOf("""^.*?\bremind me\s*(to|about|that|of)?\s*""", """^.*?\b(set|make|add) (a |an )?(reminder|alarm)\s*(to|for|about)?\s*""", """\b(at|by|around)\s+\d{1,2}([:.]\d{2})?\s*(am|pm|a\.m\.|p\.m\.|o'?clock)?""", """\b\d{1,2}([:.]\d{2})?\s*(am|pm)\b""", """\b(every ?day|daily|tomorrow|today|tonight|(on|next|this)\s+\w+day|every (morning|evening|night|afternoon)|in the (morning|evening|afternoon)|at night|morning|evening|afternoon)\b""").fold(said) { s, re -> s.replace(Regex(re, I), "") }.replace(Regex("""\s+"""), " ").trim(' ', ',', '.', '?')
    return if (text.isEmpty()) null else Reminder(0, text.replaceFirstChar { it.uppercase() }, date, time)
}

private val EMPTY_WORDS = "what when where which who whom whose why how is are was were am be been do does did have has had can could should would will the a an of to in on at for from with about my me i you your it this that these those and or not any some there tell show know mean means say says said much many long often please now paper papers look after leaflet".split(' ').toSet()
/** Like "infection" and "infections", "walking" and "walk". */
private fun stem(w: String) = if (w == "feet") "foot" else w.removeSuffix("ing").removeSuffix("ed").removeSuffix("es").removeSuffix("s").ifEmpty { w }
private fun wordsOf(s: String) = Regex("""[\p{L}\d]+""").findAll(s.lowercase()).map { it.value }.filter { it.length > 2 && it !in EMPTY_WORDS }.map(::stem).toList()
/**
 * The line of a paper that answers, word for word, or null. The laptop asks its language model to choose among lines. Here one must fit clearly: nearly every word of the question stands in it or its heading.
 * Lines about doses are left out, because an old one would mislead her (safePassages in src/main/facts.ts).
 */
internal fun inPapers(q: String, docs: List<Doc>, /** An explanation stands in a leaflet before it stands in a visit note. */ explain: Boolean = false): String? {
    val asked = wordsOf(q).distinct().ifEmpty { return null }
    val lines = docs.sortedByDescending { it.date }.flatMap { d -> d.sections.filter { !Regex("medicine|medication|drug|supply|^continue$|^rx$|prescription|^treatment", I).containsMatchIn(it.title) }.flatMap { s -> s.passages.filter { !Regex("""\d\s*(mg|mcg|units?|iu)\b(?!/)|^(age|sex|dob|date of birth|patient)\b|; [^;]+: """, I).containsMatchIn(it.text) }.map { Triple(d, it, wordsOf("${d.title} ${s.title}").toSet() to wordsOf(it.text).toSet()) } } }
    if (lines.isEmpty()) return null
    // "Foot care" is a whole section about it.
    if (explain) docs.filter { !it.personal }.firstNotNullOfOrNull { d -> d.sections.find { s -> !s.title.startsWith("What") && wordsOf(s.title).containsAll(asked) }?.let { s -> lines.filter { it.first.id == d.id && it.second.section == s.title }.take(3).takeIf { it.isNotEmpty() }?.let { l -> return "\"${l.joinToString(" ") { humanise(it.second.text) }}\" ${d.title}." } } }
    val rare = asked.associateWith { w -> lines.count { w in it.third.second || w in it.third.first }.let { n -> if (n == 0) 0.0 else Math.log(1.0 + lines.size.toDouble() / n) } }
    if (rare.values.count { it > 0 } < asked.size * .75) return null
    val (best, score) = lines.map { l -> l to asked.sumOf { w -> if (w in l.third.second) rare.getValue(w) else if (w in l.third.first) rare.getValue(w) * .6 else 0.0 } * if (explain && !l.first.personal) 1.5 else 1.0 }.maxByOrNull { it.second }!!
    return if (score < rare.values.sum() * .6 || score < 1.5) null else "\"${humanise(best.second.text)}\" ${best.first.title}${if (best.first.date.isEmpty()) "" else ", ${human(best.first.date)}"}."
}
