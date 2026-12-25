/**
 * A software LUNA PRO: answers the way the real watch did in the captures of 2026-12-24.
 * Used by tests and by the app's Simulator mode, so nothing has to touch real hardware while developing.
 */
import { crc16 } from '../protocol/crc16';
import { parseFrame } from '../protocol/frame';
import { BULK_WRITE_BYTES, Transport } from '../transport/transport';

export interface FakeWatchOptions {
  displayedFace?: number;
  battery?: number;
  storeFaceId?: number;
  /** Report a wrong checksum at the end of a transfer. */
  corruptCrc?: boolean;
  /** Accept the start command and then never ask for data. */
  silent?: boolean;
  /** Ask for this chunk index twice. */
  repeatChunk?: number;
  /** Send this checksum right after the start command, before asking for any data. */
  earlyChecksum?: number;
  /** Ask for this (bad) chunk index first. */
  requestIndexOverride?: number;
}

const PACKET_LENGTH = 10240;
const frame = (op: number, payload: number[]) => {
  const len = payload.length + 5;
  return new Uint8Array([0xfe, 0xea, 0x20 + (len >> 8), len & 0xff, op, ...payload]);
};

interface Incoming {
  op: number;
  buffer: Uint8Array;
  received: number;
  index: number;
  repeated: boolean;
}

export class FakeWatch implements Transport {
  readonly commandLog: Uint8Array[] = [];
  readonly bulkWriteSizes: number[] = [];
  displayedFace: number;
  battery: number;
  storeFaceId: number;
  photoFace: Uint8Array | null = null;
  storeFace: Uint8Array | null = null;
  photoLayout: Uint8Array = new Uint8Array(37);
  closed = false;

  private readonly listeners = new Set<(b: Uint8Array) => void>();
  private incoming: Incoming | null = null;
  private pendingFile: { op: number; bytes: Uint8Array } | null = null;

  constructor(private readonly options: FakeWatchOptions = {}) {
    this.displayedFace = options.displayedFace ?? 1;
    this.battery = options.battery ?? 83;
    this.storeFaceId = options.storeFaceId ?? 26095;
  }

  onNotify(listener: (bytes: Uint8Array) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async readBattery(): Promise<number> {
    return this.battery;
  }

  async readFirmware(): Promise<string> {
    return 'MOY-B5E2-2.0.1';
  }

  async close(): Promise<void> {
    this.closed = true;
  }

  private notify(op: number, payload: number[]): void {
    const bytes = frame(op, payload);
    queueMicrotask(() => {
      for (const l of [...this.listeners]) l(bytes);
    });
  }

  private requestChunk(): void {
    const t = this.incoming!;
    const index = this.options.requestIndexOverride ?? t.index;
    this.notify(t.op, [(index >> 8) & 0xff, index & 0xff]);
  }

  async writeCommand(bytes: Uint8Array): Promise<void> {
    this.commandLog.push(bytes.slice());
    const { op, payload: p } = parseFrame(bytes);
    switch (op) {
      case 0x29:
        return this.notify(0x29, [this.displayedFace]);
      case 0x19:
        this.displayedFace = p[0];
        return;
      case 0x38:
        this.photoLayout = p.slice();
        return;
      case 0x39:
        return this.notify(0x39, Array.from(this.photoLayout));
      case 0xba:
        if (p[0] === 0x01) this.notify(0xba, [0x01, PACKET_LENGTH & 0xff, PACKET_LENGTH >> 8]);
        return;
      case 0xb4:
        if (p[0] === 0x11) {
          this.storeFaceId = (p[1] | (p[2] << 8) | (p[3] << 16) | (p[4] << 24)) >>> 0;
        } else if (p[0] === 0x10) {
          const id = this.storeFaceId;
          this.notify(0xb4, [0x10, id & 0xff, (id >> 8) & 0xff, (id >> 16) & 0xff, (id >>> 24) & 0xff, 0x00, 0x00, 0x14, 0x00, 0x4c]);
        }
        return;
      case 0x6e:
      case 0x74:
        return this.handleFileCommand(op, p);
      default:
        return; // settings and sync commands are accepted silently
    }
  }

  private handleFileCommand(op: number, p: Uint8Array): void {
    const value = ((p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3]) >>> 0;
    if (this.pendingFile && this.pendingFile.op === op && value === 0) {
      if (op === 0x6e) {
        this.photoFace = this.pendingFile.bytes;
        this.displayedFace = 1;
      } else {
        this.storeFace = this.pendingFile.bytes;
      }
      this.pendingFile = null;
      return;
    }
    if (value === 0xffffffff) {
      this.incoming = null;
      this.pendingFile = null;
      return;
    }
    this.incoming = { op, buffer: new Uint8Array(value), received: 0, index: 0, repeated: false };
    if (this.options.silent) return;
    if (this.options.earlyChecksum !== undefined) {
      const crc = this.options.earlyChecksum;
      this.pendingFile = { op, bytes: this.incoming.buffer };
      return this.notify(op, [0xff, 0xff, crc >> 8, crc & 0xff]);
    }
    if (op === 0x6e) this.notify(0xba, [0x01, PACKET_LENGTH & 0xff, PACKET_LENGTH >> 8]);
    this.requestChunk();
  }

  async writeBulk(bytes: Uint8Array): Promise<void> {
    this.bulkWriteSizes.push(bytes.length);
    if (bytes.length > BULK_WRITE_BYTES) throw new Error(`bulk write of ${bytes.length} bytes exceeds ${BULK_WRITE_BYTES}`);
    const t = this.incoming;
    if (!t) return;
    t.buffer.set(bytes.subarray(0, Math.min(bytes.length, t.buffer.length - t.received)), t.received);
    t.received += bytes.length;
    const chunkEnd = Math.min(t.buffer.length, (t.index + 1) * PACKET_LENGTH);
    if (t.received < chunkEnd) return;
    if (this.options.repeatChunk === t.index && !t.repeated) {
      t.repeated = true;
      t.received = t.index * PACKET_LENGTH;
      return this.requestChunk();
    }
    if (t.received >= t.buffer.length) {
      let crc = crc16(t.buffer);
      if (this.options.corruptCrc) crc ^= 1;
      this.pendingFile = { op: t.op, bytes: t.buffer };
      this.incoming = null;
      return this.notify(t.op, [0xff, 0xff, crc >> 8, crc & 0xff]);
    }
    t.index++;
    this.requestChunk();
  }
}
