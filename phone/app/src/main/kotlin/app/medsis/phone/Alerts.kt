package app.medsis.phone

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import app.medsis.rules.*
import java.io.File
import java.time.LocalDateTime
import java.time.ZoneId

/** The one Medsis in this process, for the window, the widgets and the reminders alike. */
@SuppressLint("StaticFieldLeak") object Home {
    private var one: Medsis? = null
    var online: Online? = null; private set
    @Synchronized fun get(c: Context): Medsis = one ?: run {
        val app = c.applicationContext
        com.tom_roush.pdfbox.android.PDFBoxResourceLoader.init(app)
        Medsis(app, Store(Vault(File(app.filesDir, "medsis"), Vault.phoneKey()))).also { m -> one = m; m.canSend = BuildConfig.SERVER.isNotEmpty(); if (m.canSend) online = Online(app, BuildConfig.SERVER, m); m.after = { Alerts.changed(app, m) } }
    }
}

object Alerts {
    const val PROGRESS = 1
    private fun manager(c: Context) = c.getSystemService(NotificationManager::class.java)
    /** Android never changes the vibration or the sound of a channel that already exists, so these have names of their own. A danger sign keeps the phone's own sound, whatever "Sounds" says. */
    private fun id(channel: String) = when { channel == "progress" -> channel; channel == "urgent" -> "$channel-felt"; Sounds.on -> "$channel-heard"; else -> "$channel-quiet" }
    private fun channels(c: Context) {
        for (old in listOf("tablets", "urgent", "notes") + listOf("tablets", "notes").flatMap { listOf("$it-felt", if (Sounds.on) "$it-quiet" else "$it-heard") }) manager(c).deleteNotificationChannel(old)
        fun felt(id: String, name: String, how: Int, beat: LongArray, sound: Int = 0) = NotificationChannel(id(id), tr(name), how).apply { lockscreenVisibility = Notification.VISIBILITY_PRIVATE; enableVibration(true); vibrationPattern = beat; if (sound != 0) { if (Sounds.on) setSound(Sounds.uri(c, sound), Sounds.asNotice) else setSound(null, null) } }
        manager(c).createNotificationChannels(listOf(felt("tablets", "Medicines", NotificationManager.IMPORTANCE_HIGH, Buzz.DOSE, R.raw.medicine_alert_for_continuous_loop), felt("urgent", "When something is wrong", NotificationManager.IMPORTANCE_HIGH, Buzz.URGENT), felt("notes", "Reminders and visits", NotificationManager.IMPORTANCE_DEFAULT, Buzz.NOTE, R.raw.notification),
            // The bar changes all day long, so it alone stays still.
            NotificationChannel("progress", tr("Today's progress"), NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false); lockscreenVisibility = Notification.VISIBILITY_PRIVATE }))
    }
    private fun open(c: Context, to: String) = PendingIntent.getActivity(c, to.hashCode(), Intent(c, MainActivity::class.java).putExtra("open", to).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    private fun act(c: Context, what: String, key: String, extra: Intent.() -> Unit = {}) = PendingIntent.getBroadcast(c, "$what$key".hashCode(), Intent(c, Bell::class.java).setAction(what).putExtra("key", key).apply(extra), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    private fun make(c: Context, channel: String, title: String, body: String, to: String) = Notification.Builder(c, id(channel)).setSmallIcon(R.drawable.sign).setColor(c.getColor(R.color.main)).setContentTitle(tr(title)).setContentText(tr(body)).setStyle(Notification.BigTextStyle().bigText(tr(body))).setContentIntent(open(c, to)).setAutoCancel(true)
        .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(Notification.Builder(c, id(channel)).setSmallIcon(R.drawable.sign).setColor(c.getColor(R.color.main)).setContentTitle("Medsis").setContentText(tr(if (channel == "tablets") HIDDEN else "Open Medsis to see it")).build())
    /** All that a locked screen says. */
    private const val HIDDEN = "Time for your medicine"
    private fun post(c: Context, id: Int, n: Notification) { channels(c); try { manager(c).notify(id, n) } catch (_: SecurityException) {} }
    fun show(c: Context, key: String, title: String, body: String) = post(c, key.hashCode(), make(c, "notes", title, body, "family").build())

    /** Two buttons and no more: done, or remind me later. Swiping it away marks nothing. */
    private fun ask(c: Context, n: Notice, day: String, channel: String, yes: String) = make(c, channel, n.title, n.body, "today").setCategory(Notification.CATEGORY_REMINDER).setAutoCancel(false)
        .addAction(Notification.Action.Builder(null as Icon?, tr(yes), act(c, "done", n.key) { putExtra("what", n.slot); putExtra("day", day) }).build())
        .addAction(Notification.Action.Builder(null as Icon?, tr("Remind me later"), PendingIntent.getActivity(c, "later${n.key}".hashCode(), Intent(c, LaterActivity::class.java).putExtra("key", n.key).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)).build())
        .build()
    private fun dose(c: Context, n: Notice, day: String) {
        val card = Over.can(c)
        post(c, idOf(n.slot), ask(c, n, day, if (card) "progress" else "tablets", "I took it").apply { if (!card) flags = flags or Notification.FLAG_INSISTENT })
        if (card) Over.show(c, n, day) else exactly(c, System.currentTimeMillis() + Buzz.BEATING, act(c, "hush", ""))
    }
    /** What rings goes on standing there, but without a sound: she has seen it, or two minutes are over. In deep sleep an older Android may come some minutes late. */
    fun hush(c: Context) { for (x in manager(c).activeNotifications) if (x.notification.flags and Notification.FLAG_INSISTENT != 0) post(c, x.id, Notification.Builder.recoverBuilder(c, x.notification).setChannelId("progress").setOnlyAlertOnce(true).build().apply { flags = flags and Notification.FLAG_INSISTENT.inv() }) }
    private fun idFor(key: String) = if (key.startsWith("dose:") || key.startsWith("again:") || key.startsWith("missed:")) idOf(key.substringAfterLast(':')) else key.hashCode()
    fun quiet(c: Context, key: String) = manager(c).cancel(idFor(key))
    fun idOf(slot: String) = "tablet:$slot".hashCode()

    /** Looks at what is due, says it, and sets the clock for the next time. */
    fun tick(c: Context) {
        val m = Home.get(c)
        m.refresh()
        if (m.fresh) return
        val now = m.now
        val r = now.reminding
        // This phone's own list of what it has said: a pop-up on the laptop in another room does not count.
        val list = due(now.at, now.slots, now.day, now.goals, now.warnings, now.record, now.own, now.episodes, now.answers, r.tablets, r.visits, r.habits) { m.store.kept.local.said.contains(it) }
        for (n in list) {
            if ((m.store.kept.local.snooze[n.key.replace("again:", "dose:")] ?: "") > now.at) continue
            m.store.local { it.copy(said = it.said.andSaid(n.key)) }
            when (n.kind) {
                // With the card over the app the notification stays quiet: one alert, not two.
                "dose" -> dose(c, n, now.today)
                "missed" -> post(c, idOf(n.slot), make(c, "notes", n.title, n.body, "today").build())
                "own", "evening" -> post(c, n.key.hashCode(), ask(c, n, now.today, "notes", "Done"))
                else -> post(c, n.key.hashCode(), make(c, if (n.urgent) "urgent" else "notes", n.title, n.body, if (n.kind == "visit") "calendar" else "today").build())
            }
        }
        for (s in now.slots) if (answered(s.id, now.day)) manager(c).cancel(idOf(s.id))
        schedule(c, m)
    }
    fun schedule(c: Context, m: Medsis) {
        if (m.fresh) return
        at(c, next(m))
    }
    /** Her own next minute, or a quarter of an hour when someone shares with her: so trouble is heard of soon, while both are at home. */
    internal fun next(m: Medsis): String {
        val snooze = m.store.kept.local.snooze.values.filter { it > m.at() }
        return listOfNotNull(nextLook(m.at(), if (m.now.reminding.tablets) m.now.slots else emptyList(), m.now.own, m.now.episodes), *snooze.toTypedArray(), if (m.store.people().isEmpty()) null else plusMinutes(m.at(), 15)).min()
    }
    private fun at(c: Context, minute: String) {
        val t = LocalDateTime.parse(minute).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
        exactly(c, t, act(c, "tick", ""))
    }
    private fun exactly(c: Context, t: Long, i: PendingIntent) {
        val a = c.getSystemService(AlarmManager::class.java)
        if (Build.VERSION.SDK_INT < 31 || a.canScheduleExactAlarms()) a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, i) else a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, i)
    }

    /** After each change: the bar in the notifications, the widgets, the next alarm. */
    private val main = Handler(Looper.getMainLooper())
    fun changed(c: Context, m: Medsis) { main.removeCallbacksAndMessages(null); main.postDelayed({ if (!m.fresh) { progress(c, m); Sharing.keep(c, m); Widgets.draw(c, m); schedule(c, m); for (s in m.now.slots) if (answered(s.id, m.now.day)) { manager(c).cancel(idOf(s.id)); Over.answered(s.id) } } else manager(c).cancelAll() }, 300) }

    /** What the bar can tick now, tablets within their hour first: key, slot or goal, words. Android shows three buttons at most; the next one moves up when one is done. */
    internal fun left(now: Now) = (now.open.filter { it.second == Offer.TAKE || it.second == Offer.SOON }.map { (s, _) -> Triple("dose:${now.today}:${s.id}", s.id, "Took ${s.called}") } +
        (if (now.resting) emptyList() else now.habits).map { Triple("bar:${now.today}:${it.id}", it.id, it.title) }).take(3)

    /** One bar for the whole day, a piece for each goal, with the walker at how far she has come. It stays all day: Android 14 and newer let anyone swipe it away, so then it is put back. "My daily goals" in Settings turns it off. */
    private fun progress(c: Context, m: Medsis) { val n = bar(c, m); if (n != null) post(c, PROGRESS, n) else if (Sharing.on) post(c, PROGRESS, standing(c, m)) else manager(c).cancel(PROGRESS) }
    /** What stands in the notifications while family can ask for news. */
    fun standing(c: Context, m: Medsis): Notification { channels(c); return bar(c, m) ?: make(c, "progress", "Medsis", "Your family can see how you are, on your Wi-Fi", "family").setOngoing(true).setAutoCancel(false).build() }
    private fun bar(c: Context, m: Medsis): Notification? {
        val now = m.now
        if (!now.reminding.habits || now.goals.isEmpty()) return null
        val done = now.done
        val of = now.goals.size
        val dose = now.open.find { it.second == Offer.TAKE }
        val title = if (done == of) "Your body is looked after" else if (dose != null) "Time for ${dose.first.called}" else "$done of $of for your body"
        val next = if (now.resting) "Rest today. Your streak is safe." else if (done == of) "${now.streak} ${if (now.streak == 1) "day" else "days"} in a row" else now.habits.firstOrNull()?.let { "Next: ${it.title.lowercase()}" } ?: now.open.find { it.second == Offer.WAIT }?.let { "Next: ${it.first.called} at ${clock12(it.first.time)}" } ?: "See you tomorrow"
        val b = Notification.Builder(c, "progress").setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(Notification.Builder(c, "progress").setSmallIcon(R.drawable.sign).setContentTitle("Medsis").setContentText(tr("$done of $of done today")).build()).setSmallIcon(R.drawable.sign).setColor(c.getColor(R.color.cared)).setContentTitle(tr(title)).setContentText(tr(next)).setContentIntent(open(c, "today")).setOngoing(true).setDeleteIntent(act(c, "bar", "")).setOnlyAlertOnce(true).setShowWhen(false).setCategory(Notification.CATEGORY_PROGRESS)
        if (Build.VERSION.SDK_INT >= 36) {
            val style = Notification.ProgressStyle().setStyledByProgress(true).setProgress(done * 100).setProgressTrackerIcon(Icon.createWithResource(c, R.drawable.walker))
            for (i in 0 until of) style.addProgressSegment(Notification.ProgressStyle.Segment(100).setColor(c.getColor(R.color.cared)))
            b.setStyle(style).setShortCriticalText("$done/$of")
            b.extras.putBoolean("android.requestPromotedOngoing", true)
        } else b.setProgress(of, done, false)
        for ((key, what, words) in left(now)) b.addAction(Notification.Action.Builder(null as Icon?, tr(words), act(c, "done", key) { putExtra("what", what); putExtra("day", now.today) }).build())
        return b.build()
    }

    /** News of someone who shares with her. Details stay inside the app. */
    fun family(c: Context, store: Store, person: String, u: Update) {
        fun tell(key: String, title: String, body: String, urgent: Boolean = false) { val k = "family:$person:$key"; if (k in store.kept.local.said) return; store.local { it.copy(said = it.said.andSaid(k)) }; post(c, k.hashCode(), make(c, if (urgent) "urgent" else "notes", title, body, "family:${Seal.addressee(person)}").build()) }
        for (e in u.episodes.filter { it.urgent && !it.mistake }) { if (e.over == null) tell("urgent:${e.id}", "${u.from} may need help", "A warning sign was written in Medsis. Please call now.", true) else tell("over:${e.id}", "${u.from} was unwell", "It has passed. Give them a call."); if (e.quiet) tell("quiet:${e.id}", "No answer from ${u.from}", "Medsis asked how they are and got no reply. Please call now.", true) }
        for (e in u.episodes.filter { it.mistake && "family:$person:urgent:${it.id}" in store.kept.local.said }) tell("mistake:${e.id}", "${u.from}: it was a mistake", "The warning was taken back.")
        for (n in u.notes) tell("note:${n.id}", "A message from ${u.from}", "Open Medsis to read it.")
        for (a in u.alerts) tell("alert:${a.title}", "Something to check with ${u.from}", "Open Medsis to see what it is.")
        for (d in u.doses.orEmpty()) if (d.state == "missed") tell("missed:${u.at.take(10)}:${d.name}", "${u.from}: ${if (d.medicines.isEmpty()) "medicine" else called(d.medicines)} not ticked", "${d.name}, ${clock12(d.time)}. It may only be the tick that was forgotten.")
    }
    /** For trying it out from a test build. */
    fun tryOut(c: Context, slot: String) { val m = Home.get(c); val s = m.now.slots.find { it.id == slot } ?: return; val n = Notice("dose:${m.today()}:$slot", "dose", "Time for ${s.called}", s.small, slot); dose(c, n, m.today()) }
    fun busy(c: Context) = c.getSystemService(AudioManager::class.java).mode != AudioManager.MODE_NORMAL || c.getSystemService(KeyguardManager::class.java).isKeyguardLocked
    fun canDraw(c: Context) = Settings.canDrawOverlays(c)
}

/** Rings at each time that was set, after a restart, and when a button on a notification is pressed. */
class Bell : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val done = goAsync()
        Thread {
            try {
                val m = Home.get(c)
                val what = i.getStringExtra("what") ?: ""
                val key = i.getStringExtra("key") ?: ""
                val today = i.getStringExtra("day") == m.today()
                val slot = m.now.slots.find { it.id == what }
                when (i.action) {
                    // From a notification a tablet can be ticked only within its hour. After that, only in the app.
                    "done" -> if (today) { if (slot != null) { if (offer(slot, m.now.day, m.at()) in listOf(Offer.TAKE, Offer.SOON)) m.tablet(slot, true) } else m.now.goals.find { it.id == what }?.let { m.habit(it, true); if (m.now.habits.isNotEmpty()) m.store.local { l -> l.copy(said = l.said - key) } } ?: m.now.cards.find { it.key.startsWith(key.substringBeforeLast(':')) }?.let { m.card(it, "done") }; Alerts.quiet(c, key) }
                    "feel" -> if (today) m.feel(what)
                    "hush" -> Alerts.hush(c)
                    "bar" -> {} // Swiped away. The tick below puts it back.
                    else -> { count(c, m); kotlinx.coroutines.runBlocking { runCatching { Watch.read(c, m) }; runCatching { Screen.read(c, m) }; kotlinx.coroutines.withTimeoutOrNull(6000) { Home.online?.sync() } }
                        // Looking for others on the Wi-Fi can take long, and Android may stop it. Her own tablets come first.
                        Alerts.tick(c); kotlinx.coroutines.runBlocking { kotlinx.coroutines.withTimeoutOrNull(9000) { runCatching { Wifi.collect(c, m) } } } }
                }
                Alerts.tick(c)
            } catch (e: Exception) { android.util.Log.e("medsis", "bell", e) } finally { done.finish() }
        }.start()
    }
    /** One reading of the step counter. Around midnight this divides the steps between the two days. */
    private fun count(c: Context, m: Medsis) {
        if (Build.VERSION.SDK_INT >= 29 && c.checkSelfPermission(android.Manifest.permission.ACTIVITY_RECOGNITION) != android.content.pm.PackageManager.PERMISSION_GRANTED) return
        val s = c.getSystemService(SensorManager::class.java)
        val sensor = s.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) ?: return
        val got = java.util.concurrent.CountDownLatch(1)
        val l = object : SensorEventListener { override fun onSensorChanged(e: SensorEvent) { if (got.count > 0) { got.countDown(); m.steps(e.values[0].toLong()) } }; override fun onAccuracyChanged(x: Sensor?, n: Int) {} }
        s.registerListener(l, sensor, SensorManager.SENSOR_DELAY_FASTEST, Handler(Looper.getMainLooper()))
        got.await(2, java.util.concurrent.TimeUnit.SECONDS)
        s.unregisterListener(l)
    }
}
