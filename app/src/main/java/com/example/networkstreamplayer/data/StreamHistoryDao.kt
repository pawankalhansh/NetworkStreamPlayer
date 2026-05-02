package com.example.networkstreamplayer.data

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface StreamHistoryDao {
    @Query("SELECT * FROM stream_history ORDER BY timestamp DESC LIMIT 50")
    fun getRecentStreams(): Flow<List<StreamHistory>>

    @Insert
    suspend fun insert(stream: StreamHistory)

    @Query("DELETE FROM stream_history")
    suspend fun clearAll()

    @Query("DELETE FROM stream_history WHERE id = :id")
    suspend fun deleteById(id: Long)
}
