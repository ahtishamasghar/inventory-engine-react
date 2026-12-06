import {
  BarChart3,
  Boxes,
  Factory,
  History,
  LayoutDashboard,
  PackageCheck,
  PackageSearch,
  QrCode,
  Settings,
  ShieldCheck,
  Truck,
} from 'lucide-react'

export const NAV_GROUPS = [
  {
    id: 'overview',
    label: 'Overview',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        hash: 'dashboard',
        icon: LayoutDashboard,
        description:
          'Live inventory totals, stock health, and catalog overview.',
      },
      {
        id: 'low',
        label: 'Stock watch',
        hash: 'stock-watch',
        icon: PackageSearch,
        description:
          'Products at or below minimum stock requiring replenishment.',
      },
    ],
  },
  {
    id: 'departments',
    label: 'Departments',
    items: [
      {
        id: 'receiving',
        label: 'Receiving',
        hash: 'receiving',
        icon: PackageCheck,
        description:
          'Inbound dock check-in, carton scanning, and partial receiving.',
      },
      {
        id: 'verification',
        label: 'Verification',
        hash: 'verification',
        icon: ShieldCheck,
        description:
          'Quality inspection, partial verification, and stock approval.',
      },
      {
        id: 'inventory',
        label: 'Inventory',
        hash: 'inventory',
        icon: Boxes,
        description:
          'Authoritative product catalog, DSA search/sort, and stock control.',
      },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    items: [
      {
        id: 'catalog',
        label: 'Products & Suppliers',
        hash: 'products-suppliers',
        icon: Factory,
        description:
          'Manage supplier directory, product SKUs, and pack mappings.',
      },
      {
        id: 'shipments',
        label: 'Shipments',
        hash: 'shipments',
        icon: Truck,
        description:
          'Track inbound deliveries, line items, and physical cartons.',
      },
      {
        id: 'qr',
        label: 'QR Codes',
        hash: 'qr-codes',
        icon: QrCode,
        description:
          'Permanent carton QR labels, lookup, and camera/manual scanning.',
      },
    ],
  },
  {
    id: 'system',
    label: 'System',
    items: [
      {
        id: 'reports',
        label: 'Reports & Analytics',
        hash: 'reports',
        icon: BarChart3,
        description:
          'Stock valuation, low-stock risk, and department throughput.',
      },
      {
        id: 'activity',
        label: 'Activity History',
        hash: 'activity',
        icon: History,
        description:
          'Department audit trail and immutable inventory movement ledger.',
      },
      {
        id: 'settings',
        label: 'Settings',
        hash: 'settings',
        icon: Settings,
        description:
          'Workspace preferences, thresholds, and API connection details.',
      },
    ],
  },
]

const ITEMS_BY_ID = new Map()
const ITEMS_BY_HASH = new Map()

for (const group of NAV_GROUPS) {
  for (const item of group.items) {
    const entry = { ...item, groupLabel: group.label, groupId: group.id }
    ITEMS_BY_ID.set(item.id, entry)
    ITEMS_BY_HASH.set(item.hash, entry)
  }
}

export function getSectionMeta(sectionId) {
  return ITEMS_BY_ID.get(sectionId) || ITEMS_BY_ID.get('dashboard')
}

export function parseSectionFromHash(hash) {
  const cleaned = (hash || '').replace(/^#\/?/, '').trim().toLowerCase()
  if (!cleaned || cleaned === 'main') return 'dashboard'
  return ITEMS_BY_HASH.get(cleaned)?.id || 'dashboard'
}

export function getHashForSection(sectionId) {
  return `#${getSectionMeta(sectionId).hash}`
}
