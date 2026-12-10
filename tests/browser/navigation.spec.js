import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { NAV_GROUPS } from '../../src/navigation.js'

const sampleProducts = [
  {
    id: 11,
    name: 'Field notebook',
    category: 'Stationery',
    price: 12.5,
    quantity: 24,
    minStock: 8,
  },
  {
    id: 4,
    name: 'Ceramic cup',
    category: 'Home',
    price: 18,
    quantity: 2,
    minStock: 5,
  },
]

async function mockInventoryApi(page) {
  await Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({ json: { products: sampleProducts } }),
    ),
    page.route('**/api/products/lowest-stock', (route) =>
      route.fulfill({ json: { products: [sampleProducts[1]] } }),
    ),
    page.route('**/api/suppliers**', (route) =>
      route.fulfill({ json: { suppliers: [] } }),
    ),
    page.route('**/api/settings**', (route) =>
      route.fulfill({
        json: {
          workspaceName: 'StockRoom',
          currencyLabel: '',
          defaultMinStock: 5,
          lowStockAlertsEnabled: true,
        },
      }),
    ),
    page.route('**/api/activity**', (route) =>
      route.fulfill({
        json: {
          activity: [],
          pagination: { page: 1, limit: 15, total: 0, totalPages: 0 },
        },
      }),
    ),
    page.route('**/api/skus**', (route) =>
      route.fulfill({ json: { skus: [] } }),
    ),
    page.route('**/api/shipments**', (route) =>
      route.fulfill({ json: { shipments: [] } }),
    ),
    page.route('**/api/receiving/queue**', (route) =>
      route.fulfill({ json: { cartons: [] } }),
    ),
    page.route('**/api/verification/queue**', (route) =>
      route.fulfill({ json: { cartons: [] } }),
    ),
    page.route('**/api/analytics/overview**', (route) =>
      route.fulfill({
        json: {
          summary: {
            totalProducts: 0,
            totalAvailableStock: 0,
            lowStockCount: 0,
            outOfStockCount: 0,
            catalogValuation: 0,
            currencyLabel: '',
          },
          byCategory: [],
          lowestStockProducts: [],
          highestUnitPriceProducts: [],
        },
      }),
    ),
    page.route('**/api/analytics/suppliers**', (route) =>
      route.fulfill({ json: { suppliers: [] } }),
    ),
    page.route('**/api/analytics/shipments**', (route) =>
      route.fulfill({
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
      }),
    ),
    page.route('**/api/analytics/movements**', (route) =>
      route.fulfill({
        json: {
          summary: { totalIncreases: 0, totalDecreases: 0, netDelta: 0 },
          byType: [],
          movements: [],
          pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
        },
      }),
    ),
    page.route('**/api/analytics/verification**', (route) =>
      route.fulfill({
        json: {
          summary: {
            approvedQty: 0,
            rejectedQty: 0,
            discrepantQty: 0,
            pendingVerificationUnits: 0,
          },
          byStatus: [],
          snapshotByLatestUpdate: [],
        },
      }),
    ),
    page.route('**/api/analytics/activity**', (route) =>
      route.fulfill({
        json: {
          totalEvents: 0,
          byDepartment: [],
          byAction: [],
          trends: [],
        },
      }),
    ),
  ])
}

async function openNavigation(page) {
  const menu = page.getByRole('button', { name: 'Open navigation' })
  if (await menu.isVisible()) await menu.click()
}

test('all 11 navigation sections, hash sync, refresh, back/forward and accessibility work', async ({
  page,
}) => {
  await mockInventoryApi(page)
  const pageErrors = []
  const consoleErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })

  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible()

  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      await openNavigation(page)
      await page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('button', { name: item.label, exact: true })
        .click()
      await expect(page).toHaveURL(new RegExp(`#${item.hash}$`))
      await expect(
        page.getByRole('heading', { name: item.label, exact: true }),
      ).toBeVisible()
      await expect(page.locator('.breadcrumb')).toContainText(group.label)
      await expect(page.locator('.breadcrumb')).toContainText(item.label)
    }
  }

  // Browser back & forward navigation
  await page.goBack()
  await expect(page).toHaveURL(/#activity$/)
  await expect(
    page.getByRole('heading', { name: 'Activity History', exact: true }),
  ).toBeVisible()
  await page.goForward()
  await expect(page).toHaveURL(/#settings$/)
  await expect(
    page.getByRole('heading', { name: 'Settings', exact: true }),
  ).toBeVisible()

  // Direct hash access & reload
  await page.goto('./#receiving')
  await expect(
    page.getByRole('heading', { name: 'Receiving', exact: true }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Receiving', exact: true }),
  ).toBeVisible()

  // Accessibility check on department scaffold page
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze()
  expect(results.violations).toEqual([])

  expect(pageErrors).toEqual([])
  expect(consoleErrors).toEqual([])
})

test('Dashboard and Inventory have distinct responsibilities and Check Lowest Stock navigates to Inventory', async ({
  page,
}) => {
  await mockInventoryApi(page)
  await page.goto('./#dashboard')

  // Dashboard shows KPI cards + StockInsights, without ProductTable or Add Product
  await expect(page.getByTestId('total-products')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Stock health' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Stock review' })).toBeVisible()
  await expect(page.locator('.inventory-card')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Add Product', exact: true })).toHaveCount(0)

  // Check Lowest Stock navigates to #inventory with lowest-stock filter active
  await page.getByRole('button', { name: 'Check Lowest Stock' }).click()
  await expect(page).toHaveURL(/#inventory$/)
  await expect(page.getByRole('heading', { name: 'Inventory', exact: true })).toBeVisible()
  await expect(page.locator('.stats-grid')).toHaveCount(0)
  await expect(page.locator('.insights-grid')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Add Product', exact: true })).toBeVisible()
  await expect(page.locator('tbody tr')).toHaveCount(1)

  // Browser back & forward preserve Dashboard -> Inventory lowest-stock flow
  await page.goBack()
  await expect(page).toHaveURL(/#dashboard$/)
  await expect(page.getByTestId('total-products')).toBeVisible()
  await expect(page.locator('.inventory-card')).toHaveCount(0)

  await page.goForward()
  await expect(page).toHaveURL(/#inventory$/)
  await expect(page.locator('tbody tr')).toHaveCount(1)

  // Stock Watch remains a filtered product table without Dashboard KPIs
  await page.goto('./#stock-watch')
  await expect(page.getByRole('heading', { name: 'Stock watch', exact: true })).toBeVisible()
  await expect(page.locator('.stats-grid')).toHaveCount(0)
  await expect(page.getByRole('table')).toBeVisible()
})
