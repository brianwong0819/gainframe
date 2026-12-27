// The page of each tab holds no content of its own: `TabScreens` in the shared
// layout shows it. This empty line at the top of the page is what Next scrolls
// to when the tab opens.
export function TabPage() {
  return <div aria-hidden />
}
