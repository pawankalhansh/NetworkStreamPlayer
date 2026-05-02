# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in C:\Users\pawan\OneDrive\Desktop\New Claude project\New Project\NetworkStreamPlayer\build.gradle.kts
#
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.kts.
#
# For more details, see
#   https://developer.android.com/studio/build/shrink-code

# Media3/ExoPlayer
-keep class androidx.media3.** { *; }
-dontwarn androidx.media3.**

# Room
-keep class * extends androidx.room.RoomDatabase
-keep class com.example.networkstreamplayer.data.** { *; }

# DataStore
-keep class androidx.datastore.** { *; }

# Compose
-keep class androidx.compose.** { *; }
-keep class kotlinx.coroutines.** { *; }
