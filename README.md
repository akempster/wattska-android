# Wattska Android app

A thin Android app for [Wattska](https://github.com/akempster/wattska), the indoor cycling app you run on your own
server. It opens that server in a WebView and does Bluetooth through Android's own API instead of Chromium's Web Bluetooth.

Why: since an Android 17 update (December 2026), Chrome and Brave on Android can't turn on the Tacx Neo's FE-C
notifications, while native apps can. The web client detects the app and sends its Bluetooth calls through
[`@capacitor-community/bluetooth-le`](https://github.com/capacitor-community/bluetooth-le); everything else is the
normal web client served by the Wattska server. Web updates ship by deploying the server; this APK only changes when
native code or plugins change. The design is in
[docs/native-android.md](https://github.com/akempster/wattska/blob/main/docs/native-android.md).

**You need a Wattska server first**, reachable over https: see
[how to set one up](https://github.com/akempster/wattska#readme). Other phones may do fine with Chrome alone; the app is
only needed where Chrome's Bluetooth lets you down.

## Get the app

1. On the phone, download the APK from the [latest release](https://github.com/akempster/wattska-android/releases/latest).
2. Open it. Android asks you to allow installing from that app, as it isn't from the Play Store.
3. If your server makes its own certificate, [install that on the phone](https://github.com/akempster/wattska/blob/main/docs/deploy.md#https) first.
4. Open Wattska and enter your server's address, such as `https://wattska.home.example.org`.
5. The first time you pair something, allow **Nearby devices**.

It works on Android 7 and later. To update, install the newer APK over the old one: your server and devices are kept.

## What's in it

- Capacitor 8 with `@capacitor-community/bluetooth-le` 8.x.
- `capacitor.config.ts`: the server URL (`server.url`), from `WATTSKA_SHELL_URL` or `local.config.json`. Only that host may load in the app and use the native bridge;
  links to any other host open in the browser.
- `android/app/src/main/java/app/wattska/MainActivity.java`: asks for the server when none is built in, applies the one
  saved in the app, offers **Change server**, and shows a retry/change dialog when the server can't be reached.
- `ThermalPlugin.java`: `Capacitor.Plugins.Thermal.status()` gives the phone's thermal status (0–6, or -1 below
  Android 10) and, on Android 11+, its thermal headroom, so the client can log heat next to the 3D frame rate.
- `www/`: a placeholder page (the real content comes from the server), and the licences of the libraries in the app.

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
  changes: `0.2.17+abc1234`. The APK file name uses `-` in place of `+`. Bump major.minor in `package.json` for a
  bigger release.
- `versionCode` is 1000 + the commit count, so it always rises and a new build installs over an older one.
- Without git, the build uses `package.json`'s version with `+nogit` and versionCode 1000.

### Building your server in (optional)

For your own debug builds you can put your server's address in, so the app doesn't ask. Set it once in `local.config.json` (git-ignored, so your address
stays out of the repo):

```bash
cp local.config.example.json local.config.json
```

Then put your server in it: `{ "serverUrl": "https://wattska.example.org" }`. Every `npm run apk` uses it.

For a one-off build, `WATTSKA_SHELL_URL` takes precedence over the file:

```bash
WATTSKA_SHELL_URL=https://wattska.example.org npm run apk
```

With neither, the app asks for the address when it's first opened. You can change it in the app at any time.

Only `https` is accepted: the client needs a secure page. The path is dropped; the app opens the server's root.

### Release build

A debug build is fine for yourself. A release build is for sharing: it's signed with your own key, and it leaves out the
server in `local.config.json`, so it doesn't give your address away.

Make the key once, outside the repo. It asks for a password:

```bash
mkdir -p ~/keys && keytool -genkeypair -keystore ~/keys/wattska.jks -alias wattska -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Wattska"
```

**Back up the key and its password.** Without them nobody can install an update over the version they have.

Then, in one terminal, type the password (it isn't shown or kept) and build:

```bash
read -rsp "Key password: " WATTSKA_KEYSTORE_PASSWORD && export WATTSKA_KEYSTORE_PASSWORD
```

```bash
WATTSKA_KEYSTORE=~/keys/wattska.jks npm run apk:release
```

`WATTSKA_KEY_ALIAS` (default `wattska`) and `WATTSKA_KEY_PASSWORD` (default: the keystore password) are optional.
A release and a debug build are signed with different keys, so switching between them means uninstalling first.

## Install a build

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

## The app's id

It's `app.wattska`, and must never change: Android would take a new id for a different app, without the first one's
server, devices or rides not yet sent. Builds before 0.2 were called `uk.neutron.trainer` and stay installed beside it
until you remove them. The build also still understands `NEUTRON_*` settings, from when Wattska was called Neutron.

## Known quirks

- Android 17 sometimes returns an empty service list straight after connecting. The web client's adapter
  (`packages/devices/src/bluetooth.ts` in the main repository) waits and rediscovers, up to 5 times.
- Capacitor documents `server.url` as meant for live reload. It works for this sideloaded app; if it ever gets in the
  way, the fallback is bundling the web client into the APK.

## Licence

Copyright © 2026 Alex Kempster and the Wattska contributors. Free software under the
[GNU Affero General Public License, version 3](LICENSE) (AGPL-3.0-only), the same as Wattska itself, and without any
warranty.

The libraries in the app, and their licences, are listed in [www/licences.txt](www/licences.txt). Want to help? See
[CONTRIBUTING.md](CONTRIBUTING.md). Found a security problem? See [SECURITY.md](SECURITY.md).
