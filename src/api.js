import { MAX_INTEGER } from './domain.js'

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function resolveBase(configured, development = false) {
  const value = configured?.trim().replace(/\/+$/, '')
  if (!value) return development ? '/api' : null
  if (value.startsWith('/') && !value.startsWith('//')) return value
  try {
    const url = new URL(value)
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      return null
    if (
      !development &&
      (url.protocol !== 'https:' ||
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    )
      return null
    return value
  } catch {
    return null
  }
}

export function assertProduct(product) {
  if (
    !product ||
    typeof product.name !== 'string' ||
    typeof product.category !== 'string' ||
    typeof product.price !== 'number' ||
    !Number.isFinite(product.price) ||
    product.price < 0 ||
    ['id', 'quantity', 'minStock'].some(
      (k) =>
        !Number.isInteger(product[k]) ||
        product[k] < 0 ||
        product[k] > MAX_INTEGER,
    )
  ) {
    throw new ApiError(
      'The API returned an invalid product. Check the backend response format.',
    )
  }
  return product
}

export function assertSupplier(supplier) {
  if (
    !supplier ||
    !Number.isInteger(supplier.id) ||
    supplier.id <= 0 ||
    typeof supplier.name !== 'string' ||
    !supplier.name.trim() ||
    typeof supplier.contactName !== 'string' ||
    typeof supplier.email !== 'string' ||
    typeof supplier.phone !== 'string' ||
    !Number.isInteger(supplier.leadTimeDays) ||
    supplier.leadTimeDays < 0 ||
    supplier.leadTimeDays > MAX_INTEGER
  ) {
    throw new ApiError(
      'The API returned an invalid supplier. Check the backend response format.',
    )
  }
  return supplier
}

export function assertSettings(settings) {
  if (
    !settings ||
    typeof settings.workspaceName !== 'string' ||
    typeof settings.currencyLabel !== 'string' ||
    !Number.isInteger(settings.defaultMinStock) ||
    settings.defaultMinStock < 0 ||
    settings.defaultMinStock > MAX_INTEGER ||
    typeof settings.lowStockAlertsEnabled !== 'boolean'
  ) {
    throw new ApiError(
      'The API returned invalid workspace settings. Check the backend response format.',
    )
  }
  return settings
}

function parseJsonResponse(text) {
  try {
    return JSON.parse(text)
  } catch {
    throw new ApiError(
      'The API did not return JSON. Verify that the API base URL includes /api.',
    )
  }
}

export function createApi(base, fetcher = globalThis.fetch) {
  async function request(path, { method = 'GET', body, signal } = {}) {
    if (!base)
      throw new ApiError(
        'The inventory API is not configured. Set VITE_API_BASE_URL to your public HTTPS API URL, including /api, and rebuild the frontend.',
      )
    const controller = new AbortController()
    const abort = () => controller.abort()
    if (signal?.aborted) controller.abort()
    signal?.addEventListener('abort', abort, { once: true })
    const timer = setTimeout(abort, 15000)
    try {
      const response = await fetcher(`${base}${path}`, {
        method,
        signal: controller.signal,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      })
      const text = await response.text()
      if (!response.ok) {
        const detail =
          text && !text.trim().startsWith('<')
            ? text.slice(0, 220)
            : response.statusText
        throw new ApiError(
          `${detail || 'Request failed'} (HTTP ${response.status}).`,
          response.status,
        )
      }
      if (method !== 'GET') return text
      return parseJsonResponse(text)
    } catch (error) {
      if (signal?.aborted)
        throw new DOMException('Request cancelled', 'AbortError')
      if (error instanceof ApiError) throw error
      if (controller.signal.aborted)
        throw new ApiError(
          'The API took too long to respond. Check the connection and retry.',
        )
      throw new ApiError(
        'Cannot reach the inventory API. Check that the server is running and its HTTPS and CORS settings allow this website.',
      )
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
    }
  }
  async function list(path = '', signal) {
    const data = await request(`/products${path}`, { signal })
    if (!Array.isArray(data.products))
      throw new ApiError('The API returned an invalid product list.')
    const products = data.products.map(assertProduct)
    if (new Set(products.map((p) => p.id)).size !== products.length)
      throw new ApiError('The API returned duplicate product IDs.')
    return products
  }
  return {
    all: (signal) => list('', signal),
    sorted: (kind, signal) => list(`/sorted-by-${kind}`, signal),
    search: async (id, signal) =>
      assertProduct(await request(`/products/${id}`, { signal })),
    searchByName: (name, signal) =>
      list(`/search?name=${encodeURIComponent(name.trim())}`, signal),
    lowest: async (signal) =>
      assertProduct(await request('/products/lowest-stock', { signal })),
    save: (product, editing) =>
      request(`/products${editing ? `/${product.id}` : ''}`, {
        method: editing ? 'PUT' : 'POST',
        body: product,
      }),
    remove: (id) => request(`/products/${id}`, { method: 'DELETE' }),
    suppliers: {
      list: async (signal) => {
        const data = await request('/suppliers', { signal })
        if (!Array.isArray(data.suppliers))
          throw new ApiError('The API returned an invalid supplier list.')
        return data.suppliers.map(assertSupplier)
      },
      get: async (id, signal) =>
        assertSupplier(await request(`/suppliers/${id}`, { signal })),
      save: async (supplier, editing) => {
        const text = await request(
          `/suppliers${editing ? `/${supplier.id}` : ''}`,
          {
            method: editing ? 'PUT' : 'POST',
            body: supplier,
          },
        )
        return assertSupplier(parseJsonResponse(text))
      },
      remove: (id) => request(`/suppliers/${id}`, { method: 'DELETE' }),
    },
    settings: {
      get: async (signal) =>
        assertSettings(await request('/settings', { signal })),
      update: async (patch) => {
        const text = await request('/settings', { method: 'PUT', body: patch })
        return assertSettings(parseJsonResponse(text))
      },
    },
    activity: {
      list: async (
        { page = 1, limit = 25, department = '', action = '', entityType = '' } = {},
        signal,
      ) => {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(limit),
        })
        if (department.trim()) params.set('department', department.trim())
        if (action.trim()) params.set('action', action.trim())
        if (entityType.trim()) params.set('entity_type', entityType.trim())
        const data = await request(`/activity?${params.toString()}`, { signal })
        if (!Array.isArray(data.activity) || !data.pagination)
          throw new ApiError('The API returned an invalid activity response.')
        return data
      },
    },
    skus: {
      list: async (productId = null, signal) => {
        const query =
          productId != null ? `?productId=${encodeURIComponent(productId)}` : ''
        const data = await request(`/skus${query}`, { signal })
        if (!Array.isArray(data.skus))
          throw new ApiError('The API returned an invalid SKU list.')
        return data.skus
      },
      create: async (sku) =>
        parseJsonResponse(
          await request('/skus', { method: 'POST', body: sku }),
        ),
    },
    shipments: {
      list: async (status = '', signal) => {
        const query = status.trim()
          ? `?status=${encodeURIComponent(status.trim())}`
          : ''
        const data = await request(`/shipments${query}`, { signal })
        if (!Array.isArray(data.shipments))
          throw new ApiError('The API returned an invalid shipment list.')
        return data.shipments
      },
      get: async (id, signal) => request(`/shipments/${id}`, { signal }),
      create: async (shipment) =>
        parseJsonResponse(
          await request('/shipments', { method: 'POST', body: shipment }),
        ),
      cancel: async (id) =>
        parseJsonResponse(
          await request(`/shipments/${id}/cancel`, { method: 'POST' }),
        ),
    },
    receiving: {
      queue: async (signal) => {
        const data = await request('/receiving/queue', { signal })
        if (!Array.isArray(data.cartons))
          throw new ApiError('The API returned an invalid receiving queue.')
        return data.cartons
      },
      receive: async (cartonUid, payload) =>
        parseJsonResponse(
          await request(`/cartons/${encodeURIComponent(cartonUid)}/receive`, {
            method: 'POST',
            body: payload,
          }),
        ),
    },
    verification: {
      queue: async (signal) => {
        const data = await request('/verification/queue', { signal })
        if (!Array.isArray(data.cartons))
          throw new ApiError('The API returned an invalid verification queue.')
        return data.cartons
      },
      verify: async (cartonUid, payload) =>
        parseJsonResponse(
          await request(`/cartons/${encodeURIComponent(cartonUid)}/verify`, {
            method: 'POST',
            body: payload,
          }),
        ),
    },
    cartons: {
      lookup: async (code, signal) => {
        const params = new URLSearchParams({ code: String(code ?? '').trim() })
        const data = await request(`/cartons/lookup?${params.toString()}`, {
          signal,
        })
        if (!data?.carton?.cartonUid || !data?.eligibility) {
          throw new ApiError('The API returned an invalid carton lookup response.')
        }
        return data
      },
    },
    movements: {
      list: async ({ productId = null, limit = 50 } = {}, signal) => {
        const params = new URLSearchParams({ limit: String(limit) })
        if (productId != null) params.set('productId', String(productId))
        const data = await request(`/movements?${params.toString()}`, { signal })
        if (!Array.isArray(data.movements))
          throw new ApiError('The API returned an invalid movements list.')
        return data.movements
      },
    },
    analytics: {
      overview: async ({ lowLimit = 10, priceLimit = 10 } = {}, signal) => {
        const params = new URLSearchParams({
          lowLimit: String(lowLimit),
          priceLimit: String(priceLimit),
        })
        const data = await request(`/analytics/overview?${params.toString()}`, {
          signal,
        })
        if (
          !data?.summary ||
          !Array.isArray(data.byCategory) ||
          !Array.isArray(data.lowestStockProducts) ||
          !Array.isArray(data.highestUnitPriceProducts)
        ) {
          throw new ApiError('The API returned an invalid overview report.')
        }
        return data
      },
      suppliers: async ({ from = '', to = '' } = {}, signal) => {
        const params = new URLSearchParams()
        if (from.trim()) params.set('from', from.trim())
        if (to.trim()) params.set('to', to.trim())
        const qs = params.toString()
        const data = await request(`/analytics/suppliers${qs ? `?${qs}` : ''}`, {
          signal,
        })
        if (!Array.isArray(data?.suppliers)) {
          throw new ApiError('The API returned an invalid supplier report.')
        }
        return data
      },
      shipments: async ({ from = '', to = '' } = {}, signal) => {
        const params = new URLSearchParams()
        if (from.trim()) params.set('from', from.trim())
        if (to.trim()) params.set('to', to.trim())
        const qs = params.toString()
        const data = await request(`/analytics/shipments${qs ? `?${qs}` : ''}`, {
          signal,
        })
        if (
          !data?.summary ||
          !Array.isArray(data.byStatus) ||
          !Array.isArray(data.trends)
        ) {
          throw new ApiError('The API returned an invalid shipment report.')
        }
        return data
      },
      movements: async (
        {
          productId = '',
          movementType = '',
          from = '',
          to = '',
          page = 1,
          limit = 15,
        } = {},
        signal,
      ) => {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(limit),
        })
        if (String(productId).trim())
          params.set('productId', String(productId).trim())
        if (movementType.trim())
          params.set('movementType', movementType.trim())
        if (from.trim()) params.set('from', from.trim())
        if (to.trim()) params.set('to', to.trim())
        const data = await request(
          `/analytics/movements?${params.toString()}`,
          { signal },
        )
        if (
          !data?.summary ||
          !Array.isArray(data.byType) ||
          !Array.isArray(data.movements) ||
          !data.pagination
        ) {
          throw new ApiError('The API returned an invalid movement report.')
        }
        return data
      },
      verification: async ({ from = '', to = '' } = {}, signal) => {
        const params = new URLSearchParams()
        if (from.trim()) params.set('from', from.trim())
        if (to.trim()) params.set('to', to.trim())
        const qs = params.toString()
        const data = await request(
          `/analytics/verification${qs ? `?${qs}` : ''}`,
          { signal },
        )
        if (
          !data?.summary ||
          !Array.isArray(data.byStatus) ||
          !Array.isArray(data.snapshotByLatestUpdate)
        ) {
          throw new ApiError('The API returned an invalid verification report.')
        }
        return data
      },
      activity: async ({ from = '', to = '' } = {}, signal) => {
        const params = new URLSearchParams()
        if (from.trim()) params.set('from', from.trim())
        if (to.trim()) params.set('to', to.trim())
        const qs = params.toString()
        const data = await request(`/analytics/activity${qs ? `?${qs}` : ''}`, {
          signal,
        })
        if (
          !Array.isArray(data?.byDepartment) ||
          !Array.isArray(data.byAction) ||
          !Array.isArray(data.trends)
        ) {
          throw new ApiError('The API returned an invalid activity report.')
        }
        return data
      },
    },
  }
}
