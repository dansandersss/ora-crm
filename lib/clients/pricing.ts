// All stations: 45 MDL/full hour; remaining started half-hour = 25 MDL.
export function sessionTimePrice(minutes: number) {
  if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 720) return 0;
  return Math.floor(minutes / 60) * 45 + (minutes % 60 === 0 ? 0 : minutes % 60 <= 30 ? 25 : 45);
}
