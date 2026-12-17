import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DemoStorage } from '../../core/services/demo-storage';
import { LanguageService } from '../../core/services/language.service';
import { AccessService } from '../../core/services/access.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';

type Product = { name: string; category: string; categoryId?: string; code: string; status: string; icon: string; description: string; kind?: 'finished' | 'raw-material' | 'packaging'; composition?: string; packageWeight?: string; unit?: string; unitConversions?: Array<{ unit: string; toBaseFactor: number }>; minimumStock?: number; maximumStock?: number; shelfLifeDays?: number; imageUrl?: string; billOfMaterials?: Array<{ productId: string; quantityPerUnit: number }> };
type CategoryOption = { id: string; name: string };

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
  categoryOptions: CategoryOption[] = this.demoStorage.read<Array<{ id?: string; name: string }>>('salalah-categories', []).map((category) => ({ id: category.id ?? encodeURIComponent(category.name), name: category.name }));
  products: Product[] = this.demoStorage.read<Product[]>('salalah-products', []);
  syncError = '';
  imageFile: File | null = null;
  imageUploading = false;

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
        const savedCategories = this.demoStorage.read<Array<{ id?: string; name: string }>>('salalah-categories', []);
        this.categoryOptions = savedCategories.length
          ? savedCategories.map((category) => ({ id: category.id ?? encodeURIComponent(category.name), name: category.name }))
          : this.categories.map((name) => ({ id: encodeURIComponent(name), name }));
        this.loading = false;
        this.cdr.markForCheck();
        return;
      }
      const [remote, remoteCategories] = await Promise.all([
        this.firebase.list<Product>('products'), this.firebase.list<{ name: string }>('categories'),
      ]);
      this.categoryOptions = remoteCategories.map((category) => ({ id: category.id, name: category.name }));
      this.categories = remoteCategories.length ? remoteCategories.map((category) => category.name) : [...new Set(remote.map((product) => product.category))];
      if (!this.categoryOptions.length) this.categoryOptions = this.categories.map((name) => ({ id: encodeURIComponent(name), name }));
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
    this.imageFile = null;
    this.editorOpen = true;
  }

  editProduct(product: Product): void {
    if (!this.canManage) return;
    this.editingCode = product.code;
    this.draft = { ...product };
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
    const previous = this.products;
    const code = this.editingCode ?? `SF-${String(Math.max(0, ...this.products.map((product) => Number(product.code.slice(3)))) + 1).padStart(3, '0')}`;
    const categoryId = this.categoryOptions.find((category) => category.name === this.draft.category)?.id ?? encodeURIComponent(this.draft.category);
    const productDraft = { ...this.draft, categoryId, unit: this.draft.unit.trim(), unitConversions: this.draft.unitConversions ?? [], billOfMaterials: this.draft.billOfMaterials ?? [], code, name: this.draft.name.trim() };
    this.saving = true;
    let imageUploadError = '';
    try {
      if (this.imageFile && this.firebase.isConfigured) {
        this.imageUploading = true;
        try {
          productDraft.imageUrl = await this.firebase.uploadProductImage(this.imageFile, code);
        } catch (error) {
          const code = (error as { code?: string })?.code ?? 'storage error';
          imageUploadError = this.language.current() === 'ar'
            ? `تم حفظ المنتج، لكن تعذر رفع الصورة (${code}). راجع تفعيل Firebase Storage وصلاحيات التخزين.`
            : `The product was saved, but its image could not be uploaded (${code}). Check Firebase Storage setup and permissions.`;
        } finally {
          this.imageUploading = false;
        }
      }
      this.products = this.editingCode
        ? this.products.map((product) => product.code === this.editingCode ? productDraft : product)
        : [productDraft, ...this.products];
      await this.persistProduct(productDraft);
      this.editorOpen = false;
      this.imageFile = null;
      this.page = 1;
      this.syncError = imageUploadError;
    } catch (error) {
      this.products = previous;
      this.demoStorage.write('salalah-products', previous);
      const code = (error as { code?: string })?.code ?? 'connection error';
      this.syncError = code === 'permission-denied'
        ? (this.language.current() === 'ar' ? 'Firebase رفض حفظ المنتج. تأكد من صلاحية products.manage في حسابك وقواعد Firestore.' : 'Firebase denied the product write. Verify products.manage for your account and the Firestore rules.')
        : (this.language.current() === 'ar' ? '\u062a\u0639\u0630\u0631 \u062d\u0641\u0638 \u0627\u0644\u0645\u0646\u062a\u062c (' + code + '). \u062a\u062d\u0642\u0642 \u0645\u0646 \u0627\u062a\u0635\u0627\u0644 Firebase \u0648\u062d\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649.' : 'Could not save the product (' + code + '). Check Firebase connectivity and try again.');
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

