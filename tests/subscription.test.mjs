import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flexCapacity, flexQuote, hasSubscriptionAccess } from '../lib/subscription.ts'

test('VAT is included in the base fee and added to extras', () => {
  const base = flexQuote(flexCapacity({ barbers: 0, locations: 0 }))
  const extraLocation = flexQuote(flexCapacity({ barbers: 0, locations: 1 }))
  const extras = flexQuote(flexCapacity({ barbers: 2, locations: 2 }))
  assert.deepEqual(base, { barbers: 0, locations: 0, subtotal: 413, vat: 87, total: 500 })
  assert.equal(extraLocation.total, 561)
  assert.equal(extras.total, 863)
})

test('grandfathered subscriptions still quote their original exclusive base fee', () => {
  const quote = flexQuote(flexCapacity({ barbers: 1, locations: 1 }), false)
  assert.deepEqual(quote, { barbers: 1, locations: 1, subtotal: 650, vat: 137, total: 787 })
})

test('temporary access expires without affecting an active Stripe subscription', () => {
  const now = Date.now()
  const grant = { barbers: 3, locations: 2, expires_at: new Date(now + 60_000).toISOString() }
  const expiredGrant = { ...grant, expires_at: new Date(now - 60_000).toISOString() }

  assert.equal(hasSubscriptionAccess({ status: null, accessGrant: grant }), true)
  assert.equal(hasSubscriptionAccess({ status: 'canceled', accessGrant: expiredGrant }), false)
  assert.equal(hasSubscriptionAccess({ status: 'active', accessGrant: expiredGrant }), true)
})
