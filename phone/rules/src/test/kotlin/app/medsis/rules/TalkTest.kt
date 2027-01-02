package app.medsis.rules

import kotlin.test.*

/** What is asked aloud, on Maya's papers, at 8:10 in the morning. */
class TalkTest {
    private val docs = Golden.docs("maya"); private val record = Golden.record("maya"); private val slots = Golden.slots("maya")
    private val known = Known(record, docs, Golden.spots("maya"), report(record, docs, emptyList(), emptyList(), emptyList(), Golden.advice("maya"), emptySet(), Golden.TODAY), slots.slots, goalsFor(record, Golden.advice("maya"), docs, slots), Day(Golden.TODAY), "${Golden.TODAY}T08:10")
    private fun ask(q: String) = reply(q, known)
    private fun says(q: String, vararg parts: String) { val r = ask(q); for (p in parts) assertTrue(p.lowercase() in r.text.lowercase(), "\"$q\" -> ${r.text}") }

    @Test fun `her own papers answer`() {
        says("What is my current condition?", "diabetes", "high blood pressure", "above the range", "ldl", "in range", "of 8 done today"); assertTrue("Written 5 months ago: chest infection." in ask("how am I doing").text, "not as if she had it now")
        says("how am I doing", "above the range")
        says("what is my blood sugar", "6.8 %", "above the range", "8.1"); says("is my blood pressure okay", "126/78", "148/92")
        says("how is my cholesterol", "109"); says("are my kidneys fine", "0.8", "in the range")
        says("which medicines do I take", "3 medicines", "Atorvastatin 20 mg", "Losartan", "Metformin 1000 mg")
        says("when do I see the doctor", "9 February 2027"); says("what am I allergic to", "penicillin", "skin rash")
        says("when is my next tablet", "8:30 am"); says("tell me about loss artin", "You take Losartan", "50 mg")
        says("what about amlodipine", "stopped", "not one of your medicines now"); says("how are my eyes", "no signs of diabetic eye disease")
        says("can I eat before the blood test", "8 hours"); says("what should I eat", "Your papers say", "sugar")
    }
    @Test fun `blood pressure is not judged, because the paper gives no range`() = assertFalse("range" in ask("what is my blood pressure").text)
    @Test fun `danger comes first`() {
        for (q in listOf("I have chest pain", "I can't breathe", "I took too many tablets", "my blood sugar is fine but I have chest pain")) assertEquals(Act.TELL, ask(q).act, q)
        assertEquals(Act.TELL, ask("I feel dizzy").act); assertEquals(Act.HELP, ask("help me").act); assertEquals(Act.LISTEN, ask("I don't want to live any more").act)
        assertEquals(Act.CALL, ask("what should I do if I have chest pain").act, "a question writes nothing down"); assertEquals(Act.CALL, ask("my husband has chest pain").act, "nor does someone else's trouble")
        assertNotEquals(Act.TELL, ask("why did I have a cough in July").act); assertEquals("I am glad it has stopped. If it comes back, tell me.", ask("my headache is gone").text)
    }
    @Test fun `it decides nothing and guesses nothing`() {
        for (q in listOf("can I stop taking metformin", "should I take two losartan", "can I take ibuprofen")) assertTrue(ask(q).text.startsWith("That is a decision for"), ask(q).text)
        says("can I take augmentin", "don't take augmentin", "penicillin family")
        assertEquals(Act.DOCTOR, ask("do I need surgery on my teeth").act)
        for (q in listOf("what is my shoe size", "who won the football")) { assertEquals(Act.SAY, ask(q).act, "$q: nothing for a doctor"); says(q, "outside what I know") }
        says("how is my mother's sugar", "only know your own papers")
    }
    @Test fun `medicines that sound alike stay apart`() {
        val mine = listOf("Losartan", "Metformin", "Atorvastatin")
        assertNull(medicineIn("what about valsartan", mine)); assertNull(medicineIn("what about rosuvastatin", mine))
        assertEquals("Metformin", medicineIn("when do I take met forming", mine)); assertEquals("Atorvastatin", medicineIn("a torva statin", mine))
    }
    /** Java takes `\b?`, Android's own patterns do not: the app closed at the first question. These tests run on Java, so they look for it. */
    @Test fun `no pattern that only Java understands`() { for (f in java.io.File("src/main/kotlin").walk().filter { it.extension == "kt" }) for ((n, l) in f.readLines().withIndex()) assertFalse(Regex("""\\[bB][?*+{]""").containsMatchIn(l), "${f.name}:${n + 1}") }
    /** The laptop's words, tests/spoken.json. */
    @kotlinx.serialization.Serializable private class Says(val text: String, val says: List<String>)
    @Test fun `numbers are said as people say them`() { for (x in kotlinx.serialization.json.Json.decodeFromString<List<Says>>(java.io.File("../../tests/spoken.json").readText())) assertEquals(x.says, sentences(x.text)) }
}

/** The laptop's sentences, tests/emergency.json. */
class EmergencyTest {
    @kotlinx.serialization.Serializable private class Said(val now: Map<String, String>, val not: List<String>)
    private val t = kotlinx.serialization.json.Json.decodeFromString<Said>(java.io.File("../../tests/emergency.json").readText())
    private val none = Record(emptyList(), emptyList(), emptyList(), emptyList(), emptyList(), emptyList(), emptyList())
    private val known = Known(none, emptyList(), emptyList(), report(none, emptyList(), emptyList(), emptyList(), emptyList(), emptyList(), emptySet(), Golden.TODAY), emptyList(), emptyList(), Day(Golden.TODAY), "${Golden.TODAY}T08:10")
    @Test fun `an emergency by its name brings help, without the AI`() { for ((q, name) in t.now) {
        assertEquals(name, symptomsIn(q, emptyList(), emptyList()).firstOrNull { it.urgent }?.name, q)
        val r = converse(q, reply(q, known), known, Mind { fail("the AI was asked about: $q") }); assertEquals(Act.TELL, r.act, q); assertTrue("call now" in r.text, q)
    } }
    @Test fun `stories, fears and other words do not`() { for (q in t.not) { assertFalse(symptomsIn(q, emptyList(), emptyList()).any { s -> s.name in t.now.values }, q); assertNotEquals(Act.TELL, reply(q, known).act, q) } }
    @Test fun `someone else's emergency offers the number`() { for (q in listOf("my husband is having a heart attack", "I can't wake my mother", "what should I do in a heart attack")) assertEquals(Act.CALL, reply(q, known).act, q) }
}

/** Talking, not only asking about papers. */
class ChatTest {
    private val docs = Golden.docs("maya"); private val record = Golden.record("maya"); private val slots = Golden.slots("maya").slots
    private val asha = Contact(7, "Asha", "Daughter", "9800000000", Shares(), "", null)
    private fun known(at: String = "08:40", taken: Set<String> = emptySet(), mood: String = "", d: List<Doc> = docs) = Known(record, d, Golden.spots("maya"), report(record, docs, emptyList(), emptyList(), emptyList(), Golden.advice("maya"), emptySet(), Golden.TODAY), slots, goalsFor(record, Golden.advice("maya"), docs, Golden.slots("maya")), Day(Golden.TODAY, taken), "${Golden.TODAY}T$at", "Maya", mood, listOf(asha))
    private fun ask(q: String, k: Known = known()) = reply(q, k)

    @Test fun `hello, how are you`() {
        for (q in listOf("hello how are you", "Hello, how are you?", "how are you", "hey medsis how are you doing today")) { val r = ask(q); assertEquals("I am here and well, thank you. How are you, Maya?", r.text, q); assertTrue(r.asks) }
        assertEquals("Good morning, Maya. How are you feeling today?", ask("hello").text); assertTrue(ask("good evening", known("18:30", mood = "good")).text.startsWith("Good evening, Maya. Next: "))
        assertEquals("Always. I am here if you need me.", ask("thank you so much").text); assertTrue("Rest well" in ask("good night").text)
        assertEquals(Act.SAY, ask("tell me a joke").act, "no doctor for a joke"); assertTrue("outside what I know" in ask("who won the football").text)
    }
    @Test fun `how she feels`() {
        fun mood(q: String) = ask(q).let { if (it.act == Act.MOOD) it.what else "${it.act}" }
        for (q in listOf("I feel good", "I am fine thank you", "I'm doing great", "good thanks")) assertEquals("good", mood(q), q)
        assertEquals("okay", mood("I feel so-so")); for (q in listOf("I don't feel well", "I am not feeling well", "not good")) assertEquals("bad", mood(q), q)
        assertEquals("bad", mood("I feel lonely")); assertEquals("TELL", mood("I have a headache")); assertEquals("LISTEN", mood("I want to die"))
    }
    @Test fun `pain without a place asks where`() {
        for (q in listOf("I have pain somewhere", "something hurts", "I am in pain", "I have a lot of pain", "my body aches")) assertEquals(Act.WHERE, ask(q).act, q)
        for (q in listOf("my left knee hurts", "I have pain in my back")) assertEquals(Act.TELL, ask(q).act, "$q: the place is known"); assertEquals(Act.TELL, ask("I have pain in my chest").act)
        assertEquals(listOf("It is urgent", "Pain somewhere"), ask("I don't feel well").quick.take(2).map { it.first }); assertNotEquals(Act.WHERE, ask("my husband is in pain").act)
    }
    @Test fun `tablets are ticked only when it is plain`() {
        fun tick(q: String, k: Known = known()) = ask(q, k).let { if (it.act == Act.TICK) it.what else "${it.act}" }
        assertEquals("morning|meal1", tick("I took my tablets")); assertEquals("morning", tick("I just took my losartan")); assertEquals("morning|meal1", tick("I have taken my morning medicines"))
        assertEquals("meal1", tick("I took my tablets", known(taken = setOf("morning"))))
        for (q in listOf("I took half my tablets", "I took two metformin instead", "I took an old tablet", "I took metformin 500 mg", "I took my husband's tablets")) assertNotEquals(Act.TICK, ask(q).act, q)
        assertTrue("don't take any more amlodipine" in ask("I took my amlodipine").text); assertTrue("Don't take double" in ask("I forgot my tablets").text); assertEquals(Act.TELL, ask("I took too many tablets").act)
        assertEquals("SAY", tick("I took my tablets", known("02:00")))
    }
    @Test fun `numbers she measured`() {
        ask("my blood pressure is 128 over 80").let { assertEquals(Act.READING, it.act); assertEquals("Blood pressure|128/80|", it.what) }
        assertEquals("Blood sugar|130|", ask("my sugar was 130 this morning").what); assertEquals("Weight|66|", ask("I weigh 66").what)
        ask("my sugar is 45").let { assertTrue(it.urgent); assertTrue("low" in it.text) }; ask("my pressure is 190 over 125").let { assertTrue(it.urgent); assertTrue("very high" in it.text) }
        assertEquals(Act.SAY, ask("what was my sugar").act); assertNotEquals(Act.READING, ask("I put 2 spoons of sugar in tea").act)
    }
    @Test fun `reminders, people and pages ask or open`() {
        ask("remind me to call the clinic tomorrow at 10").let { assertEquals(Act.REMIND, it.act); assertEquals("2026-12-30|10:00|Call the clinic", it.what) }
        assertEquals("daily|21:00|Drink water", ask("remind me to drink water every night").what); assertTrue(ask("remind me to buy milk").asks)
        ask("tell Asha that I am home").let { assertEquals(Act.NOTE, it.act); assertEquals("7|I am home", it.what) }; assertEquals("7|Please call me", ask("ask my daughter to call me").what)
        assertEquals("9800000000", ask("call my daughter").what); assertEquals("health:papers", ask("open my papers").what); assertEquals("up", ask("make the letters bigger").what)
    }
    @Test fun `the papers are searched, word for word, and never for a dose`() {
        assertTrue("hospital" !in (inPapers("what is my shoe size", docs) ?: "")); assertNull(inPapers("who won the football", docs))
        assertTrue("chest infection" in ask("why was I in hospital").text); assertTrue("Does not smoke" in ask("do I smoke").text)
        assertTrue("average blood sugar" in ask("what does HbA1c mean").text); assertTrue("Check both feet every day" in ask("how do I look after my feet").text)
        assertFalse(Regex("""\d+ mg\b""").containsMatchIn(inPapers("how much metformin in hospital", docs) ?: ""))
    }
}
