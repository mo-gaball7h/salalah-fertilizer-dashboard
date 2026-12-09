import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DemoStorage } from '../../core/services/demo-storage';

type Product = { name: string; category: string; code: string; status: 'متوفر' | 'مخفي'; icon: string; description: string };

@Component({
  selector: 'app-products-page',
  imports: [FormsModule],
  templateUrl: './products-page.html',
})
export class ProductsPage {
  private readonly demoStorage = inject(DemoStorage);
  readonly categories = this.demoStorage.read('salalah-category-names', ['الأسمدة العضوية', 'محسنات التربة', 'الأسمدة المركبة', 'المغذيات']);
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

  query = '';
  categoryFilter = 'الكل';
  statusFilter = 'الكل';
  editorOpen = false;
  editingCode: string | null = null;
  draft: Product = this.emptyDraft();

  get filteredProducts(): Product[] {
    const query = this.query.trim().toLocaleLowerCase();
    return this.products.filter((product) => {
      const matchesQuery = !query || `${product.name} ${product.code} ${product.category}`.toLocaleLowerCase().includes(query);
      return matchesQuery && (this.categoryFilter === 'الكل' || product.category === this.categoryFilter)
        && (this.statusFilter === 'الكل' || product.status === this.statusFilter);
    });
  }

  get hiddenCount(): number { return this.products.filter((product) => product.status === 'مخفي').length; }
  get availableCount(): number { return this.products.length - this.hiddenCount; }

  openNewProduct(): void {
    this.editingCode = null;
    this.draft = this.emptyDraft();
    this.editorOpen = true;
  }

  editProduct(product: Product): void {
    this.editingCode = product.code;
    this.draft = { ...product };
    this.editorOpen = true;
  }

  saveProduct(): void {
    if (!this.draft.name.trim() || !this.draft.category) return;
    if (this.editingCode) {
      this.products = this.products.map((product) => product.code === this.editingCode ? { ...this.draft, name: this.draft.name.trim() } : product);
    } else {
      const nextNumber = Math.max(0, ...this.products.map((product) => Number(product.code.slice(3)))) + 1;
      this.products = [{ ...this.draft, name: this.draft.name.trim(), code: `SF-${String(nextNumber).padStart(3, '0')}` }, ...this.products];
    }
    this.editorOpen = false;
    this.demoStorage.write('salalah-products', this.products);
  }

  toggleStatus(product: Product): void {
    this.products = this.products.map((item) => item.code === product.code ? { ...item, status: item.status === 'متوفر' ? 'مخفي' : 'متوفر' } : item);
    this.demoStorage.write('salalah-products', this.products);
  }

  closeEditor(): void { this.editorOpen = false; }

  private emptyDraft(): Product {
    return { name: '', category: this.categories[0], code: '', status: 'متوفر', icon: 'pi pi-leaf', description: '' };
  }
}
