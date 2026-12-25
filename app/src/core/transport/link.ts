import { Frame, buildFrame } from '../protocol/frame';
import { Reassembler } from '../protocol/reassembler';
import { BULK_WRITE_BYTES, Transport } from './transport';

export class LinkTimeoutError extends Error {}
export class LinkBusyError extends Error {}

/**
 * Frames in, frames out, on top of a Transport. The transport itself stays private: every command goes
 * through buildFrame and its allowlist, and all writes are queued so two never overlap on the radio.
 */
export class Link {
  readonly #transport: Transport;
  readonly #reassembler = new Reassembler();
  readonly #listeners = new Set<(f: Frame) => void>();
  readonly #unsubscribe: () => void;
  #writes: Promise<unknown> = Promise.resolve();
  #transferRunning = false;

  constructor(transport: Transport) {
    this.#transport = transport;
    this.#unsubscribe = transport.onNotify((bytes) => {
      for (const frame of this.#reassembler.push(bytes)) for (const l of [...this.#listeners]) l(frame);
    });
  }

  onFrame(listener: (f: Frame) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  private queue<T>(write: () => Promise<T>): Promise<T> {
    const run = this.#writes.then(write, write);
    this.#writes = run.catch(() => undefined);
    return run;
  }

  send(op: number, payload: Uint8Array | number[] = []): Promise<void> {
    const frame = buildFrame(op, payload);
    return this.queue(() => this.#transport.writeCommand(frame));
  }

  /** Raw file data; only meaningful while the watch is asking for it during a transfer. */
  writeBulk(bytes: Uint8Array): Promise<void> {
    if (bytes.length > BULK_WRITE_BYTES) return Promise.reject(new RangeError(`bulk write of ${bytes.length} bytes exceeds ${BULK_WRITE_BYTES}`));
    return this.queue(() => this.#transport.writeBulk(bytes));
  }

  readBattery(): Promise<number> {
    return this.queue(() => this.#transport.readBattery());
  }

  readFirmware(): Promise<string> {
    return this.queue(() => this.#transport.readFirmware());
  }

  /** Marks a file transfer as running; a second one is refused until the returned function is called. */
  beginTransfer(): () => void {
    if (this.#transferRunning) throw new LinkBusyError('a transfer is already running on this link');
    this.#transferRunning = true;
    return () => {
      this.#transferRunning = false;
    };
  }

  async close(): Promise<void> {
    this.#unsubscribe();
    this.#listeners.clear();
    await this.#transport.close();
  }

  /** Sends a command and resolves with the first reply that has the same opcode (and passes `match`, if given). */
  request(op: number, payload: Uint8Array | number[] = [], opts: { timeoutMs?: number; match?: (f: Frame) => boolean } = {}): Promise<Frame> {
    return new Promise<Frame>((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        reject(new LinkTimeoutError(`no reply to 0x${op.toString(16)} within ${opts.timeoutMs ?? 5000} ms`));
      }, opts.timeoutMs ?? 5000);
      const off = this.onFrame((f) => {
        if (f.op !== op || (opts.match && !opts.match(f))) return;
        clearTimeout(timer);
        off();
        resolve(f);
      });
      this.send(op, payload).catch((e) => {
        clearTimeout(timer);
        off();
        reject(e);
      });
    });
  }
}
