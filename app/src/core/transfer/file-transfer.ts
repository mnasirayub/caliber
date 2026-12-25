/**
 * Face file transfer. The watch drives it: after the start command it asks for chunks by index,
 * then reports a checksum that the phone confirms or rejects.
 */
import { PHOTO_FACE_BYTES, LAYOUT_PAYLOAD_BYTES } from '../face/photo-face';
import { validateStoreFace } from '../face/validate';
import { crc16 } from '../protocol/crc16';
import { Link, LinkBusyError } from '../transport/link';
import { BULK_WRITE_BYTES } from '../transport/transport';

export class TransferError extends Error {}
export class TransferCrcError extends TransferError {}
export class TransferTimeoutError extends TransferError {}

export const OP_PHOTO_FILE = 0x6e;
export const OP_STORE_FILE = 0x74;
export const OP_PACKET_LENGTH = 0xba;
export const STORE_FACE_MAX_BYTES = 1_310_720;
export const STORE_FACE_SLOT = 7;
export const TRANSFER_TIMEOUT_MS = 30_000;

const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const le32 = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
const OK = [0, 0, 0, 0];
const ABORT = [0xff, 0xff, 0xff, 0xff];

type Progress = (percent: number) => void;

function runTransfer(link: Link, op: number, bytes: Uint8Array, knownPacketLength: number | null, onProgress?: Progress): Promise<void> {
  let release: () => void;
  try {
    release = link.beginTransfer();
  } catch (e) {
    return Promise.reject(new TransferError(e instanceof LinkBusyError ? e.message : String(e)));
  }
  return new Promise<void>((resolve, reject) => {
    let packetLength = knownPacketLength;
    /** Chunks the watch has been given at least once. */
    const served = new Set<number>();
    let done = false;
    let work = Promise.resolve();
    let timer: ReturnType<typeof setTimeout>;

    const finish = (error?: Error, tellWatch = false) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      off();
      release();
      if (!error) return resolve();
      const after = () => reject(error);
      if (tellWatch) link.send(op, ABORT).then(after, after);
      else after();
    };
    const armTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => finish(new TransferTimeoutError('the watch stopped asking for data'), true), TRANSFER_TIMEOUT_MS);
    };

    const serveChunk = async (index: number) => {
      if (!packetLength) throw new TransferError('the watch asked for data before announcing its packet length');
      const start = index * packetLength;
      if (start >= bytes.length) throw new TransferError(`the watch asked for chunk ${index}, past the end of the file`);
      const end = Math.min(bytes.length, start + packetLength);
      for (let p = start; p < end && !done; p += BULK_WRITE_BYTES) {
        await link.writeBulk(bytes.subarray(p, Math.min(end, p + BULK_WRITE_BYTES)));
      }
      served.add(index);
      onProgress?.(Math.min(99, Math.floor((end / bytes.length) * 100)));
    };

    const off = link.onFrame((f) => {
      if (done) return;
      if (f.op === OP_PACKET_LENGTH && f.payload[0] === 0x01 && f.payload.length >= 3) {
        const announced = f.payload[1] | (f.payload[2] << 8);
        if (announced > 0 && served.size === 0) packetLength = announced;
        return;
      }
      if (f.op !== op) return;
      armTimer();
      if (f.payload.length === 2) {
        const index = (f.payload[0] << 8) | f.payload[1];
        work = work.then(() => serveChunk(index)).catch((e) => finish(e instanceof Error ? e : new TransferError(String(e)), true));
      } else if (f.payload.length === 4 && f.payload[0] === 0xff && f.payload[1] === 0xff) {
        const theirs = (f.payload[2] << 8) | f.payload[3];
        work = work.then(async () => {
          if (done) return;
          if (!packetLength || served.size < Math.ceil(bytes.length / packetLength)) {
            return finish(new TransferError('the watch reported a checksum before it had asked for the whole file'), true);
          }
          if (theirs !== crc16(bytes)) return finish(new TransferCrcError(`watch computed checksum ${theirs}, expected ${crc16(bytes)}`), true);
          await link.send(op, OK);
          onProgress?.(100);
          finish();
        }).catch((e) => finish(e instanceof Error ? e : new TransferError(String(e))));
      }
    });

    armTimer();
    link.send(op, be32(bytes.length)).catch((e) => finish(e instanceof Error ? e : new TransferError(String(e))));
  });
}

/** Sends a photo face (background + thumbnail, see photo-face.ts) with its layout; it becomes face 1. */
export async function sendPhotoFace(link: Link, layoutPayload: Uint8Array, bytes: Uint8Array, onProgress?: Progress): Promise<number> {
  if (bytes.length !== PHOTO_FACE_BYTES) throw new TransferError(`a photo face must be ${PHOTO_FACE_BYTES} bytes, got ${bytes.length}`);
  if (layoutPayload.length !== LAYOUT_PAYLOAD_BYTES) throw new TransferError('bad layout payload');
  await link.send(0x38, layoutPayload);
  await runTransfer(link, OP_PHOTO_FILE, bytes, null, onProgress);
  return (await link.request(0x29)).payload[0];
}

/** Sends a store-format face into the single store slot and displays it. */
export async function sendStoreFace(link: Link, faceId: number, bytes: Uint8Array, onProgress?: Progress): Promise<number> {
  if (!Number.isInteger(faceId) || faceId < 1 || faceId > 0xffffffff) throw new TransferError(`face id ${faceId} is not valid`);
  if (bytes.length > STORE_FACE_MAX_BYTES) {
    throw new TransferError(`face is ${bytes.length} bytes; the watch accepts at most ${STORE_FACE_MAX_BYTES}`);
  }
  try {
    validateStoreFace(bytes, { maxSize: STORE_FACE_MAX_BYTES });
  } catch (e) {
    throw new TransferError((e as Error).message);
  }
  const reply = await link.request(OP_PACKET_LENGTH, [0x01], { match: (f) => f.payload[0] === 0x01 && f.payload.length >= 3 });
  const packetLength = reply.payload[1] | (reply.payload[2] << 8);
  if (packetLength <= 0) throw new TransferError('the watch reported a packet length of zero');
  await runTransfer(link, OP_STORE_FILE, bytes, packetLength, onProgress);
  await link.send(0xb4, [0x11, ...le32(faceId)]);
  await link.send(0x19, [STORE_FACE_SLOT]);
  return (await link.request(0x29)).payload[0];
}
