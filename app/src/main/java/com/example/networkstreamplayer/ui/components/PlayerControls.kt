package com.example.networkstreamplayer.ui.components

import android.util.Log
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.media3.common.C
import androidx.media3.common.Player
import androidx.media3.common.Tracks
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlin.math.max
import kotlin.math.min

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
@Composable
fun PlayerControls(
    player: Player,
    onBack: () -> Unit,
    onLockToggle: () -> Unit,
    onPiP: () -> Unit,
    modifier: Modifier = Modifier
) {
    var showTracks by remember { mutableStateOf(false) }
    var trackType by remember { mutableStateOf(TrackType.VIDEO) }

    val currentPosition = remember { mutableLongStateOf(0L) }
    val duration = remember { mutableLongStateOf(0L) }

    LaunchedEffect(player) {
        while (isActive) {
            currentPosition.longValue = player.currentPosition
            duration.longValue = player.duration.coerceAtLeast(0L)
            delay(500)
        }
    }

    Box(modifier = modifier.fillMaxSize()) {
        // Top bar
        Surface(
            modifier = Modifier.fillMaxWidth(),
            color = Color.Black.copy(alpha = 0.6f)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onBack) {
                    Text("←", color = Color.White, style = MaterialTheme.typography.titleLarge)
                }
                Row {
                    IconButton(onClick = onLockToggle) {
                        Text("🔓", color = Color.White)
                    }
                    IconButton(onClick = { showTracks = true }) {
                        Text("⚙", color = Color.White)
                    }
                    IconButton(onClick = onPiP) {
                        Text("📌", color = Color.White)
                    }
                }
            }
        }

        // Center controls
        Row(
            modifier = Modifier.align(Alignment.Center),
            horizontalArrangement = Arrangement.spacedBy(32.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(
                onClick = { player.seekTo(max(0, player.currentPosition - 10000)) },
                modifier = Modifier.size(56.dp)
            ) {
                Text("⏪", color = Color.White, style = MaterialTheme.typography.headlineMedium)
            }

            IconButton(
                onClick = {
                    if (player.isPlaying) player.pause() else player.play()
                },
                modifier = Modifier.size(72.dp)
            ) {
                Text(
                    if (player.isPlaying) "⏸" else "▶",
                    color = Color.White,
                    style = MaterialTheme.typography.displaySmall
                )
            }

            IconButton(
                onClick = { player.seekTo(min(player.duration, player.currentPosition + 10000)) },
                modifier = Modifier.size(56.dp)
            ) {
                Text("⏩", color = Color.White, style = MaterialTheme.typography.headlineMedium)
            }
        }

        // Bottom controls - seek bar and time
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.BottomCenter),
            color = Color.Black.copy(alpha = 0.6f)
        ) {
            Column(
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
            ) {
                Slider(
                    value = if (duration.longValue > 0) currentPosition.longValue.toFloat() / duration.longValue else 0f,
                    onValueChange = { ratio ->
                        player.seekTo((ratio * duration.longValue).toLong())
                    },
                    modifier = Modifier.fillMaxWidth(),
                    colors = SliderDefaults.colors(
                        thumbColor = MaterialTheme.colorScheme.primary,
                        activeTrackColor = MaterialTheme.colorScheme.primary
                    )
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        formatTime(currentPosition.longValue),
                        color = Color.White,
                        style = MaterialTheme.typography.bodySmall
                    )
                    Text(
                        formatTime(duration.longValue),
                        color = Color.White,
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        }

        // Track Selection Dialog
        if (showTracks) {
            TrackSelectionDialog(
                player = player,
                onDismiss = { showTracks = false }
            )
        }
    }
}

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
@Composable
fun TrackSelectionDialog(
    player: Player,
    onDismiss: () -> Unit
) {
    val tracks = player.currentTracks
    val videoFormats = remember { mutableListOf<androidx.media3.common.Format>() }
    val audioFormats = remember { mutableListOf<androidx.media3.common.Format>() }
    val textFormats = remember { mutableListOf<androidx.media3.common.Format>() }

    LaunchedEffect(tracks) {
        videoFormats.clear()
        audioFormats.clear()
        textFormats.clear()
        for (trackGroup in tracks.groups) {
            val format = trackGroup.getTrackFormat(0)
            when (trackGroup.type) {
                C.TRACK_TYPE_VIDEO -> videoFormats.add(format)
                C.TRACK_TYPE_AUDIO -> audioFormats.add(format)
                C.TRACK_TYPE_TEXT -> textFormats.add(format)
            }
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Select Track") },
        text = {
            Column {
                Text("Video Tracks (${videoFormats.size})", style = MaterialTheme.typography.titleSmall)
                videoFormats.forEachIndexed { index, format ->
                    Text("${format.label ?: "Track $index"} - ${format.width}x${format.height}")
                }
                Spacer(modifier = Modifier.height(8.dp))
                Text("Audio Tracks (${audioFormats.size})", style = MaterialTheme.typography.titleSmall)
                audioFormats.forEachIndexed { index, format ->
                    Text("${format.label ?: "Track $index"} - ${format.sampleMimeType}")
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Close") }
        }
    )
}

fun formatTime(ms: Long): String {
    val totalSeconds = ms / 1000
    val hours = totalSeconds / 3600
    val minutes = (totalSeconds % 3600) / 60
    val seconds = totalSeconds % 60
    return if (hours > 0) {
        String.format("%d:%02d:%02d", hours, minutes, seconds)
    } else {
        String.format("%02d:%02d", minutes, seconds)
    }
}

enum class TrackType { VIDEO, AUDIO, TEXT }
