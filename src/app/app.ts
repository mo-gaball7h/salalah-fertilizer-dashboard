import { Component, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DemoStorage } from './core/services/demo-storage';
import { LanguageService } from './core/services/language.service';
import { AccessService } from './core/services/access.service';
import { FirebaseBackendService } from './core/services/firebase-backend.service';

type NavItem = { key: string; icon: string; path: string; exact?: boolean; badge?: string; permission?: string };

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
})
export class App {
  navItems: NavItem[] = [
    { key: 'dashboard', icon: 'pi pi-home', path: '/', exact: true },
    { key: 'products', icon: 'pi pi-box', path: '/products', badge: '12' },
    { key: 'categories', icon: 'pi pi-th-large', path: '/categories' },
    { key: 'warehouses', icon: 'pi pi-building', path: '/warehouses', permission: 'warehouses.view' },
    { key: 'stockMovements', icon: 'pi pi-sync', path: '/stock-movements', permission: 'inventory.view' },
    { key: 'stockAlerts', icon: 'pi pi-bell', path: '/stock-alerts', permission: 'inventory.view' },
    { key: 'production', icon: 'pi pi-cog', path: '/production', permission: 'production.view' },
    { key: 'batches', icon: 'pi pi-tag', path: '/batches', permission: 'batches.view' },
    { key: 'quality', icon: 'pi pi-check-circle', path: '/quality', permission: 'quality.view' },
    { key: 'purchases', icon: 'pi pi-shopping-bag', path: '/purchases', permission: 'purchases.view' },
    { key: 'orders', icon: 'pi pi-truck', path: '/orders', permission: 'orders.view' },
    { key: 'customers', icon: 'pi pi-users', path: '/customers', permission: 'customers.view' },
    { key: 'reports', icon: 'pi pi-chart-bar', path: '/reports', permission: 'reports.view' },
    { key: 'audit', icon: 'pi pi-history', path: '/audit', permission: 'audit.view' },
    { key: 'requests', icon: 'pi pi-inbox', path: '/inquiries', badge: '2' },
    { key: 'users', icon: 'pi pi-users', path: '/users', permission: 'users.view' },
    { key: 'roles', icon: 'pi pi-shield', path: '/roles', permission: 'roles.view' },
    { key: 'settings', icon: 'pi pi-cog', path: '/settings', permission: 'settings.view' },
  ];

  mobileMenuOpen = false;
  profileMenuOpen = false;
  private readonly demoStorage = inject(DemoStorage);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly access = inject(AccessService);
  private readonly firebase = inject(FirebaseBackendService);
  readonly language = inject(LanguageService);
  isDarkMode = this.demoStorage.read<'light' | 'dark'>('salalah-theme', 'light') === 'dark';

  get today(): string { return this.language.formatToday(); }
  get currentUser(): { name: string; role: string } | null { return this.demoStorage.read('salalah-session', null); }
  get visibleNavItems(): NavItem[] { return this.navItems.filter((item) => !item.permission || this.access.has(item.permission)); }
  hasAccess(permission: string): boolean { return this.access.has(permission); }
  get userRoleName(): string {
    const role = this.currentUser?.role;
    const names: Record<string, [string, string]> = { admin: ['مدير النظام', 'Administrator'], manager: ['مدير', 'Manager'], editor: ['محرر', 'Editor'], viewer: ['مشاهد', 'Viewer'] };
    return role ? (this.language.current() === 'ar' ? names[role]?.[0] : names[role]?.[1]) ?? role : this.language.t('administrator');
  }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }

  constructor() {
    this.applyTheme();
    this.refreshBadges();
  }

  toggleTheme(): void {
    this.isDarkMode = !this.isDarkMode;
    this.demoStorage.write('salalah-theme', this.isDarkMode ? 'dark' : 'light');
    this.applyTheme();
  }

  private applyTheme(): void {
    this.document.documentElement.dataset['theme'] = this.isDarkMode ? 'dark' : 'light';
  }

  refreshBadges(): void {
    const inquiries = this.demoStorage.read<{ status: string }[]>('salalah-inquiries', []);
    if (!inquiries.length) return;
    const newCount = inquiries.filter((inquiry) => inquiry.status === 'جديد').length;
    this.navItems = this.navItems.map((item) => item.path === '/inquiries' ? { ...item, badge: String(newCount) } : item);
  }

  onPageActivate(): void {
    this.language.setPage(this.router.url);
    this.refreshBadges();
  }

  closeMenu(): void {
    this.mobileMenuOpen = false;
    this.profileMenuOpen = false;
  }

  toggleMenu(): void {
    this.mobileMenuOpen = !this.mobileMenuOpen;
  }

  async logout(): Promise<void> {
    await this.firebase.signOut();
    this.demoStorage.write('salalah-session', null);
    this.profileMenuOpen = false;
    await this.router.navigateByUrl('/login');
  }
}
