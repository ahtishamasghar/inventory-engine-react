import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FRONTEND_DIR = path.resolve(__dirname, '..')
const DEFAULT_SERVER_BIN = path.resolve(
  FRONTEND_DIR,
  '../inventory-optimization/backend/build/inventory_server',
)
const SERVER_BIN = process.env.STOCKROOM_SERVER_BIN || DEFAULT_SERVER_BIN
const HOST = '127.0.0.1'
const PORT = 8080
const BASE_URL = `http://${HOST}:${PORT}/api`

function isPortOpen(host, port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port })
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => {
      socket.destroy()
      resolve(false)
    })
  })
}

async function request(endpoint, { method = 'GET', body, headers = {} } = {}) {
  const url = `${BASE_URL}${endpoint}`
  const res = await fetch(url, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    json = null
  }
  return { status: res.status, ok: res.ok, text, json, url }
}

function assertStatus(res, expectedStatus, label) {
  assert.equal(
    res.status,
    expectedStatus,
    `${label} (${res.url}): expected HTTP ${expectedStatus}, got ${res.status} — ${res.text}`,
  )
}

async function startServer({ dbPath, legacyJsonPath }) {
  if (!fs.existsSync(SERVER_BIN)) {
    throw new Error(
      `Built inventory_server not found at ${SERVER_BIN}. Build the backend first.`,
    )
  }
  if (await isPortOpen(HOST, PORT)) {
    throw new Error(
      `Port ${PORT} is already in use on ${HOST}. Stop the existing server before running the isolated live smoke suite.`,
    )
  }

  let logs = ''
  const child = spawn(SERVER_BIN, [], {
    env: {
      ...process.env,
      STOCKROOM_DB_PATH: dbPath,
      STOCKROOM_LEGACY_JSON_PATH: legacyJsonPath,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  child.stdout.on('data', (chunk) => {
    logs += chunk.toString()
  })
  child.stderr.on('data', (chunk) => {
    logs += chunk.toString()
  })

  const deadline = Date.now() + 10000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `inventory_server exited prematurely with code ${child.exitCode}.\nLogs:\n${logs}`,
      )
    }
    try {
      const res = await fetch(`${BASE_URL}/health`)
      if (res.ok) {
        return {
          child,
          getLogs: () => logs,
        }
      }
    } catch {
      // Server not listening yet
    }
    await new Promise((r) => setTimeout(r, 50))
  }

  child.kill('SIGKILL')
  throw new Error(`Timed out waiting for ${BASE_URL}/health.\nLogs:\n${logs}`)
}

async function stopServer(server) {
  if (!server?.child || server.child.exitCode !== null) return
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (server.child.exitCode === null) server.child.kill('SIGKILL')
      resolve()
    }, 3000)
    server.child.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
    server.child.kill('SIGTERM')
  })
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stockroom-live-smoke-'))
const dbPath = path.join(tempDir, 'smoke.db')
const legacyJsonPath = path.join(tempDir, 'legacy-empty.json')
fs.writeFileSync(legacyJsonPath, '{"products":[]}', 'utf8')

let activeServer = null

try {
  // =========================================================================
  // RUN 1: Full end-to-end HTTP lifecycle against isolated SQLite database
  // =========================================================================
  activeServer = await startServer({ dbPath, legacyJsonPath })

  const health = await request('/health')
  assertStatus(health, 200, 'GET /health')
  assert.equal(health.json?.status, 'ok')

  // 1. Seed products for DSA, Catalog, and Inbound tests
  const seedProducts = [
    { id: 101, name: 'Steel Bolt', category: 'Hardware', price: 50.0, quantity: 10, minStock: 5 },
    { id: 102, name: 'Copper Gasket', category: 'Plumbing', price: 12.5, quantity: 2, minStock: 5 },
    { id: 103, name: 'Titanium Valve', category: 'Plumbing', price: 99.99, quantity: 25, minStock: 5 },
    { id: 104, name: 'Rubber Washer', category: 'Hardware', price: 5.25, quantity: 8, minStock: 3 },
    { id: 105, name: 'Brass Elbow', category: 'Plumbing', price: 30.0, quantity: 14, minStock: 4 },
    { id: 106, name: 'Iron Clamp', category: 'Hardware', price: 18.75, quantity: 6, minStock: 2 },
    { id: 107, name: 'Alloy Coupling', category: 'Hardware', price: 42.0, quantity: 19, minStock: 5 },
  ]
  for (const p of seedProducts) {
    assertStatus(await request('/products', { method: 'POST', body: p }), 201, `POST /products ${p.id}`)
  }

  // Product update + delete check
  assertStatus(
    await request('/products', {
      method: 'POST',
      body: { id: 999, name: 'Temp Item', category: 'Temp', price: 1.0, quantity: 50, minStock: 1 },
    }),
    201,
    'POST /products 999',
  )
  assertStatus(
    await request('/products/999', {
      method: 'PUT',
      body: { id: 999, name: 'Temp Item Updated', category: 'Temp', price: 2.0, quantity: 40, minStock: 1 },
    }),
    200,
    'PUT /products/999',
  )
  const tempGet = await request('/products/999')
  assertStatus(tempGet, 200, 'GET /products/999')
  assert.equal(tempGet.json.name, 'Temp Item Updated')
  assertStatus(await request('/products/999', { method: 'DELETE' }), 200, 'DELETE /products/999')
  assertStatus(await request('/products/999'), 404, 'GET deleted /products/999')

  // All 4 C++ DSA paths + list/search
  const allProductsRes = await request('/products')
  assertStatus(allProductsRes, 200, 'GET /products')
  assert.equal(allProductsRes.json.products.length, 7)
  assert.deepEqual(
    allProductsRes.json.products.map((p) => p.id).sort((a, b) => a - b),
    [101, 102, 103, 104, 105, 106, 107],
  )

  const searchMatch = await request('/products/search?name=copper')
  assertStatus(searchMatch, 200, 'GET /products/search match')
  assert.equal(searchMatch.json.products.length, 1)
  assert.equal(searchMatch.json.products[0].id, 102)

  const searchEmpty = await request('/products/search?name=nonexistent-item')
  assertStatus(searchEmpty, 200, 'GET /products/search empty')
  assert.equal(searchEmpty.json.products.length, 0)

  assertStatus(
    await request('/products/search?name=%20%20'),
    400,
    'GET /products/search blank query',
  )

  const hashLookup = await request('/products/104')
  assertStatus(hashLookup, 200, 'HashTable GET /products/104')
  assert.equal(hashLookup.json.name, 'Rubber Washer')

  const bstSorted = await request('/products/sorted-by-id')
  assertStatus(bstSorted, 200, 'BST GET /products/sorted-by-id')
  assert.deepEqual(
    bstSorted.json.products.map((p) => p.id),
    [101, 102, 103, 104, 105, 106, 107],
  )

  const mergeSorted = await request('/products/sorted-by-price')
  assertStatus(mergeSorted, 200, 'MergeSort GET /products/sorted-by-price')
  assert.deepEqual(
    mergeSorted.json.products.map((p) => p.price),
    [5.25, 12.5, 18.75, 30, 42, 50, 99.99],
  )

  const minHeapLowest = await request('/products/lowest-stock')
  assertStatus(minHeapLowest, 200, 'MinHeap GET /products/lowest-stock')
  assert.ok(Array.isArray(minHeapLowest.json.products))
  assert.deepEqual(
    minHeapLowest.json.products.map((p) => p.id),
    [102],
  )
  assert.equal(minHeapLowest.json.products[0].quantity, 2)

  // Verify MinHeap returns all tied minimum products without mutating state
  assertStatus(
    await request('/products', {
      method: 'POST',
      body: { id: 108, name: 'Tie Bolt', category: 'Fasteners', price: 3.5, quantity: 2, minStock: 5 },
    }),
    201,
    'POST /products 108 (tied minimum)',
  )
  const minHeapTied = await request('/products/lowest-stock')
  assertStatus(minHeapTied, 200, 'MinHeap GET /products/lowest-stock (tied)')
  assert.deepEqual(
    minHeapTied.json.products.map((p) => p.id).sort((a, b) => a - b),
    [102, 108],
  )
  assert.ok(minHeapTied.json.products.every((p) => p.quantity === 2))
  assertStatus(
    await request('/products/108', { method: 'DELETE' }),
    200,
    'DELETE /products/108',
  )

  // 2. Suppliers & SKUs
  const supA = await request('/suppliers', {
    method: 'POST',
    body: { name: 'Smoke Vendor A', contactName: 'Ali', email: 'ali@smoke.test', phone: '555-1000', leadTimeDays: 3 },
  })
  assertStatus(supA, 201, 'POST /suppliers A')
  const supB = await request('/suppliers', {
    method: 'POST',
    body: { name: 'Smoke Vendor B', contactName: 'Zara', leadTimeDays: 5 },
  })
  assertStatus(supB, 201, 'POST /suppliers B')
  assertStatus(
    await request(`/suppliers/${supB.json.id}`, {
      method: 'PUT',
      body: { name: 'Smoke Vendor B2', contactName: 'Zara', leadTimeDays: 2 },
    }),
    200,
    'PUT /suppliers B',
  )
  const suppliersBeforeDelete = await request('/suppliers')
  assertStatus(suppliersBeforeDelete, 200, 'GET /suppliers')
  assert.equal(suppliersBeforeDelete.json.suppliers.length, 2)
  assert.ok(suppliersBeforeDelete.json.suppliers.some((s) => s.id === supA.json.id))
  assert.ok(suppliersBeforeDelete.json.suppliers.some((s) => s.id === supB.json.id))

  const supADetail = await request(`/suppliers/${supA.json.id}`)
  assertStatus(supADetail, 200, 'GET /suppliers/:id')
  assert.equal(supADetail.json.name, 'Smoke Vendor A')

  assertStatus(await request(`/suppliers/${supB.json.id}`, { method: 'DELETE' }), 200, 'DELETE unreferenced supplier B')
  assertStatus(await request(`/suppliers/${supB.json.id}`), 404, 'GET deleted /suppliers/:id')

  const suppliersAfterDelete = await request('/suppliers')
  assertStatus(suppliersAfterDelete, 200, 'GET /suppliers after delete')
  assert.equal(suppliersAfterDelete.json.suppliers.length, 1)
  assert.equal(suppliersAfterDelete.json.suppliers[0].id, supA.json.id)

  const skuRes = await request('/skus', {
    method: 'POST',
    body: {
      productId: 101,
      supplierId: supA.json.id,
      skuCode: 'SMK-BOLT-101',
      unitLabel: 'box',
      unitsPerPack: 10,
      barcodeValue: '890101001',
    },
  })
  assertStatus(skuRes, 201, 'POST /skus')
  const allSkus = await request('/skus')
  assertStatus(allSkus, 200, 'GET /skus unfiltered')
  assert.equal(allSkus.json.skus.length, 1)
  assert.equal(allSkus.json.skus[0].skuCode, 'SMK-BOLT-101')

  const skusList = await request('/skus?productId=101')
  assertStatus(skusList, 200, 'GET /skus?productId=101')
  assert.equal(skusList.json.skus.length, 1)
  assert.equal(skusList.json.skus[0].skuCode, 'SMK-BOLT-101')

  const skusEmpty = await request('/skus?productId=999999')
  assertStatus(skusEmpty, 200, 'GET /skus?productId=999999 empty')
  assert.equal(skusEmpty.json.skus.length, 0)

  // 3. Shipments, QR Lookup, Receiving, and Idempotency
  const shipmentCreate = await request('/shipments', {
    method: 'POST',
    body: {
      referenceCode: 'SHP-SMK-001',
      supplierId: supA.json.id,
      notes: 'Smoke shipment',
      items: [{ productId: 101, skuId: skuRes.json.id, expectedQty: 10, cartonCount: 1 }],
    },
  })
  assertStatus(shipmentCreate, 201, 'POST /shipments')
  const shipmentId = shipmentCreate.json.shipment.id
  assert.equal(shipmentCreate.json.cartons.length, 1)
  const carton = shipmentCreate.json.cartons[0]
  assert.ok(carton.cartonUid)
  assert.ok(carton.qrCode.startsWith('STOCKROOM:CTN:'))

  // Referenced supplier cannot be deleted (409)
  assertStatus(
    await request(`/suppliers/${supA.json.id}`, { method: 'DELETE' }),
    409,
    'DELETE referenced supplier A must return 409',
  )

  // Secondary shipment cancellation check
  const cancelShipment = await request('/shipments', {
    method: 'POST',
    body: {
      referenceCode: 'SHP-SMK-CANCEL',
      supplierId: supA.json.id,
      items: [{ productId: 101, skuId: skuRes.json.id, expectedQty: 5, cartonCount: 1 }],
    },
  })
  assertStatus(cancelShipment, 201, 'POST /shipments (for cancel)')
  const cancelled = await request(`/shipments/${cancelShipment.json.shipment.id}/cancel`, {
    method: 'POST',
  })
  assertStatus(cancelled, 200, 'POST /shipments/:id/cancel')
  assert.equal(cancelled.json.shipment.status, 'cancelled')

  const shipmentsList = await request('/shipments')
  assertStatus(shipmentsList, 200, 'GET /shipments')
  assert.equal(shipmentsList.json.shipments.length, 2)
  assert.ok(shipmentsList.json.shipments.some((s) => s.referenceCode === 'SHP-SMK-001'))
  assert.ok(shipmentsList.json.shipments.some((s) => s.referenceCode === 'SHP-SMK-CANCEL'))

  const cancelledList = await request('/shipments?status=cancelled')
  assertStatus(cancelledList, 200, 'GET /shipments?status=cancelled')
  assert.equal(cancelledList.json.shipments.length, 1)
  assert.equal(cancelledList.json.shipments[0].referenceCode, 'SHP-SMK-CANCEL')

  // QR lookup by both UID and full QR payload
  for (const code of [carton.cartonUid, carton.qrCode]) {
    const lookup = await request(`/cartons/lookup?code=${encodeURIComponent(code)}`)
    assertStatus(lookup, 200, `GET /cartons/lookup (${code.slice(0, 14)})`)
    assert.equal(lookup.json.carton.cartonUid, carton.cartonUid)
    assert.equal(lookup.json.eligibility.canReceive, true)
    assert.equal(lookup.json.eligibility.canVerify, false)
    assert.equal(lookup.json.eligibility.remainingToReceive, 10)
    assert.equal(lookup.json.eligibility.remainingToVerify, 0)
  }

  const recQueue = await request('/receiving/queue')
  assertStatus(recQueue, 200, 'GET /receiving/queue')
  assert.ok(recQueue.json.cartons.some((c) => c.cartonUid === carton.cartonUid))

  // Partial receive (6 of 10) with idempotency requestId
  const rec1 = await request(`/cartons/${encodeURIComponent(carton.cartonUid)}/receive`, {
    method: 'POST',
    body: { receivedQty: 6, notes: 'Dock 1', requestId: 'smoke-req-1' },
  })
  assertStatus(rec1, 200, 'POST /receive partial')
  assert.equal(rec1.json.receivedQty, 6)
  assert.equal(rec1.json.receivingStatus, 'partially_received')

  // Receiving MUST NOT increase available stock
  const prodAfterReceive = await request('/products/101')
  assertStatus(prodAfterReceive, 200, 'GET /products/101 after receive')
  assert.equal(prodAfterReceive.json.quantity, 10)

  // Replay identical requestId -> 200 without doubling receivedQty
  const recReplay = await request(`/cartons/${encodeURIComponent(carton.cartonUid)}/receive`, {
    method: 'POST',
    body: { receivedQty: 6, notes: 'Dock 1', requestId: 'smoke-req-1' },
  })
  assertStatus(recReplay, 200, 'POST /receive idempotent replay')
  assert.equal(recReplay.json.receivedQty, 6)

  // Reuse requestId with different payload -> 409 Conflict
  assertStatus(
    await request(`/cartons/${encodeURIComponent(carton.cartonUid)}/receive`, {
      method: 'POST',
      body: { receivedQty: 2, notes: 'Mismatch', requestId: 'smoke-req-1' },
    }),
    409,
    'POST /receive requestId conflict',
  )

  const lookupAfterRec = await request(`/cartons/lookup?code=${encodeURIComponent(carton.cartonUid)}`)
  assertStatus(lookupAfterRec, 200, 'GET /cartons/lookup after receive')
  assert.equal(lookupAfterRec.json.eligibility.canReceive, true)
  assert.equal(lookupAfterRec.json.eligibility.canVerify, true)
  assert.equal(lookupAfterRec.json.eligibility.remainingToReceive, 4)
  assert.equal(lookupAfterRec.json.eligibility.remainingToVerify, 6)

  // 4. Verification & Inventory Movements
  const verQueue = await request('/verification/queue')
  assertStatus(verQueue, 200, 'GET /verification/queue')
  assert.ok(verQueue.json.cartons.some((c) => c.cartonUid === carton.cartonUid))

  const verRes = await request(`/cartons/${encodeURIComponent(carton.cartonUid)}/verify`, {
    method: 'POST',
    body: { approvedQty: 4, rejectedQty: 1, discrepantQty: 1, notes: 'QC smoke' },
  })
  assertStatus(verRes, 200, 'POST /verify')
  assert.equal(verRes.json.approvedQty, 4)
  assert.equal(verRes.json.rejectedQty, 1)
  assert.equal(verRes.json.discrepantQty, 1)

  // ONLY approvedQty (4) increases products.quantity (10 -> 14)
  const prodAfterVerify = await request('/products/101')
  assertStatus(prodAfterVerify, 200, 'GET /products/101 after verify')
  assert.equal(prodAfterVerify.json.quantity, 14)

  const movementsRes = await request('/movements?productId=101')
  assertStatus(movementsRes, 200, 'GET /movements?productId=101')
  assert.equal(movementsRes.json.movements.length, 1)
  assert.equal(movementsRes.json.movements[0].movementType, 'verification_receipt')
  assert.equal(movementsRes.json.movements[0].quantityDelta, 4)
  assert.equal(movementsRes.json.movements[0].balanceAfter, 14)
  assert.equal(movementsRes.json.movements[0].cartonId, carton.id)

  // Over-verification when remainingToVerify == 0 must fail (400)
  assertStatus(
    await request(`/cartons/${encodeURIComponent(carton.cartonUid)}/verify`, {
      method: 'POST',
      body: { approvedQty: 1, rejectedQty: 0, discrepantQty: 0 },
    }),
    400,
    'POST /verify over-verify rejection',
  )

  const lookupAfterVerify = await request(`/cartons/lookup?code=${encodeURIComponent(carton.cartonUid)}`)
  assertStatus(lookupAfterVerify, 200, 'GET /cartons/lookup after verify')
  assert.equal(lookupAfterVerify.json.eligibility.canVerify, false)
  assert.equal(lookupAfterVerify.json.eligibility.remainingToVerify, 0)
  assert.equal(lookupAfterVerify.json.eligibility.canReceive, true)
  assert.equal(lookupAfterVerify.json.eligibility.remainingToReceive, 4)

  // 5. Settings, Analytics, and Activity
  const settingsDefault = await request('/settings')
  assertStatus(settingsDefault, 200, 'GET /settings default')
  assert.equal(settingsDefault.json.workspaceName, 'StockRoom')

  const settingsUpdate = await request('/settings', {
    method: 'PUT',
    body: {
      workspaceName: 'SmokeHub',
      currencyLabel: 'PKR',
      defaultMinStock: 0,
      lowStockAlertsEnabled: false,
    },
  })
  assertStatus(settingsUpdate, 200, 'PUT /settings')
  assert.equal(settingsUpdate.json.workspaceName, 'SmokeHub')
  assert.equal(settingsUpdate.json.currencyLabel, 'PKR')
  assert.equal(settingsUpdate.json.defaultMinStock, 0)
  assert.equal(settingsUpdate.json.lowStockAlertsEnabled, false)

  const overview = await request('/analytics/overview')
  assertStatus(overview, 200, 'GET /analytics/overview')
  assert.equal(overview.json.summary.currencyLabel, 'PKR')
  assert.equal(overview.json.summary.totalProducts, 7)
  assert.equal(overview.json.lowestStockProducts[0].id, 102)
  assert.equal(overview.json.highestUnitPriceProducts[0].id, 103)

  const supAnalytics = await request('/analytics/suppliers')
  assertStatus(supAnalytics, 200, 'GET /analytics/suppliers')
  const supAMetrics = supAnalytics.json.suppliers.find((s) => s.supplierId === supA.json.id)
  assert.ok(supAMetrics)
  assert.equal(supAMetrics.receivedQty, 6)
  assert.equal(supAMetrics.approvedQty, 4)
  assert.equal(supAMetrics.rejectedQty, 1)
  assert.equal(supAMetrics.discrepantQty, 1)

  const shpAnalytics = await request('/analytics/shipments')
  assertStatus(shpAnalytics, 200, 'GET /analytics/shipments')
  assert.equal(shpAnalytics.json.summary.totalShipments, 1)
  assert.equal(shpAnalytics.json.summary.cancelledCount, 1)

  const movAnalytics = await request('/analytics/movements')
  assertStatus(movAnalytics, 200, 'GET /analytics/movements')
  assert.equal(movAnalytics.json.summary.totalIncreases, 4)

  const verAnalytics = await request('/analytics/verification')
  assertStatus(verAnalytics, 200, 'GET /analytics/verification')
  assert.equal(verAnalytics.json.summary.approvedQty, 4)
  assert.equal(verAnalytics.json.summary.rejectedQty, 1)
  assert.equal(verAnalytics.json.summary.discrepantQty, 1)

  const actAnalytics = await request('/analytics/activity')
  assertStatus(actAnalytics, 200, 'GET /analytics/activity')
  assert.ok(actAnalytics.json.totalEvents >= 4)

  const activityList = await request('/activity?limit=100')
  assertStatus(activityList, 200, 'GET /activity')
  const actions = new Set(activityList.json.activity.map((a) => a.action))
  for (const expectedAction of ['settings_updated', 'carton_received', 'carton_verified']) {
    assert.ok(actions.has(expectedAction), `Expected activity action '${expectedAction}'`)
  }

  // =========================================================================
  // RUN 2: Restart persistence & DSA rebuild against the same SQLite DB
  // =========================================================================
  await stopServer(activeServer)
  activeServer = null
  activeServer = await startServer({ dbPath, legacyJsonPath })

  const persistedSettings = await request('/settings')
  assertStatus(persistedSettings, 200, 'GET /settings after restart')
  assert.deepEqual(persistedSettings.json, {
    workspaceName: 'SmokeHub',
    currencyLabel: 'PKR',
    defaultMinStock: 0,
    lowStockAlertsEnabled: false,
  })

  const persistedProduct = await request('/products/101')
  assertStatus(persistedProduct, 200, 'HashTable GET /products/101 after restart')
  assert.equal(persistedProduct.json.quantity, 14)

  const persistedBst = await request('/products/sorted-by-id')
  assertStatus(persistedBst, 200, 'BST GET /products/sorted-by-id after restart')
  assert.deepEqual(
    persistedBst.json.products.map((p) => p.id),
    [101, 102, 103, 104, 105, 106, 107],
  )

  const persistedMerge = await request('/products/sorted-by-price')
  assertStatus(persistedMerge, 200, 'MergeSort GET /products/sorted-by-price after restart')
  assert.deepEqual(
    persistedMerge.json.products.map((p) => p.price),
    [5.25, 12.5, 18.75, 30, 42, 50, 99.99],
  )

  const persistedHeap = await request('/products/lowest-stock')
  assertStatus(persistedHeap, 200, 'MinHeap GET /products/lowest-stock after restart')
  assert.deepEqual(
    persistedHeap.json.products.map((p) => p.id),
    [102],
  )
  assert.equal(persistedHeap.json.products[0].quantity, 2)

  const persistedMovements = await request('/movements?productId=101')
  assertStatus(persistedMovements, 200, 'GET /movements after restart')
  assert.equal(persistedMovements.json.movements.length, 1)

  const persistedShipment = await request(`/shipments/${shipmentId}`)
  assertStatus(persistedShipment, 200, 'GET /shipments/:id after restart')
  assert.equal(persistedShipment.json.cartons[0].receivedQty, 6)
  assert.equal(persistedShipment.json.cartons[0].approvedQty, 4)

  console.log(
    'PASS: isolated live Crow backend smoke suite verified catalog, suppliers, SKUs, shipments, QR lookup, partial receiving + idempotency, verification stock approval + movements, settings, analytics, activity, and restart DSA rebuild.',
  )
} catch (error) {
  if (activeServer) {
    console.error('\n--- Backend Logs ---\n' + activeServer.getLogs())
  }
  throw error
} finally {
  await stopServer(activeServer)
  fs.rmSync(tempDir, { recursive: true, force: true })
}
