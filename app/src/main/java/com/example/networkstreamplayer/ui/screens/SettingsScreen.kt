package com.example.networkstreamplayer.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.networkstreamplayer.data.AppDatabase
import com.example.networkstreamplayer.utils.PreferencesKeys
import com.example.networkstreamplayer.utils.PreferencesManager
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(
    onBack: () -> Unit
) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val scope = rememberCoroutineScope()
    val db = (context.applicationContext as com.example.networkstreamplayer.NetworkStreamPlayerApp).database
    val dao = db.streamHistoryDao()
    val prefsManager = remember { PreferencesManager(context) }

    val playbackSpeed by prefsManager.playbackSpeed.collectAsStateWithLifecycle(initialValue = 1.0f)
    val subtitleFontSize by prefsManager.subtitleFontSize.collectAsStateWithLifecycle(initialValue = 16f)
    val backgroundPlayback by prefsManager.backgroundPlayback.collectAsStateWithLifecycle(initialValue = false)

    var showClearHistoryConfirm by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Settings") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Text("←", style = MaterialTheme.typography.titleLarge)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.primary,
                    titleContentColor = MaterialTheme.colorScheme.onPrimary,
                    navigationIconContentColor = MaterialTheme.colorScheme.onPrimary
                )
            )
        }
    ) { paddingValues ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            item {
                Text("Playback", style = MaterialTheme.typography.titleMedium)
            }

            item {
                Column {
                    Text("Default Playback Speed: ${"%.1f".format(playbackSpeed)}x")
                    Slider(
                        value = playbackSpeed,
                        onValueChange = { scope.launch { prefsManager.setPlaybackSpeed(it) } },
                        valueRange = 0.25f..4.0f,
                        steps = 14
                    )
                }
            }

            item {
                Column {
                    Text("Subtitle Font Size: ${subtitleFontSize.toInt()}sp")
                    Slider(
                        value = subtitleFontSize,
                        onValueChange = { scope.launch { prefsManager.setSubtitleFontSize(it) } },
                        valueRange = 10f..30f,
                        steps = 20
                    )
                }
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Background Playback")
                    Switch(
                        checked = backgroundPlayback,
                        onCheckedChange = { scope.launch { prefsManager.setBackgroundPlayback(it) } }
                    )
                }
            }

            item {
                Divider()
            }

            item {
                Text("History", style = MaterialTheme.typography.titleMedium)
            }

            item {
                Button(
                    onClick = { showClearHistoryConfirm = true },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.errorContainer
                    ),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Clear History")
                }
            }
        }
    }

    if (showClearHistoryConfirm) {
        AlertDialog(
            onDismissRequest = { showClearHistoryConfirm = false },
            title = { Text("Clear History") },
            text = { Text("Are you sure you want to clear all stream history?") },
            confirmButton = {
                TextButton(
                    onClick = {
                        scope.launch { dao.clearAll() }
                        showClearHistoryConfirm = false
                    }
                ) { Text("Clear") }
            },
            dismissButton = {
                TextButton(onClick = { showClearHistoryConfirm = false }) { Text("Cancel") }
            }
        )
    }
}
