import assert from 'node:assert/strict'
import test from 'node:test'
import { createApi } from '../src/api.js'
import {
  skuPayload,
  validateReceiveQty,
  validateSku,
  validateVerification,
} from '../src/domain.js'

test('Milestone 4 domain validation enforces SKU, receiving, and verification bounds', () => {
  assert.equal(validateSku({ productId: '', skuCode: '' }).productId !== undefined, true)
  assert.deepEqual(validateSku({ productId: '10', skuCode: 'APEX-10', unitsPerPack: '5' }), {})
  assert.deepEqual(
    skuPayload({ productId: '10', supplierId: '', skuCode: ' APEX-10 ', unitLabel: 'box', unitsPerPack: '5' }),
    { productId: 10, supplierId: null, skuCode: 'APEX-10', barcodeValue: '', unitLabel: 'box', unitsPerPack: 5 },
  )

  assert.notEqual(validateReceiveQty('0'), '')
  assert.notEqual(validateReceiveQty('-1'), '')
  assert.equal(validateReceiveQty('6'), '')
  assert.equal(validateReceiveQty('4', 4), '')
  assert.match(validateReceiveQty('5', 4), /at most 4 remaining/)
  assert.match(validateReceiveQty('1', 0), /already reached/i)

  assert.equal(
    validateVerification({ approvedQty: '0', rejectedQty: '0', discrepantQty: '0' }, 5).form !== undefined,
    true,
  )
  assert.equal(
    validateVerification({ approvedQty: '4', rejectedQty: '2', discrepantQty: '0' }, 5).form !== undefined,
    true,
  )
  assert.deepEqual(
    validateVerification({ approvedQty: '3', rejectedQty: '1', discrepantQty: '1' }, 5),
    {},
  )
})

test('Milestone 4 API client calls exact SKU, shipment, receiving, and verification endpoints', async () => {
  const calls = []
  const api = createApi('/api', async (url, init) => {
    calls.push({ url, method: init.method || 'GET' })
    if (url.startsWith('/api/skus') && init.method === 'POST') {
      return new Response(JSON.stringify({ id: 1, productId: 10, skuCode: 'SKU-1' }), { status: 201 })
    }
    if (url.startsWith('/api/skus')) {
      return new Response(JSON.stringify({ skus: [] }), { status: 200 })
    }
    if (url.startsWith('/api/shipments') && init.method === 'POST') {
      return new Response(JSON.stringify({ shipment: { id: 1 }, items: [], cartons: [] }), { status: 201 })
    }
    if (url.startsWith('/api/receiving/queue')) {
      return new Response(JSON.stringify({ cartons: [] }), { status: 200 })
    }
    if (url.includes('/receive')) {
      return new Response(JSON.stringify({ cartonUid: 'CTN-1', receivingStatus: 'received' }), { status: 200 })
    }
    if (url.startsWith('/api/verification/queue')) {
      return new Response(JSON.stringify({ cartons: [] }), { status: 200 })
    }
    if (url.includes('/verify')) {
      return new Response(JSON.stringify({ cartonUid: 'CTN-1', verificationStatus: 'approved' }), { status: 200 })
    }
    return new Response('Not found', { status: 404 })
  })

  await api.skus.list(10)
  await api.skus.create({ productId: 10, skuCode: 'SKU-1' })
  await api.shipments.create({ referenceCode: 'SHP-1', supplierId: 1, items: [] })
  await api.receiving.queue()
  await api.receiving.receive('CTN-1', { receivedQty: 5 })
  await api.verification.queue()
  await api.verification.verify('CTN-1', { approvedQty: 5, rejectedQty: 0, discrepantQty: 0 })

  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url}`),
    [
      'GET /api/skus?productId=10',
      'POST /api/skus',
      'POST /api/shipments',
      'GET /api/receiving/queue',
      'POST /api/cartons/CTN-1/receive',
      'GET /api/verification/queue',
      'POST /api/cartons/CTN-1/verify',
    ],
  )
})
