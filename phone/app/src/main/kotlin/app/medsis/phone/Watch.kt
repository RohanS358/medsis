package app.medsis.phone

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.*
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import app.medsis.rules.Seen
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

/** Health Connect: Android's own shelf where watch and scale apps put what they measure. Only read, never written, and it stays on this phone unless Google is linked. */
object Watch {
    private var looked = ""
    val WANTED = listOf(StepsRecord::class, ExerciseSessionRecord::class, HeartRateRecord::class, SleepSessionRecord::class, BloodPressureRecord::class, WeightRecord::class).map { HealthPermission.getReadPermission(it) }.toSet() + HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND
    fun there(c: Context) = HealthConnectClient.getSdkStatus(c) == HealthConnectClient.SDK_AVAILABLE
    suspend fun linked(c: Context) = there(c) && HealthConnectClient.getOrCreate(c).permissionController.getGrantedPermissions().any { it in WANTED }

    suspend fun read(c: Context, m: Medsis) {
        if (m.fresh || m.family || !there(c)) return
        val h = HealthConnectClient.getOrCreate(c)
        val may = h.permissionController.getGrantedPermissions()
        fun <T : Record> can(k: kotlin.reflect.KClass<T>) = HealthPermission.getReadPermission(k) in may
        val start = LocalDate.now().atStartOfDay()
        val today = TimeRangeFilter.between(start, LocalDateTime.now())
        val month = TimeRangeFilter.after(Instant.now().minus(Duration.ofDays(29)))
        // Health Connect counts a step once, also when the watch and the phone both saw it.
        if (can(StepsRecord::class)) h.aggregate(AggregateRequest(setOf(StepsRecord.COUNT_TOTAL), today))[StepsRecord.COUNT_TOTAL]?.let { m.watched("steps", it.toInt()) }
        if (can(ExerciseSessionRecord::class)) h.aggregate(AggregateRequest(setOf(ExerciseSessionRecord.EXERCISE_DURATION_TOTAL), today))[ExerciseSessionRecord.EXERCISE_DURATION_TOTAL]?.let { m.watched("cardio", it.toMinutes().toInt()) }
        if (can(HeartRateRecord::class)) h.aggregate(AggregateRequest(setOf(HeartRateRecord.BPM_MIN), today))[HeartRateRecord.BPM_MIN]?.let { n -> m.seen("${start.toLocalDate()}") { it.copy(pulse = n.toInt()) } }
        // The night before each day, naps left out. The four weeks before are read once, so that there is something to compare with.
        if (can(SleepSessionRecord::class)) { for (n in 0..(if (looked == "$start") 0 else 28)) { val d = start.minusDays(n.toLong()); h.aggregate(AggregateRequest(setOf(SleepSessionRecord.SLEEP_DURATION_TOTAL), TimeRangeFilter.between(d.minusHours(6), minOf(LocalDateTime.now(), d.plusHours(12)))))[SleepSessionRecord.SLEEP_DURATION_TOTAL]?.toMinutes()?.toInt()?.takeIf { it > 0 }?.let { m.slept("${d.toLocalDate()}", Seen(it, by = "watch")) } }; looked = "$start" }
        fun day(t: Instant) = t.atZone(ZoneId.systemDefault()).toLocalDate().toString()
        if (can(BloodPressureRecord::class)) for (r in h.readRecords(ReadRecordsRequest(BloodPressureRecord::class, month)).records) m.measured(r.metadata.id, "Blood pressure", "${r.systolic.inMillimetersOfMercury.toInt()}/${r.diastolic.inMillimetersOfMercury.toInt()}", day(r.time))
        if (can(WeightRecord::class)) h.readRecords(ReadRecordsRequest(WeightRecord::class, month)).records.lastOrNull()?.let { r -> m.measured(r.metadata.id, "Weight", "%.1f".format(java.util.Locale.ROOT, r.weight.inKilograms).removeSuffix(".0"), day(r.time)) }
    }
}
