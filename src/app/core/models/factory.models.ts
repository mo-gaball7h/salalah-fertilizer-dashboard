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

export interface FactoryProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  kind: 'finished' | 'raw-material' | 'packaging';
  composition: string;
  packageWeight: string;
  description: string;
  minimumStock: number;
  maximumStock: number;
  shelfLifeDays: number;
  active: boolean;
  imageUrl?: string;
  billOfMaterials: Array<{ productId: string; quantityPerUnit: number }>;
}

export interface ProductionOrder {
  id: string;
  productId: string;
  targetQuantity: number;
  actualQuantity: number;
  wasteQuantity: number;
  productionLine: string;
  assignedTo: string;
  rawWarehouseId?: string;
  finishedWarehouseId?: string;
  status: 'planned' | 'materials-issued' | 'in-progress' | 'completed' | 'cancelled';
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  batchId?: string;
}

export interface Batch {
  id: string;
  productId: string;
  productionOrderId: string;
  warehouseId: string;
  producedAt: number;
  expiresAt?: number;
  quantity: number;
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
export interface FactoryOrder { id: string; customerId: string; customerName: string; customerPhone: string; productId: string; quantity: number; warehouseId: string; status: 'requested' | 'processing' | 'ready' | 'delivered' | 'cancelled'; requestedAt: number; invoiceId?: string; completedAt?: number; deliveredAt?: number; }
export interface ProvisionalInvoice { id: string; orderId: string; customerName: string; customerPhone: string; productId: string; quantity: number; issuedAt: number; status: 'awaiting-delivery' | 'delivered'; note: string; }
export interface Supplier { id: string; name: string; phone: string; email?: string; address?: string; active: boolean; }
export interface PurchaseOrder { id: string; supplierId: string; productId: string; quantity: number; warehouseId: string; status: 'draft' | 'ordered' | 'received' | 'cancelled'; createdAt: number; receivedAt?: number; }
