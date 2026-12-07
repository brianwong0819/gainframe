// Reads the answer's text out of the coach's JSON reply while it streams.
// Structured outputs keep the schema's property order when every property is
// required, so an answer arrives as `{"kind":"answer","text":"…"}` with the
// text last; a decline has no `text` and yields nothing. The whole reply is
// still parsed and checked with Zod when it ends; this only decides what the
// user sees before then.

const TEXT_KEY = /"text"\s*:\s*"/

const ESCAPES: Record<string, string> = {
  '"': '"',
  '\\': '\\',
  '/': '/',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
}

/** Returns a function that takes the next piece of JSON and returns the text it adds. */
export function answerTextReader(): (piece: string) => string {
  let state: 'before' | 'text' | 'after' = 'before'
  // Before the text: the JSON so far. In it: an escape not yet complete.
  let pending = ''

  return (piece) => {
    if (state === 'after') return ''
    let input = pending + piece
    pending = ''
    if (state === 'before') {
      const match = TEXT_KEY.exec(input)
      if (match === null) {
        pending = input
        return ''
      }
      state = 'text'
      input = input.slice(match.index + match[0].length)
    }
    let out = ''
    for (let i = 0; i < input.length; i++) {
      const char = input.charAt(i)
      if (char === '"') {
        state = 'after'
        return out
      }
      if (char !== '\\') {
        out += char
        continue
      }
      const code = input.charAt(i + 1)
      if (code === '') {
        pending = input.slice(i)
        return out
      }
      if (code === 'u') {
        const hex = input.slice(i + 2, i + 6)
        if (hex.length < 4) {
          pending = input.slice(i)
          return out
        }
        out += String.fromCharCode(Number.parseInt(hex, 16))
        i += 5
        continue
      }
      out += ESCAPES[code] ?? code
      i += 1
    }
    return out
  }
}
