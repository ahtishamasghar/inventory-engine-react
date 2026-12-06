import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

function buildRoutes(page, state) {
  return Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({ json: { products: [] } }),
    ),
    page.route('**/api/analytics/overview**', (route) => {
      state.overviewCalls += 1
      if (state.overviewFail) {
        return route.fulfill({ status: 503, body: 'Overview unavailable' })
      }
      return route.fulfill({
        json: {
          summary: {
            totalProducts: 4,
            totalAvailableStock: 39,
            lowStockCount: 3,
            outOfStockCount: 1,
            catalogValuation: 5728,
            currencyLabel: state.currencyLabel,
          },
          byCategory: [
            {
              category: 'Automation',
              productCount: 2,
              totalStock: 28,
              catalogValuation: 5680,
            },
            {
              category: 'Hardware',
              productCount: 2,
              totalStock: 11,
              catalogValuation: 48,
            },
          ],
          lowestStockProducts: [
            {
              id: 5,
              name: 'Empty Bin',
              category: 'Hardware',
              price: 5,
              quantity: 0,
              minStock: 2,
            },
            {
              id: 2,
              name: 'Copper Gasket',
              category: 'Hardware',
              price: 12,
              quantity: 3,
              minStock: 5,
            },
          ],
          highestUnitPriceProducts: [
            {
              id: 3,
              name: 'Servo Motor',
              category: 'Automation',
              price: 250,
              quantity: 20,
              minStock: 5,
            },
          ],
        },
      })
    }),
    page.route('**/api/analytics/suppliers**', (route) => {
      const url = new URL(route.request().url())
      state.supplierQueries.push({
        from: url.searchParams.get('from') || '',
        to: url.searchParams.get('to') || '',
      })
      return route.fulfill({
        json: {
          suppliers: [
            {
              supplierId: 1,
              supplierName: 'Apex Fasteners',
              shipmentCount: 2,
              cancelledCount: 1,
              expectedQty: 26,
              receivedQty: 21,
              approvedQty: 10,
              rejectedQty: 1,
              discrepantQty: 1,
              receivingFillRate: 21 / 26,
              approvalRate: 10 / 12,
              discrepancyRate: 2 / 12,
            },
          ],
        },
      })
    }),
    page.route('**/api/analytics/shipments**', (route) => {
      const url = new URL(route.request().url())
      const from = url.searchParams.get('from') || ''
      state.shipmentQueries.push(from)
      if (from === '2020-01-01') {
        return route.fulfill({
          json: {
            summary: {
              totalShipments: 0,
              cancelledCount: 0,
              expectedQty: 0,
              receivedQty: 0,
              approvedQty: 0,
              rejectedQty: 0,
              discrepantQty: 0,
            },
            byStatus: [],
            trends: [],
          },
        })
      }
      return route.fulfill({
        json: {
          summary: {
            totalShipments: 2,
            cancelledCount: 1,
            expectedQty: 26,
            receivedQty: 21,
            approvedQty: 10,
            rejectedQty: 1,
            discrepantQty: 1,
          },
          byStatus: [
            { status: 'partially_verified', count: 1 },
            { status: 'closed', count: 1 },
            { status: 'cancelled', count: 1 },
          ],
          trends: [
            {
              date: '2026-12-06',
              shipmentCount: 2,
              expectedQty: 26,
              receivedQty: 21,
            },
          ],
        },
      })
    }),
    page.route('**/api/analytics/movements**', (route) => {
      const url = new URL(route.request().url())
      const pageNum = Number(url.searchParams.get('page') || '1')
      const movementType = url.searchParams.get('movementType') || ''
      const productId = url.searchParams.get('productId') || ''
      state.movementQueries.push({ pageNum, movementType, productId })
      const items =
        pageNum === 2
          ? [
              {
                id: 1,
                productId: 1,
                productName: 'Steel Bolt',
                cartonId: 1,
                movementType: 'verification_receipt',
                quantityDelta: 8,
                balanceAfter: 8,
                reason: 'Verified carton',
                createdAt: '2026-12-06 10:00:00',
              },
            ]
          : [
              {
                id: 2,
                productId: 3,
                productName: 'Servo Motor',
                cartonId: null,
                movementType: movementType || 'manual_adjustment',
                quantityDelta: 4,
                balanceAfter: 24,
                reason: 'Recount',
                createdAt: '2026-12-06 11:00:00',
              },
            ]
      return route.fulfill({
        json: {
          summary: { totalIncreases: 12, totalDecreases: 2, netDelta: 10 },
          byType: [{ movementType: 'verification_receipt', count: 1, netDelta: 8 }],
          movements: items,
          pagination: { page: pageNum, limit: 10, total: 12, totalPages: 2 },
        },
      })
    }),
    page.route('**/api/analytics/verification**', (route) =>
      route.fulfill({
        json: {
          summary: {
            approvedQty: 10,
            rejectedQty: 1,
            discrepantQty: 1,
            pendingVerificationUnits: 5,
          },
          byStatus: [
            {
              verificationStatus: 'partially_verified',
              cartonCount: 1,
              approvedQty: 8,
              rejectedQty: 1,
              discrepantQty: 1,
            },
          ],
          snapshotByLatestUpdate: [
            {
              date: '2026-12-06',
              cartonCount: 2,
              approvedQty: 10,
              rejectedQty: 1,
              discrepantQty: 1,
            },
          ],
        },
      }),
    ),
    page.route('**/api/analytics/activity**', (route) =>
      route.fulfill({
        json: {
          totalEvents: 7,
          byDepartment: [
            { department: 'receiving', count: 3 },
            { department: 'verification', count: 4 },
          ],
          byAction: [
            { department: 'verification', action: 'carton_verified', count: 4 },
          ],
          trends: [{ date: '2026-12-06', department: 'verification', count: 4 }],
        },
      }),
    ),
  ])
}

test('Reports & Analytics renders all 6 sections, neutral currency, date semantics, filters, pagination, and retry', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const activate = async (locator) => {
    if (testInfo.project.name === 'mobile') {
      await locator.focus()
      await locator.press('Enter')
    } else {
      await locator.click()
    }
  }
  const state = {
    currencyLabel: '',
    overviewFail: true,
    overviewCalls: 0,
    supplierQueries: [],
    shipmentQueries: [],
    movementQueries: [],
  }
  await buildRoutes(page, state)

  await page.goto('./#reports')
  await expect(
    page.getByRole('heading', { name: 'Reports & Analytics', exact: true }),
  ).toBeVisible()

  // Overview section shows independent error & retry while other sections succeed
  await expect(page.getByText('Overview unavailable')).toBeVisible()
  await expect(page.getByText('Apex Fasteners')).toBeVisible()
  await expect(
    page.getByText(/cumulative carton outcomes/i),
  ).toBeVisible()
  await expect(
    page.getByText(/grouped by latest verified_at update, not daily throughput/i),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Daily Activity Trends', exact: true }),
  ).toBeVisible()
  await expect(page.getByText('carton_verified')).toBeVisible()

  // Retry overview -> neutral valuation (no USD/PKR assumed) & DSA panels
  state.overviewFail = false
  await activate(page.getByRole('button', { name: 'Retry' }))
  await expect(page.getByText('5,728.00')).toBeVisible()
  await expect(page.getByText('Catalog Retail Valuation (Neutral)')).toBeVisible()
  await expect(page.getByText('Empty Bin')).toBeVisible()
  await expect(page.getByText('Servo Motor (#3)')).toBeVisible()

  // Invalid date range blocks API calls and shows alert
  await page.getByLabel('From', { exact: true }).fill('2026-12-10')
  await page.getByLabel('To', { exact: true }).fill('2026-12-01')
  await activate(page.getByRole('button', { name: 'Apply Range' }))
  await expect(page.getByText('From date must not be after To date.')).toBeVisible()

  // Valid past range triggers period reports & shows empty state on Shipments
  await page.getByLabel('From', { exact: true }).fill('2020-01-01')
  await page.getByLabel('To', { exact: true }).fill('2020-01-31')
  await activate(page.getByRole('button', { name: 'Apply Range' }))
  await expect(page.getByText('No shipments created in this period.')).toBeVisible()
  expect(state.supplierQueries.at(-1)).toEqual({
    from: '2020-01-01',
    to: '2020-01-31',
  })

  // Clear range & test movement pagination + filter synchronization
  await activate(page.getByRole('button', { name: 'Clear' }))
  await page.getByLabel('Filter movements by type').selectOption('manual_adjustment')
  await expect
    .poll(() => state.movementQueries.at(-1)?.movementType)
    .toBe('manual_adjustment')

  await activate(page.getByRole('button', { name: 'Next' }))
  await expect
    .poll(() => state.movementQueries.at(-1)?.pageNum)
    .toBe(2)
  await expect(page.getByText('Steel Bolt (#1)')).toBeVisible()

  const a11y = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze()
  expect(a11y.violations).toEqual([])
})
