// Entries that left the table because it holds the same food from a source with
// priority (M3-15), each with the entry that took its place. An id is permanent
// once released: a user's edit of an entry, a meal item's stored estimate and a
// kept photo's estimate may still name one of these. Apart from the table, so
// screens that resolve an id do not load it.
const REPLACED_ENTRIES: ReadonlyMap<string, string> = new Map([
  ['usda-169097', 'myfcd-106063'],
  ['sgfoodid-F01020002', 'usda-174832'],
  ['sgfoodid-F03040022', 'usda-175139'],
  ['sgfoodid-F03040025', 'usda-171986'],
  ['sgfoodid-F04010018', 'myfcd-106042'],
  ['sgfoodid-F04010028', 'myfcd-106069'],
  ['sgfoodid-F04010031', 'myfcd-106074'],
  ['sgfoodid-F04010035', 'myfcd-106079'],
  ['sgfoodid-F04010045', 'myfcd-106016'],
  ['sgfoodid-F04010061', 'myfcd-106086'],
  ['sgfoodid-F04030008', 'myfcd-106054'],
  ['sgfoodid-F04030009', 'myfcd-106077'],
  ['sgfoodid-F04030015', 'myfcd-106075'],
  ['sgfoodid-F04030024', 'myfcd-106056'],
  ['sgfoodid-F05010002', 'myfcd-221005'],
  ['sgfoodid-F05020106', 'myfcd-R216012'],
  ['sgfoodid-F05040011', 'myfcd-101020'],
  ['sgfoodid-F05080001', 'myfcd-101012'],
  ['sgfoodid-F05080008', 'usda-168917'],
  ['sgfoodid-F05090001', 'usda-169704'],
  ['sgfoodid-F05090011', 'myfcd-101016'],
  ['sgfoodid-F01080002', 'usda-170886'],
  ['sgfoodid-F06040005', 'myfcd-222005'],
  ['sgfoodid-F10060004', 'myfcd-105070'],
  ['sgfoodid-F11080059', 'myfcd-101047'],
  ['sgfoodid-F11090016', 'myfcd-213023'],
  ['sgfoodid-F11090040', 'myfcd-213020'],
  ['sgfoodid-F12050005', 'myfcd-102004'],
  ['sgfoodid-F14010005', 'myfcd-105094'],
  ['sgfoodid-F14040002', 'usda-169967'],
  ['sgfoodid-F14040032', 'usda-168463'],
  ['sgfoodid-F14080009', 'myfcd-231005'],
])

// The id an entry goes by now.
export const currentEntryId = (id: string): string => REPLACED_ENTRIES.get(id) ?? id

// Every id that means the entry `id` today: its own and those it replaced.
export const entryIdsOf = (id: string): string[] => [
  id,
  ...[...REPLACED_ENTRIES].flatMap(([old, current]) => (current === id ? [old] : [])),
]
