# NetworkStreamPlayer

A modern Android video player app built with Kotlin and Jetpack Compose, featuring full streaming protocol support, gesture controls, and Picture-in-Picture mode.

## Features

### Home Screen
- URL/stream input field supporting DASH, HLS, RTMP, RTSP, and SmoothStreaming
- Recent streams history with Room database persistence
- File picker for local video files
- Material 3 UI with orange accent color

### Player Screen
- Full-screen video playback using ExoPlayer (AndroidX Media3)
- **Gesture Controls:**
  - Swipe left/right = Seek
  - Swipe up/down on left side = Brightness
  - Swipe up/down on right side = Volume
- Custom playback controls overlay (play/pause, seek bar, forward/rewind 10s)
- Video track selection (resolution switching)
- Audio track selection
- Subtitle/caption track selection
- Picture-in-Picture (PiP) mode support
- Lock screen controls via MediaSession

### Supported Formats
- **Containers:** MP4, MOV, FLV, MKV, WebM, Ogg, MPEG
- **Video Codecs:** H.264, H.265 HEVC, VP8, VP9, AV1
- **Audio Codecs:** AAC, MP3, AC-3, E-AC-3, DTS, FLAC, Opus
- **Streaming:** HLS, DASH, SmoothStreaming, RTMP, RTSP

### DRM Support
- Widevine
- ClearKey

### Settings
- Default playback speed (0.25x - 4.0x)
- Subtitle font size adjustment
- Background playback toggle
- Clear history option

## Tech Stack

- **Language:** Kotlin
- **UI:** Jetpack Compose (Material 3)
- **Media:** AndroidX Media3 (ExoPlayer)
- **Min SDK:** 21
- **Target SDK:** 34
- **Build:** Gradle (Kotlin DSL)

## Project Structure

```
NetworkStreamPlayer/
├── app/
│   ├── src/main/
│   │   ├── java/com/example/networkstreamplayer/
│   │   │   ├── MainActivity.kt
│   │   │   ├── NetworkStreamPlayerApp.kt
│   │   │   ├── data/
│   │   │   │   ├── StreamHistory.kt
│   │   │   │   ├── StreamHistoryDao.kt
│   │   │   │   └── AppDatabase.kt
│   │   │   ├── ui/
│   │   │   │   ├── theme/
│   │   │   │   │   ├── Color.kt
│   │   │   │   │   ├── Theme.kt
│   │   │   │   │   └── Type.kt
│   │   │   │   ├── screens/
│   │   │   │   │   ├── HomeScreen.kt
│   │   │   │   │   ├── PlayerScreen.kt
│   │   │   │   │   └── SettingsScreen.kt
│   │   │   │   └── components/
│   │   │   │       └── PlayerControls.kt
│   │   │   ├── player/
│   │   │   │   ├── PlayerManager.kt
│   │   │   │   └── MediaSessionManager.kt
│   │   │   └── utils/
│   │   │       └── PreferencesManager.kt
│   │   ├── res/
│   │   │   └── AndroidManifest.xml
│   └── build.gradle.kts
├── build.gradle.kts
├── settings.gradle.kts
└── README.md
```

## Build Instructions

### Prerequisites
- Android Studio Hedgehog (2023.1.1) or newer
- JDK 17 or newer
- Android SDK 34

### Steps

1. **Clone or download the project**
   ```bash
   git clone <repository-url>
   cd NetworkStreamPlayer
   ```

2. **Open in Android Studio**
   - Launch Android Studio
   - Select "Open an existing project"
   - Navigate to the `NetworkStreamPlayer` folder

3. **Sync Gradle**
   - Android Studio will prompt to sync Gradle files
   - Click "Sync Now"
   - Wait for dependency downloads to complete

4. **Build the project**
   ```bash
   ./gradlew assembleDebug
   ```
   Or use Android Studio: `Build > Make Project`

5. **Run on device/emulator**
   - Connect an Android device or start an emulator
   - Click the "Run" button in Android Studio
   - Or use: `./gradlew installDebug`

## Dependencies

- `androidx.media3:media3-exoplayer:1.3.1` - Core ExoPlayer
- `androidx.media3:media3-exoplayer-hls:1.3.1` - HLS support
- `androidx.media3:media3-exoplayer-dash:1.3.1` - DASH support
- `androidx.media3:media3-exoplayer-rtsp:1.3.1` - RTSP support
- `androidx.media3:media3-ui:1.3.1` - Player UI components
- `androidx.media3:media3-session:1.3.1` - MediaSession support
- `androidx.room:room-runtime:2.6.1` - Local database
- `androidx.room:room-ktx:2.6.1` - Kotlin extensions for Room
- `androidx.datastore:datastore-preferences:1.0.0` - Settings storage

## Permissions

- `INTERNET` - For streaming online content
- `READ_EXTERNAL_STORAGE` / `READ_MEDIA_VIDEO` - For local file access
- `FOREGROUND_SERVICE` - For background playback
- `PICTURE_IN_PICTURE` - For PiP mode

## Desktop / Browser Version (Chrome & Edge)

**▶ Play in your browser: https://pawankalhansh.github.io/NetworkStreamPlayer/**

The `web/` folder is a browser version of the player. It runs in Chrome or Edge on Windows, macOS and Linux, and can be installed as a desktop app (PWA): open the link and click the install icon in the address bar.

Because the page is served over HTTPS, the browser only plays `https://` streams from it. For `http://` streams, run it locally as shown below.

To run it locally:

```bash
cd web
npm install
npm run dev        # open the printed http://localhost:5173 link in Chrome or Edge
npm run build      # static site in web/dist — host it on any web server (HTTPS needed to install)
npm run preview    # serve the built site locally
```

**Install as a desktop app:** open the site in Chrome or Edge and click the install icon in the address bar (Edge: ⋯ → Apps → Install). The installed app gets its own window and Start-menu entry, and shows up under "Open with" for .mp4, .mkv, .webm, .mov and .ogv files.

**Features:** HLS (hls.js), DASH (dash.js), MP4/WebM/MKV, local files (button, drag-and-drop or "Open with"), recent streams, quality/audio/subtitle selection, speed, Picture-in-Picture, full screen, media keys, keep screen awake while playing, and the same Settings as the Android app. A link like `https://<your site>/?url=<stream URL>` starts playing right away.

**Keyboard:** Space/K play-pause · ←/→ or J/L ±10 s · ↑/↓ volume · M mute · F full screen · P PiP · 0–9 jump to 0–90% · Esc back. Double-click toggles full screen; the mouse wheel changes volume.

**Limits of a browser player:**
- The stream server must allow cross-origin requests (CORS), or the browser blocks it. Streams that play in the Android app may fail here for that reason.
- RTSP, RTMP and Smooth Streaming can't play in a browser.
- An HTTPS page can't load `http://` streams (mixed content); use `npm run dev` locally or serve the site over HTTP for those.
- Codec support depends on the browser (for example HEVC/H.265 and AC-3 audio vary by system). DRM streams aren't supported.

## License

MIT License

## Disclaimer

This application is for educational and personal use. Respect copyright and terms of service when streaming content.
