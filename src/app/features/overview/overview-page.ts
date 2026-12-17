import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { FactoryDataService } from '../../core/services/factory-data.service';
import { DemoStorage } from '../../core/services/demo-storage';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';
import { LanguageService } from '../../core/services/language.service';
import { Batch, FactoryOrder, FactoryProduct, InventoryBalance, ProductionOrder, StockMovement, Warehouse } from '../../core/models/factory.models';

@Component({ selector: 'app-overview-page', imports: [DatePipe, RouterLink, FormsModule], templateUrl: './overview-page.html' })
export class OverviewPage {
  readonly language = inject(LanguageService);
  private readonly data = inject(FactoryDataService);
  private readonly storage = inject(DemoStorage);
  private readonly firebase = inject(FirebaseBackendService);
  private readonly cdr = inject(ChangeDetectorRef);
  products: FactoryProduct[] = [];
  warehouses: Warehouse[] = [];
  inventory: InventoryBalance[] = [];
  orders: FactoryOrder[] = [];
  production: ProductionOrder[] = [];
  batches: Batch[] = [];
  movements: StockMovement[] = [];
  loading = true;
  error = '';
  period: 7 | 12 = 7;
  warehouseFilter = 'all';
  lineFilter = 'all';

  constructor() { void this.load(); }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  get totalUnits(): number { return this.inventory.reduce((sum, item) => sum + item.quantity, 0); }
  get lowStockCount(): number { return this.products.filter((product) => this.inventory.filter((item) => item.productId === product.id).reduce((sum, item) => sum + item.quantity, 0) <= (product.minimumStock ?? 0)).length; }
  get openOrders(): number { return this.orders.filter((order) => ['requested', 'processing', 'ready'].includes(order.status)).length; }
  get activeProduction(): number { return this.production.filter((order) => ['planned', 'in-progress'].includes(order.status)).length; }
  get pendingQuality(): number { return this.batches.filter((batch) => batch.status === 'quarantine').length; }
  get lines(): string[] { return [...new Set(this.production.map((order) => order.productionLine).filter(Boolean))]; }
  private inScopeWarehouse(movement: StockMovement): boolean { return this.warehouseFilter === 'all' || movement.changes.some((change) => change.warehouseId === this.warehouseFilter); }
  private inScopeProduction(order: ProductionOrder): boolean { return (this.lineFilter === 'all' || order.productionLine === this.lineFilter) && (this.warehouseFilter === 'all' || order.finishedWarehouseId === this.warehouseFilter); }
  get productionBuckets(): Array<{ label: string; target: number; actual: number; waste: number }> {
    const now = new Date();
    return Array.from({ length: this.period }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (this.period === 12 ? this.period - 1 - index : 0), this.period === 7 ? now.getDate() - (this.period - 1 - index) : 1);
      const matches = this.production.filter((order) => {
        if (!this.inScopeProduction(order) || !order.completedAt) return false;
        const completed = new Date(order.completedAt);
        return this.period === 7 ? completed.toDateString() === date.toDateString() : completed.getFullYear() === date.getFullYear() && completed.getMonth() === date.getMonth();
      });
      return { label: this.period === 7 ? new Intl.DateTimeFormat(this.language.current() === 'ar' ? 'ar' : 'en', { weekday: 'short' }).format(date) : new Intl.DateTimeFormat(this.language.current() === 'ar' ? 'ar' : 'en', { month: 'short' }).format(date), target: matches.reduce((sum, item) => sum + item.targetQuantity, 0), actual: matches.reduce((sum, item) => sum + item.actualQuantity, 0), waste: matches.reduce((sum, item) => sum + item.wasteQuantity, 0) };
    });
  }
  get movementBuckets(): Array<{ label: string; inbound: number; outbound: number }> {
    const now = new Date();
    return Array.from({ length: this.period }, (_, index) => {
      const date = this.period === 7 ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - (this.period - 1 - index)) : new Date(now.getFullYear(), now.getMonth() - (this.period - 1 - index), 1);
      const movements = this.movements.filter((movement) => {
        if (!this.inScopeWarehouse(movement)) return false;
        const created = new Date(movement.createdAt);
        return this.period === 7 ? created.toDateString() === date.toDateString() : created.getFullYear() === date.getFullYear() && created.getMonth() === date.getMonth();
      });
      const deltas = movements.flatMap((movement) => movement.changes.filter((change) => this.warehouseFilter === 'all' || change.warehouseId === this.warehouseFilter).map((change) => change.delta));
      return { label: new Intl.DateTimeFormat(this.language.current() === 'ar' ? 'ar' : 'en', this.period === 7 ? { weekday: 'short' } : { month: 'short' }).format(date), inbound: deltas.filter((value) => value > 0).length, outbound: deltas.filter((value) => value < 0).length };
    });
  }
  get productionScale(): number { return Math.max(1, ...this.productionBuckets.flatMap((bucket) => [bucket.target, bucket.actual])); }
  get movementScale(): number { return Math.max(1, ...this.movementBuckets.flatMap((bucket) => [bucket.inbound, bucket.outbound])); }
  get wasteRate(): number { const now = new Date(); const start = this.period === 7 ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6) : new Date(now.getFullYear(), now.getMonth() - 11, 1); const rows = this.production.filter((order) => order.status === 'completed' && this.inScopeProduction(order) && !!order.completedAt && order.completedAt >= start.getTime()); const waste = rows.reduce((sum, order) => sum + order.wasteQuantity, 0); const output = rows.reduce((sum, order) => sum + order.actualQuantity, 0); return output + waste ? waste / (output + waste) * 100 : 0; }
  async load(): Promise<void> {
    this.loading = true; this.error = '';
    try {
      [this.products, this.warehouses, this.inventory, this.orders, this.production, this.batches, this.movements] = await Promise.all([
        this.firebase.isConfigured ? this.data.list<FactoryProduct>('products') : Promise.resolve(this.storage.read<FactoryProduct[]>('salalah-products', []) as FactoryProduct[]), this.data.list<Warehouse>('warehouses'), this.data.list<InventoryBalance>('inventory'),
        this.data.list<FactoryOrder>('orders'), this.data.list<ProductionOrder>('productionOrders'), this.data.list<Batch>('batches'), this.data.list<StockMovement>('stockMovements'),
      ]);
      this.movements.sort((a, b) => b.createdAt - a.createdAt);
    } catch {
      this.error = this.text('تعذر تحميل بيانات لوحة التشغيل. تحقق من الاتصال وصلاحيات Firebase.', 'Could not load dashboard data. Check Firebase connectivity and permissions.');
    } finally { this.loading = false; this.cdr.markForCheck(); }
  }
  productName(id: string): string { return this.products.find((product) => product.id === id)?.name ?? id; }
  warehouseName(id: string): string { return this.warehouses.find((warehouse) => warehouse.id === id)?.name ?? id; }
  movementType(type: StockMovement['type']): string {
    const labels: Record<StockMovement['type'], [string, string]> = {
      receipt: ['استلام', 'Receipt'], issue: ['صرف', 'Issue'], transfer: ['تحويل', 'Transfer'], adjustment: ['تسوية', 'Adjustment'], damage: ['تالف', 'Damaged'], return: ['مرتجع', 'Return'],
      'production-input': ['صرف للإنتاج', 'Production issue'], 'production-output': ['إنتاج', 'Production output'], 'purchase-receipt': ['استلام مشتريات', 'Purchase receipt'], 'order-delivery': ['تسليم طلب', 'Order delivery'],
    };
    return labels[type][this.language.current() === 'ar' ? 0 : 1];
  }
}
