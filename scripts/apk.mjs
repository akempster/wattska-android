#!/usr/bin/env node
// Build the APK: cap sync (reads NEUTRON_SHELL_URL), then Gradle. Writes build/neutron-<version>[-debug].apk.
//   npm run apk               debug build, signed with the local debug key
//   npm run apk:release       release build, signed with NEUTRON_KEYSTORE (see README)
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const release = process.argv.includes('--release');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const run = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: 'inherit', env: process.env });

if (release && !process.env.NEUTRON_KEYSTORE) {
  console.error('apk:release needs NEUTRON_KEYSTORE and NEUTRON_KEYSTORE_PASSWORD (see README).');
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

console.log(`Server: ${process.env.NEUTRON_SHELL_URL ?? 'default from capacitor.config.ts'}`);
run('npx', ['cap', 'sync', 'android']);
const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
run(gradlew, [release ? 'assembleRelease' : 'assembleDebug'], join(root, 'android'));

const kind = release ? 'release' : 'debug';
const built = join(root, 'android', 'app', 'build', 'outputs', 'apk', kind, `app-${kind}.apk`);
mkdirSync(join(root, 'build'), { recursive: true });
const out = join(root, 'build', `neutron-${version}${release ? '' : '-debug'}.apk`);
copyFileSync(built, out);
const cfg = JSON.parse(readFileSync(join(root, 'android', 'app', 'src', 'main', 'assets', 'capacitor.config.json'), 'utf8'));
console.log(`\nAPK: ${out}\nOpens ${cfg.server.url}`);
