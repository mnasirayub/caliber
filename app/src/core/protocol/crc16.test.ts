import { describe, expect, it } from 'vitest';
import { loadFixture } from '../testing/fixtures';
import { crc16 } from './crc16';

describe('crc16', () => {
  it('matches the checksums the watch reported for three real transfers', () => {
    expect(crc16(loadFixture('heat_racing'))).toBe(10003);
    expect(crc16(loadFixture('lunar_drift'))).toBe(41889);
    expect(crc16(loadFixture('photo_transfer1'))).toBe(59040);
  });

  it('returns the initial value 0xFEEA for empty input', () => {
    expect(crc16(new Uint8Array(0))).toBe(0xfeea);
  });
});
