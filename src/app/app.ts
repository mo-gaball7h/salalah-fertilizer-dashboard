import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DemoStorage } from './core/services/demo-storage';

type NavItem = { label: string; icon: string; path: string; exact?: boolean; badge?: string };

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
})
export class App {
  navItems: NavItem[] = [
    { label: 'الرئيسية', icon: 'pi pi-home', path: '/', exact: true },
    { label: 'المنتجات', icon: 'pi pi-box', path: '/products', badge: '12' },
    { label: 'الأقسام', icon: 'pi pi-th-large', path: '/categories' },
    { label: 'طلبات الأسعار', icon: 'pi pi-inbox', path: '/inquiries', badge: '2' },
  ];

  mobileMenuOpen = false;
  readonly today = new Intl.DateTimeFormat('ar', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  private readonly demoStorage = inject(DemoStorage);

  constructor() { this.refreshBadges(); }

  refreshBadges(): void {
    const inquiries = this.demoStorage.read<{ status: string }[]>('salalah-inquiries', []);
    if (!inquiries.length) return;
    const newCount = inquiries.filter((inquiry) => inquiry.status === 'جديد').length;
    this.navItems = this.navItems.map((item) => item.path === '/inquiries' ? { ...item, badge: String(newCount) } : item);
  }

  closeMenu(): void {
    this.mobileMenuOpen = false;
  }

  toggleMenu(): void {
    this.mobileMenuOpen = !this.mobileMenuOpen;
  }
}
