import { type DeviceAiAccess, loadAiAccess } from '@/db/ai-access'
import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'

const readAiAccess = () => loadAiAccess(db)

/**
 * Whether the AI features are open to this device's user ("Who can use AI" in
 * docs/ai.md); undefined while it is read. The API enforces it.
 */
export function useAiAccess(): DeviceAiAccess | undefined {
  return useLiveQuery(readAiAccess)
}
