import { CanActivateFn, Routes } from '@angular/router';
import { inject } from '@angular/core';
import { DemoStorage } from './core/services/demo-storage';
import { Router } from '@angular/router';
import { AccessService } from './core/services/access.service';
import { FirebaseBackendService } from './core/services/firebase-backend.service';
import { firebaseConfigured } from '../environments/environment';
const signedIn: CanActivateFn = async (route) => {
  const router = inject(Router);
  const storage = inject(DemoStorage);
  const firebase = inject(FirebaseBackendService);
  const access = inject(AccessService);
  let session = storage.read<{ uid?: string; username?: string; name?: string; role?: string } | null>('salalah-session', null);
  if (firebaseConfigured) {
    try {
      const profile = await firebase.authenticatedProfile();
      if (!profile) throw new Error('No active Firebase profile.');
      session = { uid: profile.uid, username: profile.email ?? undefined, name: profile.name ?? profile.email ?? undefined, role: profile.role };
      storage.write('salalah-session', session);
    } catch {
      storage.write('salalah-session', null);
      return router.parseUrl('/login');
    }
  }
  if (!session || (firebaseConfigured && !session.uid)) {
    storage.write('salalah-session', null);
    return router.parseUrl('/login');
  }
  const permission = route.data['permission'] as string | undefined;
  return !permission || access.has(permission) ? true : router.parseUrl('/');
};
export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./features/auth/login-page').then((page) => page.LoginPage) },
  { path: '', canActivate: [signedIn], data: { permission: 'dashboard.view' }, loadComponent: () => import('./features/overview/overview-page').then((page) => page.OverviewPage) },
  { path: 'products', canActivate: [signedIn], data: { permission: 'products.view' }, loadComponent: () => import('./features/products/products-page').then((page) => page.ProductsPage) },
  { path: 'raw-materials', canActivate: [signedIn], data: { permission: 'products.view' }, loadComponent: () => import('./features/raw-materials/raw-materials-page').then((page) => page.RawMaterialsPage) },
  { path: 'boms', redirectTo: 'production', pathMatch: 'full' },
  { path: 'production-lines', redirectTo: 'production', pathMatch: 'full' },
  { path: 'stocktakes', redirectTo: 'warehouses', pathMatch: 'full' },
  { path: 'transfers', redirectTo: 'stock-movements', pathMatch: 'full' },
  { path: 'maintenance', redirectTo: 'production', pathMatch: 'full' },
  { path: 'employees', redirectTo: 'users', pathMatch: 'full' },
  { path: 'approvals', redirectTo: 'production', pathMatch: 'full' },
  { path: 'notifications', redirectTo: '', pathMatch: 'full' },
  { path: 'documents', redirectTo: 'products', pathMatch: 'full' },
  { path: 'categories', canActivate: [signedIn], data: { permission: 'categories.view' }, loadComponent: () => import('./features/categories/categories-page').then((page) => page.CategoriesPage) },
  { path: 'warehouses', canActivate: [signedIn], data: { permission: 'warehouses.view' }, loadComponent: () => import('./features/warehouses/warehouses-page').then((page) => page.WarehousesPage) },
  { path: 'stock-movements', canActivate: [signedIn], data: { permission: 'inventory.view' }, loadComponent: () => import('./features/stock-movements/stock-movements-page').then((page) => page.StockMovementsPage) },
  { path: 'stock-alerts', canActivate: [signedIn], data: { permission: 'inventory.view' }, loadComponent: () => import('./features/stock-alerts/stock-alerts-page').then((page) => page.StockAlertsPage) },
  { path: 'production', canActivate: [signedIn], data: { permission: 'production.view' }, loadComponent: () => import('./features/production/production-page').then((page) => page.ProductionPage) },
  { path: 'batches', canActivate: [signedIn], data: { permission: 'batches.view' }, loadComponent: () => import('./features/batches/batches-page').then((page) => page.BatchesPage) },
  { path: 'quality', canActivate: [signedIn], data: { permission: 'quality.view' }, loadComponent: () => import('./features/quality/quality-page').then((page) => page.QualityPage) },
  { path: 'purchases', canActivate: [signedIn], data: { permission: 'purchases.view' }, loadComponent: () => import('./features/purchases/purchases-page').then((page) => page.PurchasesPage) },
  { path: 'orders', canActivate: [signedIn], data: { permission: 'orders.view' }, loadComponent: () => import('./features/orders/orders-page').then((page) => page.OrdersPage) },
  { path: 'customers', redirectTo: 'orders', pathMatch: 'full' },
  { path: 'reports', canActivate: [signedIn], data: { permission: 'reports.view' }, loadComponent: () => import('./features/reports/reports-page').then((page) => page.ReportsPage) },
  { path: 'audit', canActivate: [signedIn], data: { permission: 'audit.view' }, loadComponent: () => import('./features/audit/audit-page').then((page) => page.AuditPage) },
  { path: 'inquiries', canActivate: [signedIn], data: { permission: 'requests.view' }, loadComponent: () => import('./features/inquiries/inquiries-page').then((page) => page.InquiriesPage) },
  { path: 'users', canActivate: [signedIn], data: { permission: 'users.view' }, loadComponent: () => import('./features/users/users-page').then((page) => page.UsersPage) },
  { path: 'roles', canActivate: [signedIn], data: { permission: 'roles.view' }, loadComponent: () => import('./features/roles/roles-page').then((page) => page.RolesPage) },
  { path: 'settings', canActivate: [signedIn], data: { permission: 'settings.view' }, loadComponent: () => import('./features/settings/settings-page').then((page) => page.SettingsPage) },
  { path: '**', redirectTo: '' },
];
