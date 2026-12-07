package com.example.networkstreamplayer.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.networkstreamplayer.data.AppDatabase
import com.example.networkstreamplayer.data.StreamHistory
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    onPlayStream: (String) -> Unit,
    onOpenFile: (String) -> Unit,
    onOpenSettings: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val db = (context.applicationContext as com.example.networkstreamplayer.NetworkStreamPlayerApp).database
    val dao = db.streamHistoryDao()

    var url by remember { mutableStateOf("") }
    val recentStreams by dao.getRecentStreams().collectAsStateWithLifecycle(initialValue = emptyList())
    val focusRequester = remember { FocusRequester() }

    // Same action for the Play button and the keyboard "Go" key, so both save history
    fun playUrl() {
        val u = url.trim()
        if (u.isBlank()) return
        onPlayStream(u)
        scope.launch {
            dao.insert(StreamHistory(url = u, title = u.take(50)))
        }
    }

    // OpenDocument + persistable permission, so the file still opens later from Recent Streams
    val filePickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        uri?.let {
            try {
                context.contentResolver.takePersistableUriPermission(it, Intent.FLAG_GRANT_READ_URI_PERMISSION)
            } catch (e: SecurityException) {
                // provider doesn't offer lasting access; it still plays now
            }
            val path = it.toString()
            onOpenFile(path)
            scope.launch {
                dao.insert(StreamHistory(url = path, title = "File: ${it.lastPathSegment ?: "video"}"))
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Network Stream Player") },
                actions = {
                    IconButton(onClick = onOpenSettings) {
                        Text("⚙", style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onPrimary)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.primary,
                    titleContentColor = MaterialTheme.colorScheme.onPrimary
                )
            )
        }
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // URL Input Section
            Text("Stream URL", style = MaterialTheme.typography.titleMedium)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = url,
                    onValueChange = { url = it },
                    label = { Text("Enter stream URL (HLS, DASH, RTMP...)") },
                    modifier = Modifier
                        .weight(1f)
                        .focusRequester(focusRequester),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Go),
                    keyboardActions = KeyboardActions(onGo = { playUrl() }),
                    singleLine = true
                )
            }
            Button(
                onClick = { playUrl() },
                modifier = Modifier.fillMaxWidth(),
                enabled = url.isNotBlank()
            ) {
                Text("Play Stream")
            }

            // File Picker
            Button(
                onClick = { filePickerLauncher.launch(arrayOf("video/*")) },
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.secondaryContainer
                )
            ) {
                Text("Open Local Video File")
            }

            // Recent Streams
            Text("Recent Streams", style = MaterialTheme.typography.titleMedium)
            if (recentStreams.isEmpty()) {
                Box(
                    modifier = Modifier.fillMaxWidth().padding(32.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text("No recent streams", style = MaterialTheme.typography.bodyMedium)
                }
            } else {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(recentStreams) { stream ->
                        Card(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    onPlayStream(stream.url)
                                }
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp)
                            ) {
                                Text(
                                    text = stream.title,
                                    style = MaterialTheme.typography.bodyLarge
                                )
                                Text(
                                    text = stream.url,
                                    style = MaterialTheme.typography.bodySmall,
                                    maxLines = 1
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
