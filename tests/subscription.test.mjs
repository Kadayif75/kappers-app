import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dutchVatCents, flexCapacity, flexQuote } from '../lib/subscription.ts'

test('base subscription and additional locations keep their configured prices and VAT rounding', () => {
  const base = flexQuote(flexCapacity({ barbers: 0, locations: 0 }))
  const extraLocation = flexQuote(flexCapacity({ barbers: 0, locations: 1 }))
  const extras = flexQuote(flexCapacity({ barbers: 2, locations: 2 }))
  assert.equal(base.total + dutchVatCents(base.total), 605)
  assert.equal(extraLocation.total + dutchVatCents(extraLocation.total), 666)
  assert.equal(extras.total + dutchVatCents(extras.total), 968)
})
