import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'

export default function QrCodeGraphic({ value, label, size = 144, onSettled }) {
  const [svgMarkup, setSvgMarkup] = useState('')
  const [failed, setFailed] = useState(false)
  const onSettledRef = useRef(onSettled)
  onSettledRef.current = onSettled

  useEffect(() => {
    let active = true
    const payload = typeof value === 'string' ? value : ''
    if (!payload.trim()) {
      setSvgMarkup('')
      setFailed(true)
      return () => {
        active = false
      }
    }
    setSvgMarkup('')
    setFailed(false)
    QRCode.toString(payload, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 2,
      width: size,
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg)
      })
      .catch(() => {
        if (active) {
          setSvgMarkup('')
          setFailed(true)
        }
      })
    return () => {
      active = false
    }
  }, [size, value])

  useEffect(() => {
    if (svgMarkup || failed) {
      onSettledRef.current?.(value)
    }
  }, [failed, svgMarkup, value])

  if (failed) {
    return (
      <div
        className="qr-graphic qr-graphic-fallback"
        role="img"
        aria-label={label || 'QR payload unavailable'}
      >
        <span>QR unavailable</span>
      </div>
    )
  }

  return (
    <div
      className="qr-graphic"
      role="img"
      aria-label={label}
      data-qr-payload={value}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  )
}
