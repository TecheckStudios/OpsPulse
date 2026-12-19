package com.techeckstudios.opspulse

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val Navy = Color(0xFF071629)
private val CardBlue = Color(0xFFBCE7EF)
private val Teal = Color(0xFF087C75)
private val Muted = Color(0xFF91A4B7)
private val Ink = Color(0xFF102B3C)

private enum class AppScreen(val title: String, val shortTitle: String) {
    Overview("Overview", "Home"),
    Assets("Assets", "Assets"),
    AssetDetail("Asset detail", "Detail"),
    Alerts("Alerts", "Alerts"),
    WorkOrders("Work orders", "Work"),
    WorkOrderDetail("Work order detail", "Order"),
    Notifications("Notifications", "Updates"),
    ProfileSettings("Profile settings", "Profile"),
}

private data class WorkOrder(
    val title: String,
    val asset: String,
    val owner: String,
    val status: String,
)

private val initialOrders = listOf(
    WorkOrder("Inspect bearing", "Conveyor 04", "Jordan Lee", "Overdue"),
    WorkOrder("Replace filter", "Pump Station A", "Sam Rivera", "Scheduled"),
    WorkOrder("Safety check", "Press Line 02", "Taylor Kim", "Scheduled"),
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    primary = CardBlue,
                    secondary = Teal,
                    background = Navy,
                    surface = Color(0xFF10243A),
                ),
            ) {
                OpsPulseApp()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun OpsPulseApp() {
    var signedIn by remember { mutableStateOf(false) }
    var selected by remember { mutableStateOf(AppScreen.Overview) }
    var orders by remember { mutableStateOf(initialOrders) }

    if (!signedIn) {
        LoginScreen(onContinue = { signedIn = true })
        return
    }

    Scaffold(
        containerColor = Navy,
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("OpsPulse", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 17.sp)
                        Text(selected.title, color = Muted, fontSize = 11.sp)
                    }
                },
                actions = {
                    TextButton(onClick = { selected = AppScreen.Notifications }) {
                        Text("●  Updates", color = CardBlue, fontSize = 11.sp)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Navy),
            )
        },
        bottomBar = {
            NavigationBar(containerColor = Color(0xFF0B2034)) {
                listOf(AppScreen.Overview, AppScreen.Assets, AppScreen.Alerts, AppScreen.WorkOrders).forEachIndexed { index, screen ->
                    NavigationBarItem(
                        selected = selected == screen,
                        onClick = { selected = screen },
                        icon = { Text(listOf("⌂", "▦", "!", "↗")[index], fontSize = 18.sp) },
                        label = { Text(screen.shortTitle, fontSize = 9.sp) },
                    )
                }
            }
        },
    ) { padding ->
        Column(Modifier.fillMaxSize().background(Navy).padding(padding)) {
            ScreenPicker(selected = selected, onSelect = { selected = it })
            ScreenContent(
                screen = selected,
                orders = orders,
                onCreateOrder = {
                    orders = listOf(WorkOrder("Routine inspection", "Chiller Unit 01", "Unassigned", "Scheduled")) + orders
                    selected = AppScreen.WorkOrders
                },
                onOpenDetail = { selected = AppScreen.AssetDetail },
                onSignOut = { signedIn = false },
            )
        }
    }
}

@Composable
private fun LoginScreen(onContinue: () -> Unit) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    Column(
        modifier = Modifier.fillMaxSize().background(Navy).padding(horizontal = 24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("OpsPulse", color = CardBlue, fontSize = 28.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(8.dp))
        Text("Operations, in sync.", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.SemiBold)
        Text("Sign in to your workspace to continue.", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp, bottom = 22.dp))
        OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Password") },
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(18.dp))
        PrimaryButton(label = "Sign in", onClick = onContinue)
        TextButton(onClick = onContinue, modifier = Modifier.align(Alignment.CenterHorizontally)) {
            Text("Continue with sample workspace", color = CardBlue)
        }
    }
}

@Composable
private fun ScreenPicker(selected: AppScreen, onSelect: (AppScreen) -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(47.dp)
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        AppScreen.entries.forEach { screen ->
            TextButton(
                onClick = { onSelect(screen) },
                modifier = Modifier.background(
                    if (screen == selected) Teal.copy(alpha = 0.3f) else Color.Transparent,
                    RoundedCornerShape(18.dp),
                ),
            ) {
                Text(screen.shortTitle, color = if (screen == selected) CardBlue else Muted, fontSize = 10.sp)
            }
        }
    }
}

@Composable
private fun ScreenContent(
    screen: AppScreen,
    orders: List<WorkOrder>,
    onCreateOrder: () -> Unit,
    onOpenDetail: () -> Unit,
    onSignOut: () -> Unit,
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        when (screen) {
            AppScreen.Overview -> {
                item { Text("Good morning", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold) }
                item { Text("Here’s how your operations are doing today.", color = Muted, fontSize = 12.sp) }
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        MetricCard("Equipment", "128", "96% operational", Modifier.weight(1f))
                        MetricCard("Open work", "18", "6 due today", Modifier.weight(1f))
                    }
                }
                item { InfoCard("Equipment health", "96.4% uptime this week", "↑ 2.1% from last month") }
                item { Text("Recent work orders", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold) }
                items(orders.take(3)) { order -> WorkOrderCard(order) }
                item { PrimaryButton("＋  New work order", onCreateOrder) }
            }
            AppScreen.Assets -> {
                item { SectionTitle("Assets", "Equipment across your facility") }
                items(assetRows) { (name, location, status) ->
                    Card(onClick = onOpenDetail, colors = CardDefaults.cardColors(containerColor = CardBlue), shape = RoundedCornerShape(18.dp)) {
                        Column(Modifier.fillMaxWidth().padding(16.dp)) {
                            Text(name, color = Ink, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                            Text(location, color = Ink.copy(alpha = 0.7f), fontSize = 12.sp, modifier = Modifier.padding(top = 5.dp))
                            Text(status, color = if (status == "Needs attention") Color(0xFF8F4555) else Teal, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 9.dp))
                        }
                    }
                }
            }
            AppScreen.AssetDetail -> {
                item { SectionTitle("Conveyor 04", "Production line A · CV-04") }
                item { MetricCard("Asset health", "Needs attention", "Bearing temperature is above threshold") }
                item { InfoCard("Current temperature", "72°C", "Operating threshold: 65°C") }
                item { InfoCard("Recent activity", "Temperature warning · Today, 9:42 AM", "Routine inspection · May 18") }
                item { PrimaryButton("Create work order", onCreateOrder) }
            }
            AppScreen.Alerts -> {
                item { SectionTitle("Alerts", "Issues that need your attention") }
                items(alertRows) { (title, asset, description) -> AlertCard(title, asset, description) }
            }
            AppScreen.WorkOrders -> {
                item { SectionTitle("Work orders", "Planned and active maintenance") }
                items(orders) { order -> WorkOrderCard(order) }
                item { PrimaryButton("＋  New work order", onCreateOrder) }
            }
            AppScreen.WorkOrderDetail -> {
                val order = orders.first()
                item { SectionTitle(order.title, "${order.asset} · Assigned to ${order.owner}") }
                item { InfoCard("Status", order.status, "Due today · 10:30 AM") }
                item { InfoCard("Description", "Inspect the bearing and record temperature and vibration readings.", "Safety checklist required before starting.") }
                item { PrimaryButton("Create follow-up order", onCreateOrder) }
            }
            AppScreen.Notifications -> {
                item { SectionTitle("Notifications", "Recent updates for your workspace") }
                item { InfoCard("Bearing temperature high", "Conveyor 04 · 8 min ago", "Critical equipment alert") }
                item { InfoCard("Filter replacement due", "Pump Station A · 1 hour ago", "Maintenance reminder") }
                item { InfoCard("Work order assigned", "Safety check · Today, 8:30 AM", "Assigned to Taylor Kim") }
            }
            AppScreen.ProfileSettings -> {
                item { SectionTitle("Profile settings", "Manage your account and preferences") }
                item { InfoCard("Operations lead", "Administrator", "admin@opspulse.example") }
                item { SettingRow("Daily operations summary", "Receive a daily facility overview") }
                item { SettingRow("Alert notifications", "Get notified about critical equipment issues") }
                item { PrimaryButton("Sign out", onSignOut) }
            }
        }
        item { Spacer(Modifier.height(12.dp)) }
    }
}

private val assetRows = listOf(
    Triple("Conveyor 04", "Production line A · CV-04", "Needs attention"),
    Triple("Pump Station A", "Utilities · PS-A1", "Operational"),
    Triple("Press Line 02", "Production line B · PL-02", "Critical"),
    Triple("Chiller Unit 01", "Roof · Building 1 · CH-01", "Operational"),
)

private val alertRows = listOf(
    Triple("Bearing temperature high", "Conveyor 04 · Critical", "Temperature reached 72°C, above the 65°C threshold."),
    Triple("Hydraulic pressure drop", "Press Line 02 · High", "Pressure is 18% below its 24-hour average."),
    Triple("Filter replacement due", "Pump Station A · Medium", "Scheduled maintenance is due within 24 hours."),
)

@Composable
private fun SectionTitle(title: String, subtitle: String) {
    Column(Modifier.padding(vertical = 5.dp)) {
        Text(title, color = Color.White, fontSize = 21.sp, fontWeight = FontWeight.Bold)
        Text(subtitle, color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))
    }
}

@Composable
private fun MetricCard(label: String, value: String, note: String, modifier: Modifier = Modifier) {
    Card(modifier = modifier, colors = CardDefaults.cardColors(containerColor = CardBlue), shape = RoundedCornerShape(18.dp)) {
        Column(Modifier.padding(15.dp)) {
            Text(label, color = Ink.copy(alpha = 0.7f), fontSize = 11.sp)
            Text(value, color = Ink, fontSize = 19.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 6.dp))
            Text(note, color = Ink.copy(alpha = 0.7f), fontSize = 10.sp, modifier = Modifier.padding(top = 4.dp))
        }
    }
}

@Composable
private fun InfoCard(title: String, value: String, note: String) {
    Card(colors = CardDefaults.cardColors(containerColor = CardBlue), shape = RoundedCornerShape(18.dp)) {
        Column(Modifier.fillMaxWidth().padding(16.dp)) {
            Text(title, color = Ink.copy(alpha = 0.7f), fontSize = 11.sp)
            Text(value, color = Ink, fontSize = 15.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 5.dp))
            Text(note, color = Ink.copy(alpha = 0.7f), fontSize = 10.sp, modifier = Modifier.padding(top = 4.dp))
        }
    }
}

@Composable
private fun WorkOrderCard(order: WorkOrder) {
    Card(
        colors = CardDefaults.cardColors(containerColor = CardBlue),
        shape = RoundedCornerShape(18.dp),
    ) {
        Column(Modifier.fillMaxWidth().padding(16.dp)) {
            Text(order.title, color = Ink, fontSize = 15.sp, fontWeight = FontWeight.Bold)
            Text("${order.asset} · ${order.owner}", color = Ink.copy(alpha = 0.72f), fontSize = 11.sp, modifier = Modifier.padding(top = 5.dp))
            Text(order.status, color = if (order.status == "Overdue") Color(0xFF944B5B) else Teal, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 11.dp))
        }
    }
}

@Composable
private fun AlertCard(title: String, asset: String, description: String) {
    Card(colors = CardDefaults.cardColors(containerColor = CardBlue), shape = RoundedCornerShape(18.dp)) {
        Column(Modifier.fillMaxWidth().padding(16.dp)) {
            Text(title, color = Ink, fontSize = 15.sp, fontWeight = FontWeight.Bold)
            Text(asset, color = Color(0xFF8F4555), fontSize = 11.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 5.dp))
            Text(description, color = Ink.copy(alpha = 0.75f), fontSize = 11.sp, modifier = Modifier.padding(top = 6.dp))
        }
    }
}

@Composable
private fun SettingRow(title: String, note: String) {
    Card(colors = CardDefaults.cardColors(containerColor = CardBlue), shape = RoundedCornerShape(18.dp)) {
        Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(title, color = Ink, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                Text(note, color = Ink.copy(alpha = 0.7f), fontSize = 10.sp, modifier = Modifier.padding(top = 4.dp))
            }
            Text("●", color = Teal, fontSize = 18.sp)
        }
    }
}

@Composable
private fun PrimaryButton(label: String, onClick: () -> Unit) {
    Button(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth().height(48.dp),
        colors = ButtonDefaults.buttonColors(containerColor = Teal),
        shape = RoundedCornerShape(14.dp),
    ) {
        Text(label, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
    }
}
