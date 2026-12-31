#!/usr/bin/env node
// Build the APK: cap sync (reads WATTSKA_SHELL_URL), then Gradle. Writes build/wattska-<versionName>[-debug].apk;
// the version comes from git (see android/app/build.gradle).
//   npm run apk               debug build, signed with the local debug key
//   npm run apk:release       release build, signed with WATTSKA_KEYSTORE (see README). It's for sharing, so it
//                             leaves out the server in local.config.json: the app asks for one instead.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const release = process.argv.includes('--release');

// Build settings are WATTSKA_*; the NEUTRON_* names from before the rename still work.
const setting = (name) => process.env[`WATTSKA_${name}`] || process.env[`NEUTRON_${name}`];
const PLACEHOLDER_URL = 'https://wattska.home.example.org'; // as in capacitor.config.ts
const env = release ? { ...process.env, WATTSKA_SHELL_URL: setting('SHELL_URL') || PLACEHOLDER_URL } : process.env;
const run = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: 'inherit', env });

if (release && !setting('KEYSTORE')) {
  console.error('apk:release needs WATTSKA_KEYSTORE and WATTSKA_KEYSTORE_PASSWORD (see README).');
  process.exit(1);
}

// Gradle finds the SDK through local.properties (git-ignored) or ANDROID_HOME.
const localProps = join(root, 'android', 'local.properties');
if (!existsSync(localProps)) {
  const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT ?? join(homedir(), 'Android', 'Sdk');
  if (!existsSync(sdk)) {
    console.error(`No Android SDK at ${sdk}. Set ANDROID_HOME.`);
    process.exit(1);
  }
  writeFileSync(localProps, `sdk.dir=${sdk}\n`);
}

run('npx', ['cap', 'sync', 'android']);
const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
run(gradlew, [release ? 'assembleRelease' : 'assembleDebug'], join(root, 'android'));

const kind = release ? 'release' : 'debug';
const outputs = join(root, 'android', 'app', 'build', 'outputs', 'apk', kind);
const built = join(outputs, `app-${kind}.apk`);
// Gradle records the version it built with; '+' is awkward in file names, so it becomes '-'.
const meta = JSON.parse(readFileSync(join(outputs, 'output-metadata.json'), 'utf8'));
const { versionName, versionCode } = meta.elements[0];
mkdirSync(join(root, 'build'), { recursive: true });
const out = join(root, 'build', `wattska-${versionName.replace(/\+/g, '-')}${release ? '' : '-debug'}.apk`);
copyFileSync(built, out);
const cfg = JSON.parse(readFileSync(join(root, 'android', 'app', 'src', 'main', 'assets', 'capacitor.config.json'), 'utf8'));
console.log(`\nAPK: ${out}\nVersion ${versionName} (code ${versionCode}), opens ${cfg.server.url}`);
if (cfg.server.url.includes('.example.org')) console.log('No server is built in: the app asks for one when it is first opened.');
else if (release) console.warn('Warning: this build has a server address in it. Think twice before sharing it.');
