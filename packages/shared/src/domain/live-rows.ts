// Deletes are soft (docs/architecture.md): a row with `deletedAt` is kept for sync only.
export const isLive = (row: { deletedAt: string | null }) => row.deletedAt === null

interface VersionedRow {
  updatedAt: string
  deletedAt: string | null
}

/**
 * The live row that counts for each key: the one changed last. Two devices that
 * set the same thing before their first sync can each create a row for it.
 */
export function latestLiveBy<Row extends VersionedRow, Key>(
  rows: readonly Row[],
  keyOf: (row: Row) => Key,
): Map<Key, Row> {
  const latest = new Map<Key, Row>()
  for (const row of rows) {
    if (!isLive(row)) continue
    const key = keyOf(row)
    const other = latest.get(key)
    if (other === undefined || row.updatedAt > other.updatedAt) latest.set(key, row)
  }
  return latest
}

/** `latestLiveBy` for a table that holds one thing, such as the profile. */
export function latestLive<Row extends VersionedRow>(rows: readonly Row[]): Row | undefined {
  return latestLiveBy(rows, () => 'only').get('only')
}
