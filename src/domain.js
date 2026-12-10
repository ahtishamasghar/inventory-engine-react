export const MAX_INTEGER = 2147483647
export const isLow = (product) => product.quantity <= product.minStock
export const number = (value) =>
  new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(value)
export const price = (value) =>
  new Intl.NumberFormat('en', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 20,
  }).format(value)

export function formatValuation(amount, currencyLabel = '') {
  const formatted = price(Number.isFinite(Number(amount)) ? Number(amount) : 0)
  const label = String(currencyLabel ?? '').trim()
  return label ? `${label} ${formatted}` : formatted
}

export function formatPercent(rate) {
  if (rate == null || !Number.isFinite(Number(rate))) return '—'
  return `${Math.round(Number(rate) * 1000) / 10}%`
}

function isValidIsoCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  if (year < 1970 || year > 9999 || month < 1 || month > 12) return false
  const isLeap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysInMonth = [
    31,
    isLeap ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ][month - 1]
  return day >= 1 && day <= daysInMonth
}

export function validateAnalyticsDateRange(fromDate, toDate) {
  const from = String(fromDate ?? '').trim()
  const to = String(toDate ?? '').trim()
  if (from && !isValidIsoCalendarDate(from)) {
    return 'From date must be a valid YYYY-MM-DD date (1970 or later).'
  }
  if (to && !isValidIsoCalendarDate(to)) {
    return 'To date must be a valid YYYY-MM-DD date (1970 or later).'
  }
  if (from && to && from > to) {
    return 'From date must not be after To date.'
  }
  return ''
}

export function validateCartonLookupCode(raw) {
  const code = String(raw ?? '').trim()
  if (!code) return 'Enter a carton UID or scan a QR payload.'
  if (code.length > 128) return 'Carton code must be 128 characters or fewer.'
  return ''
}

export function validateProduct(values) {
  const errors = {}
  for (const field of ['id', 'quantity', 'minStock']) {
    const n = Number(values[field])
    if (
      String(values[field]).trim() === '' ||
      !Number.isInteger(n) ||
      n < 0 ||
      n > MAX_INTEGER
    )
      errors[field] =
        `Enter a whole number from 0 to ${MAX_INTEGER.toLocaleString('en')}.`
  }
  if (!values.name.trim()) errors.name = 'Enter a product name.'
  if (!values.category.trim()) errors.category = 'Enter a category.'
  if (
    String(values.price).trim() === '' ||
    !Number.isFinite(Number(values.price)) ||
    Number(values.price) < 0
  )
    errors.price = 'Enter a price of 0 or greater.'
  return errors
}

export function productPayload(values) {
  return {
    id: Number(values.id),
    name: values.name.trim(),
    category: values.category.trim(),
    price: Number(values.price),
    quantity: Number(values.quantity),
    minStock: Number(values.minStock),
  }
}

export function summarize(products) {
  return {
    products: products.length,
    stock: products.reduce((n, p) => n + p.quantity, 0),
    low: products.filter(isLow).length,
    categories: new Set(products.map((p) => p.category)).size,
  }
}

export function validateSupplier(values) {
  const errors = {}
  if (!String(values.name ?? '').trim())
    errors.name = 'Enter a supplier name.'
  const leadRaw = String(values.leadTimeDays ?? '').trim()
  const lead = Number(leadRaw === '' ? 0 : leadRaw)
  if (!Number.isInteger(lead) || lead < 0 || lead > MAX_INTEGER) {
    errors.leadTimeDays = `Enter a whole number from 0 to ${MAX_INTEGER.toLocaleString('en')}.`
  }
  return errors
}

export function supplierPayload(values) {
  const leadRaw = String(values.leadTimeDays ?? '').trim()
  return {
    ...(values.id ? { id: Number(values.id) } : {}),
    name: String(values.name ?? '').trim(),
    contactName: String(values.contactName ?? '').trim(),
    email: String(values.email ?? '').trim(),
    phone: String(values.phone ?? '').trim(),
    leadTimeDays: leadRaw === '' ? 0 : Number(leadRaw),
  }
}

export function validateSettings(values) {
  const errors = {}
  const name = String(values.workspaceName ?? '').trim()
  if (!name) errors.workspaceName = 'Enter a workspace name.'
  else if (name.length > 80)
    errors.workspaceName = 'Workspace name must be 80 characters or fewer.'
  if (String(values.currencyLabel ?? '').trim().length > 12) {
    errors.currencyLabel = 'Currency label must be 12 characters or fewer.'
  }
  const minRaw = String(values.defaultMinStock ?? '').trim()
  const minVal = Number(minRaw)
  if (
    minRaw === '' ||
    !Number.isInteger(minVal) ||
    minVal < 0 ||
    minVal > MAX_INTEGER
  ) {
    errors.defaultMinStock = `Enter a whole number from 0 to ${MAX_INTEGER.toLocaleString('en')}.`
  }
  return errors
}

export function settingsPayload(values) {
  return {
    workspaceName: String(values.workspaceName ?? '').trim(),
    currencyLabel: String(values.currencyLabel ?? '').trim(),
    defaultMinStock: Number(values.defaultMinStock),
    lowStockAlertsEnabled: Boolean(values.lowStockAlertsEnabled),
  }
}

export function validateSku(values) {
  const errors = {}
  const productId = Number(values.productId)
  if (
    String(values.productId ?? '').trim() === '' ||
    !Number.isInteger(productId) ||
    productId < 0 ||
    productId > MAX_INTEGER
  ) {
    errors.productId = 'Select a product.'
  }
  if (!String(values.skuCode ?? '').trim()) {
    errors.skuCode = 'Enter a SKU code.'
  }
  const units = Number(values.unitsPerPack ?? 1)
  if (!Number.isInteger(units) || units <= 0 || units > MAX_INTEGER) {
    errors.unitsPerPack = 'Units per pack must be a positive whole number.'
  }
  return errors
}

export function skuPayload(values) {
  const supplierRaw = String(values.supplierId ?? '').trim()
  return {
    productId: Number(values.productId),
    supplierId: supplierRaw ? Number(supplierRaw) : null,
    skuCode: String(values.skuCode ?? '').trim(),
    barcodeValue: String(values.barcodeValue ?? '').trim(),
    unitLabel: String(values.unitLabel ?? 'unit').trim() || 'unit',
    unitsPerPack: Number(values.unitsPerPack || 1),
  }
}

export function validateReceiveQty(value, maxRemaining = MAX_INTEGER) {
  const n = Number(value)
  if (
    String(value ?? '').trim() === '' ||
    !Number.isInteger(n) ||
    n <= 0 ||
    n > MAX_INTEGER
  ) {
    return 'Enter a whole number greater than 0.'
  }
  if (Number.isInteger(maxRemaining) && n > maxRemaining) {
    return maxRemaining <= 0
      ? 'This carton has already reached its expected quantity.'
      : `Enter at most ${number(maxRemaining)} remaining unit(s).`
  }
  return ''
}

export function validateVerification({ approvedQty, rejectedQty, discrepantQty }, unverifiedAvailable) {
  const approved = Number(approvedQty || 0)
  const rejected = Number(rejectedQty || 0)
  const discrepant = Number(discrepantQty || 0)
  for (const [key, val] of [
    ['approvedQty', approved],
    ['rejectedQty', rejected],
    ['discrepantQty', discrepant],
  ]) {
    if (!Number.isInteger(val) || val < 0 || val > MAX_INTEGER) {
      return { [key]: 'Enter a non-negative whole number.' }
    }
  }
  const total = approved + rejected + discrepant
  if (total <= 0) {
    return { form: 'Verify at least 1 unit (approved, rejected, or discrepant).' }
  }
  if (total > unverifiedAvailable) {
    return {
      form: `Total verified (${total}) exceeds unverified received units (${unverifiedAvailable}).`,
    }
  }
  return {}
}
