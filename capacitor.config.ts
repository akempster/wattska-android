import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The neutron server the app opens. Override at build time with NEUTRON_SHELL_URL, or in the
 * app (long-press the icon → Change server). Only this host gets the native bridge; links to
 * any other host open in the browser.
 */
export const DEFAULT_URL = 'https://neutron.home.example.org';

function serverUrl(): URL {
  const raw = (process.env.NEUTRON_SHELL_URL ?? DEFAULT_URL).trim();
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`NEUTRON_SHELL_URL is not a URL: ${raw}`);
  }
  if (url.protocol !== 'https:') throw new Error(`NEUTRON_SHELL_URL must be https (Bluetooth needs a secure page): ${raw}`);
  return url;
}

const url = serverUrl();

const config: CapacitorConfig = {
  appId: 'uk.neutron.trainer',
  appName: 'Neutron',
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
