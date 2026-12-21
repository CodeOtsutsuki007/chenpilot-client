import { describe, it, expect } from 'vitest';
import { calculateMaxSpend } from '../maxSpend';

describe('calculateMaxSpend helper (#payments)', () => {
  it('correctly calculates max spend with balance, fee, and reserve', () => {
    // 10.0000000 XLM balance, 0.0000100 XLM fee, 1.0000000 XLM reserve
    const result = calculateMaxSpend('10.0000000', '0.0000100', '1.0000000');
    expect(result).toBe('8.9999900');
  });

  it('handles zero or negative remaining funds gracefully', () => {
    const result = calculateMaxSpend('1.0000000', '2.0000000', '0.0000000');
    expect(result).toBe('0.0000000');
  });

  it('supports BigInt inputs and custom decimal places', () => {
    const result = calculateMaxSpend(100000000n, 1000n, 5000000n, 7);
    expect(result).toBe('9.4998990');
  });
});
