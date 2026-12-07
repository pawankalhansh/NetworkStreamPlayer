package com.example.networkstreamplayer.ui.components

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.media3.common.C
import androidx.media3.common.Format
import androidx.media3.common.Player
import androidx.media3.common.Tracks
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive

/**
 * Seek without going below 0 or past the end. Live streams report duration as
 * C.TIME_UNSET (a huge negative number), so don't clamp to it; skip seeking if not seekable.
 */
fun Player.seekClamped(targetMs: Long) {
    if (!isCurrentMediaItemSeekable) return
    val dur = duration
    var t = targetMs.coerceAtLeast(0L)
    if (dur != C.TIME_UNSET && dur > 0) t = t.coerceAtMost(dur)
    seekTo(t)
}

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
@Composable
fun PlayerControls(
    player: Player,
    showTracks: Boolean,
    onShowTracksChange: (Boolean) -> Unit,
    onSeekDragChange: (Boolean) -> Unit,
    onInteraction: () -> Unit,
    onBack: () -> Unit,
    onLockToggle: () -> Unit,
    onPiP: () -> Unit,
    modifier: Modifier = Modifier
) {
    var seekDragging by remember { mutableStateOf(false) }

    val currentPosition = remember { mutableLongStateOf(0L) }
    val duration = remember { mutableLongStateOf(0L) }
    // Compose state, so the play/pause icon redraws when playback changes
    var isPlaying by remember { mutableStateOf(player.isPlaying) }

    DisposableEffect(player) {
        val listener = object : Player.Listener {
            override fun onIsPlayingChanged(playing: Boolean) {
                isPlaying = playing
            }
        }
        player.addListener(listener)
        onDispose { player.removeListener(listener) }
    }

    LaunchedEffect(player) {
        while (isActive) {
            currentPosition.longValue = player.currentPosition
            val d = player.duration
            duration.longValue = if (d == C.TIME_UNSET) 0L else d.coerceAtLeast(0L)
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
                    IconButton(onClick = { onShowTracksChange(true) }) {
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
                onClick = {
                    onInteraction()
                    player.seekClamped(player.currentPosition - 10000)
                },
                modifier = Modifier.size(56.dp)
            ) {
                Text("⏪", color = Color.White, style = MaterialTheme.typography.headlineMedium)
            }

            IconButton(
                onClick = {
                    onInteraction()
                    if (player.isPlaying) player.pause() else player.play()
                },
                modifier = Modifier.size(72.dp)
            ) {
                Text(
                    if (isPlaying) "⏸" else "▶",
                    color = Color.White,
                    style = MaterialTheme.typography.displaySmall
                )
            }

            IconButton(
                onClick = {
                    onInteraction()
                    player.seekClamped(player.currentPosition + 10000)
                },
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
                val hasDuration = duration.longValue > 0
                Slider(
                    value = if (hasDuration) {
                        (currentPosition.longValue.toFloat() / duration.longValue).coerceIn(0f, 1f)
                    } else 0f,
                    onValueChange = { ratio ->
                        if (!seekDragging) {
                            seekDragging = true
                            onSeekDragChange(true)
                        }
                        player.seekClamped((ratio * duration.longValue).toLong())
                    },
                    onValueChangeFinished = {
                        seekDragging = false
                        onSeekDragChange(false)
                    },
                    enabled = hasDuration,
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
                        if (hasDuration) formatTime(duration.longValue) else "LIVE",
                        color = Color.White,
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        }

        if (showTracks) {
            TrackSelectionDialog(
                player = player,
                onDismiss = { onShowTracksChange(false) }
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
    var tracks by remember { mutableStateOf(player.currentTracks) }
    DisposableEffect(player) {
        val listener = object : Player.Listener {
            override fun onTracksChanged(t: Tracks) {
                tracks = t
            }
        }
        player.addListener(listener)
        onDispose { player.removeListener(listener) }
    }

    // derived from state, so the dialog shows the tracks instead of empty lists
    val videoFormats = remember(tracks) { formatsOf(tracks, C.TRACK_TYPE_VIDEO) }
    val audioFormats = remember(tracks) { formatsOf(tracks, C.TRACK_TYPE_AUDIO) }
    val textFormats = remember(tracks) { formatsOf(tracks, C.TRACK_TYPE_TEXT) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Tracks") },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                Text("Video Tracks (${videoFormats.size})", style = MaterialTheme.typography.titleSmall)
                videoFormats.forEachIndexed { index, format ->
                    Text("${format.label ?: "Track ${index + 1}"} - ${format.width}x${format.height}")
                }
                Spacer(modifier = Modifier.height(8.dp))
                Text("Audio Tracks (${audioFormats.size})", style = MaterialTheme.typography.titleSmall)
                audioFormats.forEachIndexed { index, format ->
                    Text("${format.label ?: format.language ?: "Track ${index + 1}"} - ${format.sampleMimeType}")
                }
                Spacer(modifier = Modifier.height(8.dp))
                Text("Subtitle Tracks (${textFormats.size})", style = MaterialTheme.typography.titleSmall)
                textFormats.forEachIndexed { index, format ->
                    Text(format.label ?: format.language ?: "Track ${index + 1}")
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Close") }
        }
    )
}

private fun formatsOf(tracks: Tracks, type: Int): List<Format> =
    tracks.groups.filter { it.type == type }.flatMap { g -> (0 until g.length).map { g.getTrackFormat(it) } }

fun formatTime(ms: Long): String {
    val totalSeconds = ms.coerceAtLeast(0L) / 1000
    val hours = totalSeconds / 3600
    val minutes = (totalSeconds % 3600) / 60
    val seconds = totalSeconds % 60
    return if (hours > 0) {
        String.format("%d:%02d:%02d", hours, minutes, seconds)
    } else {
        String.format("%02d:%02d", minutes, seconds)
    }
}
