package com.techeckstudios.opspulse

import android.os.Bundle
import java.io.IOException
import java.net.CookieHandler
import java.net.CookieManager
import java.net.CookiePolicy
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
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
import androidx.compose.material3.AlertDialog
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private const val ApiBaseUrl = "http://10.0.2.2:4174"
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

private object OpsPulseApi {
    suspend fun request(path: String, method: String = "GET", body: JSONObject? = null): JSONObject =
        withContext(Dispatchers.IO) {
            val connection = URL("$ApiBaseUrl$path").openConnection() as HttpURLConnection
            try {
                connection.requestMethod = method
                connection.connectTimeout = 8_000
                connection.readTimeout = 8_000
                connection.setRequestProperty("Accept", "application/json")
                if (body != null) {
                    connection.doOutput = true
                    connection.setRequestProperty("Content-Type", "application/json")
                    connection.outputStream.bufferedWriter().use { it.write(body.toString()) }
                }
                val status = connection.responseCode
                val stream = if (status in 200..299) connection.inputStream else connection.errorStream
                val payload = stream?.bufferedReader()?.use { it.readText() } ?: "{}"
                val result = JSONObject(payload)
                if (status !in 200..299) throw IOException(result.optString("error", "Request failed ($status)."))
                result
            } finally {
                connection.disconnect()
            }
        }
}

private fun JSONArray.objects(): List<JSONObject> =
    (0 until length()).mapNotNull { index -> optJSONObject(index) }

private fun JSONObject.getJSONArrayOrEmpty(name: String): JSONArray =
    optJSONArray(name) ?: JSONArray()

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        CookieHandler.setDefault(CookieManager(null, CookiePolicy.ACCEPT_ALL))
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
    var siteId by remember { mutableStateOf("") }
    var companyName by remember { mutableStateOf("") }
    var dashboard by remember { mutableStateOf(JSONObject()) }
    var assets by remember { mutableStateOf(emptyList<JSONObject>()) }
    var orders by remember { mutableStateOf(emptyList<JSONObject>()) }
    var alerts by remember { mutableStateOf(emptyList<JSONObject>()) }
    var team by remember { mutableStateOf(emptyList<JSONObject>()) }
    var selectedAssetId by remember { mutableStateOf("") }
    var showRequestDialog by remember { mutableStateOf(false) }
    var requestAssetId by remember { mutableStateOf("") }
    var requestTitle by remember { mutableStateOf("") }
    var requestDescription by remember { mutableStateOf("") }
    var errorMessage by remember { mutableStateOf("") }
    var notice by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    suspend fun refreshData() {
        if (siteId.isBlank()) return
        val query = "?siteId=$siteId"
        val data = OpsPulseApi.request("/api/dashboard$query")
        val assetRows = OpsPulseApi.request("/api/assets$query").getJSONArrayOrEmpty()
        val requestRows = OpsPulseApi.request("/api/work-requests$query").getJSONArrayOrEmpty()
        val alertRows = OpsPulseApi.request("/api/alerts$query").getJSONArrayOrEmpty()
        val memberRows = OpsPulseApi.request("/api/team").getJSONArrayOrEmpty()
        dashboard = data
        assets = assetRows.objects()
        orders = requestRows.objects()
        alerts = alertRows.objects()
        team = memberRows.objects()
        if (assets.none { it.optString("id") == selectedAssetId }) {
            selectedAssetId = assets.firstOrNull()?.optString("id").orEmpty()
        }
        if (assets.none { it.optString("id") == requestAssetId }) {
            requestAssetId = assets.firstOrNull()?.optString("id").orEmpty()
        }
    }

    fun runApi(action: suspend () -> Unit) {
        scope.launch {
            try {
                errorMessage = ""
                action()
            } catch (error: Exception) {
                errorMessage = error.message ?: "The API request failed."
            }
        }
    }

    LaunchedEffect(signedIn, siteId) {
        if (signedIn && siteId.isNotBlank()) {
            while (true) {
                delay(30_000)
                try {
                    refreshData()
                } catch (error: Exception) {
                    errorMessage = error.message ?: "Unable to refresh live data."
                }
            }
        }
    }

    if (!signedIn) {
        LoginScreen(onContinue = { email, password ->
            runApi {
                val result = OpsPulseApi.request(
                    "/api/auth/login",
                    "POST",
                    JSONObject().put("email", email).put("password", password),
                )
                val user = result.getJSONObject("user")
                siteId = user.optString("siteId")
                companyName = user.optString("companyName")
                refreshData()
                signedIn = true
            }
        }, errorMessage = errorMessage)
        return
    }

    Scaffold(
        containerColor = Navy,
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("OpsPulse", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 17.sp)
                        Text("$companyName · ${selected.title}", color = Muted, fontSize = 11.sp)
                    }
                },
                actions = {
                    TextButton(onClick = { selected = AppScreen.Notifications }) {
                        Text("${alerts.size}  Updates", color = CardBlue, fontSize = 11.sp)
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
                assets = assets,
                alerts = alerts,
                dashboard = dashboard,
                companyName = companyName,
                selectedAssetId = selectedAssetId,
                onCreateOrder = { errorMessage = ""; showRequestDialog = true },
                onAdvanceOrder = { order ->
                    val nextStatus = when (order.optString("status")) {
                        "Submitted" -> "Assigned"
                        "Assigned" -> "In progress"
                        else -> "Completed"
                    }
                    runApi {
                        val payload = JSONObject().put("status", nextStatus)
                        if (nextStatus == "Assigned") payload.put("assignedToId", team.firstOrNull()?.optString("id"))
                        OpsPulseApi.request("/api/work-requests/${order.optString("id")}", "PATCH", payload)
                        refreshData()
                    }
                },
                onOpenDetail = { assetId -> selectedAssetId = assetId; selected = AppScreen.AssetDetail },
                onRecordReading = { metricId, value ->
                    runApi {
                        OpsPulseApi.request(
                            "/api/readings",
                            "POST",
                            JSONObject().put("assetId", selectedAssetId).put("metricId", metricId).put("value", value),
                        )
                        notice = "Reading saved."
                        refreshData()
                    }
                },
                onSignOut = {
                    runApi {
                        OpsPulseApi.request("/api/auth/logout", "POST", JSONObject())
                        signedIn = false
                        dashboard = JSONObject()
                    }
                },
            )
            if (errorMessage.isNotBlank()) {
                Text(errorMessage, color = Color(0xFFFFB6AD), modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp), fontSize = 11.sp)
            }
            if (notice.isNotBlank()) {
                Text(notice, color = CardBlue, modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp), fontSize = 11.sp)
            }
        }
    }

    if (showRequestDialog) {
        AlertDialog(
            onDismissRequest = { showRequestDialog = false },
            title = { Text("Maintenance request") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Equipment", fontSize = 12.sp)
                    assets.forEach { asset ->
                        TextButton(onClick = { requestAssetId = asset.optString("id") }) {
                            Text(
                                (if (requestAssetId == asset.optString("id")) "✓ " else "") + asset.optString("name"),
                                color = if (requestAssetId == asset.optString("id")) Color.White else Muted,
                            )
                        }
                    }
                    OutlinedTextField(value = requestTitle, onValueChange = { requestTitle = it }, label = { Text("Title") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = requestDescription, onValueChange = { requestDescription = it }, label = { Text("Description") }, modifier = Modifier.fillMaxWidth())
                    if (errorMessage.isNotBlank()) Text(errorMessage, color = Color(0xFFB34343), fontSize = 11.sp)
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    runApi {
                        OpsPulseApi.request(
                            "/api/work-requests",
                            "POST",
                            JSONObject()
                                .put("siteId", siteId)
                                .put("assetId", requestAssetId)
                                .put("title", requestTitle)
                                .put("description", requestDescription)
                                .put("priority", "Normal"),
                        )
                        requestTitle = ""
                        requestDescription = ""
                        showRequestDialog = false
                        selected = AppScreen.WorkOrders
                        refreshData()
                    }
                }) { Text("Submit") }
            },
            dismissButton = { TextButton(onClick = { showRequestDialog = false }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun LoginScreen(onContinue: (String, String) -> Unit, errorMessage: String) {
    var email by remember { mutableStateOf("demo@opspulse.local") }
    var password by remember { mutableStateOf("DemoPass!234") }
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
        PrimaryButton(label = "Sign in", onClick = { onContinue(email, password) })
        if (errorMessage.isNotBlank()) Text(errorMessage, color = Color(0xFFFFB6AD), fontSize = 11.sp)
        Text("Demo login is pre-filled. Other users can sign in with their company account.", color = Muted, fontSize = 10.sp, modifier = Modifier.padding(top = 12.dp))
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
    orders: List<JSONObject>,
    assets: List<JSONObject>,
    alerts: List<JSONObject>,
    dashboard: JSONObject,
    companyName: String,
    selectedAssetId: String,
    onCreateOrder: () -> Unit,
    onAdvanceOrder: (JSONObject) -> Unit,
    onOpenDetail: (String) -> Unit,
    onRecordReading: (String, Double) -> Unit,
    onSignOut: () -> Unit,
) {
    var readingValue by remember(selectedAssetId) { mutableStateOf("") }
    var readingMetricId by remember(selectedAssetId) { mutableStateOf("") }
    val selectedAsset = assets.firstOrNull { it.optString("id") == selectedAssetId }
    val selectedMetrics = selectedAsset?.optJSONArray("metrics")?.objects().orEmpty()
    val selectedMetric = selectedMetrics.firstOrNull { it.optString("id") == readingMetricId } ?: selectedMetrics.firstOrNull()
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        when (screen) {
            AppScreen.Overview -> {
                item { Text("Live operations", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold) }
                item { Text("Live readings and work across your company site.", color = Muted, fontSize = 12.sp) }
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        MetricCard("Equipment", dashboard.optInt("activeEquipment").toString(), "${dashboard.optInt("operational")} operational", Modifier.weight(1f))
                        MetricCard("Open work", dashboard.optInt("openRequests").toString(), "Shared requests", Modifier.weight(1f))
                    }
                }
                val health = if (dashboard.optInt("activeEquipment") == 0) 0 else dashboard.optInt("operational") * 100 / dashboard.optInt("activeEquipment")
                item { InfoCard("Operational health", "$health%", "${dashboard.optInt("activeAlerts")} active alerts") }
                item { Text("Latest readings", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold) }
                items(dashboard.getJSONArrayOrEmpty("recentReadings").objects()) { reading ->
                    InfoCard(
                        reading.optString("asset"),
                        "${reading.opt("value")} ${reading.optString("unit")}",
                        "${reading.optString("metric")} · ${reading.optString("recordedAt")}",
                    )
                }
                item { Text("Recent maintenance requests", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold) }
                items(orders.take(4)) { order -> WorkOrderCard(order, onAdvanceOrder) }
                item { PrimaryButton("＋  New maintenance request", onCreateOrder) }
            }
            AppScreen.Assets -> {
                item { SectionTitle("Assets", "Equipment across your facility") }
                items(assets) { asset ->
                    val name = asset.optString("name")
                    val location = asset.optString("location")
                    val status = asset.optString("status")
                    Card(onClick = { onOpenDetail(asset.optString("id")) }, colors = CardDefaults.cardColors(containerColor = CardBlue), shape = RoundedCornerShape(18.dp)) {
                        Column(Modifier.fillMaxWidth().padding(16.dp)) {
                            Text(name, color = Ink, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                            Text("${asset.optString("category")} · $location", color = Ink.copy(alpha = 0.7f), fontSize = 12.sp, modifier = Modifier.padding(top = 5.dp))
                            Text(status, color = if (status != "Operational") Color(0xFF8F4555) else Teal, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 9.dp))
                            asset.optJSONArray("metrics")?.objects()?.forEach { metric ->
                                val latest = metric.optJSONObject("latest")
                                Text(
                                    "${metric.optString("name")}: ${latest?.optDouble("value")?.toString() ?: "—"} ${metric.optString("unit")}",
                                    color = Ink.copy(alpha = 0.75f),
                                    fontSize = 10.sp,
                                    modifier = Modifier.padding(top = 4.dp),
                                )
                            }
                        }
                    }
                }
            }
            AppScreen.AssetDetail -> {
                item { SectionTitle(selectedAsset?.optString("name") ?: "Equipment", selectedAsset?.optString("location") ?: "Select equipment from the inventory") }
                item { InfoCard("Equipment status", selectedAsset?.optString("status") ?: "Unavailable", selectedAsset?.optString("category") ?: "") }
                items(selectedMetrics) { metric ->
                    val latest = metric.optJSONObject("latest")
                    InfoCard(
                        metric.optString("name"),
                        "${latest?.optDouble("value")?.toString() ?: "No reading"} ${metric.optString("unit")}",
                        "Limits: ${metric.opt("lowThreshold")} to ${metric.opt("highThreshold")} ${metric.optString("unit")}",
                    )
                }
                if (selectedMetrics.isNotEmpty()) {
                    item {
                        Row(modifier = Modifier.horizontalScroll(rememberScrollState())) {
                            selectedMetrics.forEach { metric ->
                                TextButton(onClick = { readingMetricId = metric.optString("id") }) {
                                    Text(
                                        metric.optString("name"),
                                        color = if (selectedMetric?.optString("id") == metric.optString("id")) Teal else Muted,
                                    )
                                }
                            }
                        }
                    }
                    item {
                        OutlinedTextField(
                            value = readingValue,
                            onValueChange = { readingValue = it },
                            label = { Text("Manual reading (${selectedMetric?.optString("unit") ?: ""})") },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    item {
                        PrimaryButton("Save reading", onClick = {
                            val value = readingValue.toDoubleOrNull()
                            if (value != null && selectedMetric != null) {
                                onRecordReading(selectedMetric.optString("id"), value)
                                readingValue = ""
                            }
                        })
                    }
                }
                item { PrimaryButton("Create maintenance request", onCreateOrder) }
            }
            AppScreen.Alerts -> {
                item { SectionTitle("Alerts", "Live readings outside configured limits") }
                items(alerts) { alert ->
                    AlertCard(
                        "${alert.optString("metric")} · ${alert.optString("asset")}",
                        alert.optString("severity"),
                        "${alert.optString("message")} Value ${alert.opt("value")} ${alert.optString("unit")}; limit ${alert.opt("threshold")} ${alert.optString("unit")}.",
                    )
                }
                if (alerts.isEmpty()) item { InfoCard("No active alerts", "All latest readings are within limits", "New alerts appear as readings update.") }
            }
            AppScreen.WorkOrders -> {
                item { SectionTitle("Maintenance requests", "Shared request lifecycle") }
                items(orders) { order -> WorkOrderCard(order, onAdvanceOrder) }
                item { PrimaryButton("＋  New maintenance request", onCreateOrder) }
            }
            AppScreen.WorkOrderDetail -> {
                val order = orders.firstOrNull()
                item { SectionTitle(order?.optString("title") ?: "Maintenance request", order?.optString("asset") ?: "No selected request") }
                item { InfoCard("Status", order?.optString("status") ?: "Unavailable", "Requested by ${order?.optString("requestedBy") ?: "—"}") }
                item { InfoCard("Description", order?.optString("description") ?: "—", "Assigned to ${order?.optString("assignedTo") ?: "Unassigned"}") }
                if (order != null && order.optString("status") != "Completed") item { PrimaryButton("Advance request status", { onAdvanceOrder(order) }) }
                item { PrimaryButton("Create another request", onCreateOrder) }
            }
            AppScreen.Notifications -> {
                item { SectionTitle("Notifications", "Recent updates for your workspace") }
                items(alerts) { alert -> InfoCard(alert.optString("metric"), alert.optString("asset"), alert.optString("message")) }
                items(orders.take(5)) { order -> InfoCard(order.optString("title"), order.optString("status"), order.optString("asset")) }
            }
            AppScreen.ProfileSettings -> {
                item { SectionTitle("Profile settings", "Manage your account and preferences") }
                item { InfoCard("Company workspace", companyName, dashboard.optJSONObject("site")?.optString("name") ?: "Site") }
                item { InfoCard("Live metrics", dashboard.optInt("activeEquipment").toString(), "${dashboard.optInt("activeAlerts")} active alerts") }
                item { PrimaryButton("Sign out", onSignOut) }
            }
        }
        item { Spacer(Modifier.height(12.dp)) }
    }
}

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
private fun WorkOrderCard(order: JSONObject, onAdvance: (JSONObject) -> Unit) {
    val status = order.optString("status")
    Card(
        colors = CardDefaults.cardColors(containerColor = CardBlue),
        shape = RoundedCornerShape(18.dp),
    ) {
        Column(Modifier.fillMaxWidth().padding(16.dp)) {
            Text(order.optString("title"), color = Ink, fontSize = 15.sp, fontWeight = FontWeight.Bold)
            Text("${order.optString("asset")} · ${order.optString("assignedTo", "Unassigned")}", color = Ink.copy(alpha = 0.72f), fontSize = 11.sp, modifier = Modifier.padding(top = 5.dp))
            Text(status, color = if (status == "Submitted") Color(0xFF944B5B) else Teal, fontSize = 11.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 11.dp))
            if (status != "Completed") {
                TextButton(onClick = { onAdvance(order) }) {
                    Text(if (status == "Submitted") "Assign" else if (status == "Assigned") "Start" else "Complete", color = Teal)
                }
            }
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
