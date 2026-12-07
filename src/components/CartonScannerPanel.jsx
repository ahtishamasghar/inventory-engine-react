import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Camera,
  CameraOff,
  LoaderCircle,
  ScanLine,
  X,
} from 'lucide-react'
import { number, validateCartonLookupCode } from '../domain.js'

function stopMediaStream(stream) {
  if (stream && typeof stream.getTracks === 'function') {
    stream.getTracks().forEach((track) => track.stop())
  }
}

function releaseVideoTracks(videoEl) {
  if (videoEl?.srcObject) {
    stopMediaStream(videoEl.srcObject)
    videoEl.srcObject = null
  }
}

export default function CartonScannerPanel({
  api,
  onOpenReceiving,
  onOpenVerification,
}) {
  const [codeInput, setCodeInput] = useState('')
  const [lookupBusy, setLookupBusy] = useState(false)
  const [lookupError, setLookupError] = useState('')
  const [lookupResult, setLookupResult] = useState(null)

  const [cameraActive, setCameraActive] = useState(false)
  const [cameraBusy, setCameraBusy] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [devices, setDevices] = useState([])
  const [selectedDeviceId, setSelectedDeviceId] = useState('')

  const videoRef = useRef(null)
  const controlsRef = useRef(null)
  const streamRef = useRef(null)
  const lookupAbortRef = useRef(null)
  const scanLockedRef = useRef(false)
  const cameraSessionRef = useRef(0)
  const mountedRef = useRef(true)

  const stopCamera = useCallback(() => {
    cameraSessionRef.current += 1
    try {
      controlsRef.current?.stop()
    } catch {
      // Ignore cleanup errors from already-stopped streams
    }
    controlsRef.current = null
    stopMediaStream(streamRef.current)
    streamRef.current = null
    releaseVideoTracks(videoRef.current)
    if (mountedRef.current) {
      setCameraActive(false)
      setCameraBusy(false)
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      cameraSessionRef.current += 1
      lookupAbortRef.current?.abort()
      stopCamera()
    }
  }, [stopCamera])

  const performLookup = useCallback(
    async (rawCode) => {
      const validation = validateCartonLookupCode(rawCode)
      if (validation) {
        setLookupError(validation)
        return
      }

      lookupAbortRef.current?.abort()
      const controller = new AbortController()
      lookupAbortRef.current = controller
      setLookupBusy(true)
      setLookupError('')

      try {
        const result = await api.cartons.lookup(rawCode, controller.signal)
        if (!controller.signal.aborted && mountedRef.current) {
          setLookupResult(result)
        }
      } catch (err) {
        if (!controller.signal.aborted && mountedRef.current) {
          setLookupResult(null)
          setLookupError(err.message)
        }
      } finally {
        if (!controller.signal.aborted && mountedRef.current) {
          setLookupBusy(false)
        }
      }
    },
    [api],
  )

  const startCamera = useCallback(
    async (deviceIdOverride = selectedDeviceId) => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraError(
          'Camera access is unavailable in this browser or context (requires HTTPS or localhost). Use manual or USB scanner entry.',
        )
        return
      }

      stopCamera()
      const sessionId = cameraSessionRef.current + 1
      cameraSessionRef.current = sessionId
      let acquiredStream = null
      setCameraError('')
      setCameraBusy(true)
      setCameraActive(true)
      scanLockedRef.current = false

      try {
        const { BrowserQRCodeReader } = await import('@zxing/browser')
        if (!mountedRef.current || cameraSessionRef.current !== sessionId) return

        let availableDevices = []
        try {
          availableDevices = await BrowserQRCodeReader.listVideoInputDevices()
        } catch {
          availableDevices = []
        }
        if (!mountedRef.current || cameraSessionRef.current !== sessionId) return
        setDevices(availableDevices)

        const targetDeviceId =
          deviceIdOverride ||
          availableDevices.find((d) =>
            /back|rear|environment/i.test(d.label || ''),
          )?.deviceId ||
          availableDevices[0]?.deviceId ||
          undefined

        if (targetDeviceId && !deviceIdOverride) {
          setSelectedDeviceId(targetDeviceId)
        }

        const videoConstraints = targetDeviceId
          ? { deviceId: { exact: targetDeviceId } }
          : { facingMode: { ideal: 'environment' } }

        acquiredStream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        })

        if (!mountedRef.current || cameraSessionRef.current !== sessionId) {
          stopMediaStream(acquiredStream)
          return
        }
        streamRef.current = acquiredStream

        const reader = new BrowserQRCodeReader()
        const controls = await reader.decodeFromStream(
          acquiredStream,
          videoRef.current,
          (result) => {
            if (
              !result ||
              scanLockedRef.current ||
              cameraSessionRef.current !== sessionId
            ) {
              return
            }
            const scannedText = String(result.getText?.() ?? '').trim()
            if (!scannedText) return
            scanLockedRef.current = true
            stopCamera()
            setCodeInput(scannedText)
            performLookup(scannedText)
          },
        )

        if (!mountedRef.current || cameraSessionRef.current !== sessionId) {
          try {
            controls?.stop()
          } catch {
            // Ignore stale cleanup error
          }
          stopMediaStream(acquiredStream)
          if (streamRef.current === acquiredStream) {
            streamRef.current = null
          }
          if (videoRef.current?.srcObject === acquiredStream) {
            videoRef.current.srcObject = null
          }
          return
        }
        controlsRef.current = controls
        setCameraBusy(false)
      } catch (err) {
        stopMediaStream(acquiredStream)
        if (streamRef.current === acquiredStream) {
          streamRef.current = null
        }
        if (videoRef.current?.srcObject === acquiredStream) {
          videoRef.current.srcObject = null
        }
        if (cameraSessionRef.current !== sessionId) {
          return
        }
        stopCamera()
        if (!mountedRef.current) return
        const name = err?.name || ''
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            'Camera permission was denied. Allow camera access or use manual carton UID / QR entry.',
          )
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError(
            'No camera device was detected. Use manual carton UID or USB scanner entry.',
          )
        } else {
          setCameraError(
            err?.message ||
              'Could not start camera scanner. Use manual carton UID or QR entry.',
          )
        }
      }
    },
    [performLookup, selectedDeviceId, stopCamera],
  )

  function handleManualSubmit(event) {
    event.preventDefault()
    performLookup(codeInput)
  }

  const carton = lookupResult?.carton
  const eligibility = lookupResult?.eligibility

  return (
    <section
      className="inventory-card glass department-card no-print"
      aria-labelledby="qr-scanner-heading"
    >
      <div className="inventory-heading">
        <div className="inventory-title">
          <span className="section-icon">
            <ScanLine size={19} />
          </span>
          <div>
            <h2 id="qr-scanner-heading">Scan or Look Up Carton</h2>
            <p className="showing-summary">
              Scan a carton QR code with your camera or enter a permanent carton UID / QR payload to check receiving and verification eligibility.
            </p>
          </div>
        </div>
        <div className="qr-toolbar-actions">
          {cameraActive ? (
            <button
              type="button"
              className="button small secondary"
              onClick={stopCamera}
            >
              <CameraOff size={15} />
              Stop Camera
            </button>
          ) : (
            <button
              type="button"
              className="button small primary"
              onClick={() => startCamera()}
              disabled={cameraBusy}
            >
              <Camera size={15} />
              Start Camera
            </button>
          )}
        </div>
      </div>

      <form className="qr-lookup-form" onSubmit={handleManualSubmit} noValidate>
        <div className="field" style={{ flex: 1, minWidth: '220px' }}>
          <label htmlFor="qr-lookup-input">Carton UID or QR Payload</label>
          <input
            id="qr-lookup-input"
            type="text"
            placeholder="e.g. CTN-0001-0001-001 or STOCKROOM:CTN:CTN-0001-0001-001"
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value)
              setLookupError('')
            }}
          />
        </div>
        <button
          type="submit"
          className="button small primary"
          disabled={lookupBusy}
        >
          {lookupBusy && <LoaderCircle size={15} className="spin" />}
          {lookupBusy ? 'Looking Up…' : 'Look Up'}
        </button>
      </form>

      {cameraActive && (
        <div className="capability-item qr-camera-box">
          <div className="capability-head">
            <h3>Camera Scanner</h3>
            {devices.length > 1 && (
              <select
                aria-label="Select camera device"
                value={selectedDeviceId}
                onChange={(e) => {
                  setSelectedDeviceId(e.target.value)
                  startCamera(e.target.value)
                }}
              >
                {devices.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            )}
          </div>
          <video
            ref={videoRef}
            className="qr-camera-video"
            muted
            playsInline
            aria-label="Live QR camera preview"
          />
        </div>
      )}

      {cameraError && (
        <p className="inline-error" role="alert">
          {cameraError}
        </p>
      )}
      {lookupError && (
        <p className="inline-error" role="alert">
          {lookupError}
        </p>
      )}

      {carton && eligibility && (
        <article
          className="capability-item qr-lookup-result"
          aria-label={`Resolved carton ${carton.cartonUid}`}
        >
          <div className="capability-head">
            <div>
              <h3>
                <code>{carton.cartonUid}</code> · {carton.productName}
              </h3>
              <p className="showing-summary">
                Shipment {carton.shipmentReference} ({carton.shipmentStatus}) · SKU {carton.skuCode}
              </p>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="Clear lookup result"
              onClick={() => setLookupResult(null)}
            >
              <X size={16} />
            </button>
          </div>

          <div className="qr-lookup-stats">
            <span className="capability-tag">
              Expected: {number(carton.expectedQty)}
            </span>
            <span className="capability-tag">
              Received: {number(carton.receivedQty)}
            </span>
            <span className="capability-tag">
              Remaining to Receive: {number(eligibility.remainingToReceive)}
            </span>
            <span className="capability-tag">
              Remaining to Verify: {number(eligibility.remainingToVerify)}
            </span>
            <span className="capability-tag">
              Status: {carton.receivingStatus} / {carton.verificationStatus}
            </span>
          </div>

          <p className="department-note" role="status">
            {eligibility.reason}
          </p>

          {(eligibility.canReceive || eligibility.canVerify) && (
            <div className="department-actions">
              {eligibility.canReceive && (
                <button
                  type="button"
                  className="button small primary"
                  onClick={() => onOpenReceiving?.(carton.cartonUid)}
                >
                  Open in Receiving
                  <ArrowRight size={14} />
                </button>
              )}
              {eligibility.canVerify && (
                <button
                  type="button"
                  className="button small secondary"
                  onClick={() => onOpenVerification?.(carton.cartonUid)}
                >
                  Open in Verification
                  <ArrowRight size={14} />
                </button>
              )}
            </div>
          )}
        </article>
      )}
    </section>
  )
}
