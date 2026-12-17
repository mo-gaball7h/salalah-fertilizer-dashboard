import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccessService } from '../../core/services/access.service';
import { FactoryDataService } from '../../core/services/factory-data.service';
import { BillOfMaterials, FactoryProduct, ProductionDowntime, ProductionOrder, Warehouse } from '../../core/models/factory.models';
import { LanguageService } from '../../core/services/language.service';
import { BomsPage } from '../boms/boms-page';
import { OperationsPage } from '../operations/operations-page';

@Component({ selector: 'app-production-page', imports: [FormsModule, BomsPage, OperationsPage], templateUrl: './production-page.html' })
export class ProductionPage {
  private readonly cdr = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  readonly access = inject(AccessService);
  private readonly data = inject(FactoryDataService);
  orders: ProductionOrder[] = [];
  products: FactoryProduct[] = [];
  warehouses: Warehouse[] = [];
  recipes: BillOfMaterials[] = [];
  downtimeLogs: ProductionDowntime[] = [];
  readonly downtimeReasons: Record<string, string> = {};
  loading = true; saving = false; error = '';
  activeTab: 'orders' | 'recipes' | 'line' = 'orders';
  editor = false; productId = ''; targetQuantity: number | null = null; productionLine = ''; assignedTo = ''; rawWarehouse = ''; finishedWarehouse = '';
  readonly actualOutputs: Record<string, number> = {};
  readonly wasteOutputs: Record<string, number> = {};
  readonly actualInputValues: Record<string, Record<string, number>> = {};
  constructor() { void this.load(); }
  get canManage(): boolean { return this.access.has('production.manage'); }
  get canApprove(): boolean { return this.access.has('production.approve'); }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  productName(id: string): string { return this.products.find((product) => product.id === id)?.name ?? id; }
  async load(): Promise<void> {
    this.loading = true; this.error = '';
    try {
      [this.orders, this.products, this.warehouses, this.recipes, this.downtimeLogs] = await Promise.all([
        this.data.list<ProductionOrder>('productionOrders'), this.data.list<FactoryProduct>('products'),
        this.data.list<Warehouse>('warehouses'), this.data.list<BillOfMaterials>('boms'), this.data.list<ProductionDowntime>('downtimeLogs'),
      ]);
      this.orders.sort((a, b) => b.createdAt - a.createdAt);
      this.products = this.products.filter((item) => item.active && item.kind === 'finished');
      this.warehouses = this.warehouses.filter((item) => item.active);
    } catch (error) { this.error = `Could not load production data (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.loading = false; this.cdr.markForCheck(); }
  }
  open(): void {
    this.productId = this.products[0]?.id ?? '';
    this.rawWarehouse = this.warehouses.find((item) => item.type === 'raw-materials')?.id ?? '';
    this.finishedWarehouse = this.warehouses.find((item) => item.type === 'finished-goods')?.id ?? '';
    this.targetQuantity = null; this.productionLine = ''; this.assignedTo = ''; this.editor = true;
  }
  async create(): Promise<void> {
    if (!this.canManage || !this.productId || !this.targetQuantity || this.targetQuantity <= 0 || !this.rawWarehouse || !this.finishedWarehouse) return;
    this.saving = true; this.error = '';
    const order: ProductionOrder = { id: `PRD-${Date.now().toString(36).toUpperCase()}`, productId: this.productId, targetQuantity: this.targetQuantity, unit: this.products.find((item) => item.id === this.productId)?.unit, actualQuantity: 0, wasteQuantity: 0, productionLine: this.productionLine.trim(), assignedTo: this.assignedTo.trim(), rawWarehouseId: this.rawWarehouse, finishedWarehouseId: this.finishedWarehouse, status: 'pending-approval', createdAt: Date.now() };
    try { await this.data.save('productionOrders', order); this.editor = false; await this.load(); }
    catch (error) { this.error = `Could not save production order (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }
  async approve(order: ProductionOrder): Promise<void> { if (!this.canApprove || !['pending-approval','planned'].includes(order.status) || this.saving) return; const recipe = this.recipes.filter((item) => item.productId === order.productId && item.status === 'approved').sort((a, b) => b.version - a.version)[0]; if (!recipe) { this.error = this.text('لا توجد تركيبة معتمدة لهذا المنتج.','This product has no approved recipe.'); return; } this.saving = true; this.error = ''; try { await this.data.approveProductionOrder(order, recipe); await this.load(); } catch { this.error = this.text('تعذر اعتماد أمر الإنتاج.','Could not approve production order.'); } finally { this.saving = false; this.cdr.markForCheck(); } }
  async start(order: ProductionOrder): Promise<void> {
    if (!this.canManage || order.status !== 'approved') return;
    const approvedBom = order.approvedBomSnapshot;
    const recipe = approvedBom && approvedBom.id === order.bomId && approvedBom.productId === order.productId ? approvedBom : undefined;
    if (!recipe || !order.rawWarehouseId) { this.error = this.text('لا توجد تركيبة معتمدة لهذا المنتج أو لم يتم تحديد مخزن الخامات.','This product needs an approved recipe and a raw materials warehouse.'); return; }
    this.saving = true; this.error = '';
    try {
      await this.data.issueProductionMaterials(order, recipe);
      await this.load();
    } catch (error) { this.error = error instanceof Error && ['INSUFFICIENT_RELEASED_BATCHES','INSUFFICIENT_INVENTORY'].includes(error.message) ? this.text('رصيد الخامات غير كافٍ.','Insufficient raw material stock.') : `Could not start production (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }
  actualValue(order: ProductionOrder): number { return this.actualOutputs[order.id] ?? order.targetQuantity; }
  wasteValue(order: ProductionOrder): number { return this.wasteOutputs[order.id] ?? 0; }
  setActual(orderId: string, value: number): void { this.actualOutputs[orderId] = Number(value); }
  setWaste(orderId: string, value: number): void { this.wasteOutputs[orderId] = Number(value); }
  issuedInputs(order: ProductionOrder): Array<{ productId: string; quantity: number }> { const grouped = new Map<string, number>(); for (const allocation of order.inputBatches ?? []) grouped.set(allocation.productId, (grouped.get(allocation.productId) ?? 0) + allocation.quantity); return [...grouped].map(([productId, quantity]) => ({ productId, quantity })); }
  actualInput(order: ProductionOrder, productId: string, issued: number): number { return this.actualInputValues[order.id]?.[productId] ?? issued; }
  setActualInput(orderId: string, productId: string, value: number): void { this.actualInputValues[orderId] ??= {}; this.actualInputValues[orderId][productId] = Number(value); }
  downtimeFor(orderId: string): ProductionDowntime[] { return this.downtimeLogs.filter((entry) => entry.productionOrderId === orderId).sort((a, b) => b.startedAt - a.startedAt); }
  openDowntime(orderId: string): ProductionDowntime | undefined { return this.downtimeFor(orderId).find((entry) => !entry.endedAt); }
  async startDowntime(order: ProductionOrder): Promise<void> { const reason = (this.downtimeReasons[order.id] ?? '').trim(); if (!this.canManage || !reason || this.saving) return; this.saving = true; this.error = ''; try { await this.data.startProductionDowntime(order, reason); this.downtimeReasons[order.id] = ''; await this.load(); } catch (error) { this.error = error instanceof Error && error.message === 'DOWNTIME_ALREADY_OPEN' ? this.text('\u064a\u0648\u062c\u062f \u062a\u0648\u0642\u0641 \u0645\u0641\u062a\u0648\u062d \u0644\u0647\u0630\u0627 \u0627\u0644\u0623\u0645\u0631 \u0628\u0627\u0644\u0641\u0639\u0644.','This order already has an open downtime record.') : this.text('\u062a\u0639\u0630\u0631 \u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u062a\u0648\u0642\u0641.','Could not record downtime.'); } finally { this.saving = false; this.cdr.markForCheck(); } }
  async endDowntime(entry: ProductionDowntime): Promise<void> { if (!this.canManage || this.saving) return; this.saving = true; this.error = ''; try { await this.data.endProductionDowntime(entry); await this.load(); } catch { this.error = this.text('\u062a\u0639\u0630\u0631 \u0625\u0646\u0647\u0627\u0621 \u0633\u062c\u0644 \u0627\u0644\u062a\u0648\u0642\u0641.','Could not close downtime record.'); } finally { this.saving = false; this.cdr.markForCheck(); } }
  downtimeDuration(entry: ProductionDowntime): number { return Math.max(0, Math.round(((entry.endedAt ?? Date.now()) - entry.startedAt) / 60000)); }
  async complete(order: ProductionOrder, actual: number, waste: number): Promise<void> {
    if (!this.canManage || order.status !== 'in-progress' || !Number.isFinite(actual) || actual <= 0 || !Number.isFinite(waste) || waste < 0 || !order.finishedWarehouseId) return;
    this.saving = true; this.error = '';
    const batchId = `B-${Date.now().toString(36).toUpperCase()}`;
    const product = this.products.find((item) => item.id === order.productId);
    const batch = { id: batchId, productId: order.productId, productionOrderId: order.id, warehouseId: order.finishedWarehouseId, producedAt: Date.now(), expiresAt: product?.shelfLifeDays ? Date.now() + product.shelfLifeDays * 86400000 : undefined, quantity: actual, remainingQuantity: actual, status: 'quarantine' as const };
    const actualInputs = this.issuedInputs(order).map((input) => ({ productId: input.productId, quantity: this.actualInput(order, input.productId, input.quantity) }));
    try { await this.data.completeProduction(order, batch, waste, actualInputs); await this.load(); }
    catch (error) { this.error = `Could not record production output (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }  status(status: ProductionOrder['status']): string { return ({ 'pending-approval': this.text('بانتظار الاعتماد','Pending approval'), planned: this.text('بانتظار الاعتماد','Pending approval'), approved: this.text('معتمد','Approved'), 'materials-issued': this.text('تم صرف الخامات','Materials issued'), 'in-progress': this.text('قيد التنفيذ','In progress'), 'on-hold': this.text('متوقف مؤقتًا','On hold'), completed: this.text('مكتمل','Completed'), cancelled: this.text('ملغي','Cancelled') })[status]; }
}
