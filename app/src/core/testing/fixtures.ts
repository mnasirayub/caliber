import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join(__dirname, '..', '..', '..', 'fixtures');

export type FixtureName = 'heat_racing' | 'lunar_drift' | 'photo_transfer1';

/** Bytes captured from the real watch link. Never edited. */
export function loadFixture(name: FixtureName): Uint8Array {
  return new Uint8Array(readFileSync(join(DIR, `${name}.bin`)));
}

/** All vendor store faces (two captured + downloaded samples), by file name. */
export function loadStoreSamples(): { name: string; bytes: Uint8Array }[] {
  const out = [
    { name: 'heat_racing', bytes: loadFixture('heat_racing') },
    { name: 'lunar_drift', bytes: loadFixture('lunar_drift') },
  ];
  for (const f of readdirSync(join(DIR, 'store')).sort()) {
    out.push({ name: f.replace('.bin', ''), bytes: new Uint8Array(readFileSync(join(DIR, 'store', f))) });
  }
  return out;
}

export function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' ');
}

export function fromHex(s: string): Uint8Array {
  return new Uint8Array(s.trim().split(/\s+/).map((h) => parseInt(h, 16)));
}
