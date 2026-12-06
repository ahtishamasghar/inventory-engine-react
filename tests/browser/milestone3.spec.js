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
