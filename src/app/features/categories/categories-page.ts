import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DemoStorage } from '../../core/services/demo-storage';
import { LanguageService } from '../../core/services/language.service';
import { AccessService } from '../../core/services/access.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';

type Category = { name: string; description: string; count: number; tone: string; icon: string };
type ProductSnapshot = { category: string };

@Component({
  selector: 'app-categories-page',
  imports: [FormsModule],
  templateUrl: './categories-page.html',
})
export class CategoriesPage {
  readonly language = inject(LanguageService);
  private readonly demoStorage = inject(DemoStorage);
  readonly access = inject(AccessService);
  readonly firebase = inject(FirebaseBackendService);
  private readonly storedProducts = this.demoStorage.read<ProductSnapshot[]>('salalah-products', []);
  private readonly seedCategories: Category[] = [
    { name: 'الأسمدة العضوية', description: 'حلول طبيعية لتحسين خصوبة التربة.', count: 4, tone: 'green', icon: 'pi pi-sparkles' },
    { name: 'محسنات التربة', description: 'منتجات تساعد على تحسين خواص التربة.', count: 3, tone: 'orange', icon: 'pi pi-globe' },
    { name: 'الأسمدة المركبة', description: 'تركيبات متوازنة لتغذية النبات.', count: 3, tone: 'blue', icon: 'pi pi-chart-pie' },
    { name: 'المغذيات', description: 'عناصر أساسية لدعم نمو المحاصيل.', count: 2, tone: 'purple', icon: 'pi pi-sun' },
  ];
  categories: Category[] = this.demoStorage.read('salalah-categories', this.seedCategories);
  query = '';
  editorOpen = false;
  editingName: string | null = null;
  draft: Category = this.emptyDraft();
  syncError = '';

  constructor() { void this.loadFirebaseCategories(); }

  private async loadFirebaseCategories(): Promise<void> {
    if (!this.firebase.isConfigured) return;
    try {
      const remote = await this.firebase.list<Category>('categories');
      if (remote.length) this.categories = remote.map(({ id: _id, ...category }) => category as Category);
      else if (this.categories.length && this.canManage) await Promise.all(this.categories.map((category) => this.firebase.save('categories', this.docId(category.name), category)));
      else this.categories = [];
      this.demoStorage.write('salalah-categories', this.categories);
      this.demoStorage.write('salalah-category-names', this.categories.map((category) => category.name));
    } catch {
      this.syncError = this.language.current() === 'ar' ? 'تعذر تحميل الأقسام من Firebase. تحقق من الصلاحيات.' : 'Could not load categories from Firebase. Check permissions.';
    }
  }

  private docId(name: string): string { return encodeURIComponent(name); }

  get filteredCategories(): Category[] {
    const query = this.query.trim().toLocaleLowerCase();
    return this.categories.filter((category) => `${category.name} ${category.description}`.toLocaleLowerCase().includes(query));
  }
  get canManage(): boolean { return this.access.has('categories.manage'); }

  productCountFor(category: Category): number {
    return this.storedProducts.length ? this.storedProducts.filter((product) => product.category === category.name).length : category.count;
  }

  openNewCategory(): void { if (!this.canManage) return; this.editingName = null; this.draft = this.emptyDraft(); this.editorOpen = true; }
  editCategory(category: Category): void { if (!this.canManage) return; this.editingName = category.name; this.draft = { ...category }; this.editorOpen = true; }
  closeEditor(): void { this.editorOpen = false; }

  saveCategory(): void {
    if (!this.canManage) return;
    const name = this.draft.name.trim();
    if (!name) return;
    if (this.editingName) {
      this.categories = this.categories.map((category) => category.name === this.editingName ? { ...this.draft, name } : category);
      const updatedProducts = this.storedProducts.map((product) => product.category === this.editingName ? { ...product, category: name } : product);
      if (updatedProducts.length) this.demoStorage.write('salalah-products', updatedProducts);
    } else {
      if (this.categories.some((category) => category.name === name)) return;
      this.categories = [...this.categories, { ...this.draft, name, tone: 'green', icon: 'pi pi-leaf', count: 0 }];
    }
    this.demoStorage.write('salalah-categories', this.categories);
    this.demoStorage.write('salalah-category-names', this.categories.map((category) => category.name));
    if (this.firebase.isConfigured) {
      if (this.editingName && this.editingName !== name) void this.firebase.remove('categories', this.docId(this.editingName)).catch(() => this.syncError = this.language.current() === 'ar' ? 'فشل تحديث القسم في Firebase.' : 'Could not update the category in Firebase.');
      void this.firebase.save('categories', this.docId(name), this.draft).catch(() => this.syncError = this.language.current() === 'ar' ? 'فشل حفظ القسم في Firebase.' : 'Could not save the category to Firebase.');
      if (this.editingName && this.editingName !== name) {
        void this.firebase.list<ProductSnapshot & { code: string }>('products').then((items) => Promise.all(items.filter((item) => item.category === this.editingName).map((item) => this.firebase.save('products', item.code, { ...item, category: name })))).catch(() => this.syncError = this.language.current() === 'ar' ? 'تعذر تحديث منتجات القسم.' : 'Could not update products in this category.');
      }
    }
    this.editorOpen = false;
  }

  deleteCategory(category: Category): void {
    if (!this.canManage) return;
    const prompt = this.language.current() === 'ar' ? `حذف قسم «${this.language.categoryName(category.name)}»؟` : `Delete “${this.language.categoryName(category.name)}”?`;
    if (typeof window === 'undefined' || !window.confirm(prompt)) return;
    this.categories = this.categories.filter((item) => item.name !== category.name);
    const products = this.demoStorage.read<ProductSnapshot[]>('salalah-products', []);
    if (products.length && this.categories.length) {
      this.demoStorage.write('salalah-products', products.map((product) => product.category === category.name ? { ...product, category: this.categories[0].name } : product));
    } else if (products.length) {
      this.demoStorage.write('salalah-products', products.filter((product) => product.category !== category.name));
    }
    this.demoStorage.write('salalah-categories', this.categories);
    this.demoStorage.write('salalah-category-names', this.categories.map((item) => item.name));
    if (this.firebase.isConfigured) {
      void this.firebase.remove('categories', this.docId(category.name)).catch(() => this.syncError = this.language.current() === 'ar' ? 'فشل حذف القسم من Firebase.' : 'Could not delete the category from Firebase.');
      const replacement = this.categories[0]?.name;
      void this.firebase.list<ProductSnapshot & { code: string }>('products').then((items) => Promise.all(items.filter((item) => item.category === category.name).map((item) => replacement
        ? this.firebase.save('products', item.code, { ...item, category: replacement })
        : this.firebase.remove('products', item.code)))).catch(() => this.syncError = this.language.current() === 'ar' ? 'تعذر تحديث منتجات القسم المحذوف.' : 'Could not update products for the deleted category.');
    }
  }

  private emptyDraft(): Category { return { name: '', description: '', count: 0, tone: 'green', icon: 'pi pi-leaf' }; }
}
