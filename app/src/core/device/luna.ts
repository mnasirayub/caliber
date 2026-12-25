import { Link } from '../transport/link';

export interface StoreSlot {
  faceId: number;
  maxSize: number;
  template: number;
}

/** Everyday commands, each one seen answered by the real watch. */
export class LunaDevice {
  constructor(readonly link: Link) {}

  async getDisplayedFace(): Promise<number> {
    return (await this.link.request(0x29)).payload[0];
  }

  async setDisplayedFace(slot: number): Promise<void> {
    if (!Number.isInteger(slot) || slot < 1 || slot > 7) throw new RangeError('face slot must be 1 to 7');
    await this.link.send(0x19, [slot]);
  }

  /**
   * The watch wants local wall-clock time expressed as if the zone were UTC+8, plus the real zone offset separately.
   * @param utcOffsetMinutes the phone's zone, e.g. 300 for UTC+5
   */
  async syncTime(now: Date, utcOffsetMinutes: number): Promise<void> {
    if (Number.isNaN(now.getTime()) || !Number.isInteger(utcOffsetMinutes) || Math.abs(utcOffsetMinutes) > 14 * 60) {
      throw new RangeError('syncTime needs a valid date and a zone offset in minutes');
    }
    const seconds = Math.floor(now.getTime() / 1000) + utcOffsetMinutes * 60 - 8 * 3600;
    await this.link.send(0x31, [(seconds >>> 24) & 0xff, (seconds >>> 16) & 0xff, (seconds >>> 8) & 0xff, seconds & 0xff, 8]);
    const offset = utcOffsetMinutes * 60;
    await this.link.send(0xbb, [0x07, 0x00, offset & 0xff, (offset >> 8) & 0xff, (offset >> 16) & 0xff, (offset >> 24) & 0xff]);
  }

  getBattery(): Promise<number> {
    return this.link.readBattery();
  }

  getFirmware(): Promise<string> {
    return this.link.readFirmware();
  }

  /** What is installed in the store slot and how large a face the watch accepts. */
  async getStoreSlot(): Promise<StoreSlot> {
    const p = (await this.link.request(0xb4, [0x10], { match: (f) => f.payload[0] === 0x10 && f.payload.length >= 10 })).payload;
    const le = (o: number) => (p[o] | (p[o + 1] << 8) | (p[o + 2] << 16) | (p[o + 3] << 24)) >>> 0;
    return { faceId: le(1), maxSize: le(5), template: p[9] };
  }
}
