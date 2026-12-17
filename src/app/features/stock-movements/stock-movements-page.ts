import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AccessService } from '../../core/services/access.service';
import { FactoryDataService } from '../../core/services/factory-data.service';
import { LanguageService } from '../../core/services/language.service';
import { TransfersPage } from '../transfers/transfers-page';
import { InventoryBalance, InventoryMovementType, StockMovement, Warehouse } from '../../core/models/factory.models';

type ProductChoice = { id: string; name: string; sku?: string; code?: string };

@Component({ selector: 'app-stock-movements-page', imports: [FormsModule, DatePipe, TransfersPage], templateUrl: './stock-movements-page.html' })
export class StockMovementsPage { private readonly cdr = inject(ChangeDetectorRef);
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
  activeTab: 'movements' | 'transfers' = 'movements';
  kind: 'receipt' | 'issue' | 'damage' | 'return' = 'receipt';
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
    finally { this.loading = false; this.cdr.markForCheck(); }
  }
  open(): void {
    this.error = ''; this.kind = 'receipt'; this.quantity = null; this.note = ''; this.productId = this.products[0]?.id ?? '';
    this.sourceWarehouse = this.warehouses.find((item) => item.active)?.id ?? '';
    this.destinationWarehouse = this.warehouses.find((item) => item.active && item.id !== this.sourceWarehouse)?.id ?? '';
    this.editorOpen = true;
  }
  async save(): Promise<void> {
    if (!this.canManage || !this.productId || !this.sourceWarehouse || !this.quantity || this.quantity <= 0) return;
    const positive = this.kind === 'receipt' || this.kind === 'return';
    const type: InventoryMovementType = this.kind;
    const id = `MOV-${Date.now().toString(36).toUpperCase()}`;
    const changes = [{ warehouseId: this.sourceWarehouse, productId: this.productId, delta: positive ? this.quantity : -this.quantity }];
    this.saving = true; this.error = '';
    try { await this.data.recordMovement({ id, type, reference: id, note: this.note.trim(), changes }); this.editorOpen = false; await this.load(); }
    catch (error) { this.error = error instanceof Error && error.message.includes('Insufficient available stock') ? this.text('\u0627\u0644\u0631\u0635\u064a\u062f \u0627\u0644\u0645\u062a\u0627\u062d \u063a\u064a\u0631 \u0643\u0627\u0641\u064d \u0644\u0644\u0635\u0631\u0641.','Available stock is insufficient for this issue.') : this.text('\u062a\u0639\u0630\u0631 \u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u062d\u0631\u0643\u0629. \u062a\u062d\u0642\u0642 \u0645\u0646 \u0627\u0644\u0631\u0635\u064a\u062f \u0648\u0635\u0644\u0627\u062d\u064a\u0627\u062a Firestore.','Could not record movement. Check stock and Firestore permissions.'); }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }  close(): void { this.editorOpen = false; }
}
