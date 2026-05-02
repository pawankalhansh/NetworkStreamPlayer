package com.example.networkstreamplayer.player

import android.content.Context
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaLibraryService
import androidx.media3.common.Player as ExoPlayer

class MediaSessionManager(private val context: Context) {

    private var mediaSession: MediaSession? = null

    fun createSession(player: ExoPlayer): MediaSession {
        mediaSession = MediaSession.Builder(context, player).build()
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
