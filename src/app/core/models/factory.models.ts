export type InventoryMovementType = 'receipt' | 'issue' | 'transfer' | 'adjustment' | 'damage' | 'return' | 'production-input' | 'production-output' | 'purchase-receipt' | 'order-delivery';

export interface Warehouse {
  id: string;
  name: string;
  type: 'raw-materials' | 'packaging' | 'finished-goods' | 'distribution' | 'general';
  manager: string;
  location: string;
  capacity?: number;
  active: boolean;
}

export interface InventoryBalance {
  id: string;
  warehouseId: string;
  productId: string;
  quantity: number;
  reservedQuantity?: number;
  lastMovementAt: number;
}

export interface InventoryChange {
  warehouseId: string;
  productId: string;
  delta: number;
}

export interface StockMovement {
  id: string;
  type: InventoryMovementType;
  reference: string;
  note: string;
  createdAt: number;
  createdBy: string;
  changes: InventoryChange[];
}

export interface WarehouseTransfer {
  id: string;
  productId: string;
  quantity: number;
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  status: 'requested' | 'approved' | 'dispatched' | 'received' | 'cancelled';
  requestedBy: string;
  requestedAt: number;
  note: string;
  approvedBy?: string;
  approvedAt?: number;
  dispatchedAt?: number;
  receivedBy?: string;
  receivedAt?: number;
  batchAllocations?: Array<{ batchId: string; quantity: number; status: Batch['status']; producedAt: number; expiresAt?: number; productionOrderId?: string; purchaseOrderId?: string }>;
}

export interface FactoryProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  kind: 'finished' | 'raw-material' | 'packaging';
  composition?: string;
  packageWeight: string;
  unit?: string;
  unitConversions?: Array<{ unit: string; toBaseFactor: number }>;
  productType?: 'solid' | 'liquid';
  code?: string;
  storageConditions?: string;
  safetyRequirements?: string;
  supplierIds?: string[];
  status?: string;
  description: string;
  minimumStock: number;
  maximumStock: number;
  shelfLifeDays: number;
  active: boolean;
  imageUrl?: string;
  billOfMaterials: Array<{ productId: string; quantityPerUnit: number }>;
}

export interface BillOfMaterials {
  id: string;
  productId: string;
  version: number;
  referenceOutputQuantity: number;
  referenceOutputUnit: string;
  items: Array<{ rawMaterialId: string; quantity: number; unit: string }>;
  status: 'draft' | 'approved' | 'retired';
  createdAt: number;
  approvedAt?: number;
  approvedBy?: string;
}

export interface ProductionOrder {
  id: string;
  productId: string;
  targetQuantity: number;
  unit?: string;
  actualQuantity: number;
  wasteQuantity: number;
  productionLine: string;
  assignedTo: string;
  rawWarehouseId?: string;
  finishedWarehouseId?: string;
  status: 'pending-approval' | 'planned' | 'approved' | 'materials-issued' | 'in-progress' | 'on-hold' | 'completed' | 'cancelled';
  createdAt: number;
  approvedAt?: number;
  approvedBy?: string;
  approvedBomSnapshot?: BillOfMaterials;
  startedAt?: number;
  completedAt?: number;
  batchId?: string;
  bomId?: string;
  inputBatches?: Array<{ batchId: string; productId: string; quantity: number }>;
  actualInputs?: Array<{ productId: string; quantity: number }>;
  activeDowntimeId?: string;
}

export interface ProductionDowntime {
  id: string;
  productionOrderId: string;
  productionLine: string;
  reason: string;
  reportedBy: string;
  startedAt: number;
  endedAt?: number | null;
}

export interface Batch {
  id: string;
  productId: string;
  productionOrderId?: string;
  purchaseOrderId?: string;
  transferId?: string;
  parentBatchId?: string;
  lastTransferId?: string;
  warehouseId: string;
  producedAt: number;
  expiresAt?: number;
  quantity: number;
  remainingQuantity?: number;
  reservedQuantity?: number;
  status: 'quarantine' | 'released' | 'rejected' | 'expired';
}

export interface QualityTest {
  id: string;
  batchId: string;
  inspector: string;
  moisturePercent?: number;
  compositionResult: string;
  result: 'pending' | 'accepted' | 'rejected';
  notes: string;
  createdAt: number;
}

export interface Customer { id: string; name: string; phone: string; email?: string; address?: string; active: boolean; createdAt: number; }
export interface FactoryOrder { id: string; customerId: string; customerName: string; customerPhone: string; productId: string; quantity: number; warehouseId: string; status: 'requested' | 'processing' | 'ready' | 'dispatched' | 'delivered' | 'cancelled'; requestedAt: number; invoiceId?: string; completedAt?: number; dispatchedAt?: number; deliveredAt?: number; receivedBy?: string; reservedBatches?: Array<{ batchId: string; quantity: number }>; }
export interface ProvisionalInvoice { id: string; orderId: string; customerName: string; customerPhone: string; productId: string; quantity: number; issuedAt: number; status: 'awaiting-delivery' | 'delivered' | 'cancelled'; note: string; }
export interface Supplier { id: string; name: string; phone: string; email?: string; address?: string; active: boolean; }
export interface PurchaseOrder { id: string; supplierId: string; productId: string; quantity: number; warehouseId: string; status: 'draft' | 'requested' | 'approved' | 'ordered' | 'received' | 'cancelled'; createdAt: number; approvedAt?: number; approvedBy?: string; receivedAt?: number; batchId?: string; }
