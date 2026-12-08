// A question another screen hands to the coach page (the plateau card's link
// to the coach), filled into the field for the user to send. Kept in memory
// only.
let pending = ''

export function setPendingQuestion(question: string): void {
  pending = question
}

export function pendingQuestion(): string {
  return pending
}
