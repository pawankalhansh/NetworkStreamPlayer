package com.example.networkstreamplayer.player

import android.content.Context
import androidx.media3.common.C
import androidx.media3.common.DrmInitData
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSourceFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.drm.DrmSessionManager
import androidx.media3.exoplayer.drm.HttpMediaDrmCallback
import androidx.media3.exoplayer.drm.LocalMediaDrmCallback
import androidx.media3.exoplayer.hls.HlsMediaSource
import androidx.media3.exoplayer.dash.DashMediaSource
import androidx.media3.exoplayer.rtsp.RtspMediaSource
import androidx.media3.exoplayer.smoothstreaming.SsMediaSource
import androidx.media3.exoplayer.source.MediaSource
import androidx.media3.exoplayer.source.ProgressiveMediaSource
import java.util.UUID

@UnstableApi
class PlayerManager(private val context: Context) {

    private var player: ExoPlayer? = null

    fun getPlayer(): ExoPlayer {
        if (player == null) {
            player = ExoPlayer.Builder(context).build()
        }
        return player!!
    }

    fun prepareMedia(
        url: String,
        drmUuid: UUID? = null,
        drmKey: String? = null
    ) {
        val player = getPlayer()

        val mediaItemBuilder = MediaItem.Builder().setUri(url)

        // Setup DRM if provided
        if (drmUuid != null && drmKey != null) {
            val drmConfiguration = MediaItem.DrmConfiguration.Builder(drmUuid)
                .setKeySetId(drmKey.toByteArray())
                .build()
            mediaItemBuilder.setDrmConfiguration(drmConfiguration)
        }

        val mediaItem = mediaItemBuilder.build()
        val mediaSource = buildMediaSource(url, mediaItem)

        player.setMediaSource(mediaSource)
        player.prepare()
    }

    private fun buildMediaSource(url: String, mediaItem: MediaItem): MediaSource {
        val dataSourceFactory = DefaultDataSourceFactory(context, "NetworkStreamPlayer")

        return when {
            url.contains(".m3u8") || url.contains("hls") -> {
                HlsMediaSource.Factory(dataSourceFactory).createMediaSource(mediaItem)
            }
            url.contains(".mpd") || url.contains("dash") -> {
                DashMediaSource.Factory(dataSourceFactory).createMediaSource(mediaItem)
            }
            url.contains(".ism") || url.contains("smoothstreaming") -> {
                SsMediaSource.Factory(dataSourceFactory).createMediaSource(mediaItem)
            }
            url.startsWith("rtsp://") -> {
                RtspMediaSource.Factory().createMediaSource(mediaItem)
            }
            else -> {
                ProgressiveMediaSource.Factory(dataSourceFactory).createMediaSource(mediaItem)
            }
        }
    }

    fun setPlaybackSpeed(speed: Float) {
        player?.playbackParameters = PlaybackParameters(speed)
    }

    fun seekTo(positionMs: Long) {
        player?.seekTo(positionMs)
    }

    fun release() {
        player?.release()
        player = null
    }
}
