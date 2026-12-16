import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DemoStorage } from '../../core/services/demo-storage';
import { LanguageService } from '../../core/services/language.service';
import { AccessService } from '../../core/services/access.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';

type Product = { name: string; category: string; code: string; status: string; icon: string; description: string; kind?: 'finished' | 'raw-material' | 'packaging'; composition?: string; packageWeight?: string; minimumStock?: number; maximumStock?: number; shelfLifeDays?: number; imageUrl?: string; billOfMaterials?: Array<{ productId: string; quantityPerUnit: number }>; billOfMaterialsText?: string };

@Component({
  selector: 'app-products-page',
  imports: [FormsModule],
  templateUrl: './products-page.html',
})
export class ProductsPage {
  readonly language = inject(LanguageService);
  private readonly demoStorage = inject(DemoStorage);
  readonly access = inject(AccessService);
  readonly firebase = inject(FirebaseBackendService);
  categories = this.demoStorage.read('salalah-category-names', ['الأسمدة العضوية', 'محسنات التربة', 'الأسمدة المركبة', 'المغذيات']);
  private readonly seedProducts: Product[] = [
    { name: 'سماد عضوي محسن للتربة', category: 'الأسمدة العضوية', code: 'SF-001', status: 'متوفر', icon: 'pi pi-sparkles', description: 'سماد عضوي يحسن بنية التربة ويعزز نمو الجذور.' },
    { name: 'هيوميك أسيد سائل', category: 'محسنات التربة', code: 'SF-002', status: 'متوفر', icon: 'pi pi-sun', description: 'مستخلص هيوميك سائل لزيادة امتصاص العناصر الغذائية.' },
    { name: 'سماد بوتاسيوم مركز', category: 'الأسمدة المركبة', code: 'SF-003', status: 'مخفي', icon: 'pi pi-leaf', description: 'تركيبة مركزة لدعم نمو الثمار وجودتها.' },
    { name: 'مغذيات العناصر الصغرى', category: 'المغذيات', code: 'SF-004', status: 'متوفر', icon: 'pi pi-circle-fill', description: 'مزيج متوازن من العناصر الصغرى للنبات.' },
    { name: 'كمبوست نباتي طبيعي', category: 'الأسمدة العضوية', code: 'SF-005', status: 'متوفر', icon: 'pi pi-sun', description: 'مادة عضوية طبيعية لدعم خصوبة التربة.' },
    { name: 'محسن ملوحة التربة', category: 'محسنات التربة', code: 'SF-006', status: 'متوفر', icon: 'pi pi-globe', description: 'يساعد على تحسين خواص التربة المتأثرة بالأملاح.' },
    { name: 'NPK متوازن 20-20-20', category: 'الأسمدة المركبة', code: 'SF-007', status: 'متوفر', icon: 'pi pi-chart-pie', description: 'سماد مركب متوازن للاستخدام خلال مراحل النمو.' },
    { name: 'كالسيوم بورون', category: 'المغذيات', code: 'SF-008', status: 'مخفي', icon: 'pi pi-shield', description: 'تركيبة كالسيوم وبورون لدعم النبات.' },
    { name: 'كمبوست عضوي محبب', category: 'الأسمدة العضوية', code: 'SF-009', status: 'متوفر', icon: 'pi pi-sparkles', description: 'كمبوست محبب لتحسين خواص التربة الزراعية.' },
    { name: 'مخصب طبيعي للنخيل', category: 'الأسمدة العضوية', code: 'SF-010', status: 'متوفر', icon: 'pi pi-sun', description: 'مزيج عضوي للعناية بالنخيل والمحاصيل.' },
    { name: 'NPK عالي الفوسفور', category: 'الأسمدة المركبة', code: 'SF-011', status: 'متوفر', icon: 'pi pi-chart-pie', description: 'تركيبة داعمة لنمو الجذور وبداية الموسم.' },
    { name: 'أحماض أمينية للنبات', category: 'محسنات التربة', code: 'SF-012', status: 'متوفر', icon: 'pi pi-globe', description: 'مركب أحماض أمينية لدعم نمو النبات.' },
  ];
  products: Product[] = this.demoStorage.read('salalah-products', this.seedProducts);
  syncError = '';
  imageFile: File | null = null;
  imageUploading = false;

  query = '';
  categoryFilter = 'الكل';
  statusFilter = 'الكل';
  page = 1;
  rowsPerPage = 8;
  editorOpen = false;
  editingCode: string | null = null;
  draft: Product = this.emptyDraft();

  constructor() { void this.loadFirebaseProducts(); }

  private async loadFirebaseProducts(): Promise<void> {
    if (!this.firebase.isConfigured) return;
    try {
      const [remote, remoteCategories] = await Promise.all([
        this.firebase.list<Product>('products'), this.firebase.list<{ name: string }>('categories'),
      ]);
      if (remoteCategories.length) this.categories = remoteCategories.map((category) => category.name);
      else if (remote.length) this.categories = [...new Set(remote.map((product) => product.category))];
      if (remote.length) this.products = remote.map(({ id: _id, ...product }) => product as Product);
      else if (this.products.length && this.canManage) await Promise.all(this.products.map((product) => this.firebase.save('products', product.code, product)));
      else this.products = [];
      this.demoStorage.write('salalah-products', this.products);
    } catch {
      this.syncError = this.language.current() === 'ar' ? 'تعذر الاتصال بالمنتجات في Firebase. تحقق من تسجيل الدخول وقواعد Firestore.' : 'Could not load Firebase products. Check sign-in and Firestore rules.';
    }
  }

  private persistProducts(): void {
    this.demoStorage.write('salalah-products', this.products);
    if (!this.firebase.isConfigured) return;
    void Promise.all(this.products.map((product) => this.firebase.save('products', product.code, product)))
      .catch(() => this.syncError = this.language.current() === 'ar' ? 'فشل حفظ المنتجات في Firebase.' : 'Failed to save products to Firebase.');
  }

  get filteredProducts(): Product[] {
    const query = this.query.trim().toLocaleLowerCase();
    return this.products.filter((product) => {
      const matchesQuery = !query || `${product.name} ${product.code} ${product.category}`.toLocaleLowerCase().includes(query);
      return matchesQuery && (this.categoryFilter === 'الكل' || product.category === this.categoryFilter)
        && (this.statusFilter === 'الكل' || product.status === this.statusFilter);
    });
  }

  get totalPages(): number { return Math.max(1, Math.ceil(this.filteredProducts.length / this.rowsPerPage)); }
  get visibleProducts(): Product[] {
    const start = (this.page - 1) * this.rowsPerPage;
    return this.filteredProducts.slice(start, start + this.rowsPerPage);
  }
  get pageStart(): number { return this.filteredProducts.length ? (this.page - 1) * this.rowsPerPage + 1 : 0; }
  get pageEnd(): number { return Math.min(this.page * this.rowsPerPage, this.filteredProducts.length); }

  get hiddenCount(): number { return this.products.filter((product) => product.status === 'مخفي').length; }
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
    this.draft = { ...product, billOfMaterialsText: JSON.stringify(product.billOfMaterials ?? []) };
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
    if (!this.canManage) return;
    if (!this.draft.name.trim() || !this.draft.category) return;
    let billOfMaterials: Array<{ productId: string; quantityPerUnit: number }> = [];
    try { const parsed = JSON.parse(this.draft.billOfMaterialsText || '[]'); if (!Array.isArray(parsed)) return; billOfMaterials = parsed.filter((item) => typeof item.productId === 'string' && Number(item.quantityPerUnit) > 0).map((item) => ({ productId: item.productId, quantityPerUnit: Number(item.quantityPerUnit) })); } catch { this.syncError = this.language.current() === 'ar' ? 'صيغة قائمة الخامات غير صحيحة.' : 'Bill of materials must be valid JSON.'; return; }
    const productDraft = { ...this.draft, billOfMaterials };
    this.syncError = '';
    const code = this.editingCode ?? `SF-${String(Math.max(0, ...this.products.map((product) => Number(product.code.slice(3)))) + 1).padStart(3, '0')}`;
    if (this.imageFile && this.firebase.isConfigured) {
      this.imageUploading = true;
      try { productDraft.imageUrl = await this.firebase.uploadProductImage(this.imageFile, code); }
      catch { this.syncError = this.language.current() === 'ar' ? 'تعذر رفع الصورة. تأكد من تفعيل Firebase Storage ونشر قواعده.' : 'Could not upload the image. Enable Firebase Storage and deploy its rules.'; return; }
      finally { this.imageUploading = false; }
    }
    if (this.editingCode) {
      this.products = this.products.map((product) => product.code === this.editingCode ? { ...productDraft, name: this.draft.name.trim() } : product);
    } else {
      this.products = [{ ...productDraft, name: this.draft.name.trim(), code }, ...this.products];
    }
    this.editorOpen = false;
    this.page = 1;
    this.imageFile = null;
    this.persistProducts();
  }

  toggleStatus(product: Product): void {
    if (!this.canManage) return;
    this.products = this.products.map((item) => item.code === product.code ? { ...item, status: item.status === 'متوفر' ? 'مخفي' : 'متوفر' } : item);
    this.persistProducts();
  }

  deleteProduct(product: Product): void {
    if (!this.canDelete) return;
    const prompt = this.language.current() === 'ar' ? `هل تريد حذف المنتج «${product.name}»؟` : `Delete “${product.name}”?`;
    if (typeof window !== 'undefined' && window.confirm(prompt)) {
      this.products = this.products.filter((item) => item.code !== product.code);
      this.persistProducts();
      if (this.firebase.isConfigured) void this.firebase.remove('products', product.code).catch(() => this.syncError = this.language.current() === 'ar' ? 'فشل حذف المنتج من Firebase.' : 'Failed to delete the product from Firebase.');
      this.page = Math.min(this.page, this.totalPages);
    }
  }

  clearFilters(): void {
    this.query = '';
    this.categoryFilter = 'الكل';
    this.statusFilter = 'الكل';
    this.page = 1;
  }

  closeEditor(): void { this.editorOpen = false; }

  private emptyDraft(): Product {
    return { name: '', category: this.categories[0], code: '', status: 'متوفر', icon: 'pi pi-leaf', description: '', kind: 'finished', composition: '', packageWeight: '', minimumStock: 0, maximumStock: 0, shelfLifeDays: 0, imageUrl: '', billOfMaterials: [], billOfMaterialsText: '[]' };
  }
}
