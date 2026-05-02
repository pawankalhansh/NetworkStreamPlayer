package com.example.networkstreamplayer.ui.screens

import android.app.PictureInPictureParams
import android.content.pm.PackageManager
import android.os.Build
import android.util.Rational
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.media3.ui.PlayerView
import com.example.networkstreamplayer.R
import com.example.networkstreamplayer.player.PlayerManager
import kotlinx.coroutines.launch

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
@Composable
fun PlayerScreen(
    url: String,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val scope = rememberCoroutineScope()

    val playerManager = remember { PlayerManager(context) }
    val player = remember { playerManager.getPlayer() }

    var controlsVisible by remember { mutableStateOf(true) }
    var brightness by remember { mutableFloatStateOf(0.5f) }
    var volume by remember { mutableFloatStateOf(0.5f) }
    var isLocked by remember { mutableStateOf(false) }

    // Setup player
    LaunchedEffect(url) {
        playerManager.prepareMedia(url)
        player.playWhenReady = true
    }

    // Handle lifecycle
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_PAUSE -> {
                    // Handle background playback preference
                }
                Lifecycle.Event.ON_RESUME -> {}
                else -> {}
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    BackHandler {
        onBack()
    }

    Box(
        modifier = Modifier.fillMaxSize()
    ) {
        // Video Player View
        AndroidView(
            factory = { ctx ->
                PlayerView(ctx).apply {
                    setPlayer(player)
                    useController = false
                    setShutterBackgroundColor(android.graphics.Color.BLACK)
                }
            },
            modifier = Modifier.fillMaxSize()
        )

        // Gesture controls (if not locked)
        if (!isLocked) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .pointerInput(Unit) {
                        detectDragGestures(
                            onDrag = { change, dragAmount ->
                                change.consume()
                                val x = change.position.x
                                val width = size.width

                                if (kotlin.math.abs(dragAmount.x) > kotlin.math.abs(dragAmount.y)) {
                                    // Horizontal swipe - seek
                                    val seekMillis = (dragAmount.x / width * 10000).toLong()
                                    player.seekTo(player.currentPosition + seekMillis)
                                } else {
                                    // Vertical swipe
                                    if (x < width / 2) {
                                        // Left side - brightness
                                        brightness = (brightness + dragAmount.y / size.height).coerceIn(0f, 1f)
                                    } else {
                                        // Right side - volume
                                        volume = (volume - dragAmount.y / size.height).coerceIn(0f, 1f)
                                        player.volume = volume
                                    }
                                }
                            }
                        )
                    }
            )

            // Player Controls Overlay
            if (controlsVisible) {
                PlayerControls(
                    player = player,
                    onBack = onBack,
                    onLockToggle = { isLocked = !isLocked },
                    onPiP = {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            val pipParams = PictureInPictureParams.Builder()
                                .setAspectRatio(Rational(16, 9))
                                .build()
                            (context as? android.app.Activity)?.enterPictureInPictureMode(pipParams)
                        }
                    },
                    modifier = Modifier.fillMaxSize()
                )
            }

            // Tap to toggle controls
            LaunchedEffect(controlsVisible) {
                if (controlsVisible) {
                    kotlinx.coroutines.delay(3000)
                    controlsVisible = false
                }
            }
        }

        // Lock indicator
        if (isLocked) {
            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.Center
            ) {
                IconButton(onClick = { isLocked = false }) {
                    Text("🔒", style = MaterialTheme.typography.headlineLarge)
                }
            }
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            playerManager.release()
        }
    }
}
