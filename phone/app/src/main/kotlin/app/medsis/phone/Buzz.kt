package app.medsis.phone

import android.content.Context
import android.media.AudioAttributes
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

/** What is felt, each different enough to know without looking. "Do not disturb" and the phone's own vibration settings stay above all of it. */
object Buzz {
    /** For notifications: wait, on, off, on... in milliseconds. */
    val NOTE = longArrayOf(0, 70, 110, 70)
    /** A medicine: six heartbeats. */
    val DOSE = LongArray(24) { if (it == 0) 0 else longArrayOf(620, 60, 110, 130)[it % 4] }
    /** Something is wrong: long and strong. */
    val URGENT = longArrayOf(0, 500, 180, 500, 180, 500, 500, 500, 180, 500)
    /** How long the heart beats without a pause while the card stands there, and how often it comes back for a short while until it is answered or its hour is over. */
    const val BEATING = 120_000L
    const val AGAIN = 5 * 60_000L
    const val SHORT = 15_000L

    private fun motor(c: Context): Vibrator? = (if (Build.VERSION.SDK_INT >= 31) c.getSystemService(VibratorManager::class.java)?.defaultVibrator else @Suppress("DEPRECATION") c.getSystemService(Vibrator::class.java))?.takeIf { it.hasVibrator() }
    // ---------- under the finger ----------
    // Many phones know none of Android's ready-made touch effects and stay still when asked for one (a Galaxy A24 does), so the motor is run directly. The phone's own "touch vibration" setting still decides.
    private var touched = 0L
    private fun touch(c: Context, e: VibrationEffect) { val v = motor(c) ?: return; touched = android.os.SystemClock.uptimeMillis()
        if (Build.VERSION.SDK_INT >= 33) v.vibrate(e, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH)) else @Suppress("DEPRECATION") v.vibrate(e, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).build()) }
    /** A press. Nothing when the same press was already felt in another way. */
    fun tap(c: Context) { if (android.os.SystemClock.uptimeMillis() - touched > 80) touch(c, VibrationEffect.createOneShot(TAP, VibrationEffect.DEFAULT_AMPLITUDE)) }
    /** It is done: two short ones. */
    fun yes(c: Context) = touch(c, VibrationEffect.createWaveform(longArrayOf(0, TAP, 70, 40), -1))
    /** It may not be: one longer. */
    fun no(c: Context) = touch(c, VibrationEffect.createOneShot(70, VibrationEffect.DEFAULT_AMPLITUDE))
    /** A wheel turns by one. */
    fun notch(c: Context) = touch(c, VibrationEffect.createOneShot(12, VibrationEffect.DEFAULT_AMPLITUDE))
    /** Milliseconds. Shorter is hardly felt on a simple motor. */
    const val TAP = 25L

    private fun play(c: Context, e: VibrationEffect) { val v = motor(c) ?: return
        if (Build.VERSION.SDK_INT >= 33) v.vibrate(e, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_NOTIFICATION)) else @Suppress("DEPRECATION") v.vibrate(e, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build()) }
    /** Lub-dub, lub-dub, until `still`. */
    fun heart(c: Context) = play(c, VibrationEffect.createWaveform(longArrayOf(0, 60, 110, 130, 620), intArrayOf(0, 150, 0, 255, 0), 0))
    fun still(c: Context) { motor(c)?.cancel() }
    /** The help page opens: this is serious. */
    fun alarm(c: Context) = play(c, VibrationEffect.createWaveform(longArrayOf(0, 260, 120, 260, 120, 420), -1))
    /** Everything of today is done. */
    fun joy(c: Context) = play(c, VibrationEffect.createWaveform(longArrayOf(0, 40, 90, 40, 90, 160), intArrayOf(0, 110, 0, 160, 0, 230), -1))
}
