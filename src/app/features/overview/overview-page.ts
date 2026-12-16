import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DemoStorage } from '../../core/services/demo-storage';
import { LanguageService } from '../../core/services/language.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';

type ProductSnapshot = { name: string; category: string; code: string; status: string; icon: string; tone?: string };
type CategorySnapshot = { name: string };
type InquirySnapshot = { status: string };

@Component({
  selector: 'app-overview-page',
  imports: [RouterLink],
  templateUrl: './overview-page.html',
})
export class OverviewPage {
  readonly language = inject(LanguageService);
  private readonly demoStorage = inject(DemoStorage);
  readonly firebase = inject(FirebaseBackendService);
  private readonly storedProducts = this.demoStorage.read<ProductSnapshot[]>('salalah-products', []);
  private readonly storedCategories = this.demoStorage.read<CategorySnapshot[]>('salalah-categories', []);
  private readonly storedInquiries = this.demoStorage.read<InquirySnapshot[]>('salalah-inquiries', []);
  remoteProducts: ProductSnapshot[] | null = null;
  remoteCategories: CategorySnapshot[] | null = null;
  remoteInquiries: InquirySnapshot[] | null = null;
  syncError = '';
  constructor() { void this.loadFirebaseDashboard(); }

  get productTotal(): number { return this.remoteProducts?.length ?? (this.storedProducts.length || 12); }
  get categoryTotal(): number { return this.remoteCategories?.length ?? (this.storedCategories.length || 4); }
  get newInquiryTotal(): number {
    if (this.remoteInquiries !== null) return this.remoteInquiries.filter((inquiry) => inquiry.status === 'جديد').length;
    return this.storedInquiries.length ? this.storedInquiries.filter((inquiry) => inquiry.status === 'جديد').length : 2;
  }
  get inquiryTotal(): number { return this.remoteInquiries?.length ?? (this.storedInquiries.length || 5); }

  private async loadFirebaseDashboard(): Promise<void> {
    if (!this.firebase.isConfigured) return;
    try {
      const [products, categories, inquiries] = await Promise.all([
        this.firebase.list<ProductSnapshot>('products'), this.firebase.list<CategorySnapshot>('categories'), this.firebase.list<InquirySnapshot>('inquiries'),
      ]);
      this.remoteProducts = products.map(({ id: _id, ...item }) => ({ ...item, tone: item.status === 'مخفي' ? 'review' : 'ready' }) as ProductSnapshot);
      this.remoteCategories = categories.map(({ id: _id, ...item }) => item as CategorySnapshot);
      this.remoteInquiries = inquiries.map(({ id: _id, ...item }) => item as InquirySnapshot);
    } catch {
      this.syncError = this.language.current() === 'ar' ? 'تعذر تحميل مؤشرات Firebase. تحقق من أذونات Firestore.' : 'Could not load Firebase dashboard metrics. Check Firestore access.';
    }
  }
  get stats() {
    return [
      { label: this.language.t('totalProducts'), value: this.language.number(this.productTotal, 2), note: this.language.t('productCatalogNote'), icon: 'pi pi-box', tone: 'green' },
      { label: this.language.t('categoryCount'), value: this.language.number(this.categoryTotal, 2), note: this.language.t('mainCategories'), icon: 'pi pi-th-large', tone: 'orange' },
      { label: this.language.t('quoteRequests'), value: this.language.number(this.inquiryTotal, 2), note: this.language.t('thisMonth'), icon: 'pi pi-inbox', tone: 'blue' },
      { label: this.language.t('catalogVisits'), value: this.language.number(1284), note: this.language.t('last30Days'), icon: 'pi pi-chart-line', tone: 'purple' },
    ];
  }
  readonly activity = [
    { day: 'الأحد', height: 38 }, { day: 'الإثنين', height: 58 }, { day: 'الثلاثاء', height: 45 },
    { day: 'الأربعاء', height: 78 }, { day: 'الخميس', height: 60 }, { day: 'الجمعة', height: 92 },
    { day: 'السبت', height: 68 },
  ];
  private readonly defaultProducts: ProductSnapshot[] = [
    { name: 'سماد عضوي محسن للتربة', category: 'الأسمدة العضوية', code: 'SF-001', status: 'متوفر', tone: 'ready', icon: 'pi pi-sparkles' },
    { name: 'هيوميك أسيد سائل', category: 'محسنات التربة', code: 'SF-002', status: 'متوفر', tone: 'ready', icon: 'pi pi-sun' },
    { name: 'سماد بوتاسيوم مركز', category: 'الأسمدة المركبة', code: 'SF-003', status: 'مراجعة', tone: 'review', icon: 'pi pi-leaf' },
    { name: 'مغذيات العناصر الصغرى', category: 'المغذيات', code: 'SF-004', status: 'متوفر', tone: 'ready', icon: 'pi pi-circle-fill' },
  ];

  get products(): ProductSnapshot[] {
    const data = this.remoteProducts ?? (this.storedProducts.length ? this.storedProducts : this.defaultProducts);
    return data.slice(0, 4);
  }
  categoryProductCount(name: string): number {
    const items = this.remoteProducts ?? this.storedProducts;
    if (items.length) return items.filter((product) => product.category === name).length;
    return name === 'الأسمدة العضوية' ? 4 : name === 'محسنات التربة' || name === 'الأسمدة المركبة' ? 3 : 2;
  }
}
