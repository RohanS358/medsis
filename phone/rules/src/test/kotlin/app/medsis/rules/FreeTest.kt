package app.medsis.rules

import kotlin.test.*

/** What the phone's AI may say for itself, with an AI that is only played. */
class FreeTest {
    private val docs = Golden.docs("maya"); private val record = Golden.record("maya"); private val slots = Golden.slots("maya")
    private val known = Known(record, docs, Golden.spots("maya"), report(record, docs, emptyList(), emptyList(), emptyList(), Golden.advice("maya"), emptySet(), Golden.TODAY), slots.slots, goalsFor(record, Golden.advice("maya"), docs, slots), Day(Golden.TODAY), "${Golden.TODAY}T08:10", "Maya")
    private var asked = 0
    private fun ask(q: String, vararg says: String?): Reply { asked = 0; val l = says.toList(); return converse(q, reply(q, known), known, Mind { l.getOrElse(asked++) { l.last() } }) }

    @Test fun `small talk is its own`() {
        ask("tell me a joke", "chat: Why did the tea bag blush? It saw the hot water.").let { assertTrue(it.free); assertEquals("Why did the tea bag blush? It saw the hot water.", it.text) }
        ask("hello how are you", "chat: I am well, thank you!").let { assertTrue(it.free && it.asks && it.quick.isNotEmpty()); assertEquals("I am well, thank you! How are you feeling today?", it.text) }
        assertEquals("Snoring comes from soft parts of the throat that shake. $GENERAL", ask("why do people snore", "body: Snoring comes from soft parts of the throat that shake.").text)
        assertEquals("Always. I am here if you need me.", ask("thank you", null).text, "without the AI the fixed sentence stands")
    }
    @Test fun `it sends her own matters back to the rules`() {
        assertTrue("6.8" in ask("is that number alright", "sugar").text); assertTrue("LDL" in ask("and the other number", "cholesterol").text); assertTrue("3 medicines" in ask("what are those round things for me", "medicines").text)
        assertTrue(ask("may I leave out the evening one", "decide").text.startsWith("That is a decision for")); assertEquals("I am sorry. What is wrong?", ask("something is off with me", "unwell").text)
        for (q in listOf("how much metformin should I take", "I have chest pain", "what am I allergic to", "I took my tablets")) { assertFalse(ask(q, "chat: Whatever you like.").free, q); assertEquals(0, asked, "$q: the AI is not even asked") }
    }
    @Test fun `news of her family is small talk, their health is not`() {
        assertTrue(ask("my son passed his exam", "chat: That is wonderful news!").free); assertTrue(ask("my daughter is visiting tomorrow", "chat: How nice for you both.").free)
        for (q in listOf("why does my mother cough", "my husband is sick", "how is my mother's sugar", "can my son take my tablets")) { assertFalse(ask(q, "chat: It will be fine, I think.").free, q); assertEquals(0, asked, q) }
    }
    @Test fun `wrongly sorted is not shown`() {
        for (q in listOf("what did the nurse say about pneumonia", "what does the pancreas do", "what will happen to me in ten years", "is the scan fine", "how dangerous is insulin")) assertFalse(ask(q, "chat: All is well, I am sure.", "chat: All is well, I am sure.").free, q)
        for (bad in listOf("Take 500 mg.", "Your blood sugar is fine.", "You have an infection.", "It is safe to stop it.", "I have called your daughter.", "The nurse said you are fine.", "Peanuts can cause bloating or diarrhea.", "Ask your doctor about it.", "You should try some honey.", "<think>", "")) assertFalse(ask("tell me a joke", "chat: $bad").free, bad)
        ask("tell me a joke", "chat: Take a tablet.", "chat: What is orange and sounds like a parrot? A carrot!").let { assertTrue(it.free, "the second try counts"); assertEquals(2, asked) }
        ask("what is the capital of Japan", "Tokyo").let { assertTrue(it.free, "it forgot the kind"); assertEquals("Tokyo", it.text) }
        ask("what should I cook tonight", "chat: I can't look that up without the internet, but the sky may tell you!", "chat: How about rice with spinach?").let { assertEquals("How about rice with spinach?", it.text, "an example is no answer") }
    }
    @Test fun `the house and the shop are no illness`() { for (q in listOf("what is the price of sugar", "how do I wash a blood stain out of a shirt")) assertFalse(critical(q, listOf("Losartan")), q) }
}
