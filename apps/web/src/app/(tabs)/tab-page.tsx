// The page of each tab holds no content of its own: `TabScreens` in the shared
// layout shows it. This empty line at the top of `.tab-content` is what Next
// scrolls to when the tab opens or its fragment changes.
export function TabPage() {
  return <div aria-hidden className="absolute inset-x-0 top-0" />
}
