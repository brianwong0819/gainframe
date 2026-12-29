import type { ReactNode } from 'react'

import { BackupOnLaunch } from '@/features/account/backup-on-launch'
import { AiAccessOnLaunch } from '@/features/ai-access/ai-access-on-launch'
import { ResumeOnLaunch } from '@/features/workout/resume-on-launch'
import { ScreenOnDuringWorkout } from '@/features/workout/screen-on-during-workout'

import { TabBar } from './tab-bar'
import { TabScreens } from './tab-screens'

// The three tabs and the pages below them share this layout, so the tab bar
// persists while the page under it changes. `children` is a page below a tab;
// the tabs' own screens are in `TabScreens`.
export default function TabsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="tab-content">
      <TabScreens>{children}</TabScreens>
      <ResumeOnLaunch />
      <ScreenOnDuringWorkout />
      <BackupOnLaunch />
      <AiAccessOnLaunch />
      <TabBar />
    </div>
  )
}
