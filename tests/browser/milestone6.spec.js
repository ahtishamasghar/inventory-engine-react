import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const sampleShipments = [
  {
    id: 1,
    referenceCode: 'SHP-QR-100',
    supplierId: 1,
    supplierName: 'Apex Fasteners',
    status: 'partially_received',
    itemCount: 1,
    cartonCount: 3,
    expectedQty: 20,
    receivedQty: 6,
    approvedQty: 0,
    rejectedQty: 0,
    discrepantQty: 0,
  },
]

const sampleDetails = {
  1: {
    shipment: sampleShipments[0],
    items: [],
    cartons: [
      {
        id: 1,
        cartonUid: 'CTN-0001-0001-001',
        qrCode: 'STOCKROOM:CTN:CTN-0001-0001-001',
        shipmentItemId: 1,
        expectedQty: 10,
        receivedQty: 6,
        approvedQty: 0,
        rejectedQty: 0,
        discrepantQty: 0,
        receivingStatus: 'partially_received',
        verificationStatus: 'pending',
        notes: '',
        shipmentId: 1,
        shipmentReference: 'SHP-QR-100',
        shipmentStatus: 'partially_received',
        supplierId: 1,
        supplierName: 'Apex Fasteners',
        productId: 10,
        productName: 'Steel Bolt',
        skuId: 1,
        skuCode: 'APX-BLT-10',
      },
      {
        id: 2,
        cartonUid: 'CTN-0001-0001-002',
        qrCode: 'STOCKROOM:CTN:CTN-0001-0001-002',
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
        shipmentReference: 'SHP-QR-100',
        shipmentStatus: 'partially_received',
        supplierId: 1,
        supplierName: 'Apex Fasteners',
        productId: 11,
        productName: 'Copper Gasket',
        skuId: 2,
        skuCode: 'APX-GSK-11',
      },
      // Malformed carton missing qrCode must be skipped safely
      {
        id: 3,
        cartonUid: 'CTN-BROKEN-003',
        qrCode: '',
        shipmentReference: 'SHP-QR-100',
        productName: 'Broken Row',
        expectedQty: 5,
        receivedQty: 0,
      },
    ],
  },
}

test('QR Codes page renders exact backend payloads, handles malformed rows, filters, prints, and hides UI in print media', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    window.__printCalls = 0
    window.print = () => {
      window.__printCalls += 1
    }
  })

  const activate = async (locator) => {
    if (testInfo.project.name === 'mobile') {
      await locator.focus()
      await locator.press('Enter')
    } else {
      await locator.click()
    }
  }

  let failShipments = true

  await Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({ json: { products: [] } }),
    ),
    page.route('**/api/shipments/*', (route) => {
      const id = Number(new URL(route.request().url()).pathname.split('/').pop())
      return route.fulfill({ json: sampleDetails[id] })
    }),
    page.route('**/api/shipments', (route) => {
      if (failShipments) {
        return route.fulfill({ status: 503, body: 'Shipments unavailable' })
      }
      return route.fulfill({ json: { shipments: sampleShipments } })
    }),
  ])

  await page.goto('./#qr-codes')
  await expect(
    page.getByRole('heading', { name: 'QR Codes', exact: true }),
  ).toBeVisible()

  // Error state & retry recovery
  await expect(page.getByText('Could not load carton QR labels')).toBeVisible()
  failShipments = false
  await activate(page.getByRole('button', { name: 'Retry' }))

  // Renders valid cartons and safely reports skipped malformed row
  await expect(page.getByText('CTN-0001-0001-001', { exact: true })).toBeVisible()
  await expect(page.getByText('CTN-0001-0001-002', { exact: true })).toBeVisible()
  await expect(page.getByText('CTN-BROKEN-003')).toHaveCount(0)
  await expect(
    page.getByText('Skipped 1 carton record(s) with missing carton UID or QR payload.'),
  ).toBeVisible()

  // Exact backend qrCode payload is encoded in SVG
  const qrImg1 = page.getByRole('img', { name: 'QR code for CTN-0001-0001-001' })
  await expect(qrImg1).toHaveAttribute(
    'data-qr-payload',
    'STOCKROOM:CTN:CTN-0001-0001-001',
  )
  await expect(qrImg1.locator('svg')).toBeVisible()

  // Filter by product name
  await page
    .getByLabel('Filter cartons by UID, shipment reference, or product')
    .fill('Copper')
  await expect(page.getByText('CTN-0001-0001-002', { exact: true })).toBeVisible()
  await expect(page.getByText('CTN-0001-0001-001', { exact: true })).toHaveCount(0)

  // Clear filter
  await page
    .getByLabel('Filter cartons by UID, shipment reference, or product')
    .fill('')
  await expect(page.getByText('CTN-0001-0001-001', { exact: true })).toBeVisible()

  // Print All with zero checkboxes selected prints all eligible cartons
  const printSheet = page.getByLabel('Printable carton QR labels')
  await activate(page.getByRole('button', { name: 'Print All (2)' }))
  await expect.poll(() => page.evaluate(() => window.__printCalls)).toBe(1)
  await expect(printSheet.locator('.qr-print-label')).toHaveCount(2)
  await expect(printSheet.locator('.qr-print-label svg')).toHaveCount(2)

  // Individual label printing
  await activate(
    page.getByRole('button', { name: 'Print label for CTN-0001-0001-001' }),
  )
  await expect.poll(() => page.evaluate(() => window.__printCalls)).toBe(2)

  await expect(printSheet.locator('.qr-print-label')).toHaveCount(1)
  await expect(printSheet).toContainText('StockRoom')
  await expect(printSheet).toContainText('CTN-0001-0001-001')
  await expect(printSheet).toContainText('SHP-QR-100')
  await expect(printSheet).toContainText('Steel Bolt')

  // Bulk label printing (select all -> Print Selected (2))
  await page.getByLabel('Select all visible (2)').check()
  await activate(page.getByRole('button', { name: 'Print Selected (2)' }))
  await expect.poll(() => page.evaluate(() => window.__printCalls)).toBe(3)
  await expect(printSheet.locator('.qr-print-label')).toHaveCount(2)

  // Print media CSS hides navigation, workspace bar, and connection alert while showing print sheet
  const dock = page.locator('.dock')
  await expect(dock).toHaveCount(1)
  if (testInfo.project.name !== 'mobile') {
    await expect(dock).toBeVisible()
  }
  await page.emulateMedia({ media: 'print' })
  await expect(printSheet).toBeVisible()
  await expect(dock).toBeHidden()
  await expect(page.locator('.workspace-bar')).toBeHidden()
  for (const el of await page.locator('.no-print').all()) {
    await expect(el).toBeHidden()
  }
  if (await page.locator('.connection-alert').count()) {
    await expect(page.locator('.connection-alert')).toBeHidden()
  }

  await page.emulateMedia({ media: 'screen' })
  if (testInfo.project.name !== 'mobile') {
    await expect(dock).toBeVisible()
  }
  const a11y = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze()
  expect(a11y.violations).toEqual([])
})

test('QR Codes page displays empty state when no shipments exist', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({ json: { products: [] } }),
    ),
    page.route('**/api/shipments', (route) =>
      route.fulfill({ json: { shipments: [] } }),
    ),
  ])

  await page.goto('./#qr-codes')
  await expect(page.getByText('No carton QR labels yet')).toBeVisible()
})

test('QR Codes page shows error state and hides partial cartons if one shipment detail fails', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const twoShipments = [
    ...sampleShipments,
    {
      ...sampleShipments[0],
      id: 2,
      referenceCode: 'SHP-QR-200',
    },
  ]

  await Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({ json: { products: [] } }),
    ),
    page.route('**/api/shipments/1', (route) =>
      route.fulfill({ json: sampleDetails[1] }),
    ),
    page.route('**/api/shipments/2', (route) =>
      route.fulfill({ status: 500, body: 'Shipment 2 failed' }),
    ),
    page.route('**/api/shipments', (route) =>
      route.fulfill({ json: { shipments: twoShipments } }),
    ),
  ])

  await page.goto('./#qr-codes')
  await expect(page.getByText('Could not load carton QR labels')).toBeVisible()
  await expect(page.getByText('CTN-0001-0001-001', { exact: true })).toHaveCount(0)
})

test('QR scanner manual lookup resolves eligibility, handles camera fallback, and hands off to Receiving and Verification', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          const err = new Error('Permission denied')
          err.name = 'NotAllowedError'
          throw err
        },
      },
    })
  })

  const activate = async (locator) => {
    if (testInfo.project.name === 'mobile') {
      await locator.focus()
      await locator.press('Enter')
    } else {
      await locator.click()
    }
  }

  const activeCarton = sampleDetails[1].cartons[0]
  const cancelledCarton = {
    ...sampleDetails[1].cartons[1],
    cartonUid: 'CTN-CANCEL-001',
    qrCode: 'STOCKROOM:CTN:CTN-CANCEL-001',
    shipmentReference: 'SHP-CANCEL-1',
    shipmentStatus: 'cancelled',
  }

  await Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({ json: { products: [] } }),
    ),
    page.route('**/api/shipments', (route) =>
      route.fulfill({ json: { shipments: [] } }),
    ),
    page.route('**/api/receiving/queue**', (route) =>
      route.fulfill({ json: { cartons: [activeCarton] } }),
    ),
    page.route('**/api/verification/queue**', (route) =>
      route.fulfill({ json: { cartons: [activeCarton] } }),
    ),
    page.route('**/api/cartons/lookup**', (route) => {
      const code = new URL(route.request().url()).searchParams.get('code') || ''
      if (code === activeCarton.cartonUid || code === activeCarton.qrCode) {
        return route.fulfill({
          json: {
            carton: activeCarton,
            eligibility: {
              canReceive: true,
              canVerify: true,
              remainingToReceive: 4,
              remainingToVerify: 6,
              reason:
                'Partially received and awaiting both additional receiving and QA verification.',
            },
          },
        })
      }
      if (code === cancelledCarton.cartonUid) {
        return route.fulfill({
          json: {
            carton: cancelledCarton,
            eligibility: {
              canReceive: false,
              canVerify: false,
              remainingToReceive: 10,
              remainingToVerify: 0,
              reason:
                'Shipment is cancelled; receiving and verification are locked.',
            },
          },
        })
      }
      return route.fulfill({ status: 404, body: 'Carton not found.' })
    }),
  ])

  await page.goto('./#qr-codes')
  await expect(
    page.getByRole('heading', { name: 'Scan or Look Up Carton', exact: true }),
  ).toBeVisible()

  // Camera permission denied -> clear fallback alert while manual entry stays usable
  await activate(page.getByRole('button', { name: 'Start Camera' }))
  await expect(page.getByText(/Camera permission was denied/i)).toBeVisible()

  // Blank submit -> client validation error
  await activate(page.getByRole('button', { name: 'Look Up' }))
  await expect(page.getByText('Enter a carton UID or scan a QR payload.')).toBeVisible()

  // Unknown carton -> 404 error
  await page.getByLabel('Carton UID or QR Payload').fill('CTN-UNKNOWN-999')
  await activate(page.getByRole('button', { name: 'Look Up' }))
  await expect(page.getByText('Carton not found.')).toBeVisible()

  // Cancelled carton -> read-only explanation, no Receiving/Verification handoff buttons
  await page.getByLabel('Carton UID or QR Payload').fill(cancelledCarton.cartonUid)
  await activate(page.getByRole('button', { name: 'Look Up' }))
  await expect(
    page.getByText('Shipment is cancelled; receiving and verification are locked.'),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Open in Receiving' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Open in Verification' })).toHaveCount(0)

  // Active partially received carton -> handoff to Receiving opens Receive modal
  await page.getByLabel('Carton UID or QR Payload').fill(activeCarton.qrCode)
  await activate(page.getByRole('button', { name: 'Look Up' }))
  await expect(
    page.getByRole('button', { name: 'Open in Receiving' }),
  ).toBeVisible()
  await activate(page.getByRole('button', { name: 'Open in Receiving' }))

  await expect(page).toHaveURL(/#receiving$/)
  await expect(
    page.getByRole('dialog', { name: `Receive ${activeCarton.cartonUid}` }),
  ).toBeVisible()
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Cancel' }))

  // Return to QR Codes and hand off to Verification -> opens Verify modal
  await page.goBack()
  await expect(page).toHaveURL(/#qr-codes$/)
  await page.getByLabel('Carton UID or QR Payload').fill(activeCarton.cartonUid)
  await activate(page.getByRole('button', { name: 'Look Up' }))
  await activate(page.getByRole('button', { name: 'Open in Verification' }))

  await expect(page).toHaveURL(/#verification$/)
  await expect(
    page.getByRole('dialog', { name: `Verify ${activeCarton.cartonUid}` }),
  ).toBeVisible()
})

test('Camera stops cleanly when cancelled mid-initialization and stops tracks after real QR decode', async ({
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

  await page.addInitScript(() => {
    window.__tracksStopped = 0
    window.__cameraMode = 'delayed'
    window.__resolveCamera = null

    const createObservedStream = (drawQr) => {
      const canvas = document.createElement('canvas')
      canvas.width = 240
      canvas.height = 240
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, 240, 240)
      if (drawQr && window.__qrImage) {
        ctx.drawImage(window.__qrImage, 20, 20, 200, 200)
      }
      const stream = canvas.captureStream(5)
      for (const track of stream.getTracks()) {
        const origStop = track.stop.bind(track)
        track.stop = () => {
          window.__tracksStopped += 1
          return origStop()
        }
      }
      return stream
    }

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        enumerateDevices: async () => [
          { kind: 'videoinput', deviceId: 'cam-1', label: 'Back Camera' },
        ],
        getUserMedia: () => {
          if (window.__cameraMode === 'delayed') {
            return new Promise((resolve) => {
              window.__resolveCamera = () => resolve(createObservedStream(false))
            })
          }
          return Promise.resolve(createObservedStream(true))
        },
      },
    })
  })

  const activeCarton = sampleDetails[1].cartons[0]
  let lookupCount = 0

  await Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({ json: { products: [] } }),
    ),
    page.route('**/api/shipments/*', (route) =>
      route.fulfill({ json: sampleDetails[1] }),
    ),
    page.route('**/api/shipments', (route) =>
      route.fulfill({ json: { shipments: sampleShipments } }),
    ),
    page.route('**/api/cartons/lookup**', (route) => {
      lookupCount += 1
      return route.fulfill({
        json: {
          carton: activeCarton,
          eligibility: {
            canReceive: true,
            canVerify: true,
            remainingToReceive: 4,
            remainingToVerify: 6,
            reason:
              'Partially received and awaiting both additional receiving and QA verification.',
          },
        },
      })
    }),
  ])

  await page.goto('./#qr-codes')
  await expect(page.getByText('CTN-0001-0001-001', { exact: true })).toBeVisible()

  // Prepare an Image from the already-rendered SVG QR code for real ZXing decoding
  await page.evaluate(async () => {
    const svgEl = document.querySelector(
      '[data-qr-payload="STOCKROOM:CTN:CTN-0001-0001-001"] svg',
    )
    const svgXml = new XMLSerializer().serializeToString(svgEl)
    const img = new Image()
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgXml)
    await img.decode()
    window.__qrImage = img
  })

  // A. Start camera -> wait until getUserMedia is pending -> Stop Camera -> late stream tracks stopped
  await activate(page.getByRole('button', { name: 'Start Camera' }))
  await expect.poll(() => page.evaluate(() => Boolean(window.__resolveCamera))).toBe(true)
  await expect(page.getByRole('button', { name: 'Stop Camera' })).toBeVisible()
  await activate(page.getByRole('button', { name: 'Stop Camera' }))
  await expect(page.getByRole('button', { name: 'Start Camera' })).toBeVisible()

  await page.evaluate(() => window.__resolveCamera?.())
  await expect.poll(() => page.evaluate(() => window.__tracksStopped)).toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: 'Start Camera' })).toBeVisible()
  await expect(page.locator('video.qr-camera-video')).toHaveCount(0)
  expect(lookupCount).toBe(0)

  // B & C. Real QR decode from canvas stream triggers 1 lookup and stops tracks
  await page.evaluate(() => {
    window.__tracksStopped = 0
    window.__cameraMode = 'qr'
  })
  await activate(page.getByRole('button', { name: 'Start Camera' }))
  await expect(
    page.getByRole('article', { name: `Resolved carton ${activeCarton.cartonUid}` }),
  ).toBeVisible({ timeout: 10000 })
  expect(lookupCount).toBe(1)
  await expect.poll(() => page.evaluate(() => window.__tracksStopped)).toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: 'Start Camera' })).toBeVisible()
})

test('QR handoff preserves receiving idempotency, clears stale handoffs on back navigation, and does not replay', async ({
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

  const activeCarton = sampleDetails[1].cartons[0]
  let holdQueue = false
  let releaseQueue = null
  const receivePosts = []

  await Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({ json: { products: [] } }),
    ),
    page.route('**/api/shipments', (route) =>
      route.fulfill({ json: { shipments: [] } }),
    ),
    page.route('**/api/receiving/queue**', async (route) => {
      if (holdQueue) {
        await new Promise((resolve) => {
          releaseQueue = resolve
        })
      }
      return route.fulfill({ json: { cartons: [activeCarton] } })
    }),
    page.route('**/api/cartons/*/receive', (route) => {
      receivePosts.push(route.request().postDataJSON())
      return route.abort('failed')
    }),
    page.route('**/api/cartons/lookup**', (route) =>
      route.fulfill({
        json: {
          carton: activeCarton,
          eligibility: {
            canReceive: true,
            canVerify: true,
            remainingToReceive: 4,
            remainingToVerify: 6,
            reason: 'Partially received.',
          },
        },
      }),
    ),
  ])

  // D. Seed locked pendingReceive on CTN-0001-0001-001, then hand off from QR Codes
  await page.goto('./#receiving')
  await activate(
    page.getByRole('button', { name: `Receive Carton: ${activeCarton.cartonUid}` }),
  )
  await page.getByLabel('Units Received Now').fill('3')
  await page.getByLabel('Dock Notes (optional)').fill('Locked dock note')
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Confirm Receipt' }))
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await activate(page.getByRole('dialog').getByRole('button', { name: 'Cancel' }))
  expect(receivePosts).toHaveLength(1)

  await page.goto('./#qr-codes')
  await page.getByLabel('Carton UID or QR Payload').fill(activeCarton.cartonUid)
  await activate(page.getByRole('button', { name: 'Look Up' }))
  await activate(page.getByRole('button', { name: 'Open in Receiving' }))

  const rxDialog = page.getByRole('dialog', {
    name: `Receive ${activeCarton.cartonUid}`,
  })
  await expect(rxDialog).toBeVisible()
  await expect(page.getByLabel('Units Received Now')).toHaveValue('3')
  await expect(page.getByLabel('Units Received Now')).toBeDisabled()
  await expect(page.getByLabel('Dock Notes (optional)')).toHaveValue('Locked dock note')
  await expect(rxDialog.getByRole('button', { name: 'Reconcile & Reset' })).toBeVisible()
  expect(receivePosts).toHaveLength(1) // No automatic submission

  // Retry preserves exact original requestId
  await activate(rxDialog.getByRole('button', { name: 'Confirm Receipt' }))
  expect(receivePosts).toHaveLength(2)
  expect(receivePosts[1]).toEqual(receivePosts[0])
  await activate(rxDialog.getByRole('button', { name: 'Cancel' }))

  // F. Back & forward navigation must not replay the consumed handoff
  await page.goBack()
  await expect(page).toHaveURL(/#qr-codes$/)
  await page.goForward()
  await expect(page).toHaveURL(/#receiving$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // E. Stale handoff: navigate away before queue loads -> returning later must not auto-open
  await page.goto('./#qr-codes')
  await page.getByLabel('Carton UID or QR Payload').fill(activeCarton.cartonUid)
  await activate(page.getByRole('button', { name: 'Look Up' }))

  holdQueue = true
  await activate(page.getByRole('button', { name: 'Open in Receiving' }))
  await expect(page).toHaveURL(/#receiving$/)
  await page.goBack()
  await expect(page).toHaveURL(/#qr-codes$/)

  holdQueue = false
  releaseQueue?.()
  await page.goto('./#receiving')
  await expect(
    page.getByRole('button', { name: `Receive Carton: ${activeCarton.cartonUid}` }),
  ).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('Camera stops tracks on decoder failure, camera-switch replacement, and unmount during acquisition', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const pageErrors = []
  page.on('pageerror', (err) => pageErrors.push(err.message))

  const activate = async (locator) => {
    if (testInfo.project.name === 'mobile') {
      await locator.focus()
      await locator.press('Enter')
    } else {
      await locator.click()
    }
  }

  await page.addInitScript(() => {
    window.__stoppedByDevice = { 'cam-1': 0, 'cam-2': 0, broken: 0, unmount: 0 }
    window.__cameraScenario = 'decoder_fail'
    window.__resolveCam1 = null
    window.__resolveUnmount = null

    const makeTrackedStream = (key, failDecoder = false) => {
      const canvas = document.createElement('canvas')
      canvas.width = 160
      canvas.height = 160
      canvas.getContext('2d').fillRect(0, 0, 160, 160)
      const stream = canvas.captureStream(5)
      for (const track of stream.getTracks()) {
        const origStop = track.stop.bind(track)
        track.stop = () => {
          window.__stoppedByDevice[key] += 1
          return origStop()
        }
      }
      if (failDecoder) {
        stream.getVideoTracks = () => {
          throw new DOMException('Decoder track error', 'NotReadableError')
        }
      }
      return stream
    }

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        enumerateDevices: async () => [
          { kind: 'videoinput', deviceId: 'cam-1', label: 'Camera 1' },
          { kind: 'videoinput', deviceId: 'cam-2', label: 'Camera 2' },
        ],
        getUserMedia: (constraints) => {
          if (window.__cameraScenario === 'decoder_fail') {
            return Promise.resolve(makeTrackedStream('broken', true))
          }
          if (window.__cameraScenario === 'unmount') {
            return new Promise((resolve) => {
              window.__resolveUnmount = () =>
                resolve(makeTrackedStream('unmount'))
            })
          }
          const exactId = constraints?.video?.deviceId?.exact
          if (exactId === 'cam-1') {
            return new Promise((resolve) => {
              window.__resolveCam1 = () => resolve(makeTrackedStream('cam-1'))
            })
          }
          return Promise.resolve(makeTrackedStream('cam-2'))
        },
      },
    })
  })

  await Promise.all([
    page.route('**/api/products**', (route) =>
      route.fulfill({ json: { products: [] } }),
    ),
    page.route('**/api/shipments', (route) =>
      route.fulfill({ json: { shipments: [] } }),
    ),
    page.route('**/api/cartons/lookup**', (route) =>
      route.fulfill({ status: 404, body: 'Carton not found.' }),
    ),
  ])

  // B. Decoder initialization failure stops acquired tracks & keeps manual lookup usable
  await page.goto('./#qr-codes')
  await activate(page.getByRole('button', { name: 'Start Camera' }))
  await expect
    .poll(() => page.evaluate(() => window.__stoppedByDevice.broken), {
      timeout: 8000,
    })
    .toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: 'Start Camera' })).toBeVisible()
  await page.getByLabel('Carton UID or QR Payload').fill('CTN-TEST-1')
  await activate(page.getByRole('button', { name: 'Look Up' }))
  await expect(page.getByText('Carton not found.')).toBeVisible()

  // D. Session replacement: switch from cam-1 to cam-2 while cam-1 is pending
  await page.evaluate(() => {
    window.__cameraScenario = 'switch'
  })
  await activate(page.getByRole('button', { name: 'Start Camera' }))
  await expect(page.getByLabel('Select camera device')).toBeVisible()
  await page.getByLabel('Select camera device').selectOption('cam-2')
  await expect(page.locator('video.qr-camera-video')).toBeVisible()
  // Late resolution of cam-1 stops cam-1 tracks without stopping cam-2
  await page.evaluate(() => window.__resolveCam1?.())
  await expect.poll(() => page.evaluate(() => window.__stoppedByDevice['cam-1'])).toBeGreaterThan(0)
  expect(await page.evaluate(() => window.__stoppedByDevice['cam-2'])).toBe(0)
  await expect(page.getByRole('button', { name: 'Stop Camera' })).toBeVisible()
  await activate(page.getByRole('button', { name: 'Stop Camera' }))
  await expect.poll(() => page.evaluate(() => window.__stoppedByDevice['cam-2'])).toBeGreaterThan(0)

  // E. Unmount during pending getUserMedia stops late tracks with zero pageErrors
  await page.evaluate(() => {
    window.__cameraScenario = 'unmount'
  })
  await activate(page.getByRole('button', { name: 'Start Camera' }))
  await page.goto('./#dashboard')
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible()
  await page.evaluate(() => window.__resolveUnmount?.())
  await expect.poll(() => page.evaluate(() => window.__stoppedByDevice.unmount)).toBeGreaterThan(0)
  expect(pageErrors).toEqual([])
})
