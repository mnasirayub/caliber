import { Injectable, computed, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { LunaDevice } from '../../core/device/luna';
import { decodeStoreFace, StoreFace } from '../../core/face/store-face';
import { renderStoreFace } from '../../core/render/render-face';
import { FakeWatch } from '../../core/sim/fake-watch';
import { sendStoreFace } from '../../core/transfer/file-transfer';
import { Link } from '../../core/transport/link';
import { Transport } from '../../core/transport/transport';
import { CapacitorBleTransport, FoundWatch } from './capacitor-ble.transport';
import { RememberedWatch, forgetWatch, recallWatch, rememberWatch } from './remembered';
import { WebBluetoothTransport } from './web-bluetooth.transport';

export type DeviceMode = 'simulator' | 'bluetooth';
export interface WatchInfo {
  name: string;
  battery: number;
  firmware: string;
  displayedFace: number;
  storeFaceId: number;
  maxSize: number;
}

/** Faces made here get ids far above the vendor's range so they can be told apart. */
const OWN_FACE_ID_BASE = 9_000_000;
const ORIGINAL_FACE_ID = 26095;

@Injectable({ providedIn: 'root' })
export class DeviceService {
  readonly mode = signal<DeviceMode>('simulator');
  readonly status = signal<'disconnected' | 'connecting' | 'connected'>('disconnected');
  readonly info = signal<WatchInfo | null>(null);
  /** 0-100 while a face is being sent. */
  readonly progress = signal<number | null>(null);
  readonly error = signal<string | null>(null);
  /** The Android app uses the phone's Bluetooth directly; in a browser it needs Web Bluetooth. */
  private readonly native = Capacitor.isNativePlatform();
  readonly bluetoothSupported = this.native || WebBluetoothTransport.supported;
  readonly connected = computed(() => this.status() === 'connected');

  /** What the simulated watch is showing; bumped whenever its state may have changed. */
  private readonly simTick = signal(0);
  private sim: FakeWatch | null = null;
  private simFace: StoreFace | null = null;
  private transport: Transport | null = null;
  private device: LunaDevice | null = null;
  /** The watch this phone goes back to on its own. Only the Android app can do this; a browser must always ask. */
  readonly remembered = signal<RememberedWatch | null>(this.native ? recallWatch(localStorage) : null);
  private retry: ReturnType<typeof setTimeout> | undefined;
  private attempts = 0;
  /** True while the app is quietly looking for the remembered watch. */
  readonly seeking = signal(false);
  /** The Android app's own search: what it has found so far, strongest signal first, and whether it is still looking. */
  readonly found = signal<FoundWatch[]>([]);
  readonly searching = signal(false);
  private stopScan: (() => Promise<void>) | undefined;
  private scanTimer: ReturnType<typeof setTimeout> | undefined;

  /** Starts looking for watches and fills `found`. Stops by itself after a while. */
  async search(): Promise<void> {
    await this.endSearch();
    clearTimeout(this.retry);
    this.error.set(null);
    this.found.set([]);
    this.searching.set(true);
    try {
      this.stopScan = await CapacitorBleTransport.scan((d) => {
        const rest = this.found().filter((f) => f.id !== d.id);
        this.found.set([...rest, d].sort((a, b) => Number(b.compatible) - Number(a.compatible) || b.rssi - a.rssi));
      });
      this.scanTimer = setTimeout(() => void this.endSearch(), 25_000);
    } catch (e) {
      this.searching.set(false);
      this.error.set(this.explain(e));
    }
  }

  async endSearch(): Promise<void> {
    clearTimeout(this.scanTimer);
    const stop = this.stopScan;
    this.stopScan = undefined;
    this.searching.set(false);
    await stop?.();
  }

  /** Connects to a watch picked from the search, and remembers it. */
  async pick(watch: FoundWatch): Promise<void> {
    await this.endSearch();
    await this.disconnect(false);
    this.mode.set('bluetooth');
    this.error.set(null);
    this.status.set('connecting');
    try {
      const bt = await CapacitorBleTransport.connectTo(watch.id, watch.name, () => this.dropped());
      this.transport = bt;
      this.device = new LunaDevice(new Link(bt));
      await this.refresh(watch.name);
      this.remembered.set({ id: watch.id, name: watch.name });
      rememberWatch(localStorage, { id: watch.id, name: watch.name });
      this.found.set([]);
      this.status.set('connected');
    } catch (e) {
      this.status.set('disconnected');
      this.transport = null;
      this.device = null;
      this.error.set(this.explain(e));
    }
  }

  constructor() {
    if (this.remembered()) void this.reconnect();
    // coming back to the app is a good moment to try again
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.status() === 'disconnected' && this.remembered()) void this.reconnect();
    });
  }

  /** Connects to the remembered watch without asking. Says nothing when it cannot; it simply tries again later. */
  private async reconnect(): Promise<void> {
    const watch = this.remembered();
    clearTimeout(this.retry);
    if (!watch || this.status() !== 'disconnected' || this.searching() || this.seeking()) return;
    this.mode.set('bluetooth');
    this.seeking.set(true);
    try {
      const bt = await CapacitorBleTransport.reconnect(watch.id, watch.name, () => this.dropped());
      this.transport = bt;
      this.device = new LunaDevice(new Link(bt));
      await this.refresh(watch.name);
      this.error.set(null);
      this.attempts = 0;
      this.status.set('connected');
    } catch {
      this.transport = null;
      this.device = null;
      this.again();
    } finally {
      this.seeking.set(false);
    }
  }

  private again(): void {
    clearTimeout(this.retry);
    // quick at first, since the usual case is a watch that is right there; then patient
    if (this.remembered()) this.retry = setTimeout(() => void this.reconnect(), this.attempts++ < 4 ? 3_000 : this.attempts < 12 ? 20_000 : 60_000);
  }

  simulatorFrame(now: Date): Uint8Array | null {
    this.simTick();
    if (!this.sim || !this.simFace || this.sim.displayedFace !== 7) return null;
    return renderStoreFace(this.simFace, { time: now, steps: 9249, heartRate: 90, kcal: 479, battery: this.sim.battery });
  }

  async connect(mode: DeviceMode): Promise<void> {
    // the Android app shows its own list of nearby watches instead of the system's dialog
    if (mode === 'bluetooth' && this.native) return this.search();
    await this.endSearch();
    await this.disconnect(false);
    this.mode.set(mode);
    this.error.set(null);
    this.status.set('connecting');
    try {
      let name: string;
      if (mode === 'simulator') {
        const original = await this.originalFace();
        this.sim = new FakeWatch({ displayedFace: original ? 7 : 1, battery: 81 });
        if (original) {
          this.sim.storeFace = original;
          this.simFace = decodeStoreFace(original);
        }
        this.transport = this.sim;
        name = 'Simulated watch';
      } else {
        const bt = await WebBluetoothTransport.connect(() => this.dropped());
        this.transport = bt;
        name = bt.name;
      }
      this.device = new LunaDevice(new Link(this.transport));
      await this.refresh(name);
      this.status.set('connected');
    } catch (e) {
      this.status.set('disconnected');
      this.transport = null;
      this.device = null;
      this.error.set(this.explain(e));
    }
  }

  /** Leaves the watch. When the person asks for it (`forget`), the app also stops going back to that watch by itself. */
  async disconnect(forget = true): Promise<void> {
    clearTimeout(this.retry);
    if (forget) {
      this.remembered.set(null);
      forgetWatch(localStorage);
    }
    const link = this.device?.link;
    this.transport = null;
    this.device = null;
    this.sim = null;
    this.simFace = null;
    this.status.set('disconnected');
    this.info.set(null);
    this.simTick.update((n) => n + 1);
    await link?.close().catch(() => undefined);
  }

  private dropped(): void {
    if (!this.transport) return;
    this.transport = null;
    this.device = null;
    this.status.set('disconnected');
    this.info.set(null);
    if (this.remembered()) {
      // out of range or taken by another app: keep quietly trying to get back to it
      this.again();
      return;
    }
    this.error.set('The watch disconnected.');
  }

  async refresh(name = this.info()?.name ?? 'Watch'): Promise<void> {
    const d = this.need();
    const battery = await d.getBattery();
    const firmware = await d.getFirmware();
    const displayedFace = await d.getDisplayedFace();
    const slot = await d.getStoreSlot();
    this.info.set({ name, battery, firmware, displayedFace, storeFaceId: slot.faceId, maxSize: slot.maxSize });
    this.simTick.update((n) => n + 1);
  }

  async showFace(slot: number): Promise<void> {
    await this.run(async (d) => {
      await d.setDisplayedFace(slot);
    });
  }

  async syncTime(): Promise<void> {
    await this.run((d) => d.syncTime(new Date(), -new Date().getTimezoneOffset()));
  }

  /** Sends a face made in the Studio into the watch's store slot. */
  async sendFace(bytes: Uint8Array, localId: number): Promise<boolean> {
    return this.transfer(bytes, OWN_FACE_ID_BASE + (localId % 1_000_000));
  }

  /** Puts back the vendor face that was in the store slot before My Watch was first used. */
  async restoreOriginal(): Promise<boolean> {
    const bytes = await this.originalFace();
    if (!bytes) {
      this.error.set('The original face file is not part of this build, so it cannot be put back from here.');
      return false;
    }
    return this.transfer(bytes, ORIGINAL_FACE_ID);
  }

  /**
   * The maker's face that was in the watch's custom slot. It is the maker's file, so a build may not include it;
   * then this is null and the app does without.
   */
  private async originalFace(): Promise<Uint8Array | null> {
    try {
      const res = await fetch('assets/faces/heat_racing.bin');
      if (!res.ok) return null;
      const bytes = new Uint8Array(await res.arrayBuffer());
      decodeStoreFace(bytes); // a missing file can come back as a web page: only a real face file counts
      return bytes;
    } catch {
      return null;
    }
  }

  private async transfer(bytes: Uint8Array, id: number): Promise<boolean> {
    const d = this.need();
    this.error.set(null);
    this.progress.set(0);
    try {
      const max = this.info()?.maxSize ?? 0;
      if (max && bytes.length > max) throw new Error(`This face is ${bytes.length} bytes; the watch accepts ${max}.`);
      await sendStoreFace(d.link, id, bytes, (p) => this.progress.set(p));
      if (this.sim?.storeFace) this.simFace = decodeStoreFace(this.sim.storeFace);
      await this.refresh();
      return true;
    } catch (e) {
      this.error.set(this.explain(e));
      return false;
    } finally {
      this.progress.set(null);
    }
  }

  private async run(action: (d: LunaDevice) => Promise<void>): Promise<void> {
    this.error.set(null);
    try {
      await action(this.need());
      await this.refresh();
    } catch (e) {
      this.error.set(this.explain(e));
    }
  }

  private need(): LunaDevice {
    if (!this.device) throw new Error('Connect to a watch first.');
    return this.device;
  }

  private explain(e: unknown): string {
    const message = e instanceof Error ? e.message : String(e);
    if (/User cancelled|chooser/i.test(message)) return 'No watch was chosen.';
    if (/GATT|NetworkError/i.test(message)) return `Bluetooth could not reach the watch. Close the watch's own app on the phone and try again. (${message})`;
    return message;
  }
}
