package app.medsis.phone

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsVitsModelConfig
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.LinkedBlockingQueue
import kotlin.math.sqrt

/** Medsis's own voice, the same as on the laptop (src/main/speaker.ts): Piper, made on this phone one sentence at a time. English only. */
class Piper(private val c: Context) {
    private val work = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private var voice: OfflineTts? = null
    @Volatile private var broken = false
    /** Counts what is to be said: an older one stops when it has changed. */
    @Volatile private var turn = 0
    @Volatile private var track: AudioTrack? = null
    val works get() = !broken

    private fun open(): OfflineTts? {
        if (voice == null && !broken) try { val t = System.currentTimeMillis(); val data = letters(); voice = OfflineTts(c.assets, OfflineTtsConfig(OfflineTtsModelConfig(vits = OfflineTtsVitsModelConfig(model = VOICE, tokens = "tokens.txt", dataDir = data.path, noiseScale = TONE, noiseScaleW = RHYTHM), numThreads = 4), maxNumSentences = 1)); Log.i("medsis", "voice open in ${System.currentTimeMillis() - t} ms") }
        catch (e: Throwable) { broken = true; Log.w("medsis", "the voice does not open", e) }
        return voice
    }
    /** How words are pronounced has to lie in real files, so it is copied out of the app once for each version. */
    private fun letters(): File {
        val to = File(c.filesDir, "voice/${BuildConfig.VERSION_CODE}"); val done = File(to, "done")
        if (done.exists()) return File(to, DATA)
        to.parentFile?.deleteRecursively()
        fun copy(path: String) { val inside = c.assets.list(path).orEmpty(); if (inside.isEmpty()) File(to, path).also { it.parentFile!!.mkdirs() }.outputStream().use { o -> c.assets.open(path).use { it.copyTo(o) } } else for (x in inside) copy("$path/$x") }
        copy(DATA); done.createNewFile(); return File(to, DATA)
    }
    /** Loads it before it is needed. */
    fun warm() { if (!broken) work.execute { open() } }
    /** `loud`: 0 to 1, for the bars. `done`: false when it could not speak. Both come on the main thread. */
    fun say(lines: List<String>, loud: (Float) -> Unit, done: (Boolean) -> Unit) {
        val mine = ++turn
        work.execute {
            val v = open() ?: return@execute main.post { done(false) }.let {}
            val ready = LinkedBlockingQueue<FloatArray>(3); val end = FloatArray(0); var failed = false
            // One thread makes the next sentence while the other one plays.
            val player = Thread({ try { play(mine, v.sampleRate(), ready, end, loud) } catch (e: Exception) { failed = true; Log.w("medsis", "the voice was not heard", e); while (ready.poll() != null) { } } }, "voice").apply { start() }
            try { for (line in lines) { if (turn != mine) break; val s = v.generate(line, 0, PACE).samples; while (turn == mine && player.isAlive && !ready.offer(s, 200, java.util.concurrent.TimeUnit.MILLISECONDS)) { } } } catch (e: Throwable) { failed = true; Log.w("medsis", "the voice failed", e) }
            while (player.isAlive && !ready.offer(end, 200, java.util.concurrent.TimeUnit.MILLISECONDS)) { }
            player.join(); main.post { if (turn == mine) { loud(0f); done(!failed) } }
        }
    }
    private fun play(mine: Int, rate: Int, ready: LinkedBlockingQueue<FloatArray>, end: FloatArray, loud: (Float) -> Unit) {
        val small = AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_FLOAT)
        val t = AudioTrack.Builder().setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setEncoding(AudioFormat.ENCODING_PCM_FLOAT).build()).setBufferSizeInBytes(maxOf(small, rate / 2)).build()
        track = t; var n = 0
        try {
            t.play()
            while (turn == mine) { val s = ready.take(); if (s === end) break
                val all = s + FloatArray((rate * .35).toInt()); val step = rate / 20; var at = 0 // a breath between sentences
                while (at < all.size && turn == mine) { val k = minOf(step, all.size - at); var sum = 0f; for (i in at until at + k) sum += all[i] * all[i]; val l = (sqrt(sum / k) * 6).coerceAtMost(1f); main.post { if (turn == mine) loud(l) }; t.write(all, at, k, AudioTrack.WRITE_BLOCKING); at += k }
                n += at }
            // What is written is still to be heard.
            while (turn == mine && t.playbackHeadPosition < n) Thread.sleep(40)
        } finally { track = null; runCatching { t.pause(); t.flush() }; t.release() }
    }
    fun stop() { turn++; runCatching { track?.pause() } }
    /** Lets go of its memory. It opens again by itself. */
    fun rest() { stop(); work.execute { voice?.release(); voice = null } }

    private companion object {
        const val VOICE = "en_US-hfc_female-medium.onnx"; const val DATA = "espeak-ng-data"
        /** Livelier than Piper's defaults; chosen by ear. Tone, rhythm, pace. */
        const val TONE = .9f; const val RHYTHM = 1f; const val PACE = .95f
    }
}
