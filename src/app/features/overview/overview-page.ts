import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DemoStorage } from '../../core/services/demo-storage';

type ProductSnapshot = { name: string; category: string; code: string; status: string; icon: string; tone?: string };
type CategorySnapshot = { name: string };
type InquirySnapshot = { status: string };

@Component({
  selector: 'app-overview-page',
  imports: [RouterLink],
  templateUrl: './overview-page.html',
})
export class OverviewPage {
  private readonly demoStorage = inject(DemoStorage);
  private readonly storedProducts = this.demoStorage.read<ProductSnapshot[]>('salalah-products', []);
  private readonly storedCategories = this.demoStorage.read<CategorySnapshot[]>('salalah-categories', []);
  private readonly storedInquiries = this.demoStorage.read<InquirySnapshot[]>('salalah-inquiries', []);
  readonly productTotal = this.storedProducts.length || 12;
  readonly categoryTotal = this.storedCategories.length || 4;
  readonly newInquiryTotal = this.storedInquiries.length ? this.storedInquiries.filter((inquiry) => inquiry.status === 'جديد').length : 2;
  readonly inquiryTotal = this.storedInquiries.length || 5;
  readonly stats = [
    { label: 'إجمالي المنتجات', value: String(this.productTotal).padStart(2, '0'), note: 'منتج في الكتالوج', icon: 'pi pi-box', tone: 'green' },
    { label: 'الأقسام', value: String(this.categoryTotal).padStart(2, '0'), note: 'أقسام رئيسية', icon: 'pi pi-th-large', tone: 'orange' },
    { label: 'طلبات الأسعار', value: String(this.inquiryTotal).padStart(2, '0'), note: 'هذا الشهر', icon: 'pi pi-inbox', tone: 'blue' },
    { label: 'زيارات الكتالوج', value: '1,284', note: 'آخر 30 يومًا', icon: 'pi pi-chart-line', tone: 'purple' },
  ];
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

  get products(): ProductSnapshot[] { return this.storedProducts.length ? this.storedProducts.slice(0, 4) : this.defaultProducts; }
}
