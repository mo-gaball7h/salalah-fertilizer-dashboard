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
  conversionsText = '';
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
    catch (error) { this.error = this.text('تعذر تحميل الخامات من Firebase.', `Could not load raw materials (${(error as { code?: string })?.code ?? 'connection error'}).`); }
    finally { this.loading = false; this.cdr.markForCheck(); }
  }
  add(): void { if (!this.canManage) return; this.editingId = ''; this.draft = this.blank(); this.conversionsText = ''; this.editorOpen = true; this.error = ''; }
  edit(item: RawMaterial): void { if (!this.canManage) return; this.editingId = item.id; this.draft = { ...item }; this.conversionsText = (item.unitConversions ?? []).map((conversion) => `${conversion.unit}=${conversion.toBaseFactor}`).join('\n'); this.editorOpen = true; this.error = ''; }
  async save(): Promise<void> {
    if (!this.canManage || this.saving || !this.draft.name.trim() || !this.draft.sku.trim() || !this.draft.unit?.trim()) return;
    const id = this.editingId || this.draft.sku.trim();
    if (!this.editingId && this.materials.some((item) => item.id === id)) { this.error = this.text('رمز الخامة مستخدم بالفعل.', 'That material code is already in use.'); return; }
    const conversions: Array<{ unit: string; toBaseFactor: number }> = [];
    for (const line of this.conversionsText.split(/\r?\n/).map((value) => value.trim()).filter(Boolean)) {
      const match = /^([^=]+)=\s*(\d+(?:\.\d+)?)$/.exec(line);
      if (!match || !match[1].trim() || !Number.isFinite(Number(match[2])) || Number(match[2]) <= 0 || match[1].trim().toLocaleLowerCase() === this.draft.unit.trim().toLocaleLowerCase() || conversions.some((item) => item.unit.toLocaleLowerCase() === match[1].trim().toLocaleLowerCase())) {
        this.error = this.text('\u062a\u062d\u0642\u0642 \u0645\u0646 \u062a\u062d\u0648\u064a\u0644\u0627\u062a \u0627\u0644\u0648\u062d\u062f\u0627\u062a: \u0643\u0644 \u0633\u0637\u0631 \u064a\u0643\u0648\u0646 \u0627\u0644\u0648\u062d\u062f\u0629=\u0645\u0639\u0627\u0645\u0644 \u0645\u0648\u062c\u0628 \u0645\u0642\u0627\u0631\u0646\u0629 \u0628\u0648\u062d\u062f\u0629 \u0627\u0644\u0623\u0633\u0627\u0633.','Check unit conversions: each line must be unit=positive factor relative to the base unit.');
        return;
      }
      conversions.push({ unit: match[1].trim(), toBaseFactor: Number(match[2]) });
    }
    this.saving = true; this.error = '';
    const item: RawMaterial = { ...this.draft, id, sku: id, code: id, name: this.draft.name.trim(), unit: this.draft.unit.trim(), unitConversions: conversions, kind: 'raw-material', active: this.draft.active !== false, billOfMaterials: this.draft.billOfMaterials ?? [] };
    try { await this.data.save('products', item); this.editorOpen = false; await this.load(); }
    catch (error) { this.error = this.text('تعذر حفظ الخامة في Firebase.', `Could not save the raw material (${(error as { code?: string })?.code ?? 'connection error'}).`); }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }
  async archive(item: RawMaterial): Promise<void> {
    if (!this.canManage || this.saving || !window.confirm(this.text(`أرشفة الخامة ${item.name}؟`, `Archive ${item.name}?`))) return;
    this.saving = true;
    try { await this.data.save('products', { ...item, active: false }); await this.load(); }
    catch (error) { this.error = this.text('تعذر أرشفة الخامة.', `Could not archive the material (${(error as { code?: string })?.code ?? 'connection error'}).`); }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }
  close(): void { if (!this.saving) this.editorOpen = false; }
  private blank(): RawMaterial {
    return { id: '', sku: '', name: '', category: '', kind: 'raw-material', composition: '', packageWeight: '', unit: '', description: '', minimumStock: 0, maximumStock: 0, shelfLifeDays: 0, active: true, billOfMaterials: [], storageConditions: '', safetyRequirements: '', supplierIds: [] };
  }
}
