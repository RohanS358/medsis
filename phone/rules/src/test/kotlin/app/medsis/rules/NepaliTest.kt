package app.medsis.rules

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals

class NepaliTest {
    @Serializable data class Pair(val en: String, val ne: String)
    /** phone/golden.ts wrote down what the laptop says. */
    @Test fun `the phone says exactly what the laptop says`() { for (p in Json.decodeFromString<List<Pair>>(javaClass.getResource("/golden/nepali.json")!!.readText())) assertEquals(p.ne, Nepali.say(p.en), p.en) }
}
