import { Routes } from '@angular/router';
export const routes: Routes = [
  { path: '', loadComponent: () => import('./features/overview/overview-page').then((page) => page.OverviewPage), title: 'الرئيسية | صلالة الخضراء' },
  { path: 'products', loadComponent: () => import('./features/products/products-page').then((page) => page.ProductsPage), title: 'المنتجات | صلالة الخضراء' },
  { path: 'categories', loadComponent: () => import('./features/categories/categories-page').then((page) => page.CategoriesPage), title: 'الأقسام | صلالة الخضراء' },
  { path: 'inquiries', loadComponent: () => import('./features/inquiries/inquiries-page').then((page) => page.InquiriesPage), title: 'طلبات الأسعار | صلالة الخضراء' },
  { path: '**', redirectTo: '' },
];
