package app.medsis.phone

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.view.View
import android.widget.RemoteViews
import androidx.compose.ui.graphics.drawscope.withTransform
import app.medsis.phone.ui.*
import app.medsis.rules.*

/** Every widget. Medicines are called by their name, and pictured as she chose. All of them follow each change in the app. */
open class MedsisWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) = Widgets.later(this, c)
    /** Pulled larger or smaller. */
    override fun onAppWidgetOptionsChanged(c: Context, m: AppWidgetManager, id: Int, o: android.os.Bundle) = Widgets.later(this, c)
}
class SmallWidget : MedsisWidget(); class LargeWidget : MedsisWidget(); class DayWidget : MedsisWidget()
class NowWidget : MedsisWidget(); class FeelWidget : MedsisWidget(); class NextWidget : MedsisWidget(); class ListWidget : MedsisWidget(); class HabitsWidget : MedsisWidget()
class BodyWidget : MedsisWidget(); class OrgansWidget : MedsisWidget(); class RingWidget : MedsisWidget(); class StreakWidget : MedsisWidget(); class MonthWidget : MedsisWidget()
class StepsWidget : MedsisWidget(); class NumbersWidget : MedsisWidget(); class VisitWidget : MedsisWidget(); class HelpWidget : MedsisWidget()
/** What the large one shows on top. */
sealed interface Top { class Tablets(val slot: DoseSlot) : Top; class Habit(val goal: Goal) : Top; data object Feel : Top; class Rest(val title: String, val more: String, val done: Boolean) : Top }
object Widgets {
    fun later(p: AppWidgetProvider, c: Context) { val done = p.goAsync(); Thread { try { draw(c, Home.get(c)) } catch (_: Exception) {} finally { done.finish() } }.start() }
    /** It changes with the day: a tablet that is due comes first; around noon and in the evening it asks how she is, once; otherwise the next habit. */
    fun top(now: Now): Top {
        now.open.find { it.second == Offer.TAKE }?.let { return Top.Tablets(it.first) }
        if (now.resting) return Top.Rest("Rest today", "Your streak is safe", false)
        val habit = now.habits.firstOrNull()
        val hour = now.at.substring(11, 13).toInt()
        if (now.reminding.checkins && "feel" !in now.day.answers && (habit == null || hour in 11..12 || hour >= 17)) return Top.Feel
        if (habit != null) return Top.Habit(habit)
        val next = now.open.find { it.second == Offer.WAIT || it.second == Offer.SOON }?.first
        return if (next != null) Top.Rest("All good", "${next.called} at ${clock12(next.time)}", true) else if (now.goals.isNotEmpty() && now.done == now.goals.size) Top.Rest("All looked after", "See you tomorrow", true) else Top.Rest("That's today", "See you tomorrow", false)
    }
    /** The organs with something to do today, those out of range first. */
    fun rings(now: Now, most: Int = 4) = now.organs().map(now::look).filter { it.of > 0 && it.id != "eyes" }.sortedByDescending { it.odd }.take(most)

    private const val K = 3
    private fun art(f: androidx.compose.ui.graphics.drawscope.DrawScope.() -> Unit) = drawn(52 * K, 52 * K) { on100(f) }
    fun draw(c: Context, m: Medsis) {
        val w = AppWidgetManager.getInstance(c)
        val now = m.now
        fun open(to: String, n: Int) = PendingIntent.getActivity(c, n, Intent(c, MainActivity::class.java).putExtra("open", to).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        fun tell(action: String, n: Int, key: String, what: String) = PendingIntent.getBroadcast(c, n, Intent(c, Bell::class.java).setAction(action).putExtra("key", key).putExtra("what", what).putExtra("day", now.today), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        fun ids(k: Class<*>) = w.getAppWidgetIds(ComponentName(c, k))
        val empty = m.fresh || now.goals.isEmpty()
        // Each by its own size: upright, a widget is as wide as its least width and as high as its greatest height.
        for (k in ALL) for (id in ids(k)) { val o = w.getAppWidgetOptions(id); w.updateAppWidget(id, make(c, k, now, m.fresh, empty, ::open, ::tell, Room.of(k, o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)))) }
    }
    val ALL = listOf(SmallWidget::class.java, LargeWidget::class.java, DayWidget::class.java, NowWidget::class.java, FeelWidget::class.java, NextWidget::class.java, ListWidget::class.java, HabitsWidget::class.java, BodyWidget::class.java, OrgansWidget::class.java, RingWidget::class.java, StreakWidget::class.java, MonthWidget::class.java, StepsWidget::class.java, NumbersWidget::class.java, VisitWidget::class.java, HelpWidget::class.java)
    internal fun make(c: Context, k: Class<*>, now: Now, fresh: Boolean, empty: Boolean, open: (String, Int) -> PendingIntent, tell: (String, Int, String, String) -> PendingIntent, room: Room = Room.of(k)): RemoteViews {
        val days = "${now.streak} ${if (now.streak == 1) "day" else "days"}"
        val art by lazy { WidgetArt(c, now, room) }
        val fit = Fit(c, room)
        fun picture(b: Bitmap, says: String, to: String = "today", n: Int = 5) = RemoteViews(c.packageName, R.layout.widget_picture).apply { fit.edge(this); setImageViewBitmap(R.id.body, b); setContentDescription(R.id.body, tr(says)); setOnClickPendingIntent(R.id.all, open(to, n)) }
        // Always there, also before the first start.
        if (k == HelpWidget::class.java) return RemoteViews(c.packageName, R.layout.widget_help).apply { fit.size(this, R.id.art, 28); fit.words(this, R.id.title, "Help", 14f, room.w / fit.s - 8, true); setContentDescription(R.id.all, tr("Ambulance, ${now.local.ambulance}")); setOnClickPendingIntent(R.id.all, PendingIntent.getActivity(c, 12, Intent(Intent.ACTION_DIAL, android.net.Uri.fromParts("tel", now.local.ambulance, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)) }
        if (k == SmallWidget::class.java || (empty && k != LargeWidget::class.java)) return RemoteViews(c.packageName, R.layout.widget_small).apply {
            fit.pad(this, R.id.all, Room.EDGE, 8, Room.EDGE, 8); setViewVisibility(R.id.bar, if (empty) View.GONE else View.VISIBLE)
            val dose = now.open.find { x -> x.second == Offer.TAKE }?.first
            val next = if (fresh || empty) "Tap to start" else if (now.resting) "Rest today" else if (dose != null) "Time for ${dose.called}" else now.habits.firstOrNull()?.title ?: now.open.find { x -> x.second == Offer.WAIT }?.let { x -> "${x.first.called} at ${clock12(x.first.time)}" } ?: "All looked after"
            val left = room.w / fit.s - 2 * Room.EDGE; fit.words(this, R.id.title, if (empty) "Medsis" else if (now.streak > 0) days else "${now.done} of ${now.goals.size}", 20f, left, true); fit.words(this, R.id.next, next, 13.5f, left); setProgressBar(R.id.bar, now.goals.size.coerceAtLeast(1), now.done, false); setOnClickPendingIntent(R.id.all, open("today", 5))
        }
        return when (k) {
            LargeWidget::class.java -> large(c, now, empty, open, tell, room = room)
            NowWidget::class.java -> large(c, now, false, open, tell, room = room).apply { setViewVisibility(R.id.below, View.GONE) }
            FeelWidget::class.java -> large(c, now, false, open, tell, Top.Feel, room).apply { setViewVisibility(R.id.below, View.GONE); now.day.answers["feel"]?.let { f -> fit.words(this, R.id.title, when (f) { "good" -> "You feel good"; "okay" -> "You feel so-so"; else -> "Rest today" }, 17f, room.w / fit.s - 2 * Room.EDGE - 10 - 156, true, 2) } }
            DayWidget::class.java -> RemoteViews(c.packageName, R.layout.widget_day).apply { setImageViewBitmap(R.id.body, art.day()); setContentDescription(R.id.body, tr("Medicines today")); setOnClickPendingIntent(R.id.all, open("today", 5)) }
            NextWidget::class.java -> picture(art.next(), now.doses().find { it.state == "now" || it.state == "later" }?.let { "${called(it.names)}, ${clock12(it.time)}" } ?: "All taken")
            BodyWidget::class.java -> picture(art.body(), "${now.done} of ${now.goals.size} done today")
            OrgansWidget::class.java -> rings(now, 5).let { l -> picture(art.rings(l), l.joinToString(". ") { "${it.organ!!.label}, ${it.done} of ${it.of} done today" }) }
            RingWidget::class.java -> picture(art.ring(), "${now.done} of ${now.goals.size} done today")
            StreakWidget::class.java -> picture(art.streak(), "$days in a row")
            MonthWidget::class.java -> picture(art.month(), "$days in a row")
            StepsWidget::class.java -> picture(art.steps(), "${now.steps ?: 0} steps", "health:numbers", 13)
            NumbersWidget::class.java -> picture(art.numbers(), now.organs().map(now::look).filter { it.number.isNotEmpty() }.joinToString(". ") { "${it.label}: ${it.value}" }, "health:numbers", 13)
            VisitWidget::class.java -> picture(art.visit(), now.record.upcoming.find { it.id == "visit" }?.let { "${it.title}, ${human(it.date)}" } ?: "No visit planned", "calendar", 14)
            else -> list(c, now, k == ListWidget::class.java, open, tell, room)
        }
    }
    /** Medicines or habits, one below the other, each with its own tick. A medicine can be ticked here only within its hour, like in a notification. */
    private fun list(c: Context, now: Now, medicines: Boolean, open: (String, Int) -> PendingIntent, tell: (String, Int, String, String) -> PendingIntent, room: Room) = RemoteViews(c.packageName, R.layout.widget_list).apply {
        val fit = Fit(c, room); fit.edge(this); val left = room.w / fit.s - 2 * Room.EDGE
        // Only as many as can be read and pressed.
        val most = ((room.h / fit.s - 2 * Room.EDGE - 30) / 37).toInt().coerceIn(1, 5)
        setOnClickPendingIntent(R.id.all, open("today", 5)); fit.words(this, R.id.title, if (medicines) "Medicines today" else "Every day", 17f, left, true); removeAllViews(R.id.rows)
        fun on(f: androidx.compose.ui.graphics.drawscope.DrawScope.() -> Unit) = art { drawCircle(androidx.compose.ui.graphics.Color(0xFF12B8B0).copy(alpha = .16f), 50f, androidx.compose.ui.geometry.Offset(50f, 50f)); withTransform({ scale(.74f, .74f, androidx.compose.ui.geometry.Offset(50f, 50f)) }) { f() } }
        fun row(art: Bitmap, title: String, more: String, done: Boolean, go: PendingIntent?) = addView(R.id.rows, RemoteViews(c.packageName, R.layout.widget_row).apply {
            fit.size(this, R.id.art, 33); fit.size(this, R.id.tick, 48); fit.pad(this, R.id.tick, 20, 10, 0, 10)
            setImageViewBitmap(R.id.art, art); fit.words(this, R.id.title, title, 15f, left - 33 - 12 - 48, true); if (more.isNotEmpty()) fit.words(this, R.id.next, more, 12.5f, left - 33 - 12 - 48); setViewVisibility(R.id.next, if (more.isEmpty()) View.GONE else View.VISIBLE)
            setImageViewResource(R.id.tick, if (done) R.drawable.tick_on else if (go != null) R.drawable.tick_off else android.R.color.transparent); setContentDescription(R.id.tick, tr(if (done) "Done" else if (go != null) "I did it: $title" else "Later"))
            if (go != null) setOnClickPendingIntent(R.id.tick, go)
        })
        if (medicines) now.doses().let { l -> if (l.size <= most) l else l.drop(l.indexOfFirst { it.state != "taken" }.coerceIn(0, l.size - most)).take(most) }.forEachIndexed { i, x -> val s = x.slot!!; val may = offer(s, now.day, now.at) in listOf(Offer.TAKE, Offer.SOON); row(on { medicine(x.names[0]) }, called(x.names), if (x.state == "missed") "Missed at ${clock12(x.time)}" else s.small, x.state == "taken", if (may) tell("done", 20 + i, "dose:${now.today}:${s.id}", s.id) else null) }
        else now.goals.filter { it.slots.isEmpty() }.sortedBy { isDone(it, now.day) }.take(most).forEachIndexed { i, g -> val done = isDone(g, now.day); val counts = g.id == "habit:walk" && counted(now.day); row(on { goal(g.id) }, g.title, if (counts) "%,d of %,d steps".format(java.util.Locale.ROOT, now.steps ?: 0, now.stepGoal ?: 0) else "", done, if (done || counts) null else tell("done", 30 + i, "bar:${now.today}:${g.id}", g.id)) }
    }
    internal fun large(c: Context, now: Now, empty: Boolean, open: (String, Int) -> PendingIntent, tell: (String, Int, String, String) -> PendingIntent, show: Top? = null, room: Room = Room.of(LargeWidget::class.java)) = RemoteViews(c.packageName, R.layout.widget_large).apply {
        val fit = Fit(c, room); fit.edge(this); fit.high(this, R.id.top, 56); fit.size(this, R.id.art, 52); fit.size(this, R.id.tick, 52); fit.pad(this, R.id.tick, 14, 14, 14, 14)
        for (id in listOf(R.id.good, R.id.okay, R.id.bad)) { fit.size(this, id, 52); fit.pad(this, id, 6, 3, 0, 3) }
        fun see(id: Int, yes: Boolean) = setViewVisibility(id, if (yes) View.VISIBLE else View.GONE)
        // The words get what the picture, the button and their margins leave, and shrink a little before they are cut.
        fun say(title: String, more: String, beside: Int) { val left = room.w / fit.s - 2 * Room.EDGE - 10 - beside; val whole = fit.words(this, R.id.title, title, 17f, left, true, 2); if (more.isNotEmpty()) fit.words(this, R.id.next, more, 14f, left); see(R.id.next, more.isNotEmpty() && whole) }
        fun picture(b: Bitmap?) { see(R.id.art, b != null); if (b != null) setImageViewBitmap(R.id.art, b) }
        fun tick(go: PendingIntent?, says: String = "Done") { see(R.id.tick, go != null); if (go != null) { setOnClickPendingIntent(R.id.tick, go); setContentDescription(R.id.tick, tr(says)) } }
        setOnClickPendingIntent(R.id.all, open("today", 5))
        see(R.id.faces, false)
        if (empty) { say("Medsis", "Tap to start", 0); picture(null); tick(null); see(R.id.below, false); return@apply }
        see(R.id.below, true)
        when (val t = show ?: top(now)) {
            is Top.Tablets -> { say("Time for ${t.slot.called}", t.slot.small, 116); picture(art { medicine(t.slot.medicines[0]) }); tick(tell("done", 6, "dose:${now.today}:${t.slot.id}", t.slot.id), "I took it") }
            is Top.Habit -> { say(t.goal.title, "Done today?", 116); picture(art { goal(t.goal.id) }); tick(tell("done", 7, "bar:${now.today}:${t.goal.id}", t.goal.id)) }
            Top.Feel -> {
                say("How are you?", "", 156); picture(null); tick(null); see(R.id.faces, true)
                for ((n, x) in listOf(Triple(R.id.good, "good", "Good"), Triple(R.id.okay, "okay", "So-so"), Triple(R.id.bad, "bad", "Not well")).withIndex()) {
                    val (id, mood, label) = x
                    setImageViewBitmap(id, art { face(mood) }); setContentDescription(id, tr(label))
                    // Not well: the app opens and asks what is wrong.
                    setOnClickPendingIntent(id, if (mood == "bad") open("sheet:unwell", 11) else tell("feel", 8 + n, "feel:${now.today}", mood))
                }
            }
            is Top.Rest -> { say(t.title, t.more, if (t.done) 64 else 0); picture(if (t.done) art { check() } else null); tick(null) }
        }
        // Too low for the rings: then only what matters now.
        val above = if (Fit.can) 66f else 66f / room.s
        if (room.h / room.s - 2 * Room.EDGE - above < 48) { see(R.id.below, false); return@apply }
        val list = rings(now)
        setImageViewBitmap(R.id.below, WidgetArt(c, now, room).rings(list, true, above))
        setContentDescription(R.id.below, tr("${list.joinToString(". ") { "${it.organ!!.label}, ${it.done} of ${it.of} done today" }}. ${now.streak} ${if (now.streak == 1) "day" else "days"} in a row"))
    }
}
/** Sizes of what is not drawn but laid out by the home screen. Before Android 12 only words and margins can be changed from here, so there everything keeps its own size. */
private class Fit(private val c: Context, room: Room) {
    val s = if (can) room.s else 1f
    private fun px(dp: Int) = (dp * s * c.resources.displayMetrics.density).toInt()
    fun edge(v: RemoteViews) = px(Room.EDGE).let { v.setViewPadding(R.id.all, it, it, it, it) }
    /** Words as a picture, since a home screen shows no other font than its own. White here: the layout gives them the colour of the hour, light or dark.
     *  Longer than `left`, they shrink by a quarter at most, and then go on in `lines` or end in dots. False: they were too long for one line. */
    fun words(v: RemoteViews, id: Int, said: String, sp: Float, left: Float, bold: Boolean = false, lines: Int = 1): Boolean {
        val t = tr(said)
        val dp = c.resources.displayMetrics.density
        val p = android.text.TextPaint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply { typeface = letters(c, bold); color = android.graphics.Color.WHITE; textSize = sp * s * dp * c.resources.configuration.fontScale }
        val room = (left * s * dp).coerceAtLeast(8f)
        val part = room / p.measureText(t).coerceAtLeast(1f)
        p.textSize *= part.coerceIn(.75f, 1f)
        val l = android.text.StaticLayout.Builder.obtain(t, 0, t.length, p, kotlin.math.ceil(room).toInt() + 1).setMaxLines(if (part >= .75f) 1 else lines).setEllipsize(android.text.TextUtils.TruncateAt.END).setIncludePad(false).build()
        val wide = (0 until l.lineCount).maxOf { l.getLineWidth(it) }
        val b = Bitmap.createBitmap(kotlin.math.ceil(wide).toInt().coerceAtLeast(1) + 1, l.height.coerceAtLeast(1), Bitmap.Config.ARGB_8888).apply { density = c.resources.displayMetrics.densityDpi }
        l.draw(android.graphics.Canvas(b))
        v.setImageViewBitmap(id, b); v.setContentDescription(id, t)
        return part >= .75f
    }
    fun pad(v: RemoteViews, id: Int, l: Int, t: Int, r: Int, b: Int) = v.setViewPadding(id, px(l), px(t), px(r), px(b))
    fun high(v: RemoteViews, id: Int, dp: Int) { if (android.os.Build.VERSION.SDK_INT >= 31) v.setViewLayoutHeight(id, dp * s, android.util.TypedValue.COMPLEX_UNIT_DIP) }
    fun size(v: RemoteViews, id: Int, dp: Int) { if (android.os.Build.VERSION.SDK_INT >= 31) { v.setViewLayoutWidth(id, dp * s, android.util.TypedValue.COMPLEX_UNIT_DIP); v.setViewLayoutHeight(id, dp * s, android.util.TypedValue.COMPLEX_UNIT_DIP) } }
    companion object {
        val can = android.os.Build.VERSION.SDK_INT >= 31
        private val made = java.util.concurrent.ConcurrentHashMap<Boolean, android.graphics.Typeface>()
        fun letters(c: Context, bold: Boolean) = made.getOrPut(bold) { typeface(c, if (bold) 600 else 400) }
    }
}
