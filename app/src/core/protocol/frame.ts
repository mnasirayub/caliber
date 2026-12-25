/** Wire frame: FE EA <ver> <len> <op> <payload>. len counts the whole frame; its 9th bit rides in ver. */

export class FrameError extends Error {}

/** Thrown instead of building a frame the app must never send to the watch. */
export class ForbiddenOpcodeError extends Error {
  constructor(op: number, why: string) {
    super(`opcode 0x${op.toString(16).padStart(2, '0')} is not allowed: ${why}`);
  }
}

export interface Frame {
  op: number;
  payload: Uint8Array;
}

export const HEADER_LENGTH = 5;
export const MAX_FRAME_LENGTH = 511;

/**
 * Opcodes the Zero app was observed sending to this LUNA PRO (capture of 2026-12-24),
 * plus notification push (0x41) and find-watch (0x61), which are read from code only.
 * Anything else is refused: an unknown opcode is not worth the risk on real hardware.
 */
const ALLOWED = new Set<number>([
  0x12, 0x17, 0x19, 0x1a, 0x1b, 0x1c, 0x1e, 0x26, 0x29, 0x2b, 0x2f, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x38, 0x39,
  0x3b, 0x41, 0x42, 0x43, 0x44, 0x45, 0x54, 0x59, 0x5a, 0x61, 0x67, 0x6e, 0x74, 0x77, 0x7b, 0x84, 0x85, 0x87, 0x8c,
  0x8d, 0x8e, 0xa4, 0xaa, 0xab, 0xac, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb9, 0xba, 0xbb, 0xbc, 0xbd, 0xf1, 0xf2,
  0xf4,
]);

/**
 * Group opcodes carry a sub-command in their first payload byte, and some sub-commands erase data on the watch
 * (contacts, reminders, faces). For these groups only sub-commands seen in the capture are allowed.
 * An empty set means the opcode was only ever seen with no payload.
 */
const SUBCOMMANDS: Record<number, ReadonlySet<number>> = {
  0x5a: new Set([0x00, 0x01, 0x02, 0x09]),
  0xaa: new Set(),
  0xac: new Set(),
  0xb4: new Set([0x00, 0x10, 0x11, 0x12, 0x14, 0x20, 0x26]),
  0xb5: new Set([0x00]),
  0xb6: new Set([0x00, 0x01, 0x02]),
  0xb7: new Set([0x07, 0x0a, 0x0e]),
  0xb9: new Set([0x08, 0x0e, 0x10, 0x11, 0x12, 0x14, 0x16, 0x1b, 0x1c, 0x1d]),
  0xba: new Set([0x00, 0x01]),
  0xbb: new Set([0x00, 0x01, 0x02, 0x04, 0x07, 0x08, 0x0d, 0x0e, 0x11, 0x16, 0x17, 0x18]),
  0xf2: new Set([0x00]),
};

function assertAllowed(op: number, payload: Uint8Array): void {
  if (op === 0x63) throw new ForbiddenOpcodeError(op, 'firmware transfer');
  if (op === 0xf8) throw new ForbiddenOpcodeError(op, 'unbind');
  if (op === 0x77 && payload[0] === 0x04) throw new ForbiddenOpcodeError(op, 'bind sub-command 0x04');
  if (!ALLOWED.has(op)) throw new ForbiddenOpcodeError(op, 'not on the allowlist');
  const subs = SUBCOMMANDS[op];
  if (subs) {
    if (payload.length === 0 ? subs.size > 0 : !subs.has(payload[0])) {
      throw new ForbiddenOpcodeError(op, payload.length ? `sub-command 0x${payload[0].toString(16)} was never seen on this watch` : 'needs a sub-command');
    }
  }
}

export function buildFrame(op: number, data: Uint8Array | ArrayLike<number> = new Uint8Array(0)): Uint8Array {
  // normalise first, so the checks see exactly the bytes that will be sent
  const payload = Uint8Array.from(data);
  assertAllowed(op & 0xff, payload);
  if (op !== (op & 0xff)) throw new ForbiddenOpcodeError(op, 'not a byte');
  const length = payload.length + HEADER_LENGTH;
  if (length > MAX_FRAME_LENGTH) throw new FrameError(`frame of ${length} bytes exceeds ${MAX_FRAME_LENGTH}`);
  const out = new Uint8Array(length);
  out[0] = 0xfe;
  out[1] = 0xea;
  out[2] = 0x20 + (length >> 8);
  out[3] = length & 0xff;
  out[4] = op;
  out.set(payload, HEADER_LENGTH);
  return out;
}

/** The version byte is 0x10 (20-byte mode) or 0x20 / 0x21 (0x21 carries the ninth length bit). */
export const isVersionByte = (b: number) => b === 0x10 || b === 0x20 || b === 0x21;

/** Length a frame claims, from its first four bytes. */
export function declaredLength(bytes: Uint8Array, offset = 0): number {
  return bytes[offset + 3] + ((bytes[offset + 2] & 0x01) << 8);
}

export function parseFrame(bytes: Uint8Array): Frame {
  if (bytes.length < HEADER_LENGTH || bytes[0] !== 0xfe || bytes[1] !== 0xea) {
    throw new FrameError('frame does not start with FE EA');
  }
  const length = declaredLength(bytes);
  if (length !== bytes.length) throw new FrameError(`frame declares ${length} bytes but has ${bytes.length}`);
  return { op: bytes[4], payload: bytes.slice(HEADER_LENGTH) };
}
