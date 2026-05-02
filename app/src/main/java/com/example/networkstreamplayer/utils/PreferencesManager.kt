package com.example.networkstreamplayer.utils

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "settings")

object PreferencesKeys {
    val PLAYBACK_SPEED = floatPreferencesKey("playback_speed")
    val SUBTITLE_FONT_SIZE = floatPreferencesKey("subtitle_font_size")
    val BACKGROUND_PLAYBACK = booleanPreferencesKey("background_playback")
}

class PreferencesManager(private val context: Context) {

    suspend fun setPlaybackSpeed(speed: Float) {
        context.dataStore.edit { preferences ->
            preferences[PreferencesKeys.PLAYBACK_SPEED] = speed
        }
    }

    val playbackSpeed: Flow<Float> = context.dataStore.data.map { preferences ->
        preferences[PreferencesKeys.PLAYBACK_SPEED] ?: 1.0f
    }

    suspend fun setSubtitleFontSize(size: Float) {
        context.dataStore.edit { preferences ->
            preferences[PreferencesKeys.SUBTITLE_FONT_SIZE] = size
        }
    }

    val subtitleFontSize: Flow<Float> = context.dataStore.data.map { preferences ->
        preferences[PreferencesKeys.SUBTITLE_FONT_SIZE] ?: 16f
    }

    suspend fun setBackgroundPlayback(enabled: Boolean) {
        context.dataStore.edit { preferences ->
            preferences[PreferencesKeys.BACKGROUND_PLAYBACK] = enabled
        }
    }

    val backgroundPlayback: Flow<Boolean> = context.dataStore.data.map { preferences ->
        preferences[PreferencesKeys.BACKGROUND_PLAYBACK] ?: false
    }

    suspend fun setLastUrl(url: String) {
        context.dataStore.edit { preferences ->
            preferences[PreferencesKeys.LAST_URL] = url
        }
    }

    val lastUrl: Flow<String?> = context.dataStore.data.map { preferences ->
        preferences[PreferencesKeys.LAST_URL]
    }

    private val PreferencesKeys.LAST_URL get() = stringPreferencesKey("last_url")
}
