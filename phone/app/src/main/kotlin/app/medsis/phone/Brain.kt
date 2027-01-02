package app.medsis.phone

import android.content.Context
import android.os.SystemClock
import android.util.Log
import app.medsis.rules.*
import com.google.ai.edge.litertlm.*
import java.io.File

/**
 * The small language model that sorts messages and talks (Qwen3.5 0.8B, run by LiteRT-LM on the phone's own processor). What it may say is decided in rules/Free.kt.
 * One conversation goes on, so its instructions are read once and each time only her new words. (`Conversation.clone` would do that too, but with this model the copy
 * recites the examples instead of answering: LiteRT-LM 0.21.0, tried on a Galaxy A24.) After a few turns it is begun again, before its room of 1024 tokens is full.
 * All of it takes time, so never on the main thread.
 */
class Brain(c: Context, private val name: String) : Mind, AutoCloseable {
    private val engine = Engine(EngineConfig(file(c).path, Backend.CPU(THREADS), maxNumTokens = 1024, cacheDir = c.cacheDir.path)).apply { initialize() }
    private var turns = 0
    private var talk = begin()
    private fun begin() = engine.createConversation(ConversationConfig(Contents.of(mindPrompt(name)), MIND_SHOWN.flatMap { (q, a) -> listOf(Message.user(q), Message.model(a)) }, samplerConfig = SamplerConfig(20, .9, .5, SystemClock.elapsedRealtime().toInt() and 0xffff), prefillPrefaceOnInit = true, thinkingConfig = ThinkingConfig(false, 0)))
    @Synchronized override fun hear(said: String): String? = runCatching { turns++; talk.sendMessage(said.take(200), maxOutputToken = 70).toString().trim() }.onFailure { Log.w("medsis", "the AI did not answer: ${it.message}"); turns = TURNS }.getOrNull()
    /** Begins again when it is time. Called while nobody waits. */
    @Synchronized fun rest() { if (turns >= TURNS) { runCatching { talk.close() }; talk = begin(); turns = 0 } }
    @Synchronized override fun close() { runCatching { talk.close() }; engine.close() }

    companion object {
        /** The phone's two fast cores and two more. */ const val THREADS = 4
        private const val TURNS = 5
        fun file(c: Context) = File(c.filesDir, "ai/talk.litertlm")
    }
}
