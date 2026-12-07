import assert from 'node:assert/strict'
import test from 'node:test'
import QRCode from 'qrcode'
import { createApi } from '../src/api.js'
import { validateCartonLookupCode } from '../src/domain.js'

test('QRCode SVG generator accepts exact backend STOCKROOM:CTN payload without mutation', async () => {
  const payload = 'STOCKROOM:CTN:CTN-0001-0001-001'
  const svg = await QRCode.toString(payload, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 144,
  })
  assert.match(svg, /^<svg[\s>]/)
  assert.match(svg, /<\/svg>\s*$/)
})

test('QRCode SVG generator rejects empty payload', async () => {
  await assert.rejects(() =>
    QRCode.toString('', { type: 'svg' }),
  )
})

test('validateCartonLookupCode enforces non-blank and 128-character limit', () => {
  assert.match(validateCartonLookupCode(''), /Enter a carton UID/i)
  assert.match(validateCartonLookupCode('   '), /Enter a carton UID/i)
  assert.match(validateCartonLookupCode('A'.repeat(129)), /128 characters/i)
  assert.equal(validateCartonLookupCode('A'.repeat(128)), '')
  assert.equal(validateCartonLookupCode('  STOCKROOM:CTN:CTN-0001-0001-001  '), '')
})

test('api.cartons.lookup calls exact endpoint, encodes query, and validates response', async () => {
  const urls = []
  const api = createApi('/api', async (url) => {
    urls.push(url)
    if (url.includes('UNKNOWN')) {
      return new Response('Carton not found.', { status: 404 })
    }
    return new Response(
      JSON.stringify({
        carton: { cartonUid: 'CTN-0001-0001-001' },
        eligibility: { canReceive: true, canVerify: false, reason: 'Ready' },
      }),
      { status: 200 },
    )
  })

  const res = await api.cartons.lookup('  STOCKROOM:CTN:CTN-0001-0001-001  ')
  assert.equal(
    urls[0],
    '/api/cartons/lookup?code=STOCKROOM%3ACTN%3ACTN-0001-0001-001',
  )
  assert.equal(res.carton.cartonUid, 'CTN-0001-0001-001')
  assert.equal(res.eligibility.canReceive, true)

  await assert.rejects(() => api.cartons.lookup('UNKNOWN'), /Carton not found/i)
})
