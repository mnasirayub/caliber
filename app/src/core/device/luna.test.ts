import { describe, expect, it } from 'vitest';
import { hex } from '../testing/fixtures';
import { FakeWatch } from '../sim/fake-watch';
import { Link } from '../transport/link';
import { LunaDevice } from './luna';

describe('LunaDevice', () => {
  it('reads which face slot is displayed', async () => {
    const watch = new FakeWatch({ displayedFace: 7 });
    expect(await new LunaDevice(new Link(watch)).getDisplayedFace()).toBe(7);
  });

  it('switches the displayed face', async () => {
    const watch = new FakeWatch();
    await new LunaDevice(new Link(watch)).setDisplayedFace(3);
    expect(watch.displayedFace).toBe(3);
    expect(hex(watch.commandLog[0])).toBe('fe ea 20 06 19 03');
  });

  it('refuses a face slot outside 1 to 7', async () => {
    await expect(new LunaDevice(new Link(new FakeWatch())).setDisplayedFace(9)).rejects.toThrow(RangeError);
  });

  it('sends time and time zone exactly as captured at 21:00 local, UTC+5', async () => {
    const watch = new FakeWatch();
    await new LunaDevice(new Link(watch)).syncTime(new Date('2026-12-24T16:00:00Z'), 300);
    expect(watch.commandLog.map((c) => hex(c))).toEqual(['fe ea 20 0a 31 6b 2d 17 50 08', 'fe ea 20 0b bb 07 00 50 46 00 00']);
  });

  it('reads battery and firmware through the transport', async () => {
    const dev = new LunaDevice(new Link(new FakeWatch({ battery: 81 })));
    expect(await dev.getBattery()).toBe(81);
    expect(await dev.getFirmware()).toBe('MOY-B5E2-2.0.1');
  });

  it('reads the store slot info the watch reports', async () => {
    const watch = new FakeWatch({ storeFaceId: 26095 });
    expect(await new LunaDevice(new Link(watch)).getStoreSlot()).toEqual({ faceId: 26095, maxSize: 1310720, template: 76 });
  });
});
