package app.medsis.phone

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Process
import app.medsis.rules.*
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** When the screen was on, and nothing else: no app names are read. From it come phone time, and an estimate of the night for those without a watch. */
object Screen {
    /** Android keeps this list only for some days. */
    private const val DAYS = 7L
    @Suppress("DEPRECATION") fun may(c: Context) = c.getSystemService(AppOpsManager::class.java).checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.packageName) == AppOpsManager.MODE_ALLOWED

    suspend fun read(c: Context, m: Medsis) {
        if (m.fresh || m.family || !may(c)) return
        val now = System.currentTimeMillis()
        val today = LocalDate.now()
        for ((day, s) in withContext(Dispatchers.IO) { days(events(c, at(today.minusDays(DAYS)), now), today, now) }) {
            m.seen(day) { it.copy(screen = s.screen, late = s.late) }
            if (s.sleep != null) m.slept(day, s)
        }
    }
    private fun at(d: LocalDate, hour: Int = 0) = d.atTime(hour, 0).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
    private fun events(c: Context, from: Long, now: Long): List<Pair<Long, Boolean>> {
        val all = c.getSystemService(UsageStatsManager::class.java).queryEvents(from, now) ?: return emptyList()
        val e = UsageEvents.Event()
        return buildList { while (all.getNextEvent(e)) when (e.eventType) { UsageEvents.Event.SCREEN_INTERACTIVE -> add(e.timeStamp to true); UsageEvents.Event.SCREEN_NON_INTERACTIVE, UsageEvents.Event.DEVICE_SHUTDOWN -> add(e.timeStamp to false) } }
    }
    /** Only days that are in the list from their evening before: half a day would look like a quiet one. */
    internal fun days(events: List<Pair<Long, Boolean>>, today: LocalDate, now: Long): Map<String, Seen> {
        val first = events.firstOrNull()?.first ?: return emptyMap()
        val on = uses(events, first, now)
        return (0 until DAYS).map { today.minusDays(it) }.filter { first <= at(it.minusDays(1), 18) }.associate { d ->
            val evening = at(d.minusDays(1), 18)
            val until = minOf(now, at(d, 12))
            fun minute(t: Long) = ((t - evening) / 60_000).toInt()
            val night = night(on.filter { it.last > evening && it.first < until }.map { minute(maxOf(it.first, evening))..minute(minOf(it.last, until)) }, minute(until))
            "$d" to (night ?: Seen()).copy(screen = within(on, at(d), minOf(now, at(d.plusDays(1)))), late = within(on, at(d.minusDays(1), 23), at(d, 4)))
        }
    }
}
