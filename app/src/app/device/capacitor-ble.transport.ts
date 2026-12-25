import { BleClient } from '@capacitor-community/bluetooth-le';
import { BULK_WRITE_BYTES, Transport } from '../../core/transport/transport';

const uuid = (short: number) => `0000${short.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`;
const SERVICE = uuid(0xfeea);
const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** A device seen in a search. */
export interface FoundWatch {
  id: string;
  name: string;
  /** Signal strength in dBm; closer to zero is stronger. */
  rssi: number;
  /** True when it advertises the service this app talks to. */
  compatible: boolean;
}

export class BluetoothOffError extends Error {
  constructor() {
    super('Bluetooth is off on this phone. Turn it on and try again.');
  }
}

/** Talks to the watch through the phone's own Bluetooth stack (Android app). */
export class CapacitorBleTransport implements Transport {
  private readonly listeners = new Set<(b: Uint8Array) => void>();
  private constructor(readonly deviceId: string, readonly name: string) {}

  /** Turns the phone's Bluetooth stack on for this app; asks the person to switch Bluetooth on when `ask` is set. */
  private static async ready(ask: boolean): Promise<void> {
    await BleClient.initialize({ androidNeverForLocation: true });
    // With Bluetooth switched off Android refuses a scan outright.
    if (await BleClient.isEnabled()) return;
    if (ask) await BleClient.requestEnable().catch(() => undefined);
    if (!(await BleClient.isEnabled())) throw new BluetoothOffError();
  }

  /**
   * Looks for nearby devices without any system dialog and reports each named one as it is seen.
   * Returns the function that stops the search.
   */
  static async scan(found: (device: FoundWatch) => void, ask = true): Promise<() => Promise<void>> {
    await CapacitorBleTransport.ready(ask);
    await BleClient.requestLEScan({ optionalServices: [SERVICE, uuid(0x180f), uuid(0x180a)] }, (result) => {
      const name = (result.localName ?? result.device.name ?? '').trim();
      if (!name) return;
      found({ id: result.device.deviceId, name, rssi: result.rssi ?? -100, compatible: (result.uuids ?? []).some((u) => u.toLowerCase() === SERVICE) });
    });
    return () => BleClient.stopLEScan().catch(() => undefined);
  }

  /** Connects to a device that a search has just reported. */
  static connectTo(deviceId: string, name: string, onDisconnect: () => void): Promise<CapacitorBleTransport> {
    return CapacitorBleTransport.open(deviceId, name, onDisconnect, 15_000);
  }

  /**
   * Goes back to a watch this phone has connected to before: no picker, no prompt.
   * It searches quietly until the watch is seen and only then connects, because Android often refuses to connect
   * to an address it has not just seen advertising. Throws when Bluetooth is off or the watch does not turn up.
   */
  static async reconnect(deviceId: string, name: string, onDisconnect: () => void): Promise<CapacitorBleTransport> {
    await CapacitorBleTransport.ready(false);
    let stop: (() => Promise<void>) | undefined;
    try {
      await new Promise<void>((seen, missed) => {
        const giveUp = setTimeout(() => missed(new Error('The watch was not found nearby.')), 9_000);
        BleClient.requestLEScan({}, (result) => {
          if (result.device.deviceId !== deviceId) return;
          clearTimeout(giveUp);
          seen();
        }).then(() => (stop = () => BleClient.stopLEScan().catch(() => undefined)), (e) => { clearTimeout(giveUp); missed(e); });
      });
    } finally {
      await (stop ? stop() : BleClient.stopLEScan().catch(() => undefined));
    }
    return CapacitorBleTransport.open(deviceId, name, onDisconnect, 12_000);
  }

  private static async open(deviceId: string, name: string, onDisconnect: () => void, timeout?: number): Promise<CapacitorBleTransport> {
    const device = { deviceId };
    await BleClient.connect(device.deviceId, () => onDisconnect(), timeout ? { timeout } : undefined);
    const t = new CapacitorBleTransport(device.deviceId, name);
    await BleClient.startNotifications(device.deviceId, SERVICE, uuid(0xfee3), (value) => {
      const bytes = new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
      for (const l of [...t.listeners]) l(bytes);
    });
    return t;
  }

  async writeCommand(bytes: Uint8Array): Promise<void> {
    for (let p = 0; p < bytes.length; p += BULK_WRITE_BYTES) {
      await BleClient.writeWithoutResponse(this.deviceId, SERVICE, uuid(0xfee2), view(bytes.slice(p, p + BULK_WRITE_BYTES)));
    }
  }

  writeBulk(bytes: Uint8Array): Promise<void> {
    return BleClient.writeWithoutResponse(this.deviceId, SERVICE, uuid(0xfee6), view(bytes.slice()));
  }

  onNotify(listener: (bytes: Uint8Array) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async readBattery(): Promise<number> {
    try {
      return (await BleClient.read(this.deviceId, uuid(0x180f), uuid(0x2a19))).getUint8(0);
    } catch {
      return -1;
    }
  }

  async readFirmware(): Promise<string> {
    try {
      return new TextDecoder().decode(await BleClient.read(this.deviceId, uuid(0x180a), uuid(0x2a28)));
    } catch {
      return '';
    }
  }

  async close(): Promise<void> {
    await BleClient.disconnect(this.deviceId).catch(() => undefined);
  }
}
