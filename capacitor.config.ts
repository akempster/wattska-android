import type { CapacitorConfig } from '@capacitor/cli';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The Wattska server the app opens, chosen at build time:
 *   1. WATTSKA_SHELL_URL (or the older NEUTRON_SHELL_URL), if set;
 *   2. "serverUrl" in local.config.json (git-ignored; copy local.config.example.json);
 *   3. the placeholder below, which you will want to change.
 * It can also be changed in the app (long-press the icon → Change server). Only this host gets
 * the native bridge; links to any other host open in the browser.
 */
export const PLACEHOLDER_URL = 'https://wattska.home.example.org';

function localServerUrl(): string | undefined {
  const file = join(typeof __dirname === 'string' ? __dirname : process.cwd(), 'local.config.json');
  if (!existsSync(file)) return undefined;
  const value = (JSON.parse(readFileSync(file, 'utf8')) as { serverUrl?: unknown }).serverUrl;
  if (value !== undefined && typeof value !== 'string') throw new Error('local.config.json: serverUrl must be a string');
  return value || undefined;
}

function serverUrl(): URL {
  const raw = (process.env.WATTSKA_SHELL_URL || process.env.NEUTRON_SHELL_URL || localServerUrl() || PLACEHOLDER_URL).trim();
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`The server URL is not a URL: ${raw}`);
  }
  if (url.protocol !== 'https:') throw new Error(`The server URL must be https (Bluetooth needs a secure page): ${raw}`);
  return url;
}

const url = serverUrl();

const config: CapacitorConfig = {
  // Kept from when the app was called Neutron: a new id would install as a second app, without the
  // saved server or anything the web client has stored. Changing it is a decision for the Play Store (NEU-121).
  appId: 'uk.neutron.trainer',
  appName: 'Wattska',
  // Only a placeholder: the app loads the server, so web updates ship by deploying the server.
  webDir: 'www',
  backgroundColor: '#0d1117',
  server: {
    url: url.origin,
    allowNavigation: [url.host],
  },
  plugins: {
    BluetoothLe: {
      displayStrings: { scanning: 'Scanning…', cancel: 'Cancel', availableDevices: 'Devices', noDeviceFound: 'No device found' },
    },
  },
};

export default config;
