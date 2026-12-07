import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

function setupFixtures(page) {
  let suppliers = [
    {
      id: 1,
      name: 'Apex Fasteners',
      contactName: 'Sara',
      email: 'sara@apex.example',
      phone: '555-0100',
      leadTimeDays: 3,
    },
  ]
  let settings = {
    workspaceName: 'StockRoom',
    currencyLabel: 'USD',
    defaultMinStock: 5,
    lowStockAlertsEnabled: true,
  }
  const activity = Array.from({ length: 18 }, (_, index) => {
    const id = 18 - index
    return id === 18
      ? {
          id,
          department: 'system',
          action: 'settings_updated',
          entityType: 'settings',
          entityId: null,
          summary: 'Updated workspace settings',
          detailsJson: '{}',
          createdAt: '2026-12-06 14:00:00',
        }
      : {
          id,
          department: 'inventory',
          action: 'supplier_created',
          entityType: 'supplier',
          entityId: id,
          summary: `Added supplier #${id}`,
          detailsJson: '{}',
          createdAt: '2026-12-06 13:55:00',
        }
  })

  return Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({
        json: {
          products: [
            {
              id: 11,
              name: 'Field notebook',
              category: 'Stationery',
              price: 12.5,
              quantity: 24,
              minStock: 8,
            },
          ],
        },
      }),
    ),
    page.route('**/api/skus**', (route) =>
      route.fulfill({ json: { skus: [] } }),
    ),
    page.route('**/api/suppliers**', (route) => {
      const req = route.request()
      const method = req.method()
      const path = new URL(req.url()).pathname
      if (method === 'GET') {
        return route.fulfill({ json: { suppliers } })
      }
      if (method === 'POST') {
        const body = req.postDataJSON()
        const created = { id: 2, ...body }
        suppliers.push(created)
        return route.fulfill({ status: 201, json: created })
      }
      if (method === 'PUT') {
        const id = Number(path.split('/').pop())
        const body = req.postDataJSON()
        suppliers = suppliers.map((s) => (s.id === id ? { ...s, ...body } : s))
        return route.fulfill({ json: suppliers.find((s) => s.id === id) })
      }
      if (method === 'DELETE') {
        const id = Number(path.split('/').pop())
        if (id === 1) {
          return route.fulfill({
            status: 409,
            body: 'Supplier is referenced by existing shipments and cannot be deleted',
          })
        }
        suppliers = suppliers.filter((s) => s.id !== id)
        return route.fulfill({ body: 'Supplier deleted successfully' })
      }
      return route.fulfill({ status: 404, body: 'Not found' })
    }),
    page.route('**/api/settings**', (route) => {
      const req = route.request()
      if (req.method() === 'PUT') {
        settings = { ...settings, ...req.postDataJSON() }
      }
      return route.fulfill({ json: settings })
    }),
    page.route('**/api/activity**', (route) => {
      const url = new URL(route.request().url())
      const dept = url.searchParams.get('department') || ''
      const pageNum = Number(url.searchParams.get('page') || '1')
      const limit = Number(url.searchParams.get('limit') || '15')
      const filtered = dept
        ? activity.filter((a) => a.department === dept)
        : activity
      const total = filtered.length
      const totalPages = total === 0 ? 0 : Math.ceil(total / limit)
      const items = filtered.slice((pageNum - 1) * limit, pageNum * limit)
      return route.fulfill({
        json: {
          activity: items,
          pagination: {
            page: pageNum,
            limit,
            total,
            totalPages,
          },
        },
      })
    }),
  ])
}

test('Products & Suppliers CRUD, Settings persistence, and Activity History pagination', async ({
  page,
}, testInfo) => {
  const activate = async (locator) => {
    if (testInfo.project.name === 'mobile') {
      await locator.focus()
      await locator.press('Enter')
    } else {
      await locator.click()
    }
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await setupFixtures(page)
  const pageErrors = []
  const consoleErrors = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })

  // 1. Products & Suppliers: validation, create, edit, delete restriction, delete, and Products tab
  await page.goto('./')
  const menuBtn = page.getByRole('button', { name: 'Open navigation' })
  if (await menuBtn.isVisible()) await menuBtn.click()
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Products & Suppliers', exact: true })
    .click()
  await expect(page.getByText('Apex Fasteners', { exact: true })).toBeVisible()
  await expect(page.locator('.sync-time')).toBeVisible()

  const addSupplierBtn = page.getByRole('button', { name: 'Add Supplier' })
  await activate(addSupplierBtn)
  await activate(
    page.getByRole('dialog').getByRole('button', { name: 'Add Supplier' }),
  )
  await expect(page.getByRole('dialog')).toContainText('Enter a supplier name.')

  await page.getByLabel('Supplier Name').fill('Nordic Goods')
  await page.getByLabel('Supplier Name').press('Enter')
  await expect(page.getByText('Nordic Goods', { exact: true })).toBeVisible()

  // Edit supplier
  const editNordicBtn = page.getByRole('button', { name: 'Edit Supplier: Nordic Goods' })
  await activate(editNordicBtn)
  await page.getByLabel('Supplier Name').fill('Nordic Supply')
  await activate(
    page.getByRole('dialog').getByRole('button', { name: 'Save Supplier' }),
  )
  await expect(page.getByText('Nordic Supply', { exact: true })).toBeVisible()

  // Delete restriction on referenced supplier #1
  const deleteApexBtn = page.getByRole('button', { name: 'Delete Supplier: Apex Fasteners' })
  await activate(deleteApexBtn)
  await activate(
    page.getByRole('dialog').getByRole('button', { name: 'Delete Supplier', exact: true }),
  )
  await expect(page.getByRole('dialog')).toContainText('referenced by existing shipments')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Cancel' }))

  // Delete unreferenced supplier #2
  const deleteNordicBtn = page.getByRole('button', { name: 'Delete Supplier: Nordic Supply' })
  await activate(deleteNordicBtn)
  await activate(
    page.getByRole('dialog').getByRole('button', { name: 'Delete Supplier', exact: true }),
  )
  await expect(page.getByText('Nordic Supply', { exact: true })).toHaveCount(0)

  // Switch to Products tab reuses existing ProductTable
  await activate(page.getByRole('tab', { name: 'Products' }))
  await expect(page.getByText('Field notebook')).toBeVisible()

  // 2. Settings: validation, save, and reload persistence
  await page.goto('./#settings')
  await expect(page.getByLabel('Workspace Name')).toHaveValue('StockRoom')
  await page.getByLabel('Workspace Name').fill('   ')
  await page.getByRole('button', { name: 'Save Settings' }).click()
  await expect(page.getByText('Enter a workspace name.')).toBeVisible()

  await page.getByLabel('Workspace Name').fill('Central Hub')
  await page.getByRole('button', { name: 'Save Settings' }).click()
  await expect(page.getByLabel('Workspace Name')).toHaveValue('Central Hub')
  await page.reload()
  await expect(page.getByLabel('Workspace Name')).toHaveValue('Central Hub')

  // 3. Activity History: pagination, filtering, and empty state
  await page.goto('./#activity')
  await expect(page.getByText('Updated workspace settings')).toBeVisible()
  await expect(page.getByText('Page 1 of 2')).toBeVisible()
  await activate(page.getByRole('button', { name: 'Next' }))
  await expect(page.getByText('Page 2 of 2')).toBeVisible()
  await activate(page.getByRole('button', { name: 'Previous' }))
  await expect(page.getByText('Page 1 of 2')).toBeVisible()

  await page.getByLabel('Filter by department').selectOption('inventory')
  await expect(page.getByText('Added supplier #17')).toBeVisible()
  await expect(page.getByText('Updated workspace settings')).toHaveCount(0)

  await page.getByLabel('Filter by department').selectOption('receiving')
  await expect(page.getByRole('heading', { name: 'No activity recorded' })).toBeVisible()

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze()
  expect(results.violations).toEqual([])
  expect(pageErrors).toEqual([])
  expect(
    consoleErrors.filter((msg) => !msg.includes('409 (Conflict)')),
  ).toEqual([])
})

test('Products & Suppliers tabs and Activity History handle initial load failures, refresh failures, retries, and genuine empty states', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const activate = (locator) => locator.evaluate((element) => element.click())

  let suppliersMode = 'fail'
  let skusMode = 'fail'
  let productsMode = 'fail'
  let activityMode = 'fail'

  const sampleSuppliers = [
    {
      id: 1,
      name: 'Apex Supply',
      contactName: 'Sara',
      email: 'sara@apex.test',
      phone: '555-0100',
      leadTimeDays: 3,
      notes: '',
    },
  ]
  const sampleProducts = [
    {
      id: 101,
      name: 'Steel Bolt',
      category: 'Hardware',
      price: 4.5,
      quantity: 20,
      minStock: 5,
    },
  ]
  const sampleSkus = [
    {
      id: 10,
      productId: 101,
      supplierId: 1,
      skuCode: 'SKU-BOLT-10',
      unitLabel: 'box',
      unitsPerPack: 10,
      barcodeValue: '8901010',
    },
  ]
  const sampleActivity = [
    {
      id: 1,
      department: 'inventory',
      action: 'product_created',
      entityType: 'product',
      entityId: 101,
      summary: 'Created Steel Bolt',
      createdAt: '2026-12-01 09:00:00',
    },
  ]

  await Promise.all([
    page.route('**/api/products*', (route) => {
      if (productsMode === 'fail') {
        return route.fulfill({ status: 503, body: 'Products backend offline' })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ products: sampleProducts }),
      })
    }),
    page.route('**/api/suppliers/*', (route) => {
      if (route.request().method() === 'PUT') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(sampleSuppliers[0]),
        })
      }
      return route.continue()
    }),
    page.route('**/api/suppliers', (route) => {
      if (suppliersMode === 'fail') {
        return route.fulfill({ status: 503, body: 'Suppliers backend offline' })
      }
      if (suppliersMode === 'empty') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ suppliers: [] }),
        })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ suppliers: sampleSuppliers }),
      })
    }),
    page.route('**/api/skus', (route) => {
      if (route.request().method() === 'POST') {
        return route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ ...sampleSkus[0], id: 11, skuCode: 'SKU-BOLT-11' }),
        })
      }
      if (skusMode === 'fail') {
        return route.fulfill({ status: 503, body: 'SKUs backend offline' })
      }
      if (skusMode === 'empty') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ skus: [] }),
        })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ skus: sampleSkus }),
      })
    }),
    page.route('**/api/activity*', (route) => {
      if (activityMode === 'fail') {
        return route.fulfill({ status: 503, body: 'Activity backend offline' })
      }
      if (activityMode === 'empty') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            activity: [],
            pagination: { page: 1, limit: 25, total: 0, totalPages: 1 },
          }),
        })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          activity: sampleActivity,
          pagination: { page: 1, limit: 25, total: 1, totalPages: 2 },
        }),
      })
    }),
  ])

  const card = page.locator('section.inventory-card')

  // 1. Products & Suppliers: Suppliers tab initial failure -> retry -> refresh failure preserves rows
  await page.goto('./#products-suppliers')
  await expect(page.getByRole('heading', { name: 'Could not load suppliers' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'No suppliers registered yet' })).toHaveCount(0)

  suppliersMode = 'ok'
  await card.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.getByText('Apex Supply')).toBeVisible()

  suppliersMode = 'fail'
  await activate(page.getByRole('button', { name: 'Edit Supplier: Apex Supply' }))
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Save Supplier' }))
  await expect(card.getByRole('alert')).toContainText('Suppliers backend offline')
  await expect(page.getByText('Apex Supply', { exact: true })).toBeVisible()
  suppliersMode = 'ok'
  await activate(card.getByRole('button', { name: 'Retry', exact: true }))
  await expect(card.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('Apex Supply', { exact: true })).toBeVisible()

  // 2. Products tab initial failure -> retry -> refresh failure preserves rows
  await activate(page.getByRole('tab', { name: 'Products' }))
  await expect(card.getByRole('alert')).toContainText('Products backend offline')
  productsMode = 'ok'
  await activate(card.getByRole('button', { name: 'Retry', exact: true }))
  await expect(page.getByText('Steel Bolt')).toBeVisible()

  productsMode = 'fail'
  await activate(page.getByRole('button', { name: 'Sort by ID' }))
  await expect(card.getByRole('alert')).toContainText('Products backend offline')
  await expect(page.getByText('Steel Bolt')).toBeVisible()
  productsMode = 'ok'
  await activate(card.getByRole('button', { name: 'Retry', exact: true }))
  await expect(card.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('Steel Bolt')).toBeVisible()

  // 3. SKUs tab initial failure -> retry -> refresh failure preserves rows
  await activate(page.getByRole('tab', { name: 'SKUs' }))
  await expect(page.getByRole('heading', { name: 'Could not load SKUs' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'No SKUs registered yet' })).toHaveCount(0)

  skusMode = 'ok'
  await activate(card.getByRole('button', { name: 'Retry', exact: true }))
  await expect(page.getByText('SKU-BOLT-10')).toBeVisible()

  skusMode = 'fail'
  await activate(card.getByRole('button', { name: 'Add SKU' }))
  await page.getByRole('dialog').getByLabel('Product').selectOption('101')
  await page.getByRole('dialog').getByLabel('SKU Code').fill('SKU-BOLT-11')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Add SKU' }))
  await expect(card.getByRole('alert')).toContainText('SKUs backend offline')
  await expect(page.getByText('SKU-BOLT-10')).toBeVisible()
  skusMode = 'ok'
  await activate(card.getByRole('button', { name: 'Retry', exact: true }))
  await expect(card.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('SKU-BOLT-10')).toBeVisible()

  // 4. Activity History: initial failure -> retry -> refresh failure preserves rows -> genuine empty
  await page.goto('./#activity')
  await expect(page.getByRole('heading', { name: 'Could not load activity history' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'No activity recorded' })).toHaveCount(0)

  activityMode = 'ok'
  await activate(page.getByRole('button', { name: 'Retry', exact: true }))
  await expect(page.getByText('Created Steel Bolt')).toBeVisible()

  activityMode = 'fail'
  await activate(page.getByRole('button', { name: 'Next' }))
  await expect(card.getByRole('alert')).toContainText('Activity backend offline')
  await expect(page.getByText('Created Steel Bolt')).toBeVisible()

  activityMode = 'empty'
  await activate(page.getByRole('button', { name: 'Retry', exact: true }))
  await expect(page.getByRole('heading', { name: 'No activity recorded' })).toBeVisible()
})

test('Shared settings lifecycle connects workspaceName, defaultMinStock, and lowStockAlertsEnabled without breaking stock metrics', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const activate = (locator) => locator.evaluate((element) => element.click())
  const isDesktop = testInfo.project.name !== 'mobile'

  let settingsGetFail = true
  let settingsPutFail = false
  let storedSettings = {
    workspaceName: 'StockRoom',
    currencyLabel: '',
    defaultMinStock: 5,
    lowStockAlertsEnabled: true,
  }
  const products = [
    {
      id: 201,
      name: 'Copper Valve',
      category: 'Plumbing',
      price: 15,
      quantity: 2,
      minStock: 2,
    },
  ]

  await Promise.all([
    page.route('**/api/products*', (route) => {
      if (route.request().method() === 'POST') {
        const created = route.request().postDataJSON()
        products.push(created)
        return route.fulfill({ status: 201, body: 'Created' })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ products }),
      })
    }),
    page.route('**/api/settings', (route) => {
      if (route.request().method() === 'GET') {
        if (settingsGetFail) {
          return route.fulfill({ status: 503, body: 'Settings unavailable' })
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(storedSettings),
        })
      }
      if (route.request().method() === 'PUT') {
        if (settingsPutFail) {
          return route.fulfill({ status: 500, body: 'Settings save failed' })
        }
        storedSettings = route.request().postDataJSON()
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(storedSettings),
        })
      }
      return route.continue()
    }),
  ])

  // 1. Failed startup settings load falls back safely to StockRoom without crashing
  await page.goto('./#dashboard')
  await expect(page.locator('.workspace-brand')).toHaveText('StockRoom')
  if (isDesktop) {
    await expect(page.locator('.dock .brand .dock-label')).toHaveText('StockRoom')
    await expect(page.locator('.dock .nav-count')).toHaveText('1')
  }
  await expect(page.getByTestId('low-stock')).toContainText('1')
  await expect(page.getByText('Low stock').first()).toBeVisible()

  // New product uses fallback defaultMinStock (5); editing preserves existing minStock (2)
  await activate(page.getByRole('button', { name: 'Add Product' }))
  await expect(page.getByRole('dialog').getByLabel('Minimum Stock')).toHaveValue('5')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Cancel' }))
  await activate(page.getByRole('button', { name: 'Edit Product: Copper Valve' }))
  await expect(page.getByRole('dialog').getByLabel('Minimum Stock')).toHaveValue('2')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Cancel' }))

  // 2. Settings Retry via shared owner recovers from startup GET failure, and failed save does not falsely update shared state
  settingsGetFail = false
  settingsPutFail = true
  await page.goto('./#settings')
  await expect(page.getByRole('heading', { name: 'Could not load settings' })).toBeVisible()
  await activate(page.getByRole('button', { name: 'Retry', exact: true }))
  await expect(page.getByLabel('Workspace Name')).toHaveValue('StockRoom')
  await page.getByLabel('Workspace Name').fill('Broken Save Hub')
  await activate(page.getByRole('button', { name: 'Save Settings' }))
  await expect(page.getByRole('alert')).toContainText('Settings save failed')
  await expect(page.locator('.workspace-brand')).toHaveText('StockRoom')

  // 3. Successful save updates workspaceName, defaultMinStock=0, and lowStockAlertsEnabled=false immediately
  settingsPutFail = false
  await page.getByLabel('Workspace Name').fill('Central Hub')
  await page.getByLabel('Default Minimum Stock').fill('0')
  await page.getByLabel('Enable low-stock watch alerts').uncheck()
  await activate(page.getByRole('button', { name: 'Save Settings' }))
  await expect(page.locator('.workspace-brand')).toHaveText('Central Hub')
  if (isDesktop) {
    await expect(page.locator('.dock .brand .dock-label')).toHaveText('Central Hub')
  }
  await expect(page.locator('.dock .nav-count')).toHaveCount(0)

  // Dashboard metrics, product status pills, and Stock watch remain intact & accessible
  await page.goto('./#dashboard')
  await expect(page.getByTestId('low-stock')).toContainText('1')
  await expect(page.getByText('Low stock').first()).toBeVisible()
  await activate(page.getByRole('button', { name: 'View low stock products' }))
  await expect(page.getByText('Copper Valve')).toBeVisible()

  // New product prefills defaultMinStock=0 and supports manual override; existing product stays at minStock=2
  await activate(page.getByRole('button', { name: 'Add Product' }))
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Minimum Stock')).toHaveValue('0')
  await dialog.getByLabel('Product ID').fill('202')
  await dialog.getByLabel('Product Name').fill('Brass Tee')
  await dialog.getByLabel('Category').fill('Plumbing')
  await dialog.getByLabel('Price').fill('9.50')
  await dialog.getByLabel('Quantity').fill('10')
  await dialog.getByLabel('Minimum Stock').fill('4')
  await activate(dialog.getByRole('button', { name: 'Save Product' }))
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Brass Tee')).toBeVisible()
  await activate(page.getByRole('button', { name: 'Edit Product: Copper Valve' }))
  await expect(page.getByRole('dialog').getByLabel('Minimum Stock')).toHaveValue('2')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Cancel' }))

  // 4. Reload persists saved settings; re-enabling alerts restores nav badge
  await page.reload()
  await expect(page.locator('.workspace-brand')).toHaveText('Central Hub')
  await expect(page.locator('.dock .nav-count')).toHaveCount(0)

  await page.goto('./#settings')
  await page.getByLabel('Enable low-stock watch alerts').check()
  await activate(page.getByRole('button', { name: 'Save Settings' }))
  if (isDesktop) {
    await expect(page.locator('.dock .nav-count')).toHaveText('1')
  } else {
    await expect(page.locator('.dock .nav-count')).toHaveCount(1)
  }
})

test('Direct #settings navigation gates form while single startup GET is pending and becomes usable once loaded', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const activate = (locator) => locator.evaluate((element) => element.click())
  let settingsGetCount = 0
  let releaseGet
  const getGate = new Promise((resolve) => {
    releaseGet = resolve
  })

  await Promise.all([
    page.route('**/api/products*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ products: [] }),
      }),
    ),
    page.route('**/api/settings', async (route) => {
      if (route.request().method() === 'GET') {
        settingsGetCount += 1
        await getGate
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            workspaceName: 'SingleFetch Hub',
            currencyLabel: 'USD',
            defaultMinStock: 8,
            lowStockAlertsEnabled: true,
          }),
        })
      }
      if (route.request().method() === 'PUT') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(route.request().postDataJSON()),
        })
      }
      return route.continue()
    }),
  ])

  await page.goto('./#settings')
  await expect(page.getByRole('heading', { name: 'Loading workspace settings' })).toBeVisible()
  await expect(page.getByLabel('Workspace Name')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Save Settings' })).toHaveCount(0)
  expect(settingsGetCount).toBe(1)

  releaseGet()
  await expect(page.getByRole('heading', { name: 'Loading workspace settings' })).toHaveCount(0)
  await expect(page.getByLabel('Workspace Name')).toHaveValue('SingleFetch Hub')
  await expect(page.getByLabel('Default Minimum Stock')).toHaveValue('8')
  await expect(page.locator('.workspace-brand')).toHaveText('SingleFetch Hub')
  expect(settingsGetCount).toBe(1)

  await page.getByLabel('Workspace Name').fill('Usable Hub')
  await activate(page.getByRole('button', { name: 'Save Settings' }))
  await expect(page.locator('.workspace-brand')).toHaveText('Usable Hub')
})
