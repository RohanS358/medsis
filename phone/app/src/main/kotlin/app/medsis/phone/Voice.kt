package app.medsis.phone

import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.ModelDownloadListener
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.annotation.RequiresApi
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.medsis.rules.Act
import app.medsis.rules.Nepali
import app.medsis.rules.Reply
import app.medsis.rules.sentences
import app.medsis.rules.spoken
import app.medsis.rules.tr
import java.util.Locale

enum class Talk { OFF, /** Writing down what she says. */ HEARS, THINKS, SPEAKS, /** The answer stands there until she puts it away. */ DONE, /** The phone can't write down speech by itself, so she types. */ TYPES }

/**
 * A question asked aloud, and its answer said aloud. Both are done by Android on the phone itself: only its on-device recogniser and voices that need no network are used,
 * so nothing she says leaves the phone. Where the phone has none, she types, or reads. `answer` is made by rules (rules/Talk.kt).
 */
class Voice(private val c: Context, private val answer: (String) -> Reply) {
    var state by mutableStateOf(Talk.OFF); internal set
    var said by mutableStateOf(""); internal set
    var reply by mutableStateOf<Reply?>(null); internal set
    /** Why she types. */
    var why by mutableStateOf(""); internal set
    /** How loud it is now, 0 to 1. */
    var level by mutableFloatStateOf(0f); internal set
    /** What has to happen besides the words. Returns how to undo it. */
    var then: (String, Reply) -> (() -> Unit)? = { _, _ -> null }
    var undo by mutableStateOf<(() -> Unit)?>(null); internal set
    /** She was asked something, and the microphone opened again by itself. Then silence is no mistake. */
    private var again = false

    private val main = Handler(Looper.getMainLooper())
    private val locale get() = if (Nepali.on) Locale.forLanguageTag("ne-NP") else Locale.getDefault().takeIf { it.language == "en" && it.country.isNotEmpty() } ?: Locale.US

    // ---------- listening ----------
    private var ear: SpeechRecognizer? = null
    fun start(more: Boolean = false) {
        val was = reply; stop(); again = more; said = ""; reply = if (more) was else null; why = ""; undo = null
        if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(c)) return type(NO_EAR)
        warm(); state = Talk.HEARS
        val e = SpeechRecognizer.createOnDeviceSpeechRecognizer(c); ear = e
        e.setRecognitionListener(Hearing(e)); e.startListening(wish())
    }
    /** People who are unwell stop to think, so two seconds of quiet end it, as on the laptop. */
    private fun wish() = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale.toLanguageTag())
        .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true).putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true).putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L).putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L)
    /** What comes from a recogniser that was put away is not listened to. */
    private inner class Hearing(private val of: SpeechRecognizer) : RecognitionListener {
        private fun best(b: Bundle?) = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim() ?: ""
        private fun mine(f: () -> Unit) { if (ear === of) f() }
        override fun onRmsChanged(db: Float) = mine { level = ((db + 2) / 12).coerceIn(0f, 1f) }
        override fun onPartialResults(b: Bundle?) = mine { best(b).let { if (it.isNotEmpty()) { said = it; reply = null } } }
        override fun onEndOfSpeech() = mine { state = Talk.THINKS; level = 0f }
        override fun onResults(b: Bundle?) = mine { deaf(); heard(best(b).ifEmpty { said }) }
        override fun onError(error: Int) = mine {
            deaf()
            when {
                error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT || error == SpeechRecognizer.ERROR_CLIENT -> if (again && said.isEmpty()) state = Talk.DONE else heard(said)
                error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE && Build.VERSION.SDK_INT >= 33 -> { fetch(); type("Your phone is getting ready to listen. Type it for now, and try the button again later.") }
                error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> type(NO_MIC)
                else -> if (said.isNotEmpty()) heard(said) else type(NO_EAR)
            }
        }
        override fun onReadyForSpeech(b: Bundle?) {}; override fun onBeginningOfSpeech() {}; override fun onBufferReceived(b: ByteArray?) {}; override fun onEvent(t: Int, b: Bundle?) {}
    }
    /** Android asks her itself before it loads the words of a language. */
    @RequiresApi(33) private fun fetch() { runCatching { val e = SpeechRecognizer.createOnDeviceSpeechRecognizer(c); if (Build.VERSION.SDK_INT >= 34) e.triggerModelDownload(wish(), c.mainExecutor, object : ModelDownloadListener { override fun onProgress(p: Int) {}; override fun onSuccess() = e.destroy(); override fun onScheduled() = e.destroy(); override fun onError(x: Int) = e.destroy() }) else { e.triggerModelDownload(wish()); main.postDelayed({ e.destroy() }, 5000) } } }
    private fun deaf() { ear?.let { ear = null; runCatching { it.destroy() } }; level = 0f }
    /** She is finished before the quiet says so. */
    fun finish() { if (said.isEmpty()) return stop(); state = Talk.THINKS; level = 0f; ear?.stopListening() }
    fun type(because: String) { deaf(); warm(); said = ""; reply = null; why = because; state = Talk.TYPES }

    // ---------- answering ----------
    /** Lets the AI do better than the rules. It answers later, and false means that it will not. */
    var better: (String, Reply, (Reply) -> Unit) -> Boolean = { _, _, _ -> false }
    /** Counts what was asked, so an answer that comes too late is not given. */
    private var turn = 0
    fun heard(words: String) {
        deaf(); again = false; undo = null; val mine = ++turn; said = words.replaceFirstChar { it.uppercase() }
        // Whatever goes wrong here, Medsis must not close on someone who may need help.
        val r = try { answer(words) } catch (e: Exception) { android.util.Log.e("medsis", "no answer", e); Reply(FAILED, Act.CALL) }
        if (better(words, r) { b -> if (turn == mine) give(words, b) }) { reply = null; state = Talk.THINKS } else give(words, r)
    }
    private fun give(words: String, r: Reply) {
        reply = r; state = Talk.SPEAKS
        say(r.text)
        // A page opens for these. The voice goes on over it.
        if (r.act == Act.TELL || r.act == Act.HELP || r.act == Act.LISTEN || r.act == Act.WHERE) state = Talk.OFF
        undo = then(words, r)
    }
    private var mouth: TextToSpeech? = null
    private var ready = false
    private var waiting: String? = null
    private var number = 0
    /** Loading the voice takes a moment, so it begins while she is still speaking. */
    private fun warm() { if (!Nepali.on && piper.works) piper.warm() else androidsVoice() }
    private fun androidsVoice() {
        if (mouth != null) return
        mouth = TextToSpeech(c) { ok -> main.post {
            if (ok != TextToSpeech.SUCCESS) { mouth = null; if (waiting != null) { waiting = null; over() }; return@post }
            ready = true
            mouth?.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            mouth?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String?) {}
                override fun onDone(id: String?) { main.post { if (id == "$number") over(true) } }
                @Deprecated("Deprecated in Java") override fun onError(id: String?) = onDone(id)
            })
            waiting?.let { waiting = null; android(it) }
        } }
    }
    private fun over(spoke: Boolean = false) { if (state != Talk.SPEAKS) return; state = Talk.DONE; if (spoke && reply?.asks == true) start(true) }
    /** Piper, as on the laptop. Android's own voice only for Nepali, and where Piper does not run. */
    private val piper by lazy { Piper(c.applicationContext) }
    private fun say(text: String) {
        if (!Nepali.on && piper.works) { val mine = turn; return piper.say(sentences(text), { level = it }) { ok -> if (turn == mine) { if (ok) over(true) else android(text) } } }
        android(text)
    }
    private fun android(text: String) {
        androidsVoice()
        if (!ready) { waiting = text; return }
        val m = mouth ?: return over(); val l = locale
        fun lang(x: Locale) = runCatching { x.isO3Language }.getOrDefault(x.language)
        // A voice from the network would send the answer away. Then it is only read.
        val v = runCatching { m.voices }.getOrNull()?.filter { lang(it.locale) == lang(l) && !it.isNetworkConnectionRequired && TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty() }?.maxByOrNull { it.quality * 10 + if (it.locale.country == l.country) 1 else 0 } ?: return over()
        m.voice = v; m.setSpeechRate(.95f); number++
        if (m.speak(if (Nepali.on) tr(text) else spoken(text), TextToSpeech.QUEUE_FLUSH, null, "$number") != TextToSpeech.SUCCESS) over()
    }
    /** Quiet at once, and the microphone is let go. */
    /** Medsis is out of sight for a while: the voice lets go of its memory. */
    fun rest() { if (!Nepali.on) piper.rest() }
    fun stop() { deaf(); piper.stop(); turn++; waiting = null; number++; mouth?.stop(); state = Talk.OFF }
    fun close() { stop(); mouth?.shutdown(); mouth = null; ready = false }

    companion object {
        const val FAILED = "I could not work that out. If it is urgent, please call."
        const val NO_EAR = "This phone can't write down speech without the internet, so please type it."
        const val NO_MIC = "Medsis may not use the microphone, so please type it."
    }
}
