package app.medsis.phone

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.os.Build
import android.os.IBinder
import android.view.Gravity
import android.view.WindowManager
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import app.medsis.phone.ui.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LifecycleRegistry
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.savedstate.SavedStateRegistryController
import androidx.savedstate.SavedStateRegistryOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import app.medsis.phone.ui.*
import app.medsis.rules.*
import kotlinx.coroutines.delay

/**
 * A small card over whatever is open, when a tablet is due. It goes away when it is answered, put off, or when the hour is over:
 * a late nudge could lead to a double dose. It shows the medicine as she pictured it. It never comes during a call or on the lock screen.
 */
class Over : Service(), LifecycleOwner, SavedStateRegistryOwner {
    private val life = LifecycleRegistry(this)
    private val saved = SavedStateRegistryController.create(this)
    override val lifecycle: Lifecycle get() = life
    override val savedStateRegistry get() = saved.savedStateRegistry
    private var view: ComposeView? = null
    override fun onBind(i: Intent?): IBinder? = null
    override fun onCreate() { super.onCreate(); saved.performAttach(); saved.performRestore(null); life.currentState = Lifecycle.State.RESUMED; one = this }

    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        val n = android.app.Notification.Builder(this, "progress").setSmallIcon(R.drawable.sign).setContentTitle(tr("Time for your medicine")).build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(77, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(77, n)
        val slot = i?.getStringExtra("slot") ?: ""
        val day = i?.getStringExtra("day") ?: ""
        if (slot.isEmpty() || !Alerts.canDraw(this)) { stopSelf(); return START_NOT_STICKY }
        remove()
        shown = slot
        val seen = MutableTransitionState(false).apply { targetState = true }
        leave = { seen.targetState = false }
        view = ComposeView(this).apply {
            setViewTreeLifecycleOwner(this@Over); setViewTreeSavedStateRegistryOwner(this@Over)
            setContent { MedsisTheme { Card(seen, slot, day) } }
        }
        val at = WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL, PixelFormat.TRANSLUCENT).apply { gravity = Gravity.TOP; y = (36 * resources.displayMetrics.density).toInt() }
        try { getSystemService(WindowManager::class.java).addView(view, at) } catch (_: RuntimeException) { view = null; stopSelf() }
        return START_NOT_STICKY
    }
    /** Felt and heard together. */
    private fun beat() { Buzz.heart(this); Sounds.ring(this) }
    private fun quiet() { Buzz.still(this); Sounds.still() }
    private fun done(slot: String, day: String) { quiet(); sendBroadcast(Intent(this, Bell::class.java).setAction("done").putExtra("key", "dose:$day:$slot").putExtra("what", slot).putExtra("day", day)); leave() }
    private fun later(slot: String, day: String, until: String) { quiet(); Home.get(this).later("dose:$day:$slot", until); Alerts.quiet(this, "dose:$day:$slot"); leave() }

    @Composable private fun Card(seen: MutableTransitionState<Boolean>, slot: String, day: String) {
        LaunchedEffect(Unit) { delay(LATE * 60_000L); leave() }
        // The heart beats while the card stands there. After two minutes it only comes back now and then: an hour without a pause would empty the battery, and nobody may be near.
        LaunchedEffect(Unit) { try { beat(); delay(Buzz.BEATING); while (true) { quiet(); delay(Buzz.AGAIN); beat(); delay(Buzz.SHORT) } } finally { quiet() } }
        LaunchedEffect(seen.isIdle, seen.currentState) { if (seen.isIdle && !seen.currentState) stopSelf() }
        var choose by remember { mutableStateOf(false) }
        val m = remember { Home.get(this@Over) }
        val bounce = spring<androidx.compose.ui.unit.IntOffset>(Spring.DampingRatioLowBouncy, Spring.StiffnessMediumLow)
        AnimatedVisibility(seen, enter = slideInVertically(bounce) { -it * 2 } + fadeIn(), exit = slideOutVertically { -it * 2 } + fadeOut()) {
            Surface(Modifier.padding(16.dp).fillMaxWidth().soft(RoundedCornerShape(26.dp), 12.dp), RoundedCornerShape(26.dp), colours.raised, colours.ink) {
                Column(Modifier.padding(18.dp), Arrangement.spacedBy(14.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) { Tablets(m.now.slots.find { it.id == slot }?.medicines ?: emptyList(), 52.dp); m.now.slots.find { it.id == slot }.let { s -> Column(Modifier.weight(1f)) { Text("Time for ${s?.called ?: "your medicine"}", style = Type.title); if (s != null) Small(s.small) } }; Round(Icons.bell, "Remind me later", false, 46.dp) { choose = !choose; quiet() }; Round(Icons.check, "I took it", size = 56.dp) { done(slot, day) } }
                    AnimatedVisibility(choose) { LaterChoices(m.at(), m.latest("dose:$day:$slot")) { later(slot, day, it) } }
                }
            }
        }
    }
    private fun remove() { view?.let { runCatching { getSystemService(WindowManager::class.java).removeView(it) } }; view = null }
    override fun onDestroy() { quiet(); remove(); shown = ""; leave = {}; one = null; life.currentState = Lifecycle.State.DESTROYED; super.onDestroy() }

    companion object {
        private var one: Over? = null
        private var shown = ""
        private var leave: () -> Unit = {}
        fun can(c: Context) = Alerts.canDraw(c) && !Alerts.busy(c) && !MainActivity.open
        fun show(c: Context, n: Notice, day: String) { if (!can(c)) return; try { c.startForegroundService(Intent(c, Over::class.java).putExtra("slot", n.slot).putExtra("day", day)) } catch (_: IllegalStateException) {} }
        /** Ticked somewhere else, for example in the app or on the laptop. */
        fun answered(slot: String) { if (shown == slot) { one?.quiet(); leave() } }
    }
}
