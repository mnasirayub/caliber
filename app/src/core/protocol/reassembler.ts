import { Frame, HEADER_LENGTH, declaredLength, isVersionByte } from './frame';

/** A frame the watch started and never finished is forgotten after this long. */
export const STALE_PARTIAL_MS = 2000;

/** Turns the stream of notification packets into whole frames. */
export class Reassembler {
  private buffer = new Uint8Array(0);
  private lastPush = 0;

  constructor(private readonly now: () => number = Date.now) {}

  push(chunk: Uint8Array): Frame[] {
    const t = this.now();
    if (this.buffer.length && t - this.lastPush > STALE_PARTIAL_MS) this.buffer = new Uint8Array(0);
    this.lastPush = t;

    const joined = new Uint8Array(this.buffer.length + chunk.length);
    joined.set(this.buffer);
    joined.set(chunk, this.buffer.length);

    const frames: Frame[] = [];
    let pos = 0;
    for (;;) {
      // resynchronise on the FE EA marker
      while (pos < joined.length && !(joined[pos] === 0xfe && (pos + 1 >= joined.length || joined[pos + 1] === 0xea))) pos++;
      if (joined.length - pos < 4) break;
      const length = declaredLength(joined, pos);
      if (!isVersionByte(joined[pos + 2]) || length < HEADER_LENGTH) {
        pos += 2; // not a real header; keep looking
        continue;
      }
      if (joined.length - pos < length) break;
      frames.push({ op: joined[pos + 4], payload: joined.slice(pos + HEADER_LENGTH, pos + length) });
      pos += length;
    }
    this.buffer = joined.slice(pos);
    return frames;
  }

  reset(): void {
    this.buffer = new Uint8Array(0);
  }
}
