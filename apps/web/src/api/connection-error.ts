// A request the network lost: no connection, or one that dropped while the
// request or its answer was on the way. `fetch` and a body read reject with a
// bare TypeError then ("Load failed" in Safari), and `navigator.onLine` can
// still be true, so this is told apart here, where the request is made, and is
// treated like being offline: nothing is recorded for Diagnostics.
export class ConnectionError extends Error {
  constructor(cause: TypeError) {
    super(cause.message, { cause })
    this.name = 'ConnectionError'
  }
}

// Wrap only a `fetch` or a read of its body: a TypeError from other code is a bug.
export async function overNetwork<T>(pending: Promise<T>): Promise<T> {
  try {
    return await pending
  } catch (error) {
    throw error instanceof TypeError ? new ConnectionError(error) : error
  }
}
