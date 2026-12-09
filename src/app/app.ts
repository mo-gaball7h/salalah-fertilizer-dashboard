import { Component } from '@angular/core';

type NavItem = { label: string; icon: string; badge?: string };

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly navItems: NavItem[] = [
    { label: 'الرئيسية', icon: 'pi pi-home' },
    { label: 'المنتجات', icon: 'pi pi-box', badge: '12' },
    { label: 'الأقسام', icon: 'pi pi-th-large' },
    { label: 'طلبات الأسعار', icon: 'pi pi-inbox', badge: '3' },
  ];

  readonly stats = [
    { label: 'إجمالي المنتجات', value: '12', note: 'منتج في الكتالوج', icon: 'pi pi-box', tone: 'green' },
    { label: 'الأقسام', value: '4', note: 'أقسام رئيسية', icon: 'pi pi-th-large', tone: 'orange' },
    { label: 'طلبات الأسعار', value: '08', note: 'هذا الشهر', icon: 'pi pi-inbox', tone: 'blue' },
    { label: 'زيارات الكتالوج', value: '1,284', note: 'آخر 30 يومًا', icon: 'pi pi-chart-line', tone: 'purple' },
  ];

  readonly activity = [
    { day: 'الأحد', height: 38 }, { day: 'الإثنين', height: 58 }, { day: 'الثلاثاء', height: 45 },
    { day: 'الأربعاء', height: 78 }, { day: 'الخميس', height: 60 }, { day: 'الجمعة', height: 92 },
    { day: 'السبت', height: 68 },
  ];

  readonly products = [
    { name: 'سماد عضوي محسن للتربة', category: 'الأسمدة العضوية', code: 'SF-001', status: 'متوفر', tone: 'ready', icon: 'pi pi-sparkles' },
    { name: 'هيوميك أسيد سائل', category: 'محسنات التربة', code: 'SF-002', status: 'متوفر', tone: 'ready', icon: 'pi pi-sun' },
    { name: 'سماد بوتاسيوم مركز', category: 'الأسمدة المركبة', code: 'SF-003', status: 'مراجعة', tone: 'review', icon: 'pi pi-leaf' },
    { name: 'مغذيات العناصر الصغرى', category: 'المغذيات', code: 'SF-004', status: 'متوفر', tone: 'ready', icon: 'pi pi-circle-fill' },
  ];

  activeItem = 'الرئيسية';
  mobileMenuOpen = false;

  selectItem(item: string): void {
    this.activeItem = item;
    this.mobileMenuOpen = false;
  }

  toggleMenu(): void {
    this.mobileMenuOpen = !this.mobileMenuOpen;
  }
}
