package app.medsis.rules

/**
 * Emergencies called by their name. "I am having a heart attack" has to bring help at once, whatever else is known or asked, and without the AI.
 * The laptop's src/main/emergency.ts: change both together. The sentences in tests/emergency.json hold them to it.
 */
private class Named(val name: String, /** With "had" or "after" before it, it is a story from before, unless she says that it was today. */ val old: Boolean, said: String) { val said = Regex(said, I) }
private val NAMED = listOf(
    Named("Heart attack", true, """\b(heart|hart|hard) ?-?at+ac?k\w*|\bcardiac arrest|\bheart (has |is |just )?(stop\w*|failing)|\bhr?[iu]da?y ?-?a?gh?at|हृदयघात|हृदयाघात|हार्ट ?अ[टट्]+[ाैे]*क"""),
    Named("Stroke", true, """\b(a|my|mini|another|heat|having|brain) ?-?strokes?\b(?! (of|my|the|his|her))|^strokes?\b|\bparaly[sz]ed\b|पक्षाघात|\bpaks?h?ya?gh?at"""),
    Named("Choking", false, """\bchok(ing|ed|es?)\b(?! (on|with|up with) (tears|emotion))|\bstuck in my (throat|windpipe)|घाँटीमा.{0,12}अड्क"""),
    Named("Seizure", true, """\bseizures?\b|\bconvuls\w+|\bepileptic\b|\bhaving (a |an )?fits?\b|छारे"""),
    Named("Severe allergic reaction", true, """\banaphyla\w+|\ballergic (reaction|shock|attack)"""),
    Named("Asthma attack", true, """\basthma ?(attack|is (very |so )?bad)"""),
    Named("Poisoning", false, """\b(drank|drunk|drink|swallowed|ate|eaten|took|taken)\b.{0,20}\b(poison\w*|bleach|harpic|phenyl|kerosene|petrol|pesticides?|insecticides?|acid|rat ?(killer|poison))\b|\b(been|am|got) poisoned\b|\bsnake\b.{0,14}\b(bit|bite|bitten)\b|\bbit(ten)?\b.{0,12}\bsnake\b|सर्पले|विष (खाए|पिए)|\bbi(s|sh) kha"""),
    Named("Electric shock", false, """\belectrocut\w+|\belectric(al)? shock|करेन्ट लाग"""),
    Named("Bad burn", false, """\b(badly|severely) burn(ed|t)\b|\bburn(ed|t) my\b.{0,20}\b(bad|badly|severely|a lot)\b|\b(i am|i'?m) (on fire|burning up in flames)|\bburn(ed|t) myself\b"""),
    Named("Bad accident", false, """\b(car|bike|motorbike|road|bus|traffic|truck) ?(accident|crash)|\b(hit|run over) by a (car|bike|motorbike|bus|truck)|\bhad an accident\b|दुर्घटना"""),
    Named("Not waking up", false, """\bunconscious\b|\b(can'?t|cannot|can not) wake (him|her|them|my \w{2,12})\b|\b(won'?t|will not|is not|isn'?t|not) wak(e|ing) up\b(?! (early|late|on time|in))|\bnot responding\b|बेहोस"""),
    Named("About to faint", false, """\b(going to|about to|gonna|nearly|might) (faint|pass out|black out|collapse)\b"""),
    Named("Heavy bleeding", false, """\bi(?:'?m| am) bleeding\b|\bcut my wrists?\b|\bbleeding (badly|heavily|to death)\b|रगत (बगि|बगेको|रोकि)"""),
    Named("Too much insulin", false, """\b(too much|all (of )?my|double|extra|twice (the|my)) .{0,12}insulin\b"""),
)
private val AWAY = Regex("""(\bhad|\bafter|\bsurvived|\bsince|\bprevent\w*|\bavoid\w*|\bcaus\w+|\brisk of|\bhistory of|\bagainst|\b(afraid|scared|terrified|fear) of|\bworr\w+ about|\bthinking about|\bread about)\b[^.!?;]{0,16}$""", I)
private val NOT_IT = Regex("""\b(not|isn'?t|no|never|without)( having| had| been)?( an?| my| the)? ?$""", I)
private val NOW = Regex("""\b(just|now|think|today|tonight|this (morning|evening|afternoon)|(minutes?|hours?) ago|right now)\b""", I)
internal val EMERGENCIES = NAMED.map { e -> Symptom(e.name, "", null, always = true, tapped = true, told = { raw -> val q = raw.replace(Regex("[’‘`]"), "'"); e.said.find(q)?.let { m -> val before = q.take(m.range.first); !NOT_IT.containsMatchIn(before) && !(e.old && AWAY.containsMatchIn(before) && !NOW.containsMatchIn(q)) } ?: false }) }
