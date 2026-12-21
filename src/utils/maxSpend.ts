/**
 * Calculates the estimated maximum spendable amount after deducting network fees
 * and reserve constraints, adhering to fixed-point 7-decimal string/BigInt precision rules.
 */
export function calculateMaxSpend(
  balance: string | bigint,
  fee: string | bigint,
  reserve: string | bigint = 0n,
  decimals: number = 7
): string {
  const factor = 10n ** BigInt(decimals);

  function toStroops(val: string | bigint): bigint {
    if (typeof val === 'bigint') {
      return val;
    }
    const trimmed = val.trim();
    if (!trimmed || isNaN(Number(trimmed))) {
      return 0n;
    }
    const parts = trimmed.split('.');
    const wholeStr = parts[0] || '0';
    let fracStr = parts[1] || '';
    if (fracStr.length > decimals) {
      fracStr = fracStr.slice(0, decimals);
    } else {
      fracStr = fracStr.padEnd(decimals, '0');
    }
    return BigInt(wholeStr) * factor + BigInt(fracStr);
  }

  const balanceStroops = toStroops(balance);
  const feeStroops = toStroops(fee);
  const reserveStroops = toStroops(reserve);

  const maxSpendStroops = balanceStroops - feeStroops - reserveStroops;
  if (maxSpendStroops <= 0n) {
    return '0.' + '0'.repeat(decimals);
  }

  const wholePart = maxSpendStroops / factor;
  const fracPart = maxSpendStroops % factor;
  const fracString = fracPart.toString().padStart(decimals, '0');

  return `${wholePart.toString()}.${fracString}`;
}
