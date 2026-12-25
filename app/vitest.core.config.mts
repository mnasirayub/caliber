import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Core library tests: plain Node, no Angular. Named *.test.ts so the Angular
// unit-test builder (which collects *.spec.ts) leaves them alone.
//
// Some tests compare this code against face files made by the watch's maker.
// Those files are not ours to distribute, so they are not in this repository;
// the tests that need them run only when you have put your own copies in
// app/fixtures (see the README).
const needMakerFiles = [
  'src/core/design/build-face.test.ts',
  'src/core/face/photo-face.test.ts',
  'src/core/face/rle-image.test.ts',
  'src/core/face/store-face.test.ts',
  'src/core/protocol/crc16.test.ts',
  'src/core/render/render-face.test.ts',
  'src/core/safety.test.ts',
  'src/core/testing/fixtures.test.ts',
  'src/core/transfer/file-transfer.test.ts',
];

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/core/**/*.test.ts', 'src/app/**/*.test.ts'],
    exclude: existsSync('fixtures/heat_racing.bin') ? [] : needMakerFiles,
  },
});
