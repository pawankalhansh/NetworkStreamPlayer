package com.example.networkstreamplayer

import android.app.Application
import com.example.networkstreamplayer.data.AppDatabase

class NetworkStreamPlayerApp : Application() {
    val database: AppDatabase by lazy {
        AppDatabase.getInstance(this)
    }
}
