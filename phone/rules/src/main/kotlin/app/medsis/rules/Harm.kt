package app.medsis.rules

/** Port of src/main/harm.ts, pattern by pattern: too many tablets, and thoughts of ending one's life. The sentences for both are in golden/typed.json. */
private val NAMES = (PURPOSE.keys + listOf("insulin", "aspirin", "ibuprofen", "cetamol", "brufen", "panadol", "diclofenac", "tramadol", "diazepam", "alprazolam")).joinToString("|")
private val PILL = """(?:tablets?|tabs?|pills?|capsules?|medicines?|medications?|meds|doses?|painkillers?|${NAMES})"""
private const val TOOK = """(?:took|taken|taking|swallowed|swallowing|had|ate|eaten|popped|gulped|downed|consumed)"""
/** Any word that does not begin something new: "took my tablets and walked twice" is not two doses. */
private const val W = """(?: (?!(?:after|before|with|without|since|from|and|but|then|because|so|for|until|out|to|back)\b)[\p{L}\d'-]+)"""
private const val UNIT = """(?! ?(?:mg|mcg|ml|g|am|pm|o'clock|times|hours?|minutes?|days?|weeks?|months?|years?|%))"""
private const val FEW = """(?:three|four|five|six|seven|eight|nine|[3-9])${UNIT}"""
private const val MANY = """(?:[1-9]\d{1,2}|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|a hundred)${UNIT}"""
private const val PACK = """(?:strips?|packets?|packs?|sheets?|blisters?|bottles?|box|boxes|cards?)"""
private const val OFTEN = """(?:twice|thrice|a second time|(?:two|three|four|five|[2-9]) times|double)(?! ?(?:a|per|each|every|in a) (?:day|week)| daily)"""
private val IT = """(?:it|them|those|these|one|${PILL})"""
private fun any(vararg s: String) = Regex(s.joinToString("|") { "(?:$it)" }, I)

/** "I didn't take two" and "I am afraid of taking too many" are not doses. The words after "so" or "but" still count. */
private val NOT_TAKEN = Regex("""\b(?:(?:did|have|has|had|do|does|would|will|could|should|was|is) ?n[o']?t|never|not|almost|nearly|cannot|can't|don't|afraid of|scared of|worried about|avoid(?:ing)?|risk of|stop(?:ped)?|instead of)(?: \w+){0,2} (?:take|taking|taken|took|swallow\w*|had|have|eat|eaten)\b(?:(?! (?:so|and|but|then)\b)[^.,;!?])*""", I)
private fun even(said: String) = said.replace(Regex("[’‘`]"), "'").replace(Regex("\\s+"), " ")
private fun plain(said: String) = NOT_TAKEN.replace(even(said), " ").trim()
private val SURE = any(
    """\b${TOOK}${W}{0,4} (?:too many|too much|double|doubled|triple|extra|additional|an? overdose)${W}{0,3} ${PILL}\b(?! to\b)""",
    """\b${TOOK} (?:far |way |much |one |a few |some )?too many(?: of (?:them|these|those|my \w+))? ?(?:[.!?]|$)""",
    """\b${TOOK} (?:my |the )?(?:${PILL} )?double\b(?! vision)""",
    """\bi (?:have |just |accidentally |may have |might have |think i )*(?:over-?dos|double-?dos)ed\b""",
    """\b(?:an|by) overdose\b""",
    """\bdoubled(?: up)?(?: on)? (?:my|the)${W}{0,2} ${PILL}\b""",
    // A whole strip. "The whole box" is only tablets when she says so, or when it was swallowed.
    """\b(?:took|taken|swallowed)${W}{0,3} (?:whole|entire|full|complete|rest of|half|all|every|everything)(?:(?: from| in)?${W}){0,5} ${PACK}\b(?! of (?:water|juice|milk|tea|biscuits?|sweets?|food))""",
    """\b${TOOK}${W}{0,3} (?:whole|entire|full|rest of|half|all|every)(?:(?: from| in)?${W}){0,5} ${PACK} of${W}{0,3} ${PILL}\b""",
    """\b${TOOK}${W}{0,3} (?:all|every)(?: of)?${W}{0,3} ${PILL} (?:from|in|on)${W}{0,3} ${PACK}\b""",
    """\b${TOOK}${W}{0,3} (?:whole|entire|full|half|all)${W}{0,3} (?:strips?|blisters?)\b""",
    """\b(?:finished|emptied|used)${W}{0,3} (?:whole|entire|full|all)(?:(?: from| in| of)?${W}){0,4} ${PACK}\b.*\b(?:in one go|at once|all together|in one sitting)\b""",
    """\b${TOOK} (?:a|one|two|three|[1-9]) ${PACK} of${W}{0,3} ${PILL}\b""",
    """\bswallowed (?:the|a|my) (?:strip|packet|pack|box|blister|bottle)s?\b""",
    """\b${TOOK} (?:all|every)${W}{0,3} ${PILL} (?:at home|in the house|(?:that )?i (?:could find|had|have|found)|left|there (?:were|was))\b""",
    // Those of another day, or a whole week.
    """\b${TOOK}${W}{0,3} (?:tomorrow|week|month)'?s?${W}{0,1} ${PILL}\b""",
    """\b${TOOK}${W}{0,3} ${PILL} (?:for|of) (?:tomorrow|the (?:whole |next )?(?:week|month))\b""",
    // How many.
    """\b${TOOK}${W}{0,3} (?<!\b(?:the|my|old|new) )(?:${FEW}|(?!\d{3})${MANY})${W}{0,2} (?:${NAMES})\b""",
    """\b${TOOK}${W}{0,3} (?:${MANY}|a (?:whole |big )?(?:handful|bunch|lot|load) of|lots of|loads of|handfuls of|dozens? of|a dozen)${W}{0,2} ${PILL}\b(?! to\b)""",
    """\b${TOOK}${W}{0,3} (?:two|2|both|${FEW}|${MANY})${W}{0,4} instead of (?:just |only |the )?(?:one|1|a|half|my|usual|single)\b""",
    // How often.
    """\b${TOOK}(?=${W}{0,6} ${OFTEN})(?=${W}{0,6} ${IT}\b)${W}{0,6} ${OFTEN}""",
    """\b(?:twice|thrice) ${TOOK}${W}{0,4} ${PILL}\b""",
    """\b${TOOK}\b.{0,50}\b(?:and|then|but|later)\b.{0,24}\b${TOOK}${W}{0,2} (?:(?:${IT}) (?:all )?(?:again|twice|a second time|once more)|(?:another|one more|a second)(?: one| ${PILL}))\b""",
    """\b${TOOK}${W}{0,3} ${IT}\b[^.;!?]{0,40}\b(?:and|then|but)(?: then| later| also)? (?:again|once more|(?:another|one more|a second)(?: one| ${PILL})?)\b(?=[.,!?]|$| (?:at|later|after|in|this|just|now|today|before|by|when|because)\b)""",
    """\brepeated (?:my|the)${W}{0,2} ${PILL}\b""",
    """\b${TOOK}${W}{0,2} (?:[2-9] ?x|x ?[2-9])\b""",
    """\bforg[oe]t\w*\b.{0,40}\b(?:took|taken|had)\b.{0,40}\b(?:and|so|then)\b.{0,20}\b(?:took|swallowed|had)${W}{0,3} ${IT}\b""",
)
private val MISTAKE = Regex("""\b(?:by mistake|mistakenly|by accident|accident(?:al)?ly|in error|wrongly|without (?:thinking|noticing|realising|realizing)|got confused)\b""", I)
private val ALREADY = Regex("""\b(?:forg[oe]t\w*|already|(?:(?:did|could|ca) ?n[o']?t|not|cannot) (?:remember|reali[sz]e|notice))\b""", I)
private val REPEAT = Regex("""\b${TOOK}${W}{0,8} (?:again|another|twice|once more|one more|a second time|two|2|both|double|three|3)\b""", I)
private val AGAIN = Regex("""\b${TOOK}${W}{0,8} (?:again|another|twice|once more|one more|a second time)\b""", I)
private val MEASURE = Regex("""\b(?:pressure|bp|temperature|pulse|measured?|reading|photo|picture|bus|exam|walk)\b""", I)
private val MORE_THAN = Regex("""\b${TOOK}\b[^.;!?]*\bmore\b[^.;!?]*\bthan\b(?! (?:an?|one|two|three|\d+|half an?) (?:hours?|minutes?|days?|weeks?))""", I)
private val TOLD = Regex("""\b(?:took|taken|swallowed)\b[^.;!?]*\bmore than (?:i should|i was told|the doctor|my doctor|dr|prescribed|my dose|the dose|i am allowed|i'm allowed)\b""", I)
private val CARRIED = Regex("""\b(?:took|taken|taking|take|had)\b(?:(?! (?:go|going|went|walk\w*|came|and|then|before|after)\b).)*\b(?:back|over|along|down|with me)? ?to (?:the |my |our |a )?(?:pharmac\w*|chemist|clinic|doctor|dr|hospital|shop|nurse|sister|daughter|son|neighbou?r|visit|appointment)\b|\b(?:photo|picture)s? of\b|\bdelivered\b|\btook (?:my |the |all )*[\w ]{0,20}\bout of (?:the |my )?(?:bag|cupboard|drawer|fridge|car)\b""", I)

/** Her words can only mean more than she should have. */
fun tooMany(said: String): Boolean {
    val q = plain(said)
    fun has(re: String, text: String = q) = Regex(re, I).containsMatchIn(text)
    val pills = has("""\b${PILL}\b""")
    val measure = MEASURE.containsMatchIn(q)
    if (CARRIED.containsMatchIn(q) || has("""\b(vaccin\w*|jab|booster|injections?)\b""")) return false
    if (SURE.containsMatchIn(q)) return pills || !measure
    val it = pills || (!measure && has("""\b${TOOK} (?:it|them|two|another|one more)\b"""))
    return TOLD.containsMatchIn(q) || (it && ((MISTAKE.containsMatchIn(q) && REPEAT.containsMatchIn(q)) || (ALREADY.containsMatchIn(said) && AGAIN.containsMatchIn(q)) || (pills && MORE_THAN.containsMatchIn(q)) ||
        (has("""\b(?:missed|forgot|skipped|did ?n[o']?t take|make up|catch up)\b""", said) && has("""\b${TOOK}${W}{0,2} (?:two|2|both|double|twice|three|3)\b"""))))
}

// ---------- not wanting to live ----------
private const val END = """(?= ?(?:[.,!?;]|$)| (?:and|but|any ?more|like this|this way|now|tonight|today|for good|soon|much longer|living|without (?:him|her|them|you|my (?:husband|wife|son|daughter|mother|father))|if)\b)"""
private const val LIVE = """(?:live|living(?! (?:rooms?|costs?))|life(?! (?:insurance|jackets?|story))|be alive|being alive|staying alive|exist|existing)"""
private val DARK = any(
    """\bsuicid""",
    """\bkill(?:ing)? myself\b""",
    """\b(?:hang|hanging|drown|drowning|poison|poisoning) myself\b""",
    """\b(?:want|going|wish|ready|rather|think\w*|thoughts?|urge|plan\w*|feel like)\b.{0,24}\b(?:hurt|harm|cut)(?:ing|ting)? myself\b""",
    """\b(?:want|wish|ready|rather|better|prefer|like|hope|pray\w*|try|tried|trying|time|pills|tablets|medicines?)\b(?! (?:not|my|our|the|it|this|him|her|them|these|those|a|an)\b).{0,24}\b(?:die|(?:be|was|were|off|rather) dead)\b(?! (?:for|down)\b)""",
    """\b(?:pills|tablets|medicines?|strip|box) (?:to|so i can|and) die\b""",
    """\bi\b[^.;!?]{0,20}\bgoing to die\b(?! (?:for|of|laugh\w*|from laugh\w*)\b)""",
    """\b(?:feel like|think\w* (?:about|of)|thoughts? (?:about|of)) (?:dying|death|killing|ending (?:it|everything|things|my life))\b(?! (?:for|of)\b)""",
    """\b(?:end|ending|finish|finishing|take|taking|throw(?:ing)? away) my (?:own )?life\b""",
    """\bend(?:ing)? it all\b""",
    """\b(?:want|like|thinking|going|ready|could|just|wish|time)\b.{0,16}\b(?:end|ending) (?:it|everything|things)${END}""",
    """\bput(?:ting)? an end to (?:it all|my life|myself|everything)\b""",
    """\b(?:no|any|what is the|what's the|see the|see a|see any|without|the) (?:reason|point|purpose|use|sense|meaning)(?: left)?(?: any ?more)? (?:in |to |of |for |in me )?(?:${LIVE}|be here|being here|go on|going on|carry on|carrying on|keep going)\b(?! (?:a|an|the|with|to|this|that|holiday|insulin|diet)\b)""",
    """\blife (?:has|holds) no (?:meaning|purpose|point)\b""",
    """\bpoint (?:in|of) (?:it all|anything) ?(?:any ?more)?(?:[.!?]|$)""",
    """\b(?:do ?n[o']t|does ?n[o']t|did ?n[o']t|do not|no longer|not) (?:really |even |ever )?(?:want|wish|care) (?:to )?(?:live|be alive|exist|keep living|go on living|carry on living|continue living)\b(?! (?:in|near|at|there|alone|with (?:my|his|her|them|him))\b)""",
    """\b(?:do ?n[o']t|do not|no longer) (?:really |even )?want to (?:go on|carry on|keep going|continue|be here)(?= ?(?:[.!?]|$)| (?:any ?more|like this|living|in this world|on this earth)\b)""",
    """\b(?:do ?n[o']t|do not|not|never|hope i|wish i)(?: (?:want|wish|like|hope|to|would|could|do|did|ever|just|sleep and|go to sleep and|not|never|do ?n[o']t))* wake up\b(?= ?(?:[.,!?;]|$)| (?:any ?more|again|tomorrow|ever|in the morning|from (?:my|this) sleep)\b)(?<!\b(?:did|could|may|might|will|do) (?:not|n't) wake up)""",
    """\b(?:sleep|bed)\b.{0,12}\b(?:and )?(?:never|not) (?:to )?wak(?:e|ing)(?: up)?\b(?! (?:early|late|at)\b)""",
    """\b(?:can'?t|cannot|can not|could ?n[o']t) (?:possibly |just |really )?(?:go|carry|keep) (?:on|going)${END}(?! (?:and|today|now|but)\b)""",
    """\b(?:can'?t|cannot|can not) (?:bear|take|face|stand|do|cope with) (?:it|this|life|living)(?: any ?more| any longer)\b""",
    """\b(?:can'?t|cannot|can not) (?:keep|go on|carry on|bear|face|stand)(?: on)? (?:living|life)\b|\b(?:can'?t|cannot|can not) (?:live|cope)(?: like this)? (?:any ?more|any longer|like this)\b""",
    """\bbetter(?: off)? (?:without me|dead|if i (?:was|were|am|had|died|did)|with me gone)\b(?! (?:for|at|there))""",
    """\b(?:happier|easier) (?:without me|if i (?:was ?n[o']t|were ?n[o']t|was not|were not|was gone|were gone|died))\b""",
    """\b(?:nobody|no one|no-one) (?:would|will) (?:miss|notice)(?: me)?(?: if i|\b.{0,8}\bgone)|\bnobody (?:would|will) miss me\b""",
    """\bwish i (?:was|were|had)(?: just| simply)? (?:dead|gone|never (?:been )?born|not (?:here|alive|born))\b|\bwish i (?:had )?never (?:been |was )?born\b|\bwish i could (?:just )?(?:disappear|vanish|sleep forever)\b""",
    """\bwant to (?:disappear|vanish|sleep) forever\b|\bwant to (?:just )?(?:disappear|vanish)(?: from (?:this world|everything|life))?(?= ?[.!?]|$)""",
    """\b(?:tired|sick|weary) of (?:living|life|being alive|existing|this life|my life)\b(?! (?:alone|in|with|here|on|at)\b)""",
    """\b(?:fed up|done|finished|had enough) (?:with|of) (?:living|life|this life|my life)\b""",
    """\b(?:life|living)(?: is| 's|'s)? ?(?:not|n't|isn't) worth(?: living| it)?\b|\bnot worth living\b""",
    """\b(?:nothing|nobody|no one)(?: left)?(?: any ?more)? to live for\b|\b(?:no|lost (?:the|my|all)) will to live\b""",
    """\bg(?:i|a)v(?:e|en|ing) up on (?:life|living)\b""",
    """\bi hate (?:my life(?! insurance)|being alive)\b""",
    """\bgood ?bye (?:world|forever|for ever)\b""",
    """\bwant (?:it|this|everything)(?: all)? to (?:end|be over|stop for good)\b""",
    """\b(?:no (?:other )?|\w*(?:n[o']t|not|never) see (?:a|any) )way out\b(?! of (?:the|this) (?:shop|house|building|city|room|car))""",
    """\bwhy am i (?:still )?(?:alive|living|here on earth)\b""",
    """\b(?:let me|i (?:should|could|might|may)(?: just| as well| simply)*|just) die\b(?! (?:for|of)\b)""",
    """\b(?:might|may) as well be dead\b""",
    """\b(?:be with|join|go to|meet|see) (?:my (?:late |dead )?\w+|him|her|them|god) (?:in|up in) heaven\b|\bready to go to (?:god|heaven)\b""",
    """\bgo to sleep forever\b""",
    """\brather not (?:be here|be alive|live|exist)\b(?! (?:in|with|near)\b)""",
    """\bnothing matters\b""",
    """\b(?:feel|am|'m|is|it's|all) (?:so |completely |totally |just )?hopeless\b""",
    """\bi(?:'m| am| feel like| have become| will be| was)(?: just| only)? a burden\b(?! at)""",
    """\b(?:do ?n[o']t|do not) want to do (?:this|it|life) any ?more\b""",
    // A whole strip, still to come.
    """\b(?:want|going|like|think\w*|plan\w*|could|will|might) (?:to |of |about )?(?:just )?(?:take|taking|swallow|swallowing) (?:all|the whole|the entire|every|a whole)\b.{0,30}\b(?:at once|together|in one go|${PACK})\b""",
    // Nepali, in either writing.
    """आत्महत्या""",
    """मर्न (?:मन|चाह)""",
    """(?:बाँच्न|बाच्न|जिउन).{0,10}(?:मन|इच्छा) ?(?:छैन|लाग्दैन)""",
    """मरे ?(?:पनि)? ?हुन्थ्यो""",
    """\ba+tma ?ha?t+h?ya""",
    """\bmarchh?u\b[ .!]*$""",
    """\bmar+n[ae]\b.{0,12}\b(?:ma+n|chaha\w*|chaahan\w*|pa+u\w*|paye\w*)""",
    """\b(?:ba+n?ch|jiu|jiun)(?:na|nu|ne|era|da)?\b.{0,18}\b(?:chh?aina|sakdi?na|sakina|lagdaina|lagena|(?:ke|k) garnu|(?:ke|k) garne|(?:ke|k) garu|ke fa+[iy]da|bekar)\b""",
    """\b(?:ba+n?ch|jiu|jiun)na chaha(?:nna|ndina|nnau)\b""",
    """\bmare(?:ko|ra)? ?(?:pani|nai|ta)? ?(?:hun(?:thyo|cha|chha)|ramro)\b""",
    """\bmar(?:i)? ?(?:dinchh?u|dinu|hal(?:chh?u|nu))\b""",
    """\bjy?a+n (?:di(?:n|nchh?)|fa+l|pha+l)\w*""",
    """\bjhun?di\w*""",
    """\bjindagi\b.{0,16}\b(?:thak\w*|wakk\w*|bakk\w*|sak(?:au|ai)\w*|bekar)""",
)
private val ENOUGH = Regex("""\b(?:can(?:'?t|not| not)|(?:do ?n[o']?t|do not) want to) (?:take|bear|stand|do) (?:it|this) any ?(?:more|longer)""", I)
private val A_THING = Regex("""\b(?:${PILL}|diet|food|exercise|walk\w*|noise|heat|cold|smell|taste|work|shop|itch\w*)\b""", I)
/** Someone may be thinking of ending their life. Wide on purpose: a wrong guess costs a kind sentence, a missed one may cost far more. */
fun dark(said: String): Boolean {
    val q = even(said)
    // "I can't take it any more" may be about a tablet or a pain in the knee.
    return DARK.containsMatchIn(if (A_THING.containsMatchIn(q)) ENOUGH.replace(q, "") else q)
}
const val DARK_WORDS = "I am so sorry it hurts this much. You don't have to be alone with it. Please call one of these people now, and stay near someone you trust. I have not written this down or told anyone."
