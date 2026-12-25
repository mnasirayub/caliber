import { describe, expect, it } from 'vitest';
import { loadFixture, loadStoreSamples } from './fixtures';

describe('fixtures', () => {
  it('has the three captured files at their captured sizes', () => {
    expect(loadFixture('heat_racing').length).toBe(83256);
    expect(loadFixture('lunar_drift').length).toBe(147676);
    expect(loadFixture('photo_transfer1').length).toBe(154400);
  });

  it('has the 19 vendor store samples', () => {
    expect(loadStoreSamples().length).toBe(19);
  });
});
