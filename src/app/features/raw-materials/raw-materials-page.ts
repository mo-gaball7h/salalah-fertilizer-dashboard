import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccessService } from '../../core/services/access.service';
import { FactoryDataService } from '../../core/services/factory-data.service';
import { FactoryProduct } from '../../core/models/factory.models';
import { LanguageService } from '../../core/services/language.service';

type RawMaterial = FactoryProduct & { storageConditions?: string; safetyRequirements?: string; supplierIds?: string[] };

@Component({ selector: 'app-raw-materials-page', imports: [FormsModule], templateUrl: './raw-materials-page.html' })
export class RawMaterialsPage {
  private readonly cdr = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  readonly access = inject(AccessService);
  private readonly data = inject(FactoryDataService);
  materials: RawMaterial[] = [];
  loading = true;
  saving = false;
  error = '';
  editorOpen = false;
  editingId = '';
  query = '';
  draft: RawMaterial = this.blank();

  constructor() { void this.load(); }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  get canManage(): boolean { return this.access.has('products.manage'); }
  get filtered(): RawMaterial[] {
    const term = this.query.trim().toLocaleLowerCase();
    return this.materials.filter((item) => item.active !== false && (!term || `${item.name} ${item.sku} ${item.composition}`.toLocaleLowerCase().includes(term)));
  }
  async load(): Promise<void> {
    this.loading = true; this.error = '';
    try { this.materials = (await this.data.list<RawMaterial>('products')).filter((item) => item.kind === 'raw-material'); }
    catch (error) { this.error = this.text('ØªØ¹Ø°Ø± ØªØ­Ù…ÙŠÙ„ Ø§Ù„Ø®Ø§Ù…Ø§Øª Ù…Ù† Firebase.', `Could not load raw materials (${(error as { code?: string })?.code ?? 'connection error'}).`); }
    finally { this.loading = false; this.cdr.markForCheck(); }
  }
  add(): void { if (!this.canManage) return; this.editingId = ''; this.draft = this.blank(); this.editorOpen = true; this.error = ''; }
  edit(item: RawMaterial): void { if (!this.canManage) return; this.editingId = item.id; this.draft = { ...item }; this.editorOpen = true; this.error = ''; }
  async save(): Promise<void> {
    if (!this.canManage || this.saving || !this.draft.name.trim() || !this.draft.sku.trim() || !this.draft.unit?.trim()) return;
    const id = this.editingId || this.draft.sku.trim();
    if (!this.editingId && this.materials.some((item) => item.id === id)) { this.error = this.text('Ø±Ù…Ø² Ø§Ù„Ø®Ø§Ù…Ø© Ù…Ø³ØªØ®Ø¯Ù… Ø¨Ø§Ù„ÙØ¹Ù„.', 'That material code is already in use.'); return; }
    this.saving = true; this.error = '';
    const item: RawMaterial = { ...this.draft, id, sku: id, code: id, name: this.draft.name.trim(), unit: this.draft.unit.trim(), unitConversions: this.draft.unitConversions ?? [], kind: 'raw-material', active: this.draft.active !== false, billOfMaterials: this.draft.billOfMaterials ?? [] };
    try { await this.data.save('products', item); this.editorOpen = false; await this.load(); }
    catch (error) { this.error = this.text('ØªØ¹Ø°Ø± Ø­ÙØ¸ Ø§Ù„Ø®Ø§Ù…Ø© ÙÙŠ Firebase.', `Could not save the raw material (${(error as { code?: string })?.code ?? 'connection error'}).`); }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }
  async archive(item: RawMaterial): Promise<void> {
    if (!this.canManage || this.saving || !window.confirm(this.text(`Ø£Ø±Ø´ÙØ© Ø§Ù„Ø®Ø§Ù…Ø© ${item.name}ØŸ`, `Archive ${item.name}?`))) return;
    this.saving = true;
    try { await this.data.save('products', { ...item, active: false }); await this.load(); }
    catch (error) { this.error = this.text('ØªØ¹Ø°Ø± Ø£Ø±Ø´ÙØ© Ø§Ù„Ø®Ø§Ù…Ø©.', `Could not archive the material (${(error as { code?: string })?.code ?? 'connection error'}).`); }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }
  close(): void { if (!this.saving) this.editorOpen = false; }
  private blank(): RawMaterial {
    return { id: '', sku: '', name: '', category: '', kind: 'raw-material', composition: '', packageWeight: '', unit: '', description: '', minimumStock: 0, maximumStock: 0, shelfLifeDays: 0, active: true, billOfMaterials: [], storageConditions: '', safetyRequirements: '', supplierIds: [] };
  }
}
