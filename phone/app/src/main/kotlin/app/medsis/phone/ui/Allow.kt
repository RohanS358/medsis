package app.medsis.phone.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

/** What Medsis may do on this phone. `on` is what Android says now; pressing opens Android's own switch. */
class Allowed(val id: String, val title: String, val why: String, val icon: ImageVector, val on: Boolean, val optional: Boolean = false)

/** Once, right after the first start: agree, or go on without. Everything here can be changed in Settings. */
@Composable fun AllowPage(list: List<Allowed>, agree: () -> Unit, no: () -> Unit) = Column(Modifier.fillMaxSize().background(colours.page).arrive().verticalScroll(rememberScrollState()).safeDrawingPadding().padding(24.dp), Arrangement.spacedBy(16.dp, Alignment.CenterVertically)) {
    Text("May I?", Modifier.semantics { heading() }, style = Type.big, color = colours.ink)
    Panel { for (a in list.filter { !it.optional }) RowLine(a.title, a.why, a.icon, if (a.on) colours.cared else colours.main) }
    Big("Agree", Modifier.fillMaxWidth(), Icons.check, onClick = agree)
    Big("Not now", Modifier.fillMaxWidth(), main = false, onClick = no)
    Small("Android asks for each one. You can change them in Settings.", colours.ink3)
}
@Composable fun AllowPanel(list: List<Allowed>, press: (String) -> Unit) = Panel { Head("Permissions"); for (a in list) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) { Pic(a.icon, size = 38.dp); Box(Modifier.weight(1f)) { Switched(a.title, a.on, a.why) { press(a.id) } } } }
