import { Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AccessService } from '../../core/services/access.service';
import { FactoryDataService } from '../../core/services/factory-data.service';
import { LanguageService } from '../../core/services/language.service';
import { InventoryBalance, InventoryMovementType, StockMovement, Warehouse } from '../../core/models/factory.models';

type ProductChoice = { id: string; name: string; sku?: string; code?: string };

@Component({ selector: 'app-stock-movements-page', imports: [FormsModule, DatePipe], templateUrl: './stock-movements-page.html' })
export class StockMovementsPage {
  readonly language = inject(LanguageService);
  private readonly data = inject(FactoryDataService);
  readonly access = inject(AccessService);
  warehouses: Warehouse[] = [];
  products: ProductChoice[] = [];
  balances: InventoryBalance[] = [];
  movements: StockMovement[] = [];
  loading = true;
  saving = false;
  error = '';
  editorOpen = false;
  kind: 'receipt' | 'issue' | 'transfer' | 'adjustment' | 'damage' | 'return' = 'receipt';
  sourceWarehouse = '';
  destinationWarehouse = '';
  productId = '';
  quantity: number | null = null;
  note = '';
  query = '';

  constructor() { void this.load(); }
  get canManage(): boolean { return this.access.has('inventory.manage'); }
  get filteredMovements(): StockMovement[] {
    const q = this.query.trim().toLowerCase();
    return this.movements.filter((movement) => !q || `${movement.id} ${movement.reference} ${movement.note} ${movement.createdBy}`.toLowerCase().includes(q));
  }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  productName(id: string): string { return this.products.find((item) => item.id === id)?.name ?? id; }
  warehouseName(id: string): string { return this.warehouses.find((item) => item.id === id)?.name ?? id; }
  balance(warehouseId: string, productId: string): number { return this.balances.find((row) => row.warehouseId === warehouseId && row.productId === productId)?.quantity ?? 0; }
  typeName(type: InventoryMovementType): string {
    const names: Record<InventoryMovementType, [string, string]> = {
      receipt: ['إضافة رصيد','Receipt'], issue: ['صرف','Issue'], transfer: ['تحويل','Transfer'], adjustment: ['تسوية جرد','Stock adjustment'],
      damage: ['تالف','Damaged stock'], return: ['مرتجع','Return'], 'production-input': ['صرف للإنتاج','Production issue'],
      'production-output': ['إضافة إنتاج','Production output'], 'purchase-receipt': ['استلام مشتريات','Purchase receipt'], 'order-delivery': ['صرف طلب','Order issue'],
    };
    const pair = names[type]; return pair?.[this.language.current() === 'ar' ? 0 : 1] ?? type;
  }
  async load(): Promise<void> {
    this.loading = true; this.error = '';
    try {
      [this.warehouses, this.products, this.balances, this.movements] = await Promise.all([
        this.data.list<Warehouse>('warehouses'), this.data.list<ProductChoice>('products'),
        this.data.list<InventoryBalance>('inventory'), this.data.list<StockMovement>('stockMovements'),
      ]);
      this.movements.sort((a, b) => b.createdAt - a.createdAt);
      this.sourceWarehouse ||= this.warehouses.find((item) => item.active)?.id ?? '';
      this.productId ||= this.products[0]?.id ?? '';
    } catch { this.error = this.text('تعذر تحميل حركات المخزون.', 'Could not load stock movements.'); }
    finally { this.loading = false; }
  }
  open(): void {
    this.error = ''; this.kind = 'receipt'; this.quantity = null; this.note = ''; this.productId = this.products[0]?.id ?? '';
    this.sourceWarehouse = this.warehouses.find((item) => item.active)?.id ?? '';
    this.destinationWarehouse = this.warehouses.find((item) => item.active && item.id !== this.sourceWarehouse)?.id ?? '';
    this.editorOpen = true;
  }
  async save(): Promise<void> {
    if (!this.canManage || !this.productId || !this.sourceWarehouse || !this.quantity || this.quantity <= 0) return;
    if (this.kind === 'transfer' && (!this.destinationWarehouse || this.destinationWarehouse === this.sourceWarehouse)) {
      this.error = this.text('اختر مخزن وجهة مختلفًا.', 'Choose a different destination warehouse.'); return;
    }
    const isPositive = this.kind === 'receipt' || this.kind === 'return';
    const type: InventoryMovementType = this.kind;
    const amount = Math.abs(this.quantity);
    const changes = this.kind === 'transfer'
      ? [{ warehouseId: this.sourceWarehouse, productId: this.productId, delta: -amount }, { warehouseId: this.destinationWarehouse, productId: this.productId, delta: amount }]
      : [{ warehouseId: this.sourceWarehouse, productId: this.productId, delta: isPositive ? amount : this.kind === 'adjustment' ? this.quantity : -amount }];
    const id = `MOV-${Date.now().toString(36).toUpperCase()}`;
    this.saving = true; this.error = '';
    try {
      await this.data.recordMovement({ id, type, reference: id, note: this.note.trim(), changes });
      this.editorOpen = false; await this.load();
    } catch (error) {
      this.error = error instanceof Error && error.message.includes('Insufficient stock')
        ? this.text('الرصيد غير كافٍ لإتمام الصرف أو التحويل.', 'Insufficient stock for this issue or transfer.')
        : this.text('تعذر تسجيل الحركة. تحقق من الرصيد وصلاحيات Firestore.', 'Could not record movement. Check stock and Firestore permissions.');
    } finally { this.saving = false; }
  }
  close(): void { this.editorOpen = false; }
}
