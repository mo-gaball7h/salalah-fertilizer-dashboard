import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DemoStorage } from '../../core/services/demo-storage';
import { LanguageService } from '../../core/services/language.service';
import { AccessService } from '../../core/services/access.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';

type Category = { id?: string; name: string; description: string; count: number; tone: string; icon: string };
type ProductRow = { id: string; code?: string; category: string; categoryId?: string };

@Component({ selector: 'app-categories-page', imports: [FormsModule], templateUrl: './categories-page.html' })
export class CategoriesPage {
  readonly language = inject(LanguageService);
  private readonly demoStorage = inject(DemoStorage);
  readonly access = inject(AccessService);
  readonly firebase = inject(FirebaseBackendService);
  private readonly cdr = inject(ChangeDetectorRef);
  categories: Category[] = this.demoStorage.read<Category[]>('salalah-categories', []);
  private products: ProductRow[] = this.demoStorage.read<ProductRow[]>('salalah-products', []);
  loading = true;
  saving = false;
  query = '';
  editorOpen = false;
  editingName: string | null = null;
  draft: Category = this.emptyDraft();
  syncError = '';

  constructor() { void this.load(); }
  get canManage(): boolean { return this.access.has('categories.manage'); }
  get filteredCategories(): Category[] {
    const query = this.query.trim().toLocaleLowerCase();
    return this.categories.filter((category) => `${category.name} ${category.description}`.toLocaleLowerCase().includes(query));
  }
  async load(): Promise<void> {
    this.loading = true; this.syncError = '';
    try {
      if (this.firebase.isConfigured) {
        const [categories, products] = await Promise.all([this.firebase.list<Category>('categories'), this.firebase.list<ProductRow>('products')]);
        this.products = products;
        this.categories = categories.map((category) => ({ ...category, count: products.filter((product) => product.categoryId === category.id || product.category === category.name).length }));
      } else {
        this.categories = this.demoStorage.read<Category[]>('salalah-categories', []);
        this.products = this.demoStorage.read<ProductRow[]>('salalah-products', []);
      }
      this.demoStorage.write('salalah-categories', this.categories);
      this.demoStorage.write('salalah-category-names', this.categories.map((category) => category.name));
      this.demoStorage.write('salalah-products', this.products);
    } catch (error) {
      this.categories = []; this.products = [];
      const code = (error as { code?: string })?.code;
      this.syncError = code === 'permission-denied'
        ? (this.language.current() === 'ar' ? 'Firebase رفض القراءة. انشر قواعد Firestore الحالية وتأكد من صلاحية قراءة المنتجات للمسؤول.' : 'Firebase denied the read. Deploy the current Firestore rules and verify the admin product-read permission.')
        : code === 'unavailable'
          ? (this.language.current() === 'ar' ? 'قاعدة Firebase غير متاحة الآن. تحقق من الاتصال ثم أعد المحاولة.' : 'Firebase is unavailable. Check the connection and retry.')
          : (this.language.current() === 'ar' ? `تعذر تحميل الأقسام والمنتجات (${code || 'خطأ اتصال'}).` : `Could not load categories and products (${code || 'connection error'}).`);
    } finally { this.loading = false; this.cdr.markForCheck(); }
  }
  productCountFor(category: Category): number { return this.products.filter((product) => product.category === category.name).length; }
  openNewCategory(): void { if (!this.canManage) return; this.editingName = null; this.draft = this.emptyDraft(); this.editorOpen = true; }
  editCategory(category: Category): void { if (!this.canManage) return; this.editingName = category.name; this.draft = { ...category }; this.editorOpen = true; }
  closeEditor(): void { this.editorOpen = false; }
  async saveCategory(): Promise<void> {
    if (!this.canManage || this.saving) return;
    const name = this.draft.name.trim();
    if (!name || (this.categories.some((category) => category.name === name) && name !== this.editingName)) return;
    const previousCategories = this.categories;
    const previousProducts = this.products;
    const categoryId = this.draft.id ?? encodeURIComponent(name);
    const nextCategory = { ...this.draft, id: categoryId, name };
    this.categories = this.editingName ? this.categories.map((category) => category.name === this.editingName ? nextCategory : category) : [...this.categories, nextCategory];
    if (this.editingName && this.editingName !== name) this.products = this.products.map((product) => product.category === this.editingName || product.categoryId === categoryId ? { ...product, category: name, categoryId } : product);
    this.saving = true;
    try {
      if (this.firebase.isConfigured) {
        if (this.editingName && this.editingName !== name) {
          const changed = this.products.filter((product) => previousProducts.find((old) => old.id === product.id)?.category !== product.category);
          await Promise.all(changed.map((product) => this.firebase.save('products', product.code ?? product.id, product)));
        }
        await this.firebase.save('categories', categoryId, nextCategory);
        if (this.editingName && this.editingName !== name) {
          const oldCategory = previousCategories.find((category) => category.name === this.editingName);
          if (oldCategory?.id && oldCategory.id !== categoryId) await this.firebase.remove('categories', oldCategory.id);
        }
      }
      this.editorOpen = false;
      this.demoStorage.write('salalah-products', this.products);
      this.demoStorage.write('salalah-categories', this.categories);
      this.demoStorage.write('salalah-category-names', this.categories.map((category) => category.name));
      this.syncError = '';
    } catch (error) {
      this.categories = previousCategories; this.products = previousProducts;
      const code = (error as { code?: string })?.code;
      this.syncError = code === 'permission-denied'
        ? (this.language.current() === 'ar' ? 'Firebase رفض حفظ القسم. انشر قواعد Firestore وتأكد أن حسابك لديه صلاحية إدارة الأقسام.' : 'Firebase denied the category write. Deploy the Firestore rules and verify your category-management permission.')
        : code === 'unavailable'
          ? (this.language.current() === 'ar' ? 'قاعدة Firebase غير متاحة الآن. تحقق من الاتصال ثم أعد الحفظ.' : 'Firebase is unavailable. Check the connection and try saving again.')
          : (this.language.current() === 'ar' ? `تعذر حفظ القسم (${code || 'خطأ اتصال'}).` : `Could not save the category (${code || 'connection error'}).`);
    } finally { this.saving = false; this.cdr.markForCheck(); }
  }
  async deleteCategory(category: Category): Promise<void> {
    if (!this.canManage || this.saving) return;
    const prompt = this.language.current() === 'ar' ? `حذف قسم «${this.language.categoryName(category.name)}»؟` : `Delete “${this.language.categoryName(category.name)}”?`;
    if (typeof window === 'undefined' || !window.confirm(prompt)) return;
    const previousCategories = this.categories; const previousProducts = this.products;
    const categoryId = category.id ?? encodeURIComponent(category.name);
    const affected = this.products.filter((product) => product.categoryId === categoryId || product.category === category.name);
    const replacement = this.categories.find((item) => item.name !== category.name);
    if (affected.length && !replacement) {
      this.syncError = this.language.current() === 'ar' ? 'انقل المنتجات إلى قسم آخر قبل حذف هذا القسم.' : 'Move products to another category before deleting this category.';
      this.cdr.markForCheck(); return;
    }
    this.categories = this.categories.filter((item) => item.name !== category.name);
    if (replacement) this.products = this.products.map((product) => product.categoryId === categoryId || product.category === category.name ? { ...product, category: replacement.name, categoryId: replacement.id ?? encodeURIComponent(replacement.name) } : product);
    this.saving = true;
    try {
      if (this.firebase.isConfigured) {
        if (replacement) await Promise.all(affected.map((product) => this.firebase.save('products', product.code ?? product.id, { ...product, category: replacement.name })));
        await this.firebase.remove('categories', categoryId);
      }
      this.demoStorage.write('salalah-products', this.products);
      this.demoStorage.write('salalah-categories', this.categories);
      this.demoStorage.write('salalah-category-names', this.categories.map((item) => item.name));
      this.syncError = '';
    } catch {
      this.categories = previousCategories; this.products = previousProducts;
      this.syncError = this.language.current() === 'ar' ? 'تعذر حذف القسم من Firebase.' : 'Could not delete the category from Firebase.';
    } finally { this.saving = false; this.cdr.markForCheck(); }
  }
  private emptyDraft(): Category { return { name: '', description: '', count: 0, tone: 'green', icon: 'pi pi-leaf' }; }
}
