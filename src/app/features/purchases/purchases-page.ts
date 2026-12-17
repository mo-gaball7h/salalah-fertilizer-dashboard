import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccessService } from '../../core/services/access.service';
import { FactoryDataService } from '../../core/services/factory-data.service';
import { FactoryProduct, PurchaseOrder, Supplier, Warehouse } from '../../core/models/factory.models';
import { LanguageService } from '../../core/services/language.service';

@Component({ selector: 'app-purchases-page', imports: [FormsModule], templateUrl: './purchases-page.html' })
export class PurchasesPage {
  private readonly cdr = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  readonly access = inject(AccessService);
  private readonly data = inject(FactoryDataService);
  suppliers: Supplier[] = [];
  orders: PurchaseOrder[] = [];
  products: FactoryProduct[] = [];
  warehouses: Warehouse[] = [];
  loading = true;
  saving = false;
  error = '';
  editor = false;
  supplierEditor = false;
  supplierName = '';
  supplierPhone = '';
  supplierEmail = '';
  supplierAddress = '';
  supplierId = '';
  productId = '';
  quantity: number | null = null;
  warehouseId = '';

  constructor() { void this.load(); }
  get canManage(): boolean { return this.access.has('purchases.manage'); }
  get canApprove(): boolean { return this.access.has('purchases.approve'); }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  supplier(id: string): string { return this.suppliers.find((item) => item.id === id)?.name ?? id; }
  product(id: string): string { return this.products.find((item) => item.id === id)?.name ?? id; }
  warehouse(id: string): string { return this.warehouses.find((item) => item.id === id)?.name ?? id; }
  status(value: PurchaseOrder['status']): string {
    return ({ draft: this.text('\u0645\u0633\u0648\u062f\u0629','Draft'), requested: this.text('\u0628\u0627\u0646\u062a\u0638\u0627\u0631 \u0627\u0644\u0627\u0639\u062a\u0645\u0627\u062f','Awaiting approval'), approved: this.text('\u0645\u0639\u062a\u0645\u062f','Approved'), ordered: this.text('\u0645\u0639\u062a\u0645\u062f','Approved'), received: this.text('\u0645\u0633\u062a\u0644\u0645 \u2014 \u0642\u064a\u062f \u0641\u062d\u0635 \u0627\u0644\u062c\u0648\u062f\u0629','Received — quality hold'), cancelled: this.text('\u0645\u0644\u063a\u064a','Cancelled') })[value];
  }

  async load(): Promise<void> {
    this.loading = true; this.error = '';
    try {
      [this.suppliers, this.orders, this.products, this.warehouses] = await Promise.all([this.data.list<Supplier>('suppliers'), this.data.list<PurchaseOrder>('purchaseOrders'), this.data.list<FactoryProduct>('products'), this.data.list<Warehouse>('warehouses')]);
      this.orders.sort((a, b) => b.createdAt - a.createdAt);
    } catch (error) { this.error = `Could not load purchasing data (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.loading = false; this.cdr.markForCheck(); }
  }

  openSupplier(): void { this.supplierName = ''; this.supplierPhone = ''; this.supplierEmail = ''; this.supplierAddress = ''; this.supplierEditor = true; }
  async saveSupplier(): Promise<void> {
    if (!this.canManage || !this.supplierName.trim() || !this.supplierPhone.trim() || this.saving) return;
    const item: Supplier = { id: `SUP-${Date.now().toString(36).toUpperCase()}`, name: this.supplierName.trim(), phone: this.supplierPhone.trim(), email: this.supplierEmail.trim() || undefined, address: this.supplierAddress.trim() || undefined, active: true };
    this.saving = true;
    try { await this.data.save('suppliers', item); this.supplierEditor = false; await this.load(); }
    catch (error) { this.error = `Could not save supplier (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }

  openOrder(): void {
    this.supplierId = this.suppliers.find((item) => item.active)?.id ?? '';
    this.productId = this.products.find((item) => item.active && item.kind === 'raw-material')?.id ?? '';
    this.warehouseId = this.warehouses.find((item) => item.active && item.type === 'raw-materials')?.id ?? '';
    this.quantity = null; this.editor = true;
  }

  async saveOrder(): Promise<void> {
    if (!this.canManage || !this.supplierId || !this.productId || !this.quantity || this.quantity <= 0 || !this.warehouseId || this.saving) return;
    const order: PurchaseOrder = { id: `PO-${Date.now().toString(36).toUpperCase()}`, supplierId: this.supplierId, productId: this.productId, quantity: this.quantity, warehouseId: this.warehouseId, status: 'requested', createdAt: Date.now() };
    this.saving = true;
    try { await this.data.save('purchaseOrders', order); this.editor = false; await this.load(); }
    catch (error) { this.error = `Could not submit purchase request (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }

  async approve(order: PurchaseOrder): Promise<void> {
    if (!this.canApprove || order.status !== 'requested' || this.saving) return;
    this.saving = true;
    try { await this.data.approvePurchaseOrder(order); await this.load(); }
    catch (error) { this.error = `Could not approve purchase request (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }

  async receive(order: PurchaseOrder): Promise<void> {
    if (!this.canManage || !['approved', 'ordered'].includes(order.status) || this.saving) return;
    this.saving = true;
    try { await this.data.receivePurchaseOrder(order); await this.load(); }
    catch (error) { const reason = error instanceof Error ? error.message : ''; this.error = reason === 'PURCHASE_NOT_RECEIVABLE' ? this.text('\u062a\u063a\u064a\u0631\u062a \u062d\u0627\u0644\u0629 \u0627\u0644\u0637\u0644\u0628. \u062d\u062f\u0651\u062b \u0627\u0644\u0635\u0641\u062d\u0629 \u0642\u0628\u0644 \u0627\u0644\u0627\u0633\u062a\u0644\u0627\u0645.','The purchase request status changed. Refresh and retry.') : `Could not record the receipt (${((error as { code?: string })?.code ?? reason) || 'connection error'}).`; }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }
}
