export function fmtUsd(n: number, signed = false): string {
  const abs = Math.abs(n);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  if (n < 0) return `-$${formatted}`;
  if (signed && n > 0) return `+$${formatted}`;
  return `$${formatted}`;
}
