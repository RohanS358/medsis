package app.medsis.phone

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class Try : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) = Alerts.tryOut(c, i.getStringExtra("slot") ?: "night") }
