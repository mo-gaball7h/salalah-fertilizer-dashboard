import { Routes } from '@angular/router';
import { OverviewPage } from './features/overview/overview-page';
import { ProductsPage } from './features/products/products-page';
import { CategoriesPage } from './features/categories/categories-page';
import { InquiriesPage } from './features/inquiries/inquiries-page';

export const routes: Routes = [
  { path: '', component: OverviewPage, title: 'الرئيسية | صلالة الخضراء' },
  { path: 'products', component: ProductsPage, title: 'المنتجات | صلالة الخضراء' },
  { path: 'categories', component: CategoriesPage, title: 'الأقسام | صلالة الخضراء' },
  { path: 'inquiries', component: InquiriesPage, title: 'طلبات الأسعار | صلالة الخضراء' },
  { path: '**', redirectTo: '' },
];
