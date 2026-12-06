import assert from 'node:assert/strict'
import test from 'node:test'
import { createApi } from '../src/api.js'
import {
  settingsPayload,
  supplierPayload,
  validateSettings,
  validateSupplier,
} from '../src/domain.js'

test('supplier and settings domain validation enforces bounds and trims payloads', () => {
  assert.equal(validateSupplier({ name: '  ', leadTimeDays: 0 }).name !== undefined, true)
  assert.equal(validateSupplier({ name: 'Apex', leadTimeDays: -1 }).leadTimeDays !== undefined, true)
  assert.deepEqual(validateSupplier({ name: ' Apex ', leadTimeDays: '3' }), {})
  assert.deepEqual(
    supplierPayload({ name: ' Apex ', contactName: ' Sara ', email: '', phone: '', leadTimeDays: '3' }),
    { name: 'Apex', contactName: 'Sara', email: '', phone: '', leadTimeDays: 3 },
  )

  assert.equal(validateSettings({ workspaceName: '', currencyLabel: '', defaultMinStock: 5 }).workspaceName !== undefined, true)
  assert.equal(validateSettings({ workspaceName: 'OK', currencyLabel: 'TOOLONGCURRENCY', defaultMinStock: 5 }).currencyLabel !== undefined, true)
  assert.equal(validateSettings({ workspaceName: 'OK', currencyLabel: 'USD', defaultMinStock: -1 }).defaultMinStock !== undefined, true)
  assert.deepEqual(
    settingsPayload({ workspaceName: ' Warehouse ', currencyLabel: ' USD ', defaultMinStock: '10', lowStockAlertsEnabled: false }),
    { workspaceName: 'Warehouse', currencyLabel: 'USD', defaultMinStock: 10, lowStockAlertsEnabled: false },
  )
})

test('suppliers, settings, and activity API methods use exact backend contracts', async () => {
  const calls = []
  const api = createApi('/api', async (url, init) => {
    calls.push({ url, method: init.method || 'GET', body: init.body })
    if (url === '/api/suppliers' && init.method === 'POST') {
      return new Response(
        JSON.stringify({ id: 1, name: 'Apex', contactName: '', email: '', phone: '', leadTimeDays: 2 }),
        { status: 201 },
      )
    }
    if (url === '/api/suppliers') {
      return new Response(JSON.stringify({ suppliers: [] }), { status: 200 })
    }
    if (url === '/api/settings' && init.method === 'PUT') {
      return new Response(
        JSON.stringify({ workspaceName: 'Hub', currencyLabel: 'USD', defaultMinStock: 8, lowStockAlertsEnabled: true }),
        { status: 200 },
      )
    }
    if (url.startsWith('/api/activity')) {
      return new Response(
        JSON.stringify({ activity: [], pagination: { page: 1, limit: 15, total: 0, totalPages: 0 } }),
        { status: 200 },
      )
    }
    return new Response('Not found', { status: 404 })
  })

  await api.suppliers.list()
  const created = await api.suppliers.save({ name: 'Apex', contactName: '', email: '', phone: '', leadTimeDays: 2 }, false)
  assert.equal(created.id, 1)
  const updatedSettings = await api.settings.update({ workspaceName: 'Hub', currencyLabel: 'USD', defaultMinStock: 8, lowStockAlertsEnabled: true })
  assert.equal(updatedSettings.workspaceName, 'Hub')
  const activity = await api.activity.list({ page: 2, limit: 15, department: 'inventory' })
  assert.equal(activity.pagination.total, 0)
  assert.equal(calls[3].url, '/api/activity?page=2&limit=15&department=inventory')
})
