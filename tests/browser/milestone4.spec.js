import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

function setupMilestone4Fixtures(page) {
  const products = [
    {
      id: 10,
      name: 'Steel Bolt',
      category: 'Hardware',
      price: 1.5,
      quantity: 5,
      minStock: 10,
    },
  ]
  const suppliers = [
    {
      id: 1,
      name: 'Apex Fasteners',
      contactName: 'Sara',
      email: 'sara@apex.example',
      phone: '555-0100',
      leadTimeDays: 3,
    },
  ]
  const skus = [
    {
      id: 1,
      productId: 10,
      supplierId: 1,
      skuCode: 'APEX-BOLT-10',
      barcodeValue: '123456',
      unitLabel: 'box',
      unitsPerPack: 10,
    },
  ]
  const shipments = []
  const cartons = []

  return Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({ json: { products } }),
    ),
    page.route('**/api/suppliers**', (route) =>
      route.fulfill({ json: { suppliers } }),
    ),
    page.route('**/api/skus**', (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON()
        const created = { id: skus.length + 1, ...body }
        skus.push(created)
        return route.fulfill({ status: 201, json: created })
      }
      return route.fulfill({ json: { skus } })
    }),
    page.route('**/api/shipments**', (route) => {
      const req = route.request()
      const method = req.method()
      const path = new URL(req.url()).pathname
      if (method === 'POST' && !path.endsWith('/cancel')) {
        const body = req.postDataJSON()
        const shipmentId = shipments.length + 1
        const shipment = {
          id: shipmentId,
          referenceCode: body.referenceCode,
          supplierId: body.supplierId,
          supplierName: 'Apex Fasteners',
          status: 'expected',
          expectedAt: null,
          notes: body.notes || '',
          itemCount: body.items.length,
          cartonCount: 1,
          expectedQty: body.items[0].expectedQty,
          receivedQty: 0,
          approvedQty: 0,
          rejectedQty: 0,
          discrepantQty: 0,
        }
        shipments.push(shipment)
        const carton = {
          id: cartons.length + 1,
          cartonUid: 'CTN-0001-0001-001',
          qrCode: 'STOCKROOM:CTN:CTN-0001-0001-001',
          shipmentItemId: 1,
          expectedQty: body.items[0].expectedQty,
          receivedQty: 0,
          approvedQty: 0,
          rejectedQty: 0,
          discrepantQty: 0,
          receivingStatus: 'expected',
          verificationStatus: 'pending',
          notes: '',
          shipmentId,
          shipmentReference: shipment.referenceCode,
          shipmentStatus: 'expected',
          supplierId: 1,
          supplierName: 'Apex Fasteners',
          productId: 10,
          productName: 'Steel Bolt',
          skuId: 1,
          skuCode: 'APEX-BOLT-10',
        }
        cartons.push(carton)
        return route.fulfill({
          status: 201,
          json: { shipment, items: [], cartons: [carton] },
        })
      }
      if (/\/\d+$/.test(path)) {
        const id = Number(path.split('/').pop())
        const shipment = shipments.find((s) => s.id === id)
        return route.fulfill({
          json: {
            shipment,
            items: [],
            cartons: cartons.filter((c) => c.shipmentId === id),
          },
        })
      }
      return route.fulfill({ json: { shipments } })
    }),
    page.route('**/api/receiving/queue**', (route) =>
      route.fulfill({
        json: {
          cartons: cartons.filter((c) =>
            ['expected', 'partially_received'].includes(c.receivingStatus),
          ),
        },
      }),
    ),
    page.route('**/api/cartons/*/receive', (route) => {
      const body = route.request().postDataJSON()
      const c = cartons[0]
      c.receivedQty += body.receivedQty
      c.receivingStatus =
        c.receivedQty >= c.expectedQty ? 'received' : 'partially_received'
      shipments[0].receivedQty = c.receivedQty
      shipments[0].status = c.receivingStatus
      return route.fulfill({ json: c })
    }),
    page.route('**/api/verification/queue**', (route) =>
      route.fulfill({
        json: {
          cartons: cartons.filter(
            (c) =>
              c.receivedQty >
              c.approvedQty + c.rejectedQty + c.discrepantQty,
          ),
        },
      }),
    ),
    page.route('**/api/cartons/*/verify', (route) => {
      const body = route.request().postDataJSON()
      const c = cartons[0]
      c.approvedQty += body.approvedQty
      c.rejectedQty += body.rejectedQty
      c.discrepantQty += body.discrepantQty
      c.verificationStatus = 'discrepancy'
      products[0].quantity += body.approvedQty
      return route.fulfill({ json: c })
    }),
  ])
}

test('Milestone 4 inbound flow: Shipment -> Partial Receiving -> Verification updates stock', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await setupMilestone4Fixtures(page)
  const activate = async (locator) => {
    if (testInfo.project.name === 'mobile') {
      await locator.focus()
      await locator.press('Enter')
    } else {
      await locator.click()
    }
  }

  // 1. Create Shipment
  await page.goto('./#shipments')
  await activate(page.getByRole('button', { name: 'Create Shipment' }).first())
  await page.getByLabel('Reference Code').fill('SHP-2026-100')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Create Shipment' }))
  await expect(page.getByText('SHP-2026-100', { exact: true })).toBeVisible()

  // Inspect cartons
  await activate(page.getByRole('button', { name: 'Inspect Shipment: SHP-2026-100' }))
  await expect(page.getByText('CTN-0001-0001-001')).toBeVisible()
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }))

  // 2. Partial Receiving (6 of 10)
  await page.goto('./#receiving')
  await expect(page.getByText('CTN-0001-0001-001')).toBeVisible()
  await activate(page.getByRole('button', { name: 'Receive Carton: CTN-0001-0001-001' }))
  await page.getByLabel('Units Received Now').fill('6')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByText('partially_received', { exact: true })).toBeVisible()

  // Over-receiving beyond remaining expected quantity (4 remaining) is blocked client-side
  await activate(page.getByRole('button', { name: 'Receive Carton: CTN-0001-0001-001' }))
  await expect(page.getByLabel('Units Received Now')).toHaveAttribute('max', '4')
  await page.getByLabel('Units Received Now').fill('5')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Enter at most 4 remaining unit(s).')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Cancel' }))

  // 3. Partial Verification (approved=4, rejected=1, discrepant=1)
  await page.goto('./#verification')
  await expect(page.getByText('CTN-0001-0001-001', { exact: true })).toBeVisible()
  await activate(page.getByRole('button', { name: 'Verify Carton: CTN-0001-0001-001' }))
  await page.getByLabel('Approved Qty (adds stock)').fill('4')
  await page.getByLabel('Rejected Qty (excluded)').fill('1')
  await page.getByLabel('Discrepant Qty (excluded)').fill('1')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Commit Verification' }))
  await expect(page.getByRole('heading', { name: 'No cartons awaiting verification' })).toBeVisible()

  // 4. Verify Dashboard stock increased only by approvedQty (+4 -> 9)
  await page.goto('./#dashboard')
  await expect(page.getByTestId('total-stock')).toHaveText('9')

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze()
  expect(results.violations).toEqual([])
})

test('Receiving preserves requestId across retries, modal close/reopen, and department switches', async ({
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

  const cartons = [
    {
      id: 1,
      cartonUid: 'CTN-RETRY-001',
      qrCode: 'STOCKROOM:CTN:CTN-RETRY-001',
      shipmentItemId: 1,
      expectedQty: 10,
      receivedQty: 0,
      approvedQty: 0,
      rejectedQty: 0,
      discrepantQty: 0,
      receivingStatus: 'expected',
      verificationStatus: 'pending',
      notes: '',
      shipmentId: 1,
      shipmentReference: 'SHP-RETRY-1',
      shipmentStatus: 'expected',
      supplierId: 1,
      supplierName: 'Apex Fasteners',
      productId: 10,
      productName: 'Steel Bolt',
      skuId: 1,
      skuCode: 'APEX-BOLT-10',
    },
    {
      id: 2,
      cartonUid: 'CTN-OTHER-002',
      qrCode: 'STOCKROOM:CTN:CTN-OTHER-002',
      shipmentItemId: 1,
      expectedQty: 10,
      receivedQty: 0,
      approvedQty: 0,
      rejectedQty: 0,
      discrepantQty: 0,
      receivingStatus: 'expected',
      verificationStatus: 'pending',
      notes: '',
      shipmentId: 1,
      shipmentReference: 'SHP-RETRY-1',
      shipmentStatus: 'expected',
      supplierId: 1,
      supplierName: 'Apex Fasteners',
      productId: 10,
      productName: 'Steel Bolt',
      skuId: 1,
      skuCode: 'APEX-BOLT-10',
    },
  ]

  const receivedRequests = []
  const nextBehavior = {
    'CTN-RETRY-001': 'network_fail',
    'CTN-OTHER-002': 'network_fail',
  }

  await Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({
        json: {
          products: [
            {
              id: 10,
              name: 'Steel Bolt',
              category: 'Hardware',
              price: 1.5,
              quantity: 5,
              minStock: 10,
            },
          ],
        },
      }),
    ),
    page.route('**/api/receiving/queue**', (route) =>
      route.fulfill({
        json: {
          cartons: cartons.filter((c) => c.receivedQty < c.expectedQty),
        },
      }),
    ),
    page.route('**/api/cartons/*/receive', (route) => {
      const uid = decodeURIComponent(
        new URL(route.request().url()).pathname.split('/').slice(-2)[0],
      )
      const body = route.request().postDataJSON()
      receivedRequests.push({ uid, ...body })
      const mode = nextBehavior[uid]
      if (mode === 'network_fail') {
        return route.abort('failed')
      }
      if (mode === '409') {
        return route.fulfill({
          status: 409,
          body: 'Request ID already used with a different receiving payload.',
        })
      }
      if (mode === '400') {
        return route.fulfill({
          status: 400,
          body: 'Invalid receiving quantity.',
        })
      }
      const target = cartons.find((c) => c.cartonUid === uid)
      target.receivedQty += body.receivedQty
      target.receivingStatus =
        target.receivedQty >= target.expectedQty ? 'received' : 'partially_received'
      return route.fulfill({ json: target })
    }),
  ])

  await page.goto('./#receiving')
  await expect(page.getByText('CTN-RETRY-001', { exact: true })).toBeVisible()

  // Seed a pending failure on CTN-OTHER-002 to verify per-carton isolation
  await activate(page.getByRole('button', { name: 'Receive Carton: CTN-OTHER-002' }))
  await page.getByLabel('Units Received Now').fill('3')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await expect(page.getByLabel('Units Received Now')).toBeDisabled()
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Cancel' }))

  // 1. Network failure on CTN-RETRY-001 -> inputs lock immediately
  await activate(page.getByRole('button', { name: 'Receive Carton: CTN-RETRY-001' }))
  await page.getByLabel('Units Received Now').fill('4')
  await page.getByLabel('Dock Notes (optional)').fill('Pallet 1')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await expect(page.getByLabel('Units Received Now')).toBeDisabled()
  await expect(page.getByLabel('Dock Notes (optional)')).toBeDisabled()

  // Close modal, switch to Dashboard, then return to Receiving
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Cancel' }))
  const menuBtn = page.getByRole('button', { name: 'Open navigation' })
  if (await menuBtn.isVisible()) await menuBtn.click()
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Dashboard', exact: true })
    .click()
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible()

  if (await menuBtn.isVisible()) await menuBtn.click()
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Receiving', exact: true })
    .click()

  // 2. Reopen CTN-RETRY-001 -> locked inputs, restored payload, HTTP 409 preserves pending request
  await expect(page.getByRole('button', { name: 'Receive Carton: CTN-RETRY-001' })).toContainText(
    'Resume Receive',
  )
  await activate(page.getByRole('button', { name: 'Receive Carton: CTN-RETRY-001' }))
  await expect(page.getByLabel('Units Received Now')).toHaveValue('4')
  await expect(page.getByLabel('Units Received Now')).toBeDisabled()
  await expect(page.getByLabel('Dock Notes (optional)')).toHaveValue('Pallet 1')
  await expect(page.getByLabel('Dock Notes (optional)')).toBeDisabled()
  await expect(page.getByRole('dialog')).toContainText('Pending receipt locked')

  nextBehavior['CTN-RETRY-001'] = '409'
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('different receiving payload')
  await expect(page.getByLabel('Units Received Now')).toBeDisabled()

  // 3. Retry succeeds with complete payload equality (requestId, receivedQty, notes)
  nextBehavior['CTN-RETRY-001'] = 'ok'
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByText('partially_received', { exact: true })).toBeVisible()

  const retry001Reqs = receivedRequests.filter((r) => r.uid === 'CTN-RETRY-001')
  expect(retry001Reqs).toHaveLength(3)
  expect(retry001Reqs[1]).toEqual(retry001Reqs[0])
  expect(retry001Reqs[2]).toEqual(retry001Reqs[0])

  // Confirm CTN-OTHER-002 pending request was NOT cleared by CTN-RETRY-001's success
  await expect(page.getByRole('button', { name: 'Receive Carton: CTN-OTHER-002' })).toContainText(
    'Resume Receive',
  )

  // 4. Subsequent legitimate receipt: HTTP 400 clears pending & unlocks, then ok uses a new requestId
  nextBehavior['CTN-RETRY-001'] = '400'
  await activate(page.getByRole('button', { name: 'Receive Carton: CTN-RETRY-001' }))
  await expect(page.getByLabel('Units Received Now')).toHaveValue('6')
  await expect(page.getByLabel('Units Received Now')).toBeEnabled()
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Invalid receiving quantity')
  await expect(page.getByLabel('Units Received Now')).toBeEnabled()

  nextBehavior['CTN-RETRY-001'] = 'ok'
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByRole('button', { name: 'Receive Carton: CTN-RETRY-001' })).toHaveCount(0)

  const all001Reqs = receivedRequests.filter((r) => r.uid === 'CTN-RETRY-001')
  expect(all001Reqs).toHaveLength(5)
  expect(all001Reqs[3].requestId).not.toBe(all001Reqs[0].requestId)
  expect(all001Reqs[4].requestId).not.toBe(all001Reqs[3].requestId)
  expect(all001Reqs[4].receivedQty).toBe(6)
})

test('Reconcile & Reset requires confirmation, preserves state on cancel, and refreshes carton on confirm', async ({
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

  const cartons = [
    {
      id: 1,
      cartonUid: 'CTN-REC-001',
      qrCode: 'STOCKROOM:CTN:CTN-REC-001',
      shipmentItemId: 1,
      expectedQty: 10,
      receivedQty: 0,
      approvedQty: 0,
      rejectedQty: 0,
      discrepantQty: 0,
      receivingStatus: 'expected',
      verificationStatus: 'pending',
      notes: '',
      shipmentId: 1,
      shipmentReference: 'SHP-REC-1',
      shipmentStatus: 'expected',
      supplierId: 1,
      supplierName: 'Apex Fasteners',
      productId: 10,
      productName: 'Steel Bolt',
      skuId: 1,
      skuCode: 'APEX-BOLT-10',
    },
    {
      id: 2,
      cartonUid: 'CTN-REC-002',
      qrCode: 'STOCKROOM:CTN:CTN-REC-002',
      shipmentItemId: 1,
      expectedQty: 10,
      receivedQty: 0,
      approvedQty: 0,
      rejectedQty: 0,
      discrepantQty: 0,
      receivingStatus: 'expected',
      verificationStatus: 'pending',
      notes: '',
      shipmentId: 1,
      shipmentReference: 'SHP-REC-1',
      shipmentStatus: 'expected',
      supplierId: 1,
      supplierName: 'Apex Fasteners',
      productId: 10,
      productName: 'Steel Bolt',
      skuId: 1,
      skuCode: 'APEX-BOLT-10',
    },
  ]

  const receivedRequests = []
  let failMode = 'network_fail'

  await Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({
        json: {
          products: [
            {
              id: 10,
              name: 'Steel Bolt',
              category: 'Hardware',
              price: 1.5,
              quantity: 5,
              minStock: 10,
            },
          ],
        },
      }),
    ),
    page.route('**/api/receiving/queue**', (route) =>
      route.fulfill({
        json: {
          cartons: cartons.filter((c) => c.receivedQty < c.expectedQty),
        },
      }),
    ),
    page.route('**/api/cartons/*/receive', (route) => {
      const uid = decodeURIComponent(
        new URL(route.request().url()).pathname.split('/').slice(-2)[0],
      )
      const body = route.request().postDataJSON()
      receivedRequests.push({ uid, ...body })
      if (failMode === 'network_fail') {
        // Simulate server committing 4 units for CTN-REC-001 even though response was lost
        if (uid === 'CTN-REC-001' && cartons[0].receivedQty === 0) {
          cartons[0].receivedQty = 4
          cartons[0].receivingStatus = 'partially_received'
        }
        return route.abort('failed')
      }
      const target = cartons.find((c) => c.cartonUid === uid)
      target.receivedQty += body.receivedQty
      target.receivingStatus =
        target.receivedQty >= target.expectedQty ? 'received' : 'partially_received'
      return route.fulfill({ json: target })
    }),
  ])

  await page.goto('./#receiving')
  await expect(page.getByText('CTN-REC-001', { exact: true })).toBeVisible()

  // Seed pending state on CTN-REC-002 (must remain untouched throughout)
  await activate(page.getByRole('button', { name: 'Receive Carton: CTN-REC-002' }))
  await page.getByLabel('Units Received Now').fill('2')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Cancel' }))

  // Trigger uncertain network failure on CTN-REC-001
  await activate(page.getByRole('button', { name: 'Receive Carton: CTN-REC-001' }))
  await page.getByLabel('Units Received Now').fill('4')
  await page.getByLabel('Dock Notes (optional)').fill('Lost response')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()

  // A & B. Open Reconcile & Reset confirmation -> Cancel preserves requestId & payload
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Reconcile & Reset' }))
  await expect(page.getByRole('dialog', { name: 'Reconcile Pending Receipt' })).toContainText(
    'The previous receiving request may already have been processed by the server',
  )
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Cancel' }))

  await expect(page.getByRole('dialog', { name: 'Receive CTN-REC-001' })).toBeVisible()
  await expect(page.getByLabel('Units Received Now')).toHaveValue('4')
  await expect(page.getByLabel('Units Received Now')).toBeDisabled()
  await expect(page.getByLabel('Dock Notes (optional)')).toHaveValue('Lost response')

  // Retry after Cancel still sends the exact original requestId & payload
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  const rec001BeforeReset = receivedRequests.filter((r) => r.uid === 'CTN-REC-001')
  expect(rec001BeforeReset).toHaveLength(2)
  expect(rec001BeforeReset[1]).toEqual(rec001BeforeReset[0])

  // C & D. Confirm Reset clears only CTN-REC-001, refreshes queue, and updates selected carton
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Reconcile & Reset' }))
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Reset' }))

  const modal = page.getByRole('dialog', { name: 'Receive CTN-REC-001' })
  await expect(modal).toBeVisible()
  await expect(modal).toContainText('Already received 4 of 10 expected units')
  await expect(page.getByLabel('Units Received Now')).toHaveValue('6')
  await expect(page.getByLabel('Units Received Now')).toBeEnabled()

  // E. Subsequent request after reconciliation uses a new requestId
  failMode = 'ok'
  await activate(modal.getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByRole('button', { name: 'Receive Carton: CTN-REC-001' })).toHaveCount(0)

  const rec001All = receivedRequests.filter((r) => r.uid === 'CTN-REC-001')
  expect(rec001All).toHaveLength(3)
  expect(rec001All[2].requestId).not.toBe(rec001All[0].requestId)
  expect(rec001All[2].receivedQty).toBe(6)

  // F. CTN-REC-002's pending request remains untouched
  await expect(page.getByRole('button', { name: 'Receive Carton: CTN-REC-002' })).toContainText(
    'Resume Receive',
  )
})

test('Reconcile & Reset preserves pending request on queue refresh failure and succeeds on retry', async ({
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

  const cartons = [
    {
      id: 1,
      cartonUid: 'CTN-QFAIL-001',
      qrCode: 'STOCKROOM:CTN:CTN-QFAIL-001',
      shipmentItemId: 1,
      expectedQty: 10,
      receivedQty: 0,
      approvedQty: 0,
      rejectedQty: 0,
      discrepantQty: 0,
      receivingStatus: 'expected',
      verificationStatus: 'pending',
      notes: '',
      shipmentId: 1,
      shipmentReference: 'SHP-QFAIL-1',
      shipmentStatus: 'expected',
      supplierId: 1,
      supplierName: 'Apex Fasteners',
      productId: 10,
      productName: 'Steel Bolt',
      skuId: 1,
      skuCode: 'APEX-BOLT-10',
    },
  ]

  const receivedRequests = []
  let queueShouldFail = false
  let receiveShouldFail = true

  await Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({
        json: {
          products: [
            {
              id: 10,
              name: 'Steel Bolt',
              category: 'Hardware',
              price: 1.5,
              quantity: 5,
              minStock: 10,
            },
          ],
        },
      }),
    ),
    page.route('**/api/receiving/queue**', (route) => {
      if (queueShouldFail) {
        return route.fulfill({ status: 503, body: 'Queue unavailable' })
      }
      return route.fulfill({ json: { cartons } })
    }),
    page.route('**/api/cartons/*/receive', (route) => {
      const uid = decodeURIComponent(
        new URL(route.request().url()).pathname.split('/').slice(-2)[0],
      )
      const body = route.request().postDataJSON()
      receivedRequests.push({ uid, ...body })
      if (receiveShouldFail) {
        cartons[0].receivedQty = 3
        cartons[0].receivingStatus = 'partially_received'
        return route.abort('failed')
      }
      cartons[0].receivedQty += body.receivedQty
      cartons[0].receivingStatus =
        cartons[0].receivedQty >= cartons[0].expectedQty ? 'received' : 'partially_received'
      return route.fulfill({ json: cartons[0] })
    }),
  ])

  await page.goto('./#receiving')
  await expect(page.getByText('CTN-QFAIL-001', { exact: true })).toBeVisible()

  // Trigger uncertain pending receiving request
  await activate(page.getByRole('button', { name: 'Receive Carton: CTN-QFAIL-001' }))
  await page.getByLabel('Units Received Now').fill('3')
  await page.getByLabel('Dock Notes (optional)').fill('Lost response')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()

  // A. Confirm reconciliation while GET /api/receiving/queue fails
  queueShouldFail = true
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Reconcile & Reset' }))
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Reset' }))

  const reconcileDialog = page.getByRole('dialog', { name: 'Reconcile Pending Receipt' })
  await expect(reconcileDialog).toBeVisible()
  await expect(reconcileDialog.getByRole('alert')).toContainText(
    'Could not refresh receiving queue',
  )

  // Canceling back to Receive modal proves inputs are still locked and original requestId/payload are preserved
  await activate(reconcileDialog.getByRole('button', { name: 'Cancel' }))
  const receiveDialog = page.getByRole('dialog', { name: 'Receive CTN-QFAIL-001' })
  await expect(receiveDialog).toBeVisible()
  await expect(page.getByLabel('Units Received Now')).toHaveValue('3')
  await expect(page.getByLabel('Units Received Now')).toBeDisabled()
  await expect(page.getByLabel('Dock Notes (optional)')).toHaveValue('Lost response')
  await expect(page.getByLabel('Dock Notes (optional)')).toBeDisabled()

  await activate(receiveDialog.getByRole('button', { name: 'Confirm Receipt' }))
  expect(receivedRequests).toHaveLength(2)
  expect(receivedRequests[1]).toEqual(receivedRequests[0])

  // B. Restore queue endpoint and retry reconciliation -> clears pending state & refreshes carton
  queueShouldFail = false
  await activate(receiveDialog.getByRole('button', { name: 'Reconcile & Reset' }))
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Reset' }))

  await expect(receiveDialog).toBeVisible()
  await expect(receiveDialog).toContainText('Already received 3 of 10 expected units')
  await expect(page.getByLabel('Units Received Now')).toHaveValue('7')
  await expect(page.getByLabel('Units Received Now')).toBeEnabled()

  receiveShouldFail = false
  await activate(receiveDialog.getByRole('button', { name: 'Confirm Receipt' }))
  expect(receivedRequests).toHaveLength(3)
  expect(receivedRequests[2].requestId).not.toBe(receivedRequests[0].requestId)
  expect(receivedRequests[2].receivedQty).toBe(7)
})

test('Reconcile & Reset closes modal with notice when carton disappears from refreshed queue', async ({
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

  let cartons = [
    {
      id: 1,
      cartonUid: 'CTN-MISS-001',
      qrCode: 'STOCKROOM:CTN:CTN-MISS-001',
      shipmentItemId: 1,
      expectedQty: 5,
      receivedQty: 0,
      approvedQty: 0,
      rejectedQty: 0,
      discrepantQty: 0,
      receivingStatus: 'expected',
      verificationStatus: 'pending',
      notes: '',
      shipmentId: 1,
      shipmentReference: 'SHP-MISS-1',
      shipmentStatus: 'expected',
      supplierId: 1,
      supplierName: 'Apex Fasteners',
      productId: 10,
      productName: 'Steel Bolt',
      skuId: 1,
      skuCode: 'APEX-BOLT-10',
    },
    {
      id: 2,
      cartonUid: 'CTN-MISS-002',
      qrCode: 'STOCKROOM:CTN:CTN-MISS-002',
      shipmentItemId: 1,
      expectedQty: 8,
      receivedQty: 0,
      approvedQty: 0,
      rejectedQty: 0,
      discrepantQty: 0,
      receivingStatus: 'expected',
      verificationStatus: 'pending',
      notes: '',
      shipmentId: 1,
      shipmentReference: 'SHP-MISS-1',
      shipmentStatus: 'expected',
      supplierId: 1,
      supplierName: 'Apex Fasteners',
      productId: 10,
      productName: 'Steel Bolt',
      skuId: 1,
      skuCode: 'APEX-BOLT-10',
    },
  ]

  await Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({
        json: {
          products: [
            {
              id: 10,
              name: 'Steel Bolt',
              category: 'Hardware',
              price: 1.5,
              quantity: 5,
              minStock: 10,
            },
          ],
        },
      }),
    ),
    page.route('**/api/receiving/queue**', (route) =>
      route.fulfill({ json: { cartons } }),
    ),
    page.route('**/api/cartons/*/receive', (route) => {
      const uid = decodeURIComponent(
        new URL(route.request().url()).pathname.split('/').slice(-2)[0],
      )
      if (uid === 'CTN-MISS-001') {
        // Server completed CTN-MISS-001 so it disappears from the receiving queue
        cartons = cartons.filter((c) => c.cartonUid !== 'CTN-MISS-001')
      }
      return route.abort('failed')
    }),
  ])

  await page.goto('./#receiving')
  await expect(page.getByText('CTN-MISS-001', { exact: true })).toBeVisible()

  // Seed pending state on CTN-MISS-002
  await activate(page.getByRole('button', { name: 'Receive Carton: CTN-MISS-002' }))
  await page.getByLabel('Units Received Now').fill('2')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Cancel' }))

  // Trigger lost response on CTN-MISS-001 then reconcile
  await activate(page.getByRole('button', { name: 'Receive Carton: CTN-MISS-001' }))
  await page.getByLabel('Units Received Now').fill('5')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()

  await activate(page.getByRole('dialog').getByRole('button', { name: 'Reconcile & Reset' }))
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Reset' }))

  // Modal closes and notice appears; CTN-MISS-002 pending state remains intact
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('CTN-MISS-001 is no longer in the receiving queue.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Receive Carton: CTN-MISS-002' })).toContainText(
    'Resume Receive',
  )
})

test('Shipments, Receiving, and Verification distinguish initial failure, retry, refresh failure, and genuine empty states', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const activate = (locator) => locator.evaluate((element) => element.click())

  let shipmentsMode = 'fail'
  let receivingMode = 'fail'
  let verificationMode = 'fail'

  const sampleShipment = {
    id: 1,
    referenceCode: 'SHP-ERR-1',
    supplierId: 1,
    supplierName: 'Apex Supply',
    status: 'pending',
    cartonCount: 1,
    receivedQty: 0,
    expectedQty: 5,
    approvedQty: 0,
  }
  const sampleReceivingCartons = [
    {
      id: 11,
      cartonUid: 'CTN-ERR-REC',
      shipmentId: 1,
      shipmentReference: 'SHP-ERR-1',
      supplierName: 'Apex Supply',
      productName: 'Steel Bolt',
      skuCode: 'SKU-BOLT-10',
      expectedQty: 5,
      receivedQty: 0,
      receivingStatus: 'expected',
    },
    {
      id: 12,
      cartonUid: 'CTN-ERR-REC-2',
      shipmentId: 1,
      shipmentReference: 'SHP-ERR-1',
      supplierName: 'Apex Supply',
      productName: 'Steel Bolt',
      skuCode: 'SKU-BOLT-10',
      expectedQty: 5,
      receivedQty: 0,
      receivingStatus: 'expected',
    },
  ]
  const sampleVerificationCartons = [
    {
      id: 21,
      cartonUid: 'CTN-ERR-VER',
      shipmentId: 1,
      shipmentReference: 'SHP-ERR-1',
      supplierName: 'Apex Supply',
      productName: 'Steel Bolt',
      skuCode: 'SKU-BOLT-10',
      expectedQty: 5,
      receivedQty: 5,
      approvedQty: 0,
      rejectedQty: 0,
      discrepantQty: 0,
      verificationStatus: 'pending',
    },
    {
      id: 22,
      cartonUid: 'CTN-ERR-VER-2',
      shipmentId: 1,
      shipmentReference: 'SHP-ERR-1',
      supplierName: 'Apex Supply',
      productName: 'Steel Bolt',
      skuCode: 'SKU-BOLT-10',
      expectedQty: 5,
      receivedQty: 5,
      approvedQty: 0,
      rejectedQty: 0,
      discrepantQty: 0,
      verificationStatus: 'pending',
    },
  ]

  await Promise.all([
    page.route('**/api/products*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ products: [] }),
      }),
    ),
    page.route('**/api/suppliers', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ suppliers: [] }),
      }),
    ),
    page.route('**/api/skus', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ skus: [] }),
      }),
    ),
    page.route('**/api/shipments*', (route) => {
      if (shipmentsMode === 'fail') {
        return route.fulfill({ status: 503, body: 'Shipments service unavailable' })
      }
      if (shipmentsMode === 'empty') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ shipments: [] }),
        })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ shipments: [sampleShipment] }),
      })
    }),
    page.route('**/api/receiving/queue', (route) => {
      if (receivingMode === 'fail') {
        return route.fulfill({ status: 503, body: 'Receiving queue unavailable' })
      }
      if (receivingMode === 'empty') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ cartons: [] }),
        })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ cartons: sampleReceivingCartons }),
      })
    }),
    page.route('**/api/cartons/*/receive', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...sampleReceivingCartons[0],
          receivedQty: 5,
          receivingStatus: 'received',
        }),
      }),
    ),
    page.route('**/api/verification/queue', (route) => {
      if (verificationMode === 'fail') {
        return route.fulfill({ status: 503, body: 'Verification queue unavailable' })
      }
      if (verificationMode === 'empty') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ cartons: [] }),
        })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ cartons: sampleVerificationCartons }),
      })
    }),
    page.route('**/api/cartons/*/verify', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...sampleVerificationCartons[0],
          approvedQty: 5,
          verificationStatus: 'verified',
        }),
      }),
    ),
  ])

  // 1. Shipments: initial failure -> retry -> refresh failure preserves rows -> genuine empty
  await page.goto('./#shipments')
  await expect(page.getByRole('heading', { name: 'Could not load shipments' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'No inbound shipments found' })).toHaveCount(0)

  shipmentsMode = 'ok'
  await activate(page.getByRole('button', { name: 'Retry', exact: true }))
  await expect(page.getByText('SHP-ERR-1')).toBeVisible()

  shipmentsMode = 'fail'
  await page.getByLabel('Filter shipments by status').selectOption('expected')
  await expect(page.getByRole('alert')).toContainText('Shipments service unavailable')
  await expect(page.getByText('SHP-ERR-1')).toBeVisible()

  shipmentsMode = 'empty'
  await activate(page.getByRole('button', { name: 'Retry', exact: true }))
  await expect(page.getByRole('heading', { name: 'No inbound shipments found' })).toBeVisible()

  // 2. Receiving: initial failure -> retry -> refresh failure preserves rows -> retry recovers
  await page.goto('./#receiving')
  await expect(page.getByRole('heading', { name: 'Could not load receiving queue' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Receiving queue is clear' })).toHaveCount(0)

  receivingMode = 'ok'
  await activate(page.getByRole('button', { name: 'Retry', exact: true }))
  await expect(page.getByText('CTN-ERR-REC', { exact: true })).toBeVisible()
  await expect(page.getByText('CTN-ERR-REC-2', { exact: true })).toBeVisible()

  receivingMode = 'fail'
  await activate(page.getByRole('button', { name: 'Receive Carton: CTN-ERR-REC', exact: true }))
  await page.getByRole('dialog').getByLabel('Units Received Now').fill('5')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByRole('alert')).toContainText('Receiving queue unavailable')
  await expect(page.getByText('CTN-ERR-REC-2', { exact: true })).toBeVisible()

  receivingMode = 'ok'
  await activate(page.getByRole('button', { name: 'Retry', exact: true }))
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('CTN-ERR-REC-2', { exact: true })).toBeVisible()

  // 3. Verification: initial failure -> retry -> refresh failure preserves rows -> retry recovers
  await page.goto('./#verification')
  await expect(page.getByRole('heading', { name: 'Could not load verification queue' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'No cartons awaiting verification' })).toHaveCount(0)

  verificationMode = 'ok'
  await activate(page.getByRole('button', { name: 'Retry', exact: true }))
  await expect(page.getByText('CTN-ERR-VER', { exact: true })).toBeVisible()
  await expect(page.getByText('CTN-ERR-VER-2', { exact: true })).toBeVisible()

  verificationMode = 'fail'
  await activate(page.getByRole('button', { name: 'Verify Carton: CTN-ERR-VER', exact: true }))
  await page.getByRole('dialog').getByLabel('Approved Qty (adds stock)').fill('5')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Commit Verification' }))
  await expect(page.getByRole('alert')).toContainText('Verification queue unavailable')
  await expect(page.getByText('CTN-ERR-VER-2', { exact: true })).toBeVisible()

  verificationMode = 'ok'
  await activate(page.getByRole('button', { name: 'Retry', exact: true }))
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByText('CTN-ERR-VER-2', { exact: true })).toBeVisible()
})
