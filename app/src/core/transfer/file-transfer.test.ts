import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildLayoutPayload } from '../face/photo-face';
import { hex, loadFixture } from '../testing/fixtures';
import { FakeWatch } from '../sim/fake-watch';
import { Link } from '../transport/link';
import { TransferCrcError, TransferError, TransferTimeoutError, sendPhotoFace, sendStoreFace } from './file-transfer';

const layout = buildLayoutPayload({ timePosition: 0, top: 3, bottom: 1, colorRgb565: 0xffff, md5Hex: '892544b99ba55e96f8576faf6f729b2a' });
const commands = (w: FakeWatch) => w.commandLog.map((c) => hex(c));

afterEach(() => vi.useRealTimers());

describe('sendPhotoFace', () => {
  it('delivers the captured photo face to the watch intact', async () => {
    const watch = new FakeWatch();
    const file = loadFixture('photo_transfer1');
    await sendPhotoFace(new Link(watch), layout, file);
    expect(Buffer.from(watch.photoFace!).equals(Buffer.from(file))).toBe(true);
    expect(watch.displayedFace).toBe(1);
  });

  it('sends the same command sequence the Zero app sent', async () => {
    const watch = new FakeWatch();
    await sendPhotoFace(new Link(watch), layout, loadFixture('photo_transfer1'));
    const c = commands(watch);
    expect(c[0].startsWith('fe ea 20 2a 38 00 03 01 ff ff 08 09')).toBe(true);
    expect(c[1]).toBe('fe ea 20 09 6e 00 02 5b 20');
    expect(c[2]).toBe('fe ea 20 09 6e 00 00 00 00');
    expect(c[3]).toBe('fe ea 20 05 29');
    expect(c.length).toBe(4);
  });

  it('never writes more than 244 bytes of file data at once and reports progress up to 100', async () => {
    const watch = new FakeWatch();
    const seen: number[] = [];
    await sendPhotoFace(new Link(watch), layout, loadFixture('photo_transfer1'), (p) => seen.push(p));
    expect(Math.max(...watch.bulkWriteSizes)).toBe(244);
    expect(watch.bulkWriteSizes.reduce((a, b) => a + b, 0)).toBe(154400);
    expect(seen[seen.length - 1]).toBe(100);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
  });

  it('rejects with TransferCrcError and tells the watch when the watch reports a different checksum', async () => {
    const watch = new FakeWatch({ corruptCrc: true });
    await expect(sendPhotoFace(new Link(watch), layout, loadFixture('photo_transfer1'))).rejects.toThrow(TransferCrcError);
    expect(commands(watch).at(-1)).toBe('fe ea 20 09 6e ff ff ff ff');
    expect(watch.photoFace).toBeNull();
  });

  it('serves a chunk again when the watch asks for the same index twice', async () => {
    const watch = new FakeWatch({ repeatChunk: 3 });
    const file = loadFixture('photo_transfer1');
    await sendPhotoFace(new Link(watch), layout, file);
    expect(Buffer.from(watch.photoFace!).equals(Buffer.from(file))).toBe(true);
  });

  it('rejects when the watch asks for a chunk past the end of the file', async () => {
    const watch = new FakeWatch({ requestIndexOverride: 999 });
    await expect(sendPhotoFace(new Link(watch), layout, loadFixture('photo_transfer1'))).rejects.toThrow(TransferError);
  });

  it('rejects with TransferTimeoutError after 30 s of silence from the watch', async () => {
    vi.useFakeTimers();
    const watch = new FakeWatch({ silent: true });
    const p = sendPhotoFace(new Link(watch), layout, loadFixture('photo_transfer1'));
    const settled = expect(p).rejects.toThrow(TransferTimeoutError);
    await vi.advanceTimersByTimeAsync(31_000);
    await settled;
  });

  it('rejects a file that is not exactly a photo face', async () => {
    await expect(sendPhotoFace(new Link(new FakeWatch()), layout, new Uint8Array(1000))).rejects.toThrow(TransferError);
  });
});

describe('sendStoreFace', () => {
  it('delivers a store face and makes it the displayed face in slot 7', async () => {
    const watch = new FakeWatch();
    const file = loadFixture('heat_racing');
    await sendStoreFace(new Link(watch), 26095, file);
    expect(Buffer.from(watch.storeFace!).equals(Buffer.from(file))).toBe(true);
    expect(watch.storeFaceId).toBe(26095);
    expect(watch.displayedFace).toBe(7);
  });

  it('sends the same command sequence the Zero app sent for Heat Racing', async () => {
    const watch = new FakeWatch();
    await sendStoreFace(new Link(watch), 26095, loadFixture('heat_racing'));
    expect(commands(watch)).toEqual([
      'fe ea 20 06 ba 01',
      'fe ea 20 09 74 00 01 45 38',
      'fe ea 20 09 74 00 00 00 00',
      'fe ea 20 0a b4 11 ef 65 00 00',
      'fe ea 20 06 19 07',
      'fe ea 20 05 29',
    ]);
  });

  it('refuses a file larger than the limit the watch reported', async () => {
    const watch = new FakeWatch();
    await expect(sendStoreFace(new Link(watch), 1, new Uint8Array(1_310_721))).rejects.toThrow(/1310720/);
    expect(watch.commandLog.length).toBe(0);
  });

  it('refuses a file that does not decode as a store face', async () => {
    const watch = new FakeWatch();
    await expect(sendStoreFace(new Link(watch), 1, new Uint8Array(5000).fill(7))).rejects.toThrow(TransferError);
    expect(watch.commandLog.length).toBe(0);
  });
});
