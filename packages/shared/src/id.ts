// A UUIDv7 (RFC 9562): 48 bits of Unix time in milliseconds, the version, the
// variant and 74 bits from `random` (10 random bytes). IDs sort roughly by
// creation time, which keeps IndexedDB and Postgres B-tree inserts close
// together. The device makes the IDs of its rows (`newId` in the web app);
// the server those of the rows it writes (the plateau analyses, M5-05). Each
// passes its own random source, as the package has no platform types.
export function uuidv7(nowMs: number, random: Uint8Array): string {
  const time = nowMs.toString(16).padStart(12, '0')
  const hex = Array.from(random.subarray(0, 10), (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  )
  // The variant takes the top two bits of its hex digit (binary 10xx).
  const variant = (0x8 | (Number.parseInt(hex.slice(3, 4), 16) & 0x3)).toString(16)
  return [
    time.slice(0, 8),
    time.slice(8, 12),
    `7${hex.slice(0, 3)}`,
    `${variant}${hex.slice(4, 7)}`,
    hex.slice(8, 20),
  ].join('-')
}
