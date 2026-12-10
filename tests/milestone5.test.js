import assert from 'node:assert/strict'
import test from 'node:test'
import { createApi } from '../src/api.js'
import {
  formatPercent,
  formatValuation,
  validateAnalyticsDateRange,
} from '../src/domain.js'

test('formatValuation handles neutral empty currencyLabel and configured labels', () => {
  assert.equal(formatValuation(24350.75, ''), '24,350.75')
  assert.equal(formatValuation(24350.75, '   '), '24,350.75')
  assert.equal(formatValuation(24350.75, 'PKR'), 'PKR 24,350.75')
  assert.equal(formatValuation(0, 'EUR'), 'EUR 0.00')
})

test('formatPercent formats finite rates and handles null denominators safely', () => {
  assert.equal(formatPercent(null), '—')
  assert.equal(formatPercent(undefined), '—')
  assert.equal(formatPercent(0.9583), '95.8%')
  assert.equal(formatPercent(1), '100%')
})

test('validateAnalyticsDateRange validates ISO format, calendar dates, and range order', () => {
  assert.equal(validateAnalyticsDateRange('', ''), '')
  assert.equal(validateAnalyticsDateRange('2026-12-01', '2026-12-06'), '')
  assert.equal(validateAnalyticsDateRange('2024-02-29', '2024-03-01'), '')
  assert.match(validateAnalyticsDateRange('2026-02-29', ''), /YYYY-MM-DD/)
  assert.match(validateAnalyticsDateRange('2026-13-01', ''), /YYYY-MM-DD/)
  assert.match(validateAnalyticsDateRange('', '2026-04-31'), /YYYY-MM-DD/)
  assert.match(validateAnalyticsDateRange('1969-12-31', ''), /YYYY-MM-DD/)
  assert.match(
    validateAnalyticsDateRange('2026-12-10', '2026-12-01'),
    /not be after/i,
  )
  assert.match(validateAnalyticsDateRange('12/01/2026', ''), /YYYY-MM-DD/)
})

test('analytics API client calls exact endpoints with query parameters', async () => {
  const calls = []
  const api = createApi('/api', async (url) => {
    calls.push(url)
    if (url.includes('/analytics/overview')) {
      return new Response(
        JSON.stringify({
          summary: {
            totalProducts: 1,
            totalAvailableStock: 5,
            lowStockCount: 0,
            outOfStockCount: 0,
            catalogValuation: 50,
            currencyLabel: '',
          },
          byCategory: [],
          lowestStockProducts: [],
          highestUnitPriceProducts: [],
        }),
        { status: 200 },
      )
    }
    if (url.includes('/analytics/movements')) {
      return new Response(
        JSON.stringify({
          summary: { totalIncreases: 5, totalDecreases: 0, netDelta: 5 },
          byType: [],
          movements: [],
          pagination: { page: 2, limit: 10, total: 12, totalPages: 2 },
        }),
        { status: 200 },
      )
    }
    if (url.includes('/analytics/suppliers')) {
      return new Response(JSON.stringify({ suppliers: [] }), { status: 200 })
    }
    if (url.includes('/analytics/shipments')) {
      return new Response(
        JSON.stringify({ summary: {}, byStatus: [], trends: [] }),
        { status: 200 },
      )
    }
    if (url.includes('/analytics/verification')) {
      return new Response(
        JSON.stringify({
          summary: {},
          byStatus: [],
          snapshotByLatestUpdate: [],
        }),
        { status: 200 },
      )
    }
    return new Response(
      JSON.stringify({ totalEvents: 0, byDepartment: [], byAction: [], trends: [] }),
      { status: 200 },
    )
  })

  await api.analytics.overview({ lowLimit: 5, priceLimit: 8 })
  await api.analytics.suppliers({ from: '2026-12-01', to: '2026-12-06' })
  await api.analytics.shipments({ from: '2026-12-01' })
  await api.analytics.movements({
    productId: '3',
    movementType: 'manual_adjustment',
    from: '2026-12-01',
    to: '2026-12-06',
    page: 2,
    limit: 10,
  })
  await api.analytics.verification()
  await api.analytics.activity({ to: '2026-12-06' })

  assert.equal(calls[0], '/api/analytics/overview?lowLimit=5&priceLimit=8')
  assert.equal(calls[1], '/api/analytics/suppliers?from=2026-12-01&to=2026-12-06')
  assert.equal(calls[2], '/api/analytics/shipments?from=2026-12-01')
  assert.equal(
    calls[3],
    '/api/analytics/movements?page=2&limit=10&productId=3&movementType=manual_adjustment&from=2026-12-01&to=2026-12-06',
  )
  assert.equal(calls[4], '/api/analytics/verification')
  assert.equal(calls[5], '/api/analytics/activity?to=2026-12-06')
})
