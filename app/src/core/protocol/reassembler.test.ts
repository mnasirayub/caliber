import { describe, expect, it } from 'vitest';
import { fromHex, hex } from '../testing/fixtures';
import { Reassembler } from './reassembler';

describe('Reassembler', () => {
  it('yields a frame that arrives whole', () => {
    const r = new Reassembler();
    const frames = r.push(fromHex('fe ea 20 06 29 07'));
    expect(frames.map((f) => [f.op, hex(f.payload)])).toEqual([[0x29, '07']]);
  });

  it('joins a frame split across two notifications', () => {
    const r = new Reassembler();
    expect(r.push(fromHex('fe ea 20 09 6e ff'))).toEqual([]);
    const frames = r.push(fromHex('ff e6 a0'));
    expect(frames.map((f) => [f.op, hex(f.payload)])).toEqual([[0x6e, 'ff ff e6 a0']]);
  });

  it('yields two frames delivered in one notification, in order', () => {
    const r = new Reassembler();
    const frames = r.push(fromHex('fe ea 20 08 ba 01 00 28 fe ea 20 07 6e 00 00'));
    expect(frames.map((f) => f.op)).toEqual([0xba, 0x6e]);
    expect(hex(frames[1].payload)).toBe('00 00');
  });

  it('skips garbage before the FE EA marker', () => {
    const r = new Reassembler();
    const frames = r.push(fromHex('00 11 22 fe ea 20 05 32'));
    expect(frames.map((f) => f.op)).toEqual([0x32]);
  });

  it('reads the ninth length bit from the version byte', () => {
    const r = new Reassembler();
    const long = new Uint8Array(305);
    long.set([0xfe, 0xea, 0x21, 305 & 0xff, 0x59]);
    const frames = r.push(long);
    expect(frames.length).toBe(1);
    expect(frames[0].payload.length).toBe(300);
  });
});
