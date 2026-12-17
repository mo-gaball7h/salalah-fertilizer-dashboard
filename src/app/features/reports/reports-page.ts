import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AccessService } from '../../core/services/access.service';
import { FactoryDataService } from '../../core/services/factory-data.service';
import { Batch, FactoryOrder, FactoryProduct, InventoryBalance, ProductionDowntime, ProductionOrder, PurchaseOrder, QualityTest, StockMovement, Warehouse } from '../../core/models/factory.models';
import { LanguageService } from '../../core/services/language.service';

@Component({ selector: 'app-reports-page', imports: [FormsModule, DatePipe], templateUrl: './reports-page.html' })
export class ReportsPage {
  private readonly cdr = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  readonly access = inject(AccessService);
  private readonly data = inject(FactoryDataService);
  warehouses: Warehouse[] = [];
  products: FactoryProduct[] = [];
  inventory: InventoryBalance[] = [];
  production: ProductionOrder[] = [];
  orders: FactoryOrder[] = [];
  purchases: PurchaseOrder[] = [];
  quality: QualityTest[] = [];
  batches: Batch[] = [];
  movements: StockMovement[] = [];
  downtimeLogs: ProductionDowntime[] = [];
  loading = true;
  error = '';
  warehouseFilter = 'all';
  startDate = '';
  endDate = '';

  constructor() { void this.load(); }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  async load(): Promise<void> {
    this.loading = true; this.error = '';
    try {
      [this.warehouses, this.products, this.inventory, this.production, this.orders, this.purchases, this.quality, this.batches, this.movements, this.downtimeLogs] = await Promise.all([
        this.data.list<Warehouse>('warehouses'), this.data.list<FactoryProduct>('products'), this.data.list<InventoryBalance>('inventory'), this.data.list<ProductionOrder>('productionOrders'), this.data.list<FactoryOrder>('orders'), this.data.list<PurchaseOrder>('purchaseOrders'), this.data.list<QualityTest>('qualityTests'), this.data.list<Batch>('batches'), this.data.list<StockMovement>('stockMovements'), this.data.list<ProductionDowntime>('downtimeLogs'),
      ]);
      this.movements.sort((a, b) => b.createdAt - a.createdAt);
    } catch (error) { this.error = `Could not load report data (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.loading = false; this.cdr.markForCheck(); }
  }

  private inDateRange(timestamp: number): boolean {
    const from = this.startDate ? new Date(`${this.startDate}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY;
    const to = this.endDate ? new Date(`${this.endDate}T23:59:59.999`).getTime() : Number.POSITIVE_INFINITY;
    return timestamp >= from && timestamp <= to;
  }
  get filteredInventory(): InventoryBalance[] { return this.inventory.filter((row) => this.warehouseFilter === 'all' || row.warehouseId === this.warehouseFilter); }
  get filteredMovements(): StockMovement[] { return this.movements.filter((row) => this.inDateRange(row.createdAt) && row.changes.some((change) => this.warehouseFilter === 'all' || change.warehouseId === this.warehouseFilter)); }
  get filteredProduction(): ProductionOrder[] { return this.production.filter((row) => this.inDateRange(row.completedAt ?? row.createdAt) && (this.warehouseFilter === 'all' || row.finishedWarehouseId === this.warehouseFilter)); }
  get lowStock(): number { return this.filteredInventory.filter((row) => { const product = this.products.find((item) => item.id === row.productId); return !!product && (row.quantity - (row.reservedQuantity ?? 0)) <= product.minimumStock; }).length; }
  get openOrders(): number { return this.orders.filter((row) => ['requested', 'processing', 'ready', 'dispatched'].includes(row.status)).length; }
  get activeProduction(): number { return this.production.filter((row) => ['planned', 'in-progress'].includes(row.status)).length; }
  get pendingQuality(): number { return this.quality.filter((row) => row.result === 'pending').length; }
  get downtimeMinutes(): number { return this.downtimeLogs.filter((row) => this.inDateRange(row.startedAt) && this.production.some((order) => order.id === row.productionOrderId && (this.warehouseFilter === 'all' || order.finishedWarehouseId === this.warehouseFilter))).reduce((total, row) => total + Math.max(0, Math.round(((row.endedAt ?? Date.now()) - row.startedAt) / 60000)), 0); }
  productName(id: string): string { return this.products.find((item) => item.id === id)?.name ?? id; }
  unit(id: string): string { return this.products.find((item) => item.id === id)?.unit ?? ''; }
  warehouseName(id: string): string { return this.warehouses.find((item) => item.id === id)?.name ?? id; }
  available(row: InventoryBalance): number { return Math.max(0, row.quantity - (row.reservedQuantity ?? 0)); }
  downtimeDuration(row: ProductionDowntime): number { return Math.max(0, Math.round(((row.endedAt ?? Date.now()) - row.startedAt) / 60000)); }

  exportCsv(): void {
    const rows: unknown[][] = [
      ['Factory operations report', ''], ['Warehouse filter', this.warehouseFilter === 'all' ? 'All warehouses' : this.warehouseName(this.warehouseFilter)], ['Start date', this.startDate], ['End date', this.endDate], [],
      ['Inventory balances'], ['Warehouse', 'Product', 'Unit', 'On hand', 'Reserved', 'Available', 'Minimum', 'Maximum'],
      ...this.filteredInventory.map((row) => { const product = this.products.find((item) => item.id === row.productId); return [this.warehouseName(row.warehouseId), product?.name ?? row.productId, product?.unit ?? '', row.quantity, row.reservedQuantity ?? 0, this.available(row), product?.minimumStock ?? '', product?.maximumStock ?? '']; }), [],
      ['Stock movements'], ['Movement ID', 'Type', 'Reference', 'Date', 'Created by', 'Warehouse', 'Product', 'Unit', 'Quantity change', 'Note'],
      ...this.filteredMovements.flatMap((movement) => movement.changes.filter((change) => this.warehouseFilter === 'all' || change.warehouseId === this.warehouseFilter).map((change) => [movement.id, movement.type, movement.reference, new Date(movement.createdAt).toISOString(), movement.createdBy, this.warehouseName(change.warehouseId), this.productName(change.productId), this.unit(change.productId), change.delta, movement.note])), [],
      ['Production orders'], ['Order ID', 'Product', 'Unit', 'Status', 'Target quantity', 'Actual output', 'Waste', 'Actual material consumption', 'Line', 'Created at', 'Completed at'],
      ...this.filteredProduction.map((order) => [order.id, this.productName(order.productId), this.unit(order.productId), order.status, order.targetQuantity, order.actualQuantity, order.wasteQuantity, (order.actualInputs ?? []).map((item) => `${this.productName(item.productId)}: ${item.quantity} ${this.unit(item.productId)}`).join(' | '), order.productionLine, new Date(order.createdAt).toISOString(), order.completedAt ? new Date(order.completedAt).toISOString() : '']),
      [], ['Production downtime'], ['Order ID', 'Production line', 'Reason', 'Reported by', 'Started at', 'Ended at', 'Duration minutes'],
      ...this.downtimeLogs.filter((row) => this.inDateRange(row.startedAt) && this.production.some((order) => order.id === row.productionOrderId && (this.warehouseFilter === 'all' || order.finishedWarehouseId === this.warehouseFilter))).map((row) => [row.productionOrderId, row.productionLine, row.reason, row.reportedBy, new Date(row.startedAt).toISOString(), row.endedAt ? new Date(row.endedAt).toISOString() : '', this.downtimeDuration(row)]),
    ];
    const escape = (value: unknown): string => { let text = String(value ?? ''); if (/^[=+@\-]/.test(text)) text = `'${text}`; return `"${text.replaceAll('"', '""')}"`; };
    const content = '\uFEFF' + rows.map((row) => row.map(escape).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'factory-operations-report.csv'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
