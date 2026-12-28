import { usePathname } from 'next/navigation'

import { barePath } from '@/ui/bare-path'

export const useTabPath = (): string => barePath(usePathname())
