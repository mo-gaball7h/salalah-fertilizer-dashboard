import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccessService } from '../../core/services/access.service';
import { FactoryDataService } from '../../core/services/factory-data.service';
import { DemoStorage } from '../../core/services/demo-storage';
import { BillOfMaterials, FactoryProduct } from '../../core/models/factory.models';
import { LanguageService } from '../../core/services/language.service';

@Component({ selector: 'app-boms-page', imports: [FormsModule], templateUrl: './boms-page.html' })
export class BomsPage {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly data = inject(FactoryDataService);
  private readonly storage = inject(DemoStorage);
  readonly access = inject(AccessService);
  readonly language = inject(LanguageService);
  products: FactoryProduct[] = [];
  materials: FactoryProduct[] = [];
  recipes: BillOfMaterials[] = [];
  loading = true;
  saving = false;
  editor = false;
  error = '';
  draft: BillOfMaterials = this.blank();
  constructor() { void this.load(); }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  get canManage(): boolean { return this.access.has('production.manage'); }
  productName(id: string): string { return this.products.find((item) => item.id === id)?.name ?? id; }
  materialName(id: string): string { return this.materials.find((item) => item.id === id)?.name ?? id; }
  private hasUnit(product: FactoryProduct | undefined, unit: string): boolean {
    if (!product?.unit || !unit.trim()) return false;
    if (product.unit.trim().toLocaleLowerCase() === unit.trim().toLocaleLowerCase()) return true;
    return !!product.unitConversions?.some((conversion) => conversion.unit.trim().toLocaleLowerCase() === unit.trim().toLocaleLowerCase() && Number.isFinite(conversion.toBaseFactor) && conversion.toBaseFactor > 0);
  }
  canApproveRecipe(recipe: BillOfMaterials): boolean {
    return this.hasUnit(this.products.find((product) => product.id === recipe.productId), recipe.referenceOutputUnit) && recipe.items.every((item) => this.hasUnit(this.materials.find((material) => material.id === item.rawMaterialId), item.unit));
  }
  async load(): Promise<void> {
    this.loading = true;
    try {
      const [products, recipes] = await Promise.all([this.data.list<FactoryProduct>('products'), this.data.list<BillOfMaterials>('boms')]);
      this.products = products.filter((item) => item.kind === 'finished' && item.active);
      this.materials = products.filter((item) => item.kind === 'raw-material' && item.active);
      this.recipes = recipes.sort((a, b) => b.version - a.version);
    } catch (error) { this.error = `Could not load bills of materials (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.loading = false; this.cdr.markForCheck(); }
  }
  add(): void {
    if (!this.canManage || !this.products.length || !this.materials.length) return;
    this.draft = { ...this.blank(), productId: this.products[0].id, referenceOutputUnit: this.products[0].unit ?? '' , items: [{ rawMaterialId: this.materials[0].id, quantity: 0, unit: this.materials[0].unit ?? '' }] };
    this.editor = true; this.error = '';
  }
  addLine(): void { this.draft.items = [...this.draft.items, { rawMaterialId: this.materials[0]?.id ?? '', quantity: 0, unit: this.materials[0]?.unit ?? '' }]; }
  removeLine(index: number): void { this.draft.items = this.draft.items.filter((_, row) => row !== index); }
  selectProduct(): void { this.draft.referenceOutputUnit = this.products.find((item) => item.id === this.draft.productId)?.unit ?? ''; }
  selectMaterial(index: number): void { const material = this.materials.find((item) => item.id === this.draft.items[index]?.rawMaterialId); if (material) this.draft.items[index].unit = material.unit ?? ''; }
  async save(): Promise<void> {
    if (!this.canManage || this.saving || !this.draft.productId || this.draft.referenceOutputQuantity <= 0 || !this.draft.referenceOutputUnit.trim() || !this.draft.items.length || this.draft.items.some((item) => !item.rawMaterialId || item.quantity <= 0 || !item.unit.trim())) return;
    this.saving = true;
    const version = Math.max(0, ...this.recipes.filter((item) => item.productId === this.draft.productId).map((item) => item.version)) + 1;
    const recipe = { ...this.draft, id: `${this.draft.productId}-v${version}`, version, status: 'draft' as const, createdAt: Date.now(), items: this.draft.items.map((item) => ({ ...item })) };
    try { await this.data.save('boms', recipe); this.editor = false; await this.load(); }
    catch (error) { this.error = `Could not save draft (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }
  async approve(recipe: BillOfMaterials): Promise<void> {
    if (!this.canManage || this.saving || recipe.status !== 'draft') return;
    if (!this.canApproveRecipe(recipe)) { this.error = this.text('\u0627\u0644\u0648\u062d\u062f\u0627\u062a \u0623\u0648 \u062a\u062d\u0648\u064a\u0644\u0627\u062a\u0647\u0627 \u0644\u064a\u0633\u062a \u0645\u0639\u0631\u0651\u0641\u0629 \u0644\u0644\u0645\u0646\u062a\u062c \u0623\u0648 \u0625\u062d\u062f\u0649 \u0627\u0644\u062e\u0627\u0645\u0627\u062a.','The output or material unit is not configured for its product. Define its base unit and conversion first.'); return; }
    this.saving = true;
    const session = this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null);
    const approved: BillOfMaterials = { ...recipe, status: 'approved', approvedAt: Date.now(), approvedBy: session?.name || session?.username || 'Administrator' };
    const product = this.products.find((item) => item.id === recipe.productId);
    if (!product) { this.error = 'The finished product no longer exists.'; this.saving = false; return; }
    const normalized = recipe.items.map((item) => ({ productId: item.rawMaterialId, quantityPerUnit: item.quantity / recipe.referenceOutputQuantity }));
    try {
      await this.data.saveMany([
        { collection: 'boms', item: approved as BillOfMaterials & Record<string, unknown> },
        { collection: 'products', item: { ...product, billOfMaterials: normalized } as FactoryProduct & Record<string, unknown> },
        ...this.recipes.filter((item) => item.productId === recipe.productId && item.status === 'approved').map((item) => ({ collection: 'boms', item: { ...item, status: 'retired' as const } as BillOfMaterials & Record<string, unknown> })),
      ], 'boms.approve');
      await this.load();
    } catch (error) { this.error = `Could not approve recipe (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }
  status(value: BillOfMaterials['status']): string { return value === 'approved' ? this.text('معتمدة', 'Approved') : value === 'retired' ? this.text('موقوفة', 'Retired') : this.text('مسودة', 'Draft'); }
  private blank(): BillOfMaterials { return { id: '', productId: '', version: 0, referenceOutputQuantity: 1, referenceOutputUnit: '', items: [], status: 'draft', createdAt: Date.now() }; }
}
