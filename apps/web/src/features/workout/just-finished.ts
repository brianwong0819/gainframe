// The workout finished in this visit to the app: its summary rolls the volume in
// once, and not again when it is opened later or reloaded.
let justFinished: string | null = null

export function markJustFinished(workoutId: string) {
  justFinished = workoutId
}

export function isJustFinished(workoutId: string): boolean {
  return justFinished === workoutId
}

export function clearJustFinished() {
  justFinished = null
}
