package app.medsis.phone

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.SoundPool
import android.net.Uri

/** The laptop's five sounds. One at a time, and a silent phone stays silent. "Sounds" in Settings turns them off. A danger sign keeps the phone's own sound, so it is never mistaken for one of these. */
object Sounds {
    var on = true
        set(v) { field = v; if (!v) still() }
    private var now: MediaPlayer? = null
    private var pool: SoundPool? = null
    private var click = 0
    private var last = 0
    val asNotice: AudioAttributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
    /** By name: a channel keeps this for good, and the numbers change from one version to the next. */
    fun uri(c: Context, raw: Int): Uri = Uri.parse("android.resource://${c.packageName}/raw/${c.resources.getResourceEntryName(raw)}")

    private fun start(c: Context, raw: Int, volume: Float, loop: Boolean = false) {
        if (!on) return
        still(); pool?.stop(last)
        // A phone that can't play it now is no reason to stop working.
        now = runCatching { MediaPlayer.create(c.applicationContext, raw, asNotice, 0)?.apply { isLooping = loop; setVolume(volume, volume); setOnCompletionListener { if (now === it) still() }; start() } }.getOrNull()
    }
    /** A page comes up by itself. */
    fun popup(c: Context) = start(c, R.raw.popup_screen_notification, .6f)
    /** Everything of today is done. */
    fun done(c: Context) = start(c, R.raw.all_task_complete, .6f)
    /** A medicine is due: goes on until `still`. */
    fun ring(c: Context) = start(c, R.raw.medicine_alert_for_continuous_loop, .8f, true)
    fun still() { now?.let { runCatching { it.release() } }; now = null }
    /** A press. Never over another sound. It is loaded once, so that it is heard at once; the first press may be silent. */
    fun click(c: Context) {
        if (!on || now != null) return
        val p = pool ?: SoundPool.Builder().setMaxStreams(1).setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build().also { pool = it; click = it.load(c.applicationContext, R.raw.click_sound, 1) }
        last = p.play(click, .35f, .35f, 1, 0, 1f)
    }
    /** Has the click ready before the first press. */
    fun ready(c: Context) { if (pool == null) { val was = on; on = true; click(c); on = was } }
}
