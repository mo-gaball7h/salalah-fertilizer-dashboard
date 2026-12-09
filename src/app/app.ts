import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
})
export class App {
  readonly navItems = [
    { label: 'الرئيسية', icon: 'pi pi-home', path: '/', exact: true },
    { label: 'المنتجات', icon: 'pi pi-box', path: '/products', badge: '12' },
    { label: 'الأقسام', icon: 'pi pi-th-large', path: '/categories' },
    { label: 'طلبات الأسعار', icon: 'pi pi-inbox', path: '/inquiries', badge: '2' },
  ];

  mobileMenuOpen = false;
  readonly today = new Intl.DateTimeFormat('ar', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

  closeMenu(): void {
    this.mobileMenuOpen = false;
  }

  toggleMenu(): void {
    this.mobileMenuOpen = !this.mobileMenuOpen;
  }
}
