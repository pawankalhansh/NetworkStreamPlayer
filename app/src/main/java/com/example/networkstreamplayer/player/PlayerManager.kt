package com.example.networkstreamplayer.player

import android.content.Context
import android.net.Uri
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.util.UnstableApi
import androidx.media3.common.util.Util
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.dash.DashMediaSource
import androidx.media3.exoplayer.hls.HlsMediaSource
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

    /**
     * @param drmUuid scheme, e.g. [C.WIDEVINE_UUID] or [C.CLEARKEY_UUID]
     * @param drmLicenseUrl license server the player asks for keys
     */
    fun prepareMedia(
        url: String,
        drmUuid: UUID? = null,
        drmLicenseUrl: String? = null,
        drmHeaders: Map<String, String> = emptyMap()
    ) {
        val player = getPlayer()

        val mediaItemBuilder = MediaItem.Builder().setUri(url)

        if (drmUuid != null && !drmLicenseUrl.isNullOrBlank()) {
            val drmConfiguration = MediaItem.DrmConfiguration.Builder(drmUuid)
                .setLicenseUri(drmLicenseUrl)
                .setLicenseRequestHeaders(drmHeaders)
                .setMultiSession(true)
                .build()
            mediaItemBuilder.setDrmConfiguration(drmConfiguration)
        }

        val mediaItem = mediaItemBuilder.build()
        player.setMediaSource(buildMediaSource(url, mediaItem))
        player.prepare()
    }

    private fun buildMediaSource(url: String, mediaItem: MediaItem): MediaSource {
        val httpFactory = DefaultHttpDataSource.Factory()
            .setUserAgent("NetworkStreamPlayer")
            .setAllowCrossProtocolRedirects(true)
        // handles http(s), content://, file://, and rtmp:// (media3-datasource-rtmp)
        val dataSourceFactory = DefaultDataSource.Factory(context, httpFactory)

        return when (detectType(url)) {
            C.CONTENT_TYPE_HLS -> HlsMediaSource.Factory(dataSourceFactory).createMediaSource(mediaItem)
            C.CONTENT_TYPE_DASH -> DashMediaSource.Factory(dataSourceFactory).createMediaSource(mediaItem)
            C.CONTENT_TYPE_SS -> SsMediaSource.Factory(dataSourceFactory).createMediaSource(mediaItem)
            C.CONTENT_TYPE_RTSP -> RtspMediaSource.Factory().createMediaSource(mediaItem)
            else -> ProgressiveMediaSource.Factory(dataSourceFactory).createMediaSource(mediaItem)
        }
    }

    /**
     * Looks at the file extension / scheme first. For extensionless manifest URLs
     * (e.g. .../live/hls/channel1) it falls back to whole path segments or query values
     * named "hls"/"dash", not any "hls"/"dash" substring anywhere in the URL.
     */
    private fun detectType(url: String): Int {
        val uri = Uri.parse(url)
        val type = Util.inferContentType(uri)
        if (type != C.CONTENT_TYPE_OTHER) return type
        // extension hidden in the query string, e.g. ...?file=stream.m3u8
        val lower = url.lowercase()
        when {
            lower.contains(".m3u8") -> return C.CONTENT_TYPE_HLS
            lower.contains(".mpd") -> return C.CONTENT_TYPE_DASH
            lower.contains(".ism/manifest") || lower.endsWith(".ism") -> return C.CONTENT_TYPE_SS
        }
        // Only real progressive files have an extension; don't second-guess those
        val lastSegment = uri.lastPathSegment?.lowercase().orEmpty()
        if (lastSegment.substringAfterLast('.', "") in PROGRESSIVE_EXTENSIONS) return C.CONTENT_TYPE_OTHER

        val tokens = uri.pathSegments.map { it.lowercase() } +
            runCatching { uri.queryParameterNames.mapNotNull { uri.getQueryParameter(it)?.lowercase() } }
                .getOrDefault(emptyList())
        return when {
            tokens.any { it == "hls" || it == "m3u8" } -> C.CONTENT_TYPE_HLS
            tokens.any { it == "dash" || it == "mpd" } -> C.CONTENT_TYPE_DASH
            else -> C.CONTENT_TYPE_OTHER
        }
    }

    private companion object {
        val PROGRESSIVE_EXTENSIONS = setOf(
            "mp4", "m4v", "mkv", "webm", "mov", "avi", "ts", "flv", "3gp", "mp3", "m4a", "aac", "ogg", "wav"
        )
    }

    fun setPlaybackSpeed(speed: Float) {
        player?.playbackParameters = PlaybackParameters(speed)
    }

    fun release() {
        player?.release()
        player = null
    }
}
