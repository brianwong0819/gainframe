import { uuidv7 } from '@gainframe/shared'

// A UUIDv7 for a row made on the device (`uuidv7` in @gainframe/shared).
export function newId(nowMs: number): string {
  return uuidv7(nowMs, crypto.getRandomValues(new Uint8Array(10)))
}
