# Music Listener V13 — Personalization & audio
Offline Android music player by Muhammad Hamza Maqsood. Proudly made in Pakistan.

This update is based on Music Listener V12. The Android package ID (com.loopbox.player), IndexedDB database and .hamzamusic backup format are unchanged. Set the app name to Music Listener consistently, including the About section. Backup before changing signing keys or uninstalling the previous app.

## V13 changes
- First launch asks for a personal display name and custom library title (optional). The name appears on following splash screens and in the header; change either in Settings > Edit name & library. The Android app name remains Music Listener. Preferences are local to the device.
- Settings and playback Tools both offer Audio controls: volume, three-band EQ (bass/midrange/treble), stereo balance, optional level compression, six presets and reset. Web Audio processing is opt-in; normal direct playback remains the default. Settings are saved, original audio is unchanged, and effects require a compatible WebView. Actual audio quality, background playback with DSP, and balance are device-dependent; if effects cause playback problems, disable effects and restart the app.
- 12 cover styles, including floating, soft pulse, gallery frame, cassette, orbit glow, polaroid and slow rock. Motion stops while paused or hidden and respects reduced-motion preferences.
- The mini-player is hidden on every cold launch and only appears after selecting a song. It has a smaller footprint; full-screen controls and tools remain available. Last position may be resumed when the same song is explicitly selected.
- Swiping the app out of Android Recents stops its media service, releases the session, cancels its notification, and stops the WebView player when available. Pressing Home or locking the screen still permits background playback. Android/OEM media history or resumption UI may behave differently; test on the target phone.
- V12 Add, theme/icon, storage, privacy and release build improvements are retained.

## V12 fixes retained
- **Add** now launches the normal Android audio selection screen directly, with no automatic MediaStore scan or audio permission request. Multiple files can be selected. Duplicate checking is retained. Optional **Scan phone** under the library is separate, requests access only when selected, and limits scans to the newest 1,000 files and visible results to 200. If a file is missing from the picker, try Scan phone. Unsupported files or failed imports report an error rather than blocking the rest of the batch.
- Header action buttons wrap into their own full-width row, including a labeled Settings button. Dialogs fit the available viewport and scroll. Android 15+ edge-to-edge insets are handled by Capacitor.
- Theme previews update in-app immediately. Select **Apply theme & icon** to change the Android launcher entry once, avoiding alias toggles during startup and other setting changes. All nine icon variants now include adaptive Android icons; Android launcher caches may still need to refresh. The notification opens the real activity instead of a launcher alias.
- Release R8 remains enabled, but native app and Capacitor bridge classes are kept intact to reduce reflection-related release failures. JavaScript minification and other hardening remain.
- Tested with JavaScript regression tests, Android generation, minified release JS tests, and resource validation. The actual Android APK was not built or run here; after producing it via GitHub, test Add, all settings, launcher icon, and playback on your phone. If a crash persists, capture adb logcat (AndroidRuntime) and report Android model/version.

## Retained features
- New friendly headphone/smile mark, based on the supplied visual reference. Nine palettes and launcher icon variants: Lime (new-install default), Midnight, AMOLED, Purple, Ocean, Forest, Sunset, Rose and Daylight. Existing saved color theme is preserved. Some launchers delay or require refreshing their icons.
- Dedicated MP3 Converter shortcut at the top, with system video picker, quality choices (128/192/320 kbps), progress and local gallery sharing. Only user-selected unencrypted media is accepted. 100 MB / 15 minute limit; mono or stereo; supported Android codecs only. No URL downloader or streaming-media extraction. Android 10+ saves an MP3 to Music/Music Listener as well as the app library. Original media unchanged.
- Playback Tools > Artwork & motion: Classic, Round, Spinning vinyl, Breathing cover, Gentle sway, Floating cover, Soft pulse, Gallery frame, Retro cassette, Orbit glow, Polaroid and Slow rock. Existing playback bars, artwork tint, favorites, playlists, artist/album browsing, smart playlists, backup, direct file sharing, stats, speeds, loop controls, sleep timer and notification controls retained.
- About and privacy information available in the top quick actions.
- Initial library rendering limited to 80 songs, Show More for the rest. Search and playback queue still include all matching tracks. Artwork cache cleaned on re-render; capture-based visualizer is capped near 30 FPS and suspended when not needed. Reduced-motion preference supported. Old signature font and old icon removed. Native conversion decodes via a temporary PCM file and encodes in a worker (it is still memory-intensive for very large video/audio inputs). Shared audio bridge has a 200 MB limit, shared archives 512 MB; use in-app file picker for larger backups.
- Release R8 shrinking (native bridge preserved), resource shrinking, Terser minification of generated web assets, no sourcemaps, WebView debugging disabled, local virtual-origin CSP, mixed content/file URL access disabled, private storage and providers, no cleartext traffic, Android auto backup disabled in favor of explicit exports. Read-only video picker/share URIs only. No analytics, accounts, ads, API keys or external media downloader. Internet manifest permission is retained for Capacitor's local virtual WebView origin; no app network-download feature.
- Target/compile SDK 36, AGP 8.10.1, Gradle wrapper 8.11.1, Java 21, Android min SDK 23.

## Build in GitHub (private repository recommended!)
1. Extract the ZIP and upload all files at your repository root, including hidden .github/.
2. Open Actions > Build Music Listener APK > Run workflow. A push to main/master also triggers this.
3. Once successful, download the Music-Listener-Release artifact.
4. Without signing secrets: Music-Listener-Test.apk is a release-optimized, non-debuggable APK signed with a newly generated temporary test key. It is for sideload testing only; it cannot update apps signed with a different key. Music-Listener-Unsigned.aab is not ready to submit.
5. For production (and stable upgrades), create your private upload key locally and store these repository Actions secrets, never commit them:
   - LISTENER_KEYSTORE_BASE64 — base64 of your own upload keystore file
   - LISTENER_STORE_PASSWORD
   - LISTENER_KEY_ALIAS
   - LISTENER_KEY_PASSWORD
   The workflow then produces Music-Listener.apk and Music-Listener.aab signed with your supplied key. Google Play uses its own app signing key for distribution when enrolled in Play App Signing. Keep secure offline backups of your keys and don't use the test key.
6. Never publish the source ZIP or a public repository if you want to keep source private. Any distributed APK can still be inspected/decompiled. R8/minification only increases reverse-engineering effort; no client-side protection makes code impossible to extract. The library plugins retain necessary reflection method names. Do not embed private secrets in an APK.

Workflow path: .github/workflows/build-apk.yml

## Local setup
Node 22+, JDK 21, Android SDK platform 36 + build tools 35.0.0 and 36.0.0:
```sh
npm ci
npm test
npm run android:setup
npm run test:release  # bash / Linux / GitHub Actions
cd android
./gradlew assembleRelease bundleRelease
```
The setup regenerates the Android project, copies native Java resources, stages the pinned LAME encoder and minifies the generated web assets. Editable source is not minified. Re-run setup after changing source; plain cap sync alone would overwrite minified assets.

## Play Store review checklist
- Use a private repository, your own release upload key and Play App Signing. Upload the signed AAB, not the test APK.
- Publish a real privacy policy URL (see PRIVACY-POLICY-DRAFT.md) and complete the Data safety and foreground service declarations accurately. Read media permission is used only for the optional user-triggered device music scan; notification permission for playback controls; optional READ_PHONE_STATE for the existing user-enabled resume-after-call feature. No call logs, SMS, broad all-files permission or background downloader.
- Review all current Play requirements and branding rights. No guarantee of automated review or Play Protect approval.
- Conversion is restricted to local files the user owns or is entitled to convert. No link extraction, DRM circumvention or protected music downloads.
- Distribute LAME/lamejs license notices and corresponding library source from the workflow artifact (lamejs-1.2.1-source.zip), alongside your app or via a public source URL, as appropriate. LGPL-3.0 terms apply to lamejs; the Music Listener application code is separate. The library is unmodified and loaded as a separate worker script.
- Test on real Android 13–16 devices (and older supported devices) before submitting: media permission and file import, playback while locked, Bluetooth/headphone controls, every theme icon, app switching after alias changes, fresh install/reinstall, restore backup, waveform and rotation, reduced motion, video picker and output, unsigned-to-signed upgrade behavior and large library performance. Use Play Console pre-launch reports. Make a backup before removing older app versions.

## Verification
All nine regression suites (including actual LAME encoding of generated silence, mock native bridge and new branding/hardening checks) pass. Android project generation and minified player regression tests pass. XML and ZIP checks pass. No Android SDK or functioning local Chromium binary is available, so actual APK/AAB compilation, real-device native UI, audio DSP and notification dismissal, graphics, memory measurements, and Play Console review remain unverified.

## Third-party notices
Music Listener's MP3 conversion uses LAME / lamejs 1.2.1 (LGPL-3.0; https://lame.sourceforge.net/ and https://github.com/zhuker/lamejs). The encoder is not modified. Font: Manrope (SIL Open Font License). Android bridge: Capacitor (MIT). Full dependency licenses are in their respective packages, encoder notices are copied into the app. Keep library notices and source available to recipients. No copyrighted music bundled.
