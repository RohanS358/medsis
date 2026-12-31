package app.medsis.phone.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.medsis.phone.R

@Composable fun Welcome(busy: Boolean, google: (() -> Unit)?, language: (() -> Unit)? = null, start: (String, String) -> Unit) {
    var name by rememberSaveable { mutableStateOf("") }
    var role by rememberSaveable { mutableStateOf("patient") }
    Column(Modifier.fillMaxSize().background(colours.page).arrive().verticalScroll(rememberScrollState()).safeDrawingPadding().padding(24.dp), Arrangement.spacedBy(16.dp, Alignment.CenterVertically)) {
        Column(Modifier.fillMaxWidth().padding(bottom = 12.dp), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) { Icon(painterResource(R.drawable.mark), null, Modifier.size(72.dp), tint = Color.Unspecified); Text("Medsis", Modifier.semantics { heading() }, style = Type.big, color = colours.ink) }
        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), Arrangement.spacedBy(10.dp)) { Picture("For me", Modifier.weight(1f), role == "patient", go = { role = "patient" }) { Pic(Icons.person, size = 52.dp) }; Picture("I look after someone", Modifier.weight(1f), role == "family", go = { role = "family" }) { Pic(Icons.people, size = 52.dp) } }
        if (language != null) Quiet(if (app.medsis.rules.Nepali.on) "Show in English" else "नेपालीमा हेर्नुहोस्", Modifier.fillMaxWidth(), language)
        Field("Your first name", name) { name = it }
        if (busy) Text("One moment…", style = Type.strong, color = colours.main)
        else { Big("Start", Modifier.fillMaxWidth()) { start(name, role) }; if (google != null) Big("I already use Medsis", Modifier.fillMaxWidth(), Icons.cloud, main = false, onClick = google); Quiet("Just try it, with Maya's sample papers", Modifier.fillMaxWidth()) { start("Maya", "maya") } }
    }
}
