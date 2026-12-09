import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DemoStorage } from '../../core/services/demo-storage';

type Category = { name: string; description: string; count: number; tone: string; icon: string };
type ProductSnapshot = { category: string };

@Component({
  selector: 'app-categories-page',
  imports: [FormsModule],
  templateUrl: './categories-page.html',
})
export class CategoriesPage {
  private readonly demoStorage = inject(DemoStorage);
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

  get filteredCategories(): Category[] {
    const query = this.query.trim().toLocaleLowerCase();
    return this.categories.filter((category) => `${category.name} ${category.description}`.toLocaleLowerCase().includes(query));
  }

  productCountFor(category: Category): number {
    return this.storedProducts.length ? this.storedProducts.filter((product) => product.category === category.name).length : category.count;
  }

  openNewCategory(): void { this.editingName = null; this.draft = this.emptyDraft(); this.editorOpen = true; }
  editCategory(category: Category): void { this.editingName = category.name; this.draft = { ...category }; this.editorOpen = true; }
  closeEditor(): void { this.editorOpen = false; }

  saveCategory(): void {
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
    this.editorOpen = false;
  }

  private emptyDraft(): Category { return { name: '', description: '', count: 0, tone: 'green', icon: 'pi pi-leaf' }; }
}
