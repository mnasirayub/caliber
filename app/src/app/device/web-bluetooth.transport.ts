/// <reference types="web-bluetooth" />
import { BULK_WRITE_BYTES, Transport } from '../../core/transport/transport';

const uuid = (short: number) => `0000${short.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`;
const SERVICE = uuid(0xfeea);

/** Talks to the watch through the browser's Web Bluetooth (Chrome and Edge on PC, Chrome on Android). */
export class WebBluetoothTransport implements Transport {
  private readonly listeners = new Set<(b: Uint8Array) => void>();
  private constructor(
    private readonly device: BluetoothDevice,
    private readonly command: BluetoothRemoteGATTCharacteristic,
    private readonly bulk: BluetoothRemoteGATTCharacteristic,
    private readonly battery: BluetoothRemoteGATTCharacteristic | null,
    private readonly firmware: BluetoothRemoteGATTCharacteristic | null,
  ) {}

  static get supported(): boolean {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  /** Must be called from a click or tap: the browser shows its own device picker. */
  static async connect(onDisconnect: () => void): Promise<WebBluetoothTransport> {
    const device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [SERVICE, uuid(0x180f), uuid(0x180a)],
    });
    device.addEventListener('gattserverdisconnected', onDisconnect);
    const gatt = await device.gatt!.connect();
    const service = await gatt.getPrimaryService(SERVICE);
    const [command, notify, bulk] = await Promise.all([
      service.getCharacteristic(uuid(0xfee2)),
      service.getCharacteristic(uuid(0xfee3)),
      service.getCharacteristic(uuid(0xfee6)),
    ]);
    const optional = async (svc: number, ch: number) => {
      try {
        return await (await gatt.getPrimaryService(uuid(svc))).getCharacteristic(uuid(ch));
      } catch {
        return null;
      }
    };
    const t = new WebBluetoothTransport(device, command, bulk, await optional(0x180f, 0x2a19), await optional(0x180a, 0x2a28));
    notify.addEventListener('characteristicvaluechanged', () => {
      const v = notify.value;
      if (!v) return;
      const bytes = new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength));
      for (const l of [...t.listeners]) l(bytes);
    });
    await notify.startNotifications();
    return t;
  }

  get name(): string {
    return this.device.name ?? 'Watch';
  }

  async writeCommand(bytes: Uint8Array): Promise<void> {
    for (let p = 0; p < bytes.length; p += BULK_WRITE_BYTES) {
      await this.command.writeValueWithoutResponse(bytes.slice(p, p + BULK_WRITE_BYTES));
    }
  }

  writeBulk(bytes: Uint8Array): Promise<void> {
    return this.bulk.writeValueWithoutResponse(bytes.slice());
  }

  onNotify(listener: (bytes: Uint8Array) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async readBattery(): Promise<number> {
    return this.battery ? (await this.battery.readValue()).getUint8(0) : -1;
  }

  async readFirmware(): Promise<string> {
    return this.firmware ? new TextDecoder().decode(await this.firmware.readValue()) : '';
  }

  async close(): Promise<void> {
    this.device.gatt?.disconnect();
  }
}
