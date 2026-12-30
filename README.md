# Wattska Android app

A thin Android app for Wattska (the `neutron/trainer` repo). It opens the Wattska server in a WebView
and does Bluetooth through Android's own API instead of Chromium's Web Bluetooth.

Why: since an Android 17 update (December 2026), Chrome and Brave on Android can't turn on the Tacx Neo's FE-C
notifications, while native apps can. The web client detects the app and sends its Bluetooth calls through
[`@capacitor-community/bluetooth-le`](https://github.com/capacitor-community/bluetooth-le); everything else is the
normal web client served by the Wattska server. Web updates ship by deploying the server; this APK only changes when
native code or plugins change. The design is in `docs/native-android.md` in the trainer repo.

## What's in it

- Capacitor 8 with `@capacitor-community/bluetooth-le` 8.x.
- `capacitor.config.ts`: the server URL (`server.url`), from `WATTSKA_SHELL_URL` or `local.config.json`. Only that host may load in the app and use the native bridge;
  links to any other host open in the browser.
- `android/app/src/main/java/uk/neutron/trainer/MainActivity.java`: applies a server URL saved in the app, offers
  **Change server**, and shows a retry/change dialog when the server can't be reached.
- `ThermalPlugin.java`: `Capacitor.Plugins.Thermal.status()` gives the phone's thermal status (0–6, or -1 below
  Android 10) and, on Android 11+, its thermal headroom, so the client can log heat next to the 3D frame rate.
- `www/`: a placeholder page. The real content comes from the server.

## Build

Needs Node 24, JDK 21 and the Android SDK (platform 36, build-tools 35/36, platform-tools). The script looks for the
SDK in `ANDROID_HOME` or `~/Android/Sdk` and writes `android/local.properties` (git-ignored).

```bash
npm install
```

```bash
npm run apk
```

This runs `cap sync android` and Gradle, and writes `build/wattska-<versionName>-debug.apk`.

Every build gets its own version from git, so nothing needs bumping by hand:

- `versionName` is `package.json`'s major.minor, the commit count and the short hash, with `-dirty` for uncommitted
  changes: `0.1.9+abc1234`. The APK file name uses `-` in place of `+`. Bump major.minor in `package.json` for a
  bigger release.
- `versionCode` is 1000 + the commit count, so it always rises and a new build installs over an older one.
- Without git, the build uses `package.json`'s version with `+nogit` and versionCode 1000.

### Choosing the server at build time

The app opens one server, chosen when you build it. Set it once in `local.config.json` (git-ignored, so your address
stays out of the repo):

```bash
cp local.config.example.json local.config.json
```

Then put your server in it: `{ "serverUrl": "https://wattska.example.org" }`. Every `npm run apk` uses it.

For a one-off build, `WATTSKA_SHELL_URL` takes precedence over the file:

```bash
WATTSKA_SHELL_URL=https://wattska.example.org npm run apk
```

With neither, the app opens the placeholder `https://wattska.home.example.org` and the build prints a warning. You
can still change the server in the app afterwards.

Only `https` is accepted: the client needs a secure page. The path is dropped; the app opens the server's root.

### Release build (optional)

A debug build is fine for sideloading. For a release build, keep a keystore outside the repo and pass it in through
the environment:

```bash
keytool -genkeypair -v -keystore ~/keys/wattska.jks -alias neutron -keyalg RSA -keysize 4096 -validity 10000
```

```bash
WATTSKA_KEYSTORE=~/keys/wattska.jks WATTSKA_KEYSTORE_PASSWORD=… npm run apk:release
```

`WATTSKA_KEY_ALIAS` (default `neutron`) and `WATTSKA_KEY_PASSWORD` (default: the keystore password) are optional.
The `NEUTRON_*` names from before the rename still work; a `WATTSKA_*` setting wins when both are set.
A release and a debug build are signed with different keys, so switching between them means uninstalling first.

## Install

With the phone connected over USB and USB debugging on:

```bash
adb install -r build/wattska-<versionName>-debug.apk
```

Or copy the APK to the phone and open it there (allow installing from that app when Android asks).

On first use of Bluetooth the app asks for **Nearby devices**; allow it. The device picker only lists devices that are
advertising, so give it a few seconds.

## Changing the server in the app

Long-press the Wattska icon and choose **Change server**, enter the address and tap **Save**. The app restarts on the
new server. **Default** goes back to the address the APK was built with. If the server can't be reached when the app
opens, the same dialog appears with **Retry**.

## Debugging

- `adb logcat | grep -i -E "capacitor|bluetooth"` shows the plugin's Bluetooth calls.
- Debug builds allow `chrome://inspect` on the PC to see the web client's console.
- Device traces from the app carry `shell: native` in their header.

## Names kept from Neutron

Wattska was called Neutron. A few names stay as they were, so the app updates in place and keeps its saved server and
anything the web client has stored: the application id, namespace and Java package `uk.neutron.trainer`, the
`neutron-shell` preferences, the **Change server** shortcut's action, the default key alias `neutron`, and the repo
names. A new application id would install as a second app; whether to change it is settled before the Play Store
(NEU-121).

## Known quirks

- Android 17 sometimes returns an empty service list straight after connecting. The web client's adapter
  (`packages/devices/src/bluetooth.ts` in trainer) waits and rediscovers, up to 5 times.
- Capacitor documents `server.url` as meant for live reload. It works for this sideloaded app; if it ever gets in the
  way, the fallback is bundling the web client into the APK.

## Licence

Copyright © 2026 Alex Kempster and the Wattska contributors. Free software under the
[GNU Affero General Public License, version 3](LICENSE) (AGPL-3.0-only), the same as Wattska itself, and without any
warranty.

It is built with Capacitor and its Bluetooth LE plugin (MIT) and AndroidX (Apache 2.0).
