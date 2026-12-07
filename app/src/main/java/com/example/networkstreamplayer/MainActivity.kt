package com.example.networkstreamplayer

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import com.example.networkstreamplayer.ui.screens.HomeScreen
import com.example.networkstreamplayer.ui.screens.PlayerScreen
import com.example.networkstreamplayer.ui.screens.SettingsScreen
import com.example.networkstreamplayer.ui.theme.NetworkStreamPlayerTheme

sealed class Screen {
    object Home : Screen()
    data class Player(val url: String) : Screen()
    object Settings : Screen()
}

class MainActivity : ComponentActivity() {

    // Activity-level state so a link opened from another app (onNewIntent) can switch screens
    private var currentScreen by mutableStateOf<Screen>(Screen.Home)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) openFromIntent(intent)

        setContent {
            NetworkStreamPlayerTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    when (val screen = currentScreen) {
                        is Screen.Home -> {
                            HomeScreen(
                                onPlayStream = { url -> currentScreen = Screen.Player(url) },
                                onOpenFile = { path -> currentScreen = Screen.Player(path) },
                                onOpenSettings = { currentScreen = Screen.Settings }
                            )
                        }
                        is Screen.Player -> {
                            PlayerScreen(
                                url = screen.url,
                                onBack = { currentScreen = Screen.Home }
                            )
                        }
                        is Screen.Settings -> {
                            BackHandler { currentScreen = Screen.Home }
                            SettingsScreen(
                                onBack = { currentScreen = Screen.Home }
                            )
                        }
                    }
                }
            }
        }
    }

    // launchMode=singleTop: a second link arrives here instead of onCreate
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        openFromIntent(intent)
    }

    /** "Open with" / browser links (http, https, rtsp, video files) from the manifest filters. */
    private fun openFromIntent(intent: Intent?) {
        if (intent?.action != Intent.ACTION_VIEW) return
        val data = intent.data ?: return
        currentScreen = Screen.Player(data.toString())
    }
}
