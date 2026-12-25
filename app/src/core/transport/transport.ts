/** The Bluetooth link to the watch, reduced to what the protocol needs. Implemented by Web Bluetooth, Capacitor and the simulator. */
export interface Transport {
  /** Write a command frame (characteristic FEE2). */
  writeCommand(bytes: Uint8Array): Promise<void>;
  /** Write raw file data (characteristic FEE6), at most 244 bytes per call. */
  writeBulk(bytes: Uint8Array): Promise<void>;
  /** Raw notification packets from the watch (characteristic FEE3). Returns an unsubscribe function. */
  onNotify(listener: (bytes: Uint8Array) => void): () => void;
  /** Battery percent (characteristic 2A19). */
  readBattery(): Promise<number>;
  /** Firmware version string (characteristic 2A28). */
  readFirmware(): Promise<string>;
  close(): Promise<void>;
}

export const BULK_WRITE_BYTES = 244;
