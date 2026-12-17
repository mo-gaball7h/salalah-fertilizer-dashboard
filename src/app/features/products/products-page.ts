import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DemoStorage } from '../../core/services/demo-storage';
import { LanguageService } from '../../core/services/language.service';
import { AccessService } from '../../core/services/access.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';

type Product = { name: string; category: string; code: string; status: string; icon: string; description: string; kind?: 'finished' | 'raw-material' | 'packaging'; composition?: string; packageWeight?: string; unit?: string; unitConversions?: Array<{ unit: string; toBaseFactor: number }>; minimumStock?: number; maximumStock?: number; shelfLifeDays?: number; imageUrl?: string; billOfMaterials?: Array<{ productId: string; quantityPerUnit: number }> };

@Component({
  selector: 'app-products-page',
  imports: [FormsModule],
  templateUrl: './products-page.html',
})
export class ProductsPage {
  readonly allFilter = '\u0627\u0644\u0643\u0644';
  readonly availableStatus = '\u0645\u062a\u0648\u0641\u0631';
  readonly hiddenStatus = '\u0645\u062e\u0641\u064a';
  readonly language = inject(LanguageService);
  private readonly demoStorage = inject(DemoStorage);
  readonly access = inject(AccessService);
  readonly firebase = inject(FirebaseBackendService);
  private readonly cdr = inject(ChangeDetectorRef);
  loading = true;
  saving = false;
  categories = this.demoStorage.read<string[]>('salalah-category-names', []);
  products: Product[] = this.demoStorage.read<Product[]>('salalah-products', []);
  syncError = '';
  imageFile: File | null = null;
  imageUploading = false;
  unitConversionsText = '';

  query = '';
  categoryFilter = this.allFilter;
  statusFilter = this.allFilter;
  page = 1;
  rowsPerPage = 8;
  editorOpen = false;
  editingCode: string | null = null;
  draft: Product = this.emptyDraft();

  constructor() { void this.loadFirebaseProducts(); }

  private async loadFirebaseProducts(): Promise<void> {
    this.loading = true;
    try {
      if (!this.firebase.isConfigured) {
        this.products = this.demoStorage.read<Product[]>('salalah-products', []);
        this.categories = this.demoStorage.read<string[]>('salalah-category-names', []);
        this.loading = false;
        this.cdr.markForCheck();
        return;
      }
      const [remote, remoteCategories] = await Promise.all([
        this.firebase.list<Product>('products'), this.firebase.list<{ name: string }>('categories'),
      ]);
      this.categories = remoteCategories.length ? remoteCategories.map((category) => category.name) : [...new Set(remote.map((product) => product.category))];
      this.products = remote.map(({ id: _id, ...product }) => product as Product);
      this.demoStorage.write('salalah-products', this.products);
      this.demoStorage.write('salalah-category-names', this.categories);
    } catch (error) {
      this.products = [];
      this.categories = [];
      const code = (error as { code?: string })?.code;
      this.syncError = code === 'permission-denied'
        ? (this.language.current() === 'ar' ? 'Firebase رفض القراءة. انشر قواعد Firestore الحالية وتأكد من صلاحية قراءة المنتجات للمسؤول.' : 'Firebase denied the read. Deploy the current Firestore rules and verify the admin product-read permission.')
        : (this.language.current() === 'ar' ? `تعذر تحميل المنتجات من Firebase (${code || 'خطأ اتصال'}).` : `Could not load Firebase products (${code || 'connection error'}).`);
    }
    this.loading = false;
    this.cdr.markForCheck();
  }

  private async persistProduct(product: Product): Promise<void> {
    if (this.firebase.isConfigured) await this.firebase.save('products', product.code, product);
    this.demoStorage.write('salalah-products', this.products);
    this.cdr.markForCheck();
  }

  get filteredProducts(): Product[] {
    const query = this.query.trim().toLocaleLowerCase();
    return this.products.filter((product) => {
      const matchesQuery = !query || `${product.name} ${product.code} ${product.category}`.toLocaleLowerCase().includes(query);
      return matchesQuery && (this.categoryFilter === this.allFilter || product.category === this.categoryFilter) && (this.statusFilter === this.allFilter || product.status === this.statusFilter);
    });
  }

  get totalPages(): number { return Math.max(1, Math.ceil(this.filteredProducts.length / this.rowsPerPage)); }
  get visibleProducts(): Product[] {
    const start = (this.page - 1) * this.rowsPerPage;
    return this.filteredProducts.slice(start, start + this.rowsPerPage);
  }
  get pageStart(): number { return this.filteredProducts.length ? (this.page - 1) * this.rowsPerPage + 1 : 0; }
  get pageEnd(): number { return Math.min(this.page * this.rowsPerPage, this.filteredProducts.length); }

  get hiddenCount(): number { return this.products.filter((product) => product.status === this.hiddenStatus).length; }
  get canManage(): boolean { return this.access.has('products.manage'); }
  get canDelete(): boolean { return this.access.has('products.delete'); }
  get availableCount(): number { return this.products.length - this.hiddenCount; }

  openNewProduct(): void {
    if (!this.canManage) return;
    this.editingCode = null;
    this.draft = this.emptyDraft();
    this.unitConversionsText = '';
    this.imageFile = null;
    this.editorOpen = true;
  }

  editProduct(product: Product): void {
    if (!this.canManage) return;
    this.editingCode = product.code;
    this.draft = { ...product };
    this.unitConversionsText = (product.unitConversions ?? []).map((conversion) => `${conversion.unit}=${conversion.toBaseFactor}`).join('\n');
    this.imageFile = null;
    this.editorOpen = true;
  }

  selectImage(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
      this.syncError = this.language.current() === 'ar' ? 'اختر صورة لا يتجاوز حجمها 5 ميجابايت.' : 'Choose an image no larger than 5 MB.';
      return;
    }
    this.imageFile = file;
    this.syncError = '';
  }

  async saveProduct(): Promise<void> {
    if (!this.canManage || !this.draft.name.trim() || !this.draft.category || !this.draft.unit?.trim() || this.saving) return;
    const unitConversions: Array<{ unit: string; toBaseFactor: number }> = [];
    for (const line of this.unitConversionsText.split(/\r?\n/).map((value) => value.trim()).filter(Boolean)) {
      const match = /^([^=]+)=\s*(\d+(?:\.\d+)?)$/.exec(line);
      if (!match || match[1].trim().toLowerCase() === this.draft.unit.trim().toLowerCase() || Number(match[2]) <= 0 || unitConversions.some((item) => item.unit.toLowerCase() === match[1].trim().toLowerCase())) {
        this.syncError = this.language.current() === 'ar' ? 'أدخل كل تحويل بصيغة الوحدة=معامل موجب مقارنة بالوحدة الأساسية.' : 'Enter each conversion as unit=positive factor relative to the base unit.';
        return;
      }
      unitConversions.push({ unit: match[1].trim(), toBaseFactor: Number(match[2]) });
    }
    const previous = this.products;
    const code = this.editingCode ?? `SF-${String(Math.max(0, ...this.products.map((product) => Number(product.code.slice(3)))) + 1).padStart(3, '0')}`;
    const productDraft = { ...this.draft, unit: this.draft.unit.trim(), unitConversions, billOfMaterials: this.draft.billOfMaterials ?? [], code, name: this.draft.name.trim() };
    this.saving = true;
    try {
      if (this.imageFile && this.firebase.isConfigured) {
        this.imageUploading = true;
        productDraft.imageUrl = await this.firebase.uploadProductImage(this.imageFile, code);
      }
      this.products = this.editingCode
        ? this.products.map((product) => product.code === this.editingCode ? productDraft : product)
        : [productDraft, ...this.products];
      await this.persistProduct(productDraft);
      this.editorOpen = false;
      this.imageFile = null;
      this.page = 1;
      this.syncError = '';
    } catch {
      this.products = previous;
      this.demoStorage.write('salalah-products', previous);
      this.syncError = this.language.current() === 'ar' ? 'تعذر حفظ المنتج. تحقق من اتصال Firebase وصلاحيات التخزين والمنتجات.' : 'Could not save the product. Check Firebase connectivity and product or storage permissions.';
    } finally {
      this.imageUploading = false;
      this.saving = false;
      this.cdr.markForCheck();
    }
  }

  async toggleStatus(product: Product): Promise<void> {
    if (!this.canManage || this.saving) return;
    const previous = this.products;
    this.products = this.products.map((item) => item.code === product.code ? { ...item, status: item.status === this.availableStatus ? this.hiddenStatus : this.availableStatus } : item);
    this.saving = true;
    try { await this.persistProduct(this.products.find((item) => item.code === product.code)!); this.syncError = ''; }
    catch { this.products = previous; this.syncError = this.language.current() === 'ar' ? 'تعذر تحديث حالة المنتج.' : 'Could not update product status.'; }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }

  async deleteProduct(product: Product): Promise<void> {
    if (!this.canDelete || this.saving) return;
    const prompt = this.language.current() === 'ar' ? `هل تريد حذف المنتج «${product.name}»؟` : `Delete “${product.name}”?`;
    if (typeof window === 'undefined' || !window.confirm(prompt)) return;
    const previous = this.products;
    this.products = this.products.filter((item) => item.code !== product.code);
    this.saving = true;
    try {
      if (this.firebase.isConfigured) await this.firebase.remove('products', product.code);
      this.demoStorage.write('salalah-products', this.products);
      this.syncError = '';
      this.page = Math.min(this.page, this.totalPages);
    } catch {
      this.products = previous;
      this.syncError = this.language.current() === 'ar' ? 'تعذر حذف المنتج من Firebase.' : 'Could not delete the product from Firebase.';
    } finally { this.saving = false; this.cdr.markForCheck(); }
  }

  clearFilters(): void {
    this.query = '';
    this.categoryFilter = this.allFilter;
    this.statusFilter = this.allFilter;
    this.page = 1;
  }

  closeEditor(): void { this.editorOpen = false; }

  private emptyDraft(): Product {
    return { name: '', category: this.categories[0], code: '', status: this.availableStatus, icon: 'pi pi-leaf', description: '', kind: 'finished', composition: '', packageWeight: '', unit: '', unitConversions: [], minimumStock: 0, maximumStock: 0, shelfLifeDays: 0, imageUrl: '', billOfMaterials: [] };
  }
}

