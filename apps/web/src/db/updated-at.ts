// Last writer wins on `updatedAt` and an equal value is ignored (ADR-0003), so a
// change must always move it forward, even when the device clock has gone back.
export function nextUpdatedAt(previous: string, now: Date): string {
  const previousMs = Date.parse(previous)
  return new Date(Math.max(now.getTime(), previousMs + 1)).toISOString()
}
