import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccessService } from '../../core/services/access.service';
import { FactoryDataService } from '../../core/services/factory-data.service';
import { LanguageService } from '../../core/services/language.service';
import { InventoryBalance, Warehouse } from '../../core/models/factory.models';
import { StocktakesPage } from '../stocktakes/stocktakes-page';

@Component({ selector: 'app-warehouses-page', imports: [FormsModule, StocktakesPage], templateUrl: './warehouses-page.html' })
export class WarehousesPage { private readonly cdr = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  private readonly data = inject(FactoryDataService);
  readonly access = inject(AccessService);
  warehouses: Warehouse[] = [];
  balances: InventoryBalance[] = [];
  loading = true;
  error = '';
  editorOpen = false;
  activeTab: 'warehouses' | 'stocktake' = 'warehouses';
  editingId = '';
  draft: Warehouse = this.empty();

  constructor() { void this.load(); }
  get canManage(): boolean { return this.access.has('warehouses.manage'); }
  get totalUnits(): number { return this.balances.reduce((sum, item) => sum + item.quantity, 0); }
  get activeCount(): number { return this.warehouses.filter((item) => item.active).length; }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  stockCount(warehouseId: string): number { return this.balances.filter((item) => item.warehouseId === warehouseId).reduce((sum, item) => sum + item.quantity, 0); }
  itemCount(warehouseId: string): number { return this.balances.filter((item) => item.warehouseId === warehouseId && item.quantity > 0).length; }
  typeName(type: Warehouse['type']): string {
    const names: Record<Warehouse['type'], [string, string]> = {
      'raw-materials': ['مواد خام', 'Raw materials'], packaging: ['تعبئة وتغليف', 'Packaging'],
      'finished-goods': ['إنتاج تام', 'Finished goods'], distribution: ['توزيع', 'Distribution'], general: ['عام', 'General'],
    };
    return names[type][this.language.current() === 'ar' ? 0 : 1];
  }
  async load(): Promise<void> {
    this.loading = true; this.error = '';
    try { [this.warehouses, this.balances] = await Promise.all([this.data.list<Warehouse>('warehouses'), this.data.list<InventoryBalance>('inventory')]); }
    catch { this.error = this.text('تعذر تحميل بيانات المخازن.', 'Could not load warehouses.'); }
    finally { this.loading = false; this.cdr.markForCheck(); }
  }
  add(): void { this.editingId = ''; this.draft = this.empty(); this.editorOpen = true; }
  edit(item: Warehouse): void { this.editingId = item.id; this.draft = { ...item }; this.editorOpen = true; }
  async save(): Promise<void> {
    if (!this.canManage || !this.draft.name.trim()) return;
    const id = this.editingId || `WH-${Date.now().toString(36).toUpperCase()}`;
    try { await this.data.save('warehouses', { ...this.draft, id, name: this.draft.name.trim() }); await this.load(); this.editorOpen = false; }
    catch { this.error = this.text('تعذر حفظ المخزن. تحقق من صلاحية Firestore.', 'Could not save warehouse. Check Firestore permissions.'); }
  }
  async toggle(item: Warehouse): Promise<void> {
    if (!this.canManage) return;
    try { await this.data.save('warehouses', { ...item, active: !item.active }); await this.load(); }
    catch { this.error = this.text('تعذر تحديث حالة المخزن.', 'Could not update warehouse status.'); }
  }
  close(): void { this.editorOpen = false; }
  private empty(): Warehouse { return { id: '', name: '', type: 'general', manager: '', location: '', active: true }; }
}
