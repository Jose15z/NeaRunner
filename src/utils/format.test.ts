import { describe, expect, it } from 'vitest';
import { clock, meters, num } from './format';

describe('format', () => {
  it('uses dots as thousands separators and drops decimals', () => {
    expect(num(12345.9)).toBe('12.345');
    expect(num(0)).toBe('0');
  });
  it('never prints NaN', () => {
    expect(num(Number.NaN)).toBe('0');
    expect(num(Infinity)).toBe('0');
  });
  it('formats metres', () => {
    expect(meters(1500.4)).toBe('1.500 m');
  });
  it('formats durations', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(65)).toBe('1:05');
    expect(clock(3725)).toBe('1:02:05');
    expect(clock(-3)).toBe('0:00');
  });
});
