import { Component, inject } from '@angular/core';
import { DemoStorage } from '../../core/services/demo-storage';
import { LanguageService } from '../../core/services/language.service';
import { AccessService } from '../../core/services/access.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';

type Role = 'admin' | 'manager' | 'editor' | 'viewer';
type Permission = { key: string; ar: string; en: string; groupAr: string; groupEn: string };
type RoleDefinition = { key: Role; ar: string; en: string; descAr: string; descEn: string; grants: string[] };

@Component({ selector: 'app-roles-page', templateUrl: './roles-page.html' })
export class RolesPage {
  readonly language = inject(LanguageService);
  private readonly storage = inject(DemoStorage);
  readonly access = inject(AccessService);
  readonly firebase = inject(FirebaseBackendService);
  readonly permissions: Permission[] = [
    { key: 'dashboard.view', ar: 'عرض لوحة التحكم', en: 'View dashboard', groupAr: 'لوحة التحكم', groupEn: 'Workspace' },
    { key: 'products.view', ar: 'عرض المنتجات', en: 'View products', groupAr: 'المنتجات', groupEn: 'Products' },
    { key: 'products.manage', ar: 'إضافة وتعديل المنتجات', en: 'Add and edit products', groupAr: 'المنتجات', groupEn: 'Products' },
    { key: 'products.delete', ar: 'حذف المنتجات', en: 'Delete products', groupAr: 'المنتجات', groupEn: 'Products' },
    { key: 'categories.manage', ar: 'إدارة الأقسام', en: 'Manage categories', groupAr: 'الأقسام', groupEn: 'Categories' },
    { key: 'requests.manage', ar: 'إدارة طلبات الأسعار', en: 'Manage quote requests', groupAr: 'طلبات الأسعار', groupEn: 'Quote requests' },
    { key: 'requests.delete', ar: 'حذف طلبات الأسعار', en: 'Delete quote requests', groupAr: 'طلبات الأسعار', groupEn: 'Quote requests' },
    { key: 'users.view', ar: 'عرض المستخدمين', en: 'View users', groupAr: 'إدارة الوصول', groupEn: 'Access control' },
    { key: 'users.manage', ar: 'إدارة المستخدمين', en: 'Manage users', groupAr: 'إدارة الوصول', groupEn: 'Access control' },
    { key: 'roles.view', ar: 'عرض الأدوار والصلاحيات', en: 'View roles and permissions', groupAr: 'إدارة الوصول', groupEn: 'Access control' },
    { key: 'roles.manage', ar: 'تعديل صلاحيات الأدوار', en: 'Manage role permissions', groupAr: 'إدارة الوصول', groupEn: 'Access control' },
    { key: 'settings.manage', ar: 'إدارة الإعدادات والبيانات', en: 'Manage settings and data', groupAr: 'الإعدادات', groupEn: 'Settings' },
  ];
  roles: RoleDefinition[] = this.storage.read('salalah-roles', this.defaultRoles());
  syncError = '';
  constructor() { void this.loadFirebaseRoles(); }
  private async loadFirebaseRoles(): Promise<void> {
    if (!this.firebase.isConfigured) return;
    try {
      const remote = await this.firebase.list<RoleDefinition>('roles');
      if (remote.length) this.roles = remote.map(({ id: _id, ...role }) => role as RoleDefinition);
      else if (this.canManage) await Promise.all(this.roles.map((role) => this.firebase.save('roles', role.key, role)));
      this.storage.write('salalah-roles', this.roles);
    } catch {
      this.syncError = this.text('تعذر تحميل الأدوار من Firebase.', 'Could not load roles from Firebase.');
    }
  }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  get canManage(): boolean { return this.access.has('roles.manage'); }
  get groups(): string[] { return [...new Set(this.permissions.map((p) => this.language.current() === 'ar' ? p.groupAr : p.groupEn))]; }
  groupPermissions(group: string): Permission[] { return this.permissions.filter((permission) => this.permissionGroup(permission) === group); }
  roleLabel(role: RoleDefinition): string { return this.text(role.ar, role.en); }
  roleDescription(role: RoleDefinition): string { return this.text(role.descAr, role.descEn); }
  permissionLabel(permission: Permission): string { return this.text(permission.ar, permission.en); }
  permissionGroup(permission: Permission): string { return this.text(permission.groupAr, permission.groupEn); }
  has(role: RoleDefinition, permission: Permission): boolean { return role.grants.includes(permission.key); }
  toggle(role: RoleDefinition, permission: Permission): void {
    if (role.key === 'admin') return;
    this.roles = this.roles.map((item) => item.key !== role.key ? item : { ...item, grants: item.grants.includes(permission.key) ? item.grants.filter((key) => key !== permission.key) : [...item.grants, permission.key] });
    this.storage.write('salalah-roles', this.roles);
    const updated = this.roles.find((item) => item.key === role.key);
    if (this.firebase.isConfigured && updated) void this.firebase.save('roles', role.key, updated).catch(() => this.syncError = this.text('تعذر حفظ الصلاحيات في Firebase.', 'Could not save permissions to Firebase.'));
  }
  reset(): void {
    this.roles = this.defaultRoles(); this.storage.write('salalah-roles', this.roles);
    if (this.firebase.isConfigured) void Promise.all(this.roles.map((role) => this.firebase.save('roles', role.key, role))).catch(() => this.syncError = this.text('تعذر استعادة الأدوار في Firebase.', 'Could not reset Firebase roles.'));
  }
  private defaultRoles(): RoleDefinition[] {
    const all = this.permissions.map((permission) => permission.key);
    return [
      { key: 'admin', ar: 'مدير النظام', en: 'Administrator', descAr: 'صلاحية كاملة لإدارة لوحة التحكم والمستخدمين.', descEn: 'Full access to the dashboard and workspace administration.', grants: all },
      { key: 'manager', ar: 'مدير', en: 'Manager', descAr: 'إدارة المنتجات والطلبات ومراجعة المستخدمين.', descEn: 'Manage products and requests, and review users.', grants: ['dashboard.view','products.view','products.manage','products.delete','categories.manage','requests.manage','requests.delete','users.view','roles.view'] },
      { key: 'editor', ar: 'محرر', en: 'Editor', descAr: 'إدارة بيانات المنتجات والأقسام والطلبات.', descEn: 'Manage catalog products, categories and requests.', grants: ['dashboard.view','products.view','products.manage','categories.manage','requests.manage'] },
      { key: 'viewer', ar: 'مشاهد', en: 'Viewer', descAr: 'عرض لوحة التحكم والبيانات فقط.', descEn: 'View the dashboard and workspace records.', grants: ['dashboard.view','products.view','roles.view'] },
    ];
  }
}
