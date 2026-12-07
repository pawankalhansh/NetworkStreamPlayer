package com.example.networkstreamplayer.player

import android.content.Context
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaLibraryService
import androidx.media3.common.Player as ExoPlayer
import java.util.UUID

class MediaSessionManager(private val context: Context) {

    private var mediaSession: MediaSession? = null

    fun createSession(player: ExoPlayer): MediaSession {
        // Unique ID: Media3 allows one live session per ID, and a second activity
        // instance (e.g. "Open with" from another app's task) may have its own player.
        mediaSession = MediaSession.Builder(context, player)
            .setId(UUID.randomUUID().toString())
            .build()
        return mediaSession!!
    }

    fun updatePlayer(player: ExoPlayer) {
        mediaSession?.player = player
    }

    fun release() {
        mediaSession?.release()
        mediaSession = null
    }
}
