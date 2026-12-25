import { describe, expect, it } from 'vitest';
import { fromHex, hex } from '../testing/fixtures';
import { ForbiddenOpcodeError, FrameError, buildFrame, parseFrame } from './frame';

describe('buildFrame', () => {
  it('builds the transfer-start frame exactly as captured', () => {
    expect(hex(buildFrame(0x6e, fromHex('00 02 5b 20')))).toBe('fe ea 20 09 6e 00 02 5b 20');
  });

  it('builds a frame with no payload', () => {
    expect(hex(buildFrame(0x29))).toBe('fe ea 20 05 29');
  });

  it('carries the length high bits in the version byte for long frames', () => {
    const f = buildFrame(0x41, new Uint8Array(300));
    expect(f[2]).toBe(0x21);
    expect(f[3]).toBe((300 + 5) & 0xff);
    expect(f.length).toBe(305);
  });

  it('refuses the firmware-transfer opcode', () => {
    expect(() => buildFrame(0x63, fromHex('00 00 10 00'))).toThrow(ForbiddenOpcodeError);
  });

  it('refuses the unbind opcode', () => {
    expect(() => buildFrame(0xf8)).toThrow(ForbiddenOpcodeError);
  });

  it('refuses the bind sub-command of 0x77 but allows its other sub-commands', () => {
    expect(() => buildFrame(0x77, fromHex('04 01 02 03 04 05 06'))).toThrow(ForbiddenOpcodeError);
    expect(hex(buildFrame(0x77, fromHex('01 01 08 00 08 5a 00')))).toBe('fe ea 20 0c 77 01 01 08 00 08 5a 00');
  });

  it('refuses an opcode that is not on the allowlist', () => {
    expect(() => buildFrame(0xee)).toThrow(ForbiddenOpcodeError);
  });

  it('refuses a payload too long for the 9-bit length field', () => {
    expect(() => buildFrame(0x41, new Uint8Array(600))).toThrow(FrameError);
  });
});

describe('parseFrame', () => {
  it('parses a watch reply into opcode and payload', () => {
    const f = parseFrame(fromHex('fe ea 20 09 6e ff ff e6 a0'));
    expect(f.op).toBe(0x6e);
    expect(hex(f.payload)).toBe('ff ff e6 a0');
  });

  it('rejects bytes that do not start with FE EA', () => {
    expect(() => parseFrame(fromHex('00 01 02 03 04'))).toThrow(FrameError);
  });

  it('rejects a frame whose length byte disagrees with its size', () => {
    expect(() => parseFrame(fromHex('fe ea 20 09 6e ff'))).toThrow(FrameError);
  });
});
