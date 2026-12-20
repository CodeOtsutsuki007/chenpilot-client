import { describe, it, expect } from 'vitest';
import { parsePaymentUri } from '../paymentUri';

describe('parsePaymentUri', () => {
  it('parses raw stellar public address', () => {
    const addr = 'GBRPYHIL2CI3FNQ4AFIXFKVKGMWVDWDBCAGA6XVZZDAML7THV7CANUBB';
    const result = parsePaymentUri(addr);
    expect(result).toEqual({ recipientAddress: addr });
  });

  it('parses stellar payment URI with amount and memo', () => {
    const uri = 'stellar:GBRPYHIL2CI3FNQ4AFIXFKVKGMWVDWDBCAGA6XVZZDAML7THV7CANUBB?amount=10.5&memo=Invoice123&memo_type=text';
    const result = parsePaymentUri(uri);
    expect(result).toEqual({
      recipientAddress: 'GBRPYHIL2CI3FNQ4AFIXFKVKGMWVDWDBCAGA6XVZZDAML7THV7CANUBB',
      amount: '10.5',
      tokenType: undefined,
      memo: 'Invoice123',
      memoType: 'text',
      network: undefined,
    });
  });

  it('parses web+stellar URI with asset and network', () => {
    const uri = 'web+stellar:GBRPYHIL2CI3FNQ4AFIXFKVKGMWVDWDBCAGA6XVZZDAML7THV7CANUBB?amount=50&asset=USDC&network=testnet';
    const result = parsePaymentUri(uri);
    expect(result).toEqual({
      recipientAddress: 'GBRPYHIL2CI3FNQ4AFIXFKVKGMWVDWDBCAGA6XVZZDAML7THV7CANUBB',
      amount: '50',
      tokenType: 'USDC',
      memo: undefined,
      memoType: 'none',
      network: 'testnet',
    });
  });

  it('returns null for invalid strings', () => {
    expect(parsePaymentUri('not-an-address')).toBeNull();
    expect(parsePaymentUri('')).toBeNull();
  });
});
