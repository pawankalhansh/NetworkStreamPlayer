package com.example.networkstreamplayer.ui.screens

import android.app.Activity
import android.app.PictureInPictureParams
import android.os.Build
import android.util.Rational
import android.util.TypedValue
import android.view.WindowManager
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.ui.PlayerView
import com.example.networkstreamplayer.player.MediaSessionManager
import com.example.networkstreamplayer.player.PlayerManager
import com.example.networkstreamplayer.ui.components.PlayerControls
import com.example.networkstreamplayer.ui.components.seekClamped
import com.example.networkstreamplayer.utils.PreferencesManager

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
@Composable
fun PlayerScreen(
    url: String,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val activity = context as? Activity
    val lifecycleOwner = LocalLifecycleOwner.current

    val playerManager = remember { PlayerManager(context) }
    val player = remember { playerManager.getPlayer() }
    val sessionManager = remember { MediaSessionManager(context) }
    val prefs = remember { PreferencesManager(context) }

    val playbackSpeed by prefs.playbackSpeed.collectAsStateWithLifecycle(initialValue = 1.0f)
    val subtitleFontSize by prefs.subtitleFontSize.collectAsStateWithLifecycle(initialValue = 16f)
    val backgroundPlayback by prefs.backgroundPlayback.collectAsStateWithLifecycle(initialValue = false)

    var controlsVisible by remember { mutableStateOf(true) }
    var brightness by remember {
        val current = activity?.window?.attributes?.screenBrightness ?: -1f
        mutableFloatStateOf(if (current in 0f..1f) current else 0.5f)
    }
    var brightnessTouched by remember { mutableStateOf(false) }
    var volume by remember { mutableFloatStateOf(player.volume) }
    var isLocked by remember { mutableStateOf(false) }
    var errorText by remember { mutableStateOf<String?>(null) }

    // Setup player
    LaunchedEffect(url) {
        errorText = null
        playerManager.prepareMedia(url)
        player.playWhenReady = true
    }

    // Default speed from Settings
    LaunchedEffect(playbackSpeed) {
        playerManager.setPlaybackSpeed(playbackSpeed)
    }

    // Lock screen / headset / notification controls
    DisposableEffect(player) {
        sessionManager.createSession(player)
        val listener = object : Player.Listener {
            override fun onPlayerError(error: PlaybackException) {
                errorText = "Can't play this stream: ${error.errorCodeName}"
            }
        }
        player.addListener(listener)
        onDispose {
            player.removeListener(listener)
            sessionManager.release()
            playerManager.release()
        }
    }

    // Brightness swipe changes this screen's brightness only; restored when leaving the player
    LaunchedEffect(brightness, brightnessTouched) {
        if (!brightnessTouched) return@LaunchedEffect
        activity?.window?.let { w ->
            val lp = w.attributes
            lp.screenBrightness = brightness.coerceIn(0.01f, 1f)
            w.attributes = lp
        }
    }
    DisposableEffect(activity) {
        activity?.window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        onDispose {
            activity?.window?.let { w ->
                w.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                val lp = w.attributes
                lp.screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
                w.attributes = lp
            }
        }
    }

    // Pause in background unless the user turned on Background Playback (PiP keeps playing)
    val backgroundPlaybackState = rememberUpdatedState(backgroundPlayback)
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_STOP && !backgroundPlaybackState.value) {
                val inPip = Build.VERSION.SDK_INT >= Build.VERSION_CODES.N &&
                    activity?.isInPictureInPictureMode == true
                if (!inPip) player.pause()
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
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black)
    ) {
        AndroidView(
            factory = { ctx ->
                PlayerView(ctx).apply {
                    setPlayer(player)
                    useController = false
                    setShutterBackgroundColor(android.graphics.Color.BLACK)
                }
            },
            update = { view ->
                view.subtitleView?.setFixedTextSize(TypedValue.COMPLEX_UNIT_SP, subtitleFontSize)
            },
            modifier = Modifier.fillMaxSize()
        )

        if (!isLocked) {
            // Gestures: tap shows/hides controls, swipes seek / change brightness / volume
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .pointerInput(Unit) {
                        detectTapGestures(onTap = { controlsVisible = !controlsVisible })
                    }
                    .pointerInput(Unit) {
                        detectDragGestures(
                            onDrag = { change, dragAmount ->
                                change.consume()
                                val x = change.position.x
                                val width = size.width

                                if (kotlin.math.abs(dragAmount.x) > kotlin.math.abs(dragAmount.y)) {
                                    val seekMillis = (dragAmount.x / width * 10000).toLong()
                                    player.seekClamped(player.currentPosition + seekMillis)
                                } else if (x < width / 2) {
                                    // swipe up (negative y) = brighter
                                    brightness = (brightness - dragAmount.y / size.height).coerceIn(0f, 1f)
                                    brightnessTouched = true
                                } else {
                                    volume = (volume - dragAmount.y / size.height).coerceIn(0f, 1f)
                                    player.volume = volume
                                }
                            }
                        )
                    }
            )

            if (controlsVisible) {
                PlayerControls(
                    player = player,
                    onBack = onBack,
                    onLockToggle = { isLocked = true },
                    onPiP = {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            val pipParams = PictureInPictureParams.Builder()
                                .setAspectRatio(Rational(16, 9))
                                .build()
                            activity?.enterPictureInPictureMode(pipParams)
                        }
                    },
                    modifier = Modifier.fillMaxSize()
                )
            }

            // Auto-hide controls 3 s after they appear
            LaunchedEffect(controlsVisible) {
                if (controlsVisible) {
                    kotlinx.coroutines.delay(3000)
                    controlsVisible = false
                }
            }
        }

        errorText?.let { msg ->
            Surface(
                modifier = Modifier
                    .align(Alignment.Center)
                    .padding(24.dp),
                color = Color.Black.copy(alpha = 0.8f),
                shape = MaterialTheme.shapes.medium
            ) {
                Text(msg, color = Color.White, modifier = Modifier.padding(16.dp))
            }
        }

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
}
