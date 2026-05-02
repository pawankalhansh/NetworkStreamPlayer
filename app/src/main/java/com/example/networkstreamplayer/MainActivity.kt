package com.example.networkstreamplayer

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.lifecycle.viewmodel.compose.viewModel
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

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        setContent {
            NetworkStreamPlayerTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    var currentScreen by remember { mutableStateOf<Screen>(Screen.Home) }

                    when (val screen = currentScreen) {
                        is Screen.Home -> {
                            HomeScreen(
                                onPlayStream = { url ->
                                    currentScreen = Screen.Player(url)
                                },
                                onOpenFile = { path ->
                                    currentScreen = Screen.Player(path)
                                }
                            )
                        }
                        is Screen.Player -> {
                            PlayerScreen(
                                url = screen.url,
                                onBack = { currentScreen = Screen.Home }
                            )
                        }
                        is Screen.Settings -> {
                            SettingsScreen(
                                onBack = { currentScreen = Screen.Home }
                            )
                        }
                    }
                }
            }
        }
    }
}
