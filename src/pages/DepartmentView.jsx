import {
  Activity,
  BarChart3,
  Boxes,
  CheckCircle2,
  Clock3,
  Factory,
  History,
  Layers3,
  Package,
  PackageCheck,
  QrCode,
  ScanLine,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  TriangleAlert,
  Truck,
} from 'lucide-react'
import DepartmentScaffold from '../components/DepartmentScaffold.jsx'
import { getSectionMeta } from '../navigation.js'

function buildConfig(section, stats) {
  switch (section) {
    case 'receiving':
      return {
        milestone: 'Milestone 4 · Receiving Dept',
        workflowNote:
          'Receiving records physical carton arrivals and partial quantities without increasing available inventory until Verification approves them.',
        metrics: [
          {
            key: 'expected',
            label: 'Expected Cartons',
            description: 'Inbound cartons awaiting dock check-in',
            icon: Truck,
          },
          {
            key: 'partial',
            label: 'Partially Received',
            description: 'Cartons with remaining expected units',
            icon: PackageCheck,
          },
          {
            key: 'catalog',
            label: 'Active Products',
            description: 'Products available for SKU mapping',
            value: stats?.products,
            icon: Package,
          },
        ],
        actions: [
          { label: 'View Shipments', target: 'shipments' },
          { label: 'Verification Queue', target: 'verification', primary: true },
        ],
        capabilities: [
          {
            title: 'Physical Carton Check-In',
            tag: 'shipment_cartons',
            detail:
              'Scan a permanent carton QR code or select an expected shipment carton to log received quantities at the dock.',
          },
          {
            title: 'Partial Receiving',
            tag: 'Multi-delivery',
            detail:
              'Record partial unit counts across multiple arrivals while tracking remaining expected quantities per carton.',
          },
          {
            title: 'Handoff to Verification',
            tag: 'No Stock Mutation',
            detail:
              'Received units move to the Verification queue and are logged in activity_logs without altering available stock.',
          },
        ],
      }
    case 'verification':
      return {
        milestone: 'Milestone 4 · Verification Dept',
        workflowNote:
          'Only approved quantities create inventory_movements and increment available product stock. Rejected and discrepant units remain excluded.',
        metrics: [
          {
            key: 'pending',
            label: 'Pending Inspection',
            description: 'Received cartons awaiting verification',
            icon: ShieldCheck,
          },
          {
            key: 'discrepancy',
            label: 'Discrepancies',
            description: 'Cartons flagged with rejected/missing units',
            icon: ShieldAlert,
          },
          {
            key: 'low',
            label: 'Low Stock Products',
            description: 'Current items needing approved replenishment',
            value: stats?.low,
            icon: TriangleAlert,
          },
        ],
        actions: [
          { label: 'Receiving Queue', target: 'receiving' },
          { label: 'Open Inventory', target: 'inventory', primary: true },
        ],
        capabilities: [
          {
            title: 'Partial Verification',
            tag: 'Per-Carton',
            detail:
              'Approve, reject, or flag discrepant subsets of received carton units across multiple inspection passes.',
          },
          {
            title: 'Atomic Stock Commit',
            tag: 'SQLite + DSA',
            detail:
              'Approved quantities commit in one SQLite transaction, append to inventory_movements, and sync HashTable, BST, and MinHeap.',
          },
          {
            title: 'Discrepancy Isolation',
            tag: 'Audit Safe',
            detail:
              'Rejected and discrepant quantities are recorded for supplier resolution and never enter available inventory.',
          },
        ],
      }
    case 'catalog':
      return {
        milestone: 'Milestone 3 · Catalog & Suppliers',
        workflowNote:
          'Distinguishes logical inventory products from supplier-specific SKUs and pack mappings.',
        metrics: [
          {
            key: 'products',
            label: 'Catalog Products',
            description: 'Authoritative products in SQLite',
            value: stats?.products,
            icon: Package,
          },
          {
            key: 'categories',
            label: 'Categories',
            description: 'Distinct product categories',
            value: stats?.categories,
            icon: Layers3,
          },
          {
            key: 'suppliers',
            label: 'Registered Suppliers',
            description: 'Active vendor records',
            icon: Factory,
          },
        ],
        actions: [
          { label: 'Manage Inventory', target: 'inventory', primary: true },
        ],
        capabilities: [
          {
            title: 'Supplier Directory',
            tag: 'suppliers',
            detail:
              'Maintain vendor contacts, lead times, and inbound shipment associations.',
          },
          {
            title: 'Product–SKU Mapping',
            tag: 'product_skus',
            detail:
              'Link multiple supplier SKU codes and pack configurations to each core inventory product.',
          },
        ],
      }
    case 'shipments':
      return {
        milestone: 'Milestone 4 · Inbound Logistics',
        workflowNote:
          'Each shipment contains line items and generates permanent physical shipment_cartons with unique QR identifiers.',
        metrics: [
          {
            key: 'inbound',
            label: 'Active Shipments',
            description: 'Expected and in-progress deliveries',
            icon: Truck,
          },
          {
            key: 'cartons',
            label: 'Tracked Cartons',
            description: 'Physical cartons with permanent IDs',
            icon: Boxes,
          },
        ],
        actions: [
          { label: 'Go to Receiving', target: 'receiving', primary: true },
          { label: 'QR Codes', target: 'qr' },
        ],
        capabilities: [
          {
            title: 'Shipment & Line Items',
            tag: 'shipments',
            detail:
              'Create inbound orders tied to suppliers, products, SKUs, and expected quantities.',
          },
          {
            title: 'Permanent Carton Generation',
            tag: 'shipment_cartons',
            detail:
              'Assign every physical box a permanent carton_uid and QR code for end-to-end dock and QA traceability.',
          },
        ],
      }
    case 'qr':
      return {
        milestone: 'Milestone 5 · QR Management',
        workflowNote:
          'QR generation and camera scanning (with manual-entry fallback) will be added in Milestone 5 using maintained libraries.',
        metrics: [
          {
            key: 'labels',
            label: 'Carton QR Labels',
            description: 'Permanent QR payloads generated',
            icon: QrCode,
          },
          {
            key: 'products',
            label: 'Indexed Products',
            description: 'Products resolvable by ID lookup',
            value: stats?.products,
            icon: ScanLine,
          },
        ],
        actions: [
          { label: 'Receiving', target: 'receiving' },
          { label: 'Verification', target: 'verification' },
        ],
        capabilities: [
          {
            title: 'Permanent Carton Labels',
            tag: 'Milestone 5',
            detail:
              'Render printable QR labels bound to each physical shipment carton identifier.',
          },
          {
            title: 'Camera & Manual Scanner',
            tag: 'Fallback Ready',
            detail:
              'Scan carton or SKU codes via browser camera or USB/manual input to jump directly to receiving or verification.',
          },
        ],
      }
    case 'reports':
      return {
        milestone: 'Milestone 5 · Analytics',
        workflowNote:
          'Aggregates live SQLite ledgers with backend MinHeap and MergeSort insights.',
        metrics: [
          {
            key: 'stock',
            label: 'Available Units',
            description: 'Approved units across inventory',
            value: stats?.stock,
            icon: Boxes,
          },
          {
            key: 'low',
            label: 'Reorder Alerts',
            description: 'Products at or below minimum stock',
            value: stats?.low,
            icon: TriangleAlert,
          },
          {
            key: 'throughput',
            label: 'Verification Rate',
            description: 'Approved vs. discrepant units',
            icon: BarChart3,
          },
        ],
        actions: [
          { label: 'Stock Watch', target: 'low', primary: true },
          { label: 'Dashboard', target: 'dashboard' },
        ],
        capabilities: [
          {
            title: 'Stock Valuation & Risk',
            tag: 'MinHeap + SQLite',
            detail:
              'Inspect category valuation, low-stock exposure, and supplier fulfillment accuracy.',
          },
          {
            title: 'Department Throughput',
            tag: 'KPIs',
            detail:
              'Track receiving turnaround times, partial verification queues, and discrepancy rates.',
          },
        ],
      }
    case 'activity':
      return {
        milestone: 'Milestone 3 · Audit & Ledger',
        workflowNote:
          'Separates immutable stock quantity changes (inventory_movements) from cross-department operational events (activity_logs).',
        metrics: [
          {
            key: 'movements',
            label: 'Inventory Movements',
            description: 'Stock ledger entries',
            icon: CheckCircle2,
          },
          {
            key: 'logs',
            label: 'Activity Events',
            description: 'Department workflow audit records',
            icon: History,
          },
          {
            key: 'clock',
            label: 'Live Catalog Sync',
            description: 'Authoritative products tracked',
            value: stats?.products,
            icon: Activity,
          },
        ],
        actions: [
          { label: 'Open Inventory', target: 'inventory', primary: true },
        ],
        capabilities: [
          {
            title: 'Inventory Movements Ledger',
            tag: 'inventory_movements',
            detail:
              'Immutable record of every approved stock increment and adjustment with before/after balances.',
          },
          {
            title: 'Department Activity Log',
            tag: 'activity_logs',
            detail:
              'Chronological feed of receiving check-ins, partial verifications, rejections, and catalog updates.',
          },
        ],
      }
    case 'settings':
    default:
      return {
        milestone: 'Milestone 3 · Configuration',
        workflowNote:
          'Workspace preferences persist in SQLite application_metadata without altering core product API contracts.',
        metrics: [
          {
            key: 'thresholds',
            label: 'Stock Thresholds',
            description: 'Low-stock rule: quantity ≤ minStock',
            icon: SlidersHorizontal,
          },
          {
            key: 'sync',
            label: 'Authoritative Store',
            description: 'SQLite + C++17 Crow DSA Engine',
            icon: Clock3,
          },
        ],
        actions: [
          { label: 'Back to Dashboard', target: 'dashboard', primary: true },
        ],
        capabilities: [
          {
            title: 'Workspace Preferences',
            tag: 'application_metadata',
            detail:
              'Configure display currency label, default minimum stock warning thresholds, and operational defaults.',
          },
          {
            title: 'API & Connection Status',
            tag: 'Crow Backend',
            detail:
              'Inspect active backend endpoint configuration and synchronization health.',
          },
        ],
      }
  }
}

export default function DepartmentView({
  section,
  stats,
  updated,
  error,
  onNavigate,
}) {
  const meta = getSectionMeta(section)
  const config = buildConfig(section, stats)

  return (
    <DepartmentScaffold
      meta={meta}
      milestone={config.milestone}
      metrics={config.metrics}
      capabilities={config.capabilities}
      workflowNote={config.workflowNote}
      actions={config.actions}
      updated={updated}
      error={error}
      onNavigate={onNavigate}
    />
  )
}
