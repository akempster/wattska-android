import { BleClient, numberToUUID } from '@capacitor-community/bluetooth-le';

// Spike: prove Android's own Bluetooth stack can do what Chromium on Android 17 can't.
const FEC_SERVICE = '6e40fec1-b5a3-f393-e0a9-e50e24dcca9e';
const FEC_RX = '6e40fec2-b5a3-f393-e0a9-e50e24dcca9e';
const HR_SERVICE = numberToUUID(0x180d);
const HR_MEAS = numberToUUID(0x2a37);
const CLICK_SERVICE = numberToUUID(0xfc82);
const CLICK_ASYNC = '00000002-19ca-4651-86e5-fa29dcdd09d1';
const CLICK_SYNC_RX = '00000003-19ca-4651-86e5-fa29dcdd09d1';
const CLICK_SYNC_TX = '00000004-19ca-4651-86e5-fa29dcdd09d1';

const t0 = Date.now();
const lines = [];
const counts = {};
let clickId = null;
const $ = (id) => document.getElementById(id);

function log(msg) {
  const line = `${((Date.now() - t0) / 1000).toFixed(1).padStart(6)} ${msg}`;
  lines.push(line);
  $('log').textContent = lines.slice(-400).join('\n');
  $('log').scrollTop = 1e9;
}
const hex = (dv) => [...new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength)].map((b) => b.toString(16).padStart(2, '0')).join('');
function count(name, dv) {
  counts[name] = (counts[name] ?? 0) + 1;
  $('counts').textContent = Object.entries(counts).map(([k, n]) => `${k}: ${n}`).join('   ');
  if (counts[name] <= 5 || counts[name] % 50 === 0) log(`${name} #${counts[name]} ${hex(dv)}`);
}
async function timed(label, p) {
  const t = Date.now();
  log(`${label}…`);
  try {
    const r = await p;
    log(`${label} ok (${Date.now() - t} ms)`);
    return r;
  } catch (e) {
    log(`${label} FAILED after ${Date.now() - t} ms: ${e?.message ?? e}`);
    throw e;
  }
}

async function open(label, request) {
  await timed('initialize', BleClient.initialize({ androidNeverForLocation: true }));
  const dev = await timed(`choose ${label}`, BleClient.requestDevice(request));
  log(`picked "${dev.name}" ${dev.deviceId}`);
  await timed('connect', BleClient.connect(dev.deviceId, () => log(`${dev.name}: disconnected`)));
  try {
    log(`mtu ${await BleClient.getMtu(dev.deviceId)}`);
  } catch {}
  await services(dev.deviceId);
  return dev;
}

// Seen on Android 17: right after connecting (or reconnecting) the service list can come back empty.
// Ask for a fresh discovery a few times before giving up.
async function services(id) {
  let svcs = await timed('services', BleClient.getServices(id));
  for (let i = 1; !svcs.length && i <= 5; i++) {
    log(`no services yet; rediscovering (try ${i})`);
    await new Promise((r) => setTimeout(r, 500 * i));
    try {
      await timed('discover services', BleClient.discoverServices(id));
    } catch {}
    svcs = await BleClient.getServices(id);
  }
  log(`services: ${svcs.map((s) => s.uuid.replace(/^0000(....)-0000-1000-8000-00805f9b34fb$/, '0x$1')).join(', ') || 'none'}`);
  return svcs;
}

const run = (fn) => () => fn().catch(() => {});

$('neo').onclick = run(async () => {
  const dev = await open('Neo', { namePrefix: 'Tacx', optionalServices: [FEC_SERVICE, numberToUUID(0x1818), numberToUUID(0x180a)] });
  await timed('notifications on FE-C RX', BleClient.startNotifications(dev.deviceId, FEC_SERVICE, FEC_RX, (dv) => count('FE-C', dv)));
});

$('hr').onclick = run(async () => {
  const dev = await open('HR', { services: [HR_SERVICE] });
  await timed('notifications on HR', BleClient.startNotifications(dev.deviceId, HR_SERVICE, HR_MEAS, (dv) => count('HR', dv)));
});

async function clickSetup(id) {
  await timed('Click async notify', BleClient.startNotifications(id, CLICK_SERVICE, CLICK_ASYNC, (dv) => count('Click', dv)));
  await timed('Click sync indicate', BleClient.startNotifications(id, CLICK_SERVICE, CLICK_SYNC_TX, (dv) => log(`Click sync ${hex(dv)} "${new TextDecoder().decode(dv).replace(/[^\x20-\x7e]/g, '.')}"`)));
  await timed('Click RideOn', BleClient.write(id, CLICK_SERVICE, CLICK_SYNC_RX, new DataView(new TextEncoder().encode('RideOn').buffer)));
}
$('click').onclick = run(async () => {
  const dev = await open('Click', { services: [CLICK_SERVICE], optionalServices: [numberToUUID(0x180f)] });
  clickId = dev.deviceId;
  await clickSetup(clickId);
});
$('reclick').onclick = run(async () => {
  if (!clickId) return log('connect the Click first');
  await timed('Click disconnect', BleClient.disconnect(clickId));
  await new Promise((r) => setTimeout(r, 2000));
  await timed('Click reconnect', BleClient.connect(clickId, () => log('Click: disconnected')));
  await services(clickId);
  await clickSetup(clickId);
});

$('share').onclick = run(async () => {
  await navigator.clipboard.writeText(lines.join('\n'));
  log('log copied to clipboard');
});
$('clear').onclick = () => {
  lines.length = 0;
  $('log').textContent = '';
};
log(`spike v2 ready, ${navigator.userAgent}`);
