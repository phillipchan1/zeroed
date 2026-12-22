import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { railFor, SPLIT_QUERY } from './foldable.ts'

// Duo: a strip on one side only. Mirrored if the device is turned over.
assert.equal(railFor(0, 84, false), 'end', 'closed Duo')
assert.equal(railFor(84, 0, false), 'start', 'strip on the left')
assert.equal(railFor(0, 84, true), 'end', 'open Duo, landscape')
// No strip reported (Safari, which draws its own chrome): width alone decides.
assert.equal(railFor(0, 0, true), 'end', 'book width without insets')
// Everything else keeps the bottom bar.
assert.equal(railFor(0, 0, false), null, 'ordinary phone')
assert.equal(railFor(62, 62, false), null, 'notched iPhone in landscape')
assert.equal(railFor(0, 20, false), null, 'a corner inset is not a strip')

// The stylesheet can't import the query, so hold the copies together here.
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8')
assert.ok(css.includes(`@media ${SPLIT_QUERY} {`), 'index.css uses SPLIT_QUERY verbatim')

console.log('foldable: ok')
