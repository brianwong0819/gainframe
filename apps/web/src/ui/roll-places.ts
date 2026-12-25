/**
 * The place of each character of a shown number, counted from the decimal point
 * (0) or, without one, from the end: the ones digit is 1, the tens 2, the first
 * decimal -1. The same digit keeps its place when decimals come or go; counted
 * from the end of the text, 47.5 → 50 paired the 5 with the point (L-134).
 */
export function rollPlaces(chars: readonly string[]): number[] {
  const point = chars.lastIndexOf('.')
  const end = point === -1 ? chars.length : point
  return chars.map((_, index) => end - index)
}
