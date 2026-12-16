import { CanActivateFn, Routes } from '@angular/router';
import { inject } from '@angular/core';
import { DemoStorage } from './core/services/demo-storage';
import { Router } from '@angular/router';
import { AccessService } from './core/services/access.service';
import { firebaseConfigured } from '../environments/environment';
const signedIn: CanActivateFn = (route) => {
  const router = inject(Router);
  const storage = inject(DemoStorage);
  const session = storage.read<{ uid?: string } | null>('salalah-session', null);
  if (!session || (firebaseConfigured && !session.uid)) {
    storage.write('salalah-session', null);
    return router.parseUrl('/login');
  }
  const permission = route.data['permission'] as string | undefined;
  return !permission || inject(AccessService).has(permission) ? true : router.parseUrl('/');
};
export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./features/auth/login-page').then((page) => page.LoginPage) },
  { path: '', canActivate: [signedIn], data: { permission: 'dashboard.view' }, loadComponent: () => import('./features/overview/overview-page').then((page) => page.OverviewPage) },
  { path: 'products', canActivate: [signedIn], data: { permission: 'products.view' }, loadComponent: () => import('./features/products/products-page').then((page) => page.ProductsPage) },
  { path: 'categories', canActivate: [signedIn], data: { permission: 'categories.view' }, loadComponent: () => import('./features/categories/categories-page').then((page) => page.CategoriesPage) },
  { path: 'warehouses', canActivate: [signedIn], data: { permission: 'warehouses.view' }, loadComponent: () => import('./features/warehouses/warehouses-page').then((page) => page.WarehousesPage) },
  { path: 'stock-movements', canActivate: [signedIn], data: { permission: 'inventory.view' }, loadComponent: () => import('./features/stock-movements/stock-movements-page').then((page) => page.StockMovementsPage) },
  { path: 'stock-alerts', canActivate: [signedIn], data: { permission: 'inventory.view' }, loadComponent: () => import('./features/stock-alerts/stock-alerts-page').then((page) => page.StockAlertsPage) },
  { path: 'production', canActivate: [signedIn], data: { permission: 'production.view' }, loadComponent: () => import('./features/production/production-page').then((page) => page.ProductionPage) },
  { path: 'batches', canActivate: [signedIn], data: { permission: 'batches.view' }, loadComponent: () => import('./features/batches/batches-page').then((page) => page.BatchesPage) },
  { path: 'quality', canActivate: [signedIn], data: { permission: 'quality.view' }, loadComponent: () => import('./features/quality/quality-page').then((page) => page.QualityPage) },
  { path: 'purchases', canActivate: [signedIn], data: { permission: 'purchases.view' }, loadComponent: () => import('./features/purchases/purchases-page').then((page) => page.PurchasesPage) },
  { path: 'orders', canActivate: [signedIn], data: { permission: 'orders.view' }, loadComponent: () => import('./features/orders/orders-page').then((page) => page.OrdersPage) },
  { path: 'customers', canActivate: [signedIn], data: { permission: 'customers.view' }, loadComponent: () => import('./features/customers/customers-page').then((page) => page.CustomersPage) },
  { path: 'reports', canActivate: [signedIn], data: { permission: 'reports.view' }, loadComponent: () => import('./features/reports/reports-page').then((page) => page.ReportsPage) },
  { path: 'audit', canActivate: [signedIn], data: { permission: 'audit.view' }, loadComponent: () => import('./features/audit/audit-page').then((page) => page.AuditPage) },
  { path: 'inquiries', canActivate: [signedIn], data: { permission: 'requests.view' }, loadComponent: () => import('./features/inquiries/inquiries-page').then((page) => page.InquiriesPage) },
  { path: 'users', canActivate: [signedIn], data: { permission: 'users.view' }, loadComponent: () => import('./features/users/users-page').then((page) => page.UsersPage) },
  { path: 'roles', canActivate: [signedIn], data: { permission: 'roles.view' }, loadComponent: () => import('./features/roles/roles-page').then((page) => page.RolesPage) },
  { path: 'settings', canActivate: [signedIn], data: { permission: 'settings.view' }, loadComponent: () => import('./features/settings/settings-page').then((page) => page.SettingsPage) },
  { path: '**', redirectTo: '' },
];
