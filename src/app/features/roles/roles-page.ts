import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { DemoStorage } from '../../core/services/demo-storage';
import { LanguageService } from '../../core/services/language.service';
import { AccessService } from '../../core/services/access.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';

type Role = 'admin' | 'manager' | 'editor' | 'viewer';
type Permission = { key: string; ar: string; en: string; groupAr: string; groupEn: string };
type RoleDefinition = { key: Role; ar: string; en: string; descAr: string; descEn: string; grants: string[] };

@Component({ selector: 'app-roles-page', templateUrl: './roles-page.html' })
export class RolesPage { private readonly cdr = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  private readonly storage = inject(DemoStorage);
  readonly access = inject(AccessService);
  readonly firebase = inject(FirebaseBackendService);
  private readonly basePermissions: Permission[] = [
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
  private readonly factoryPermissions: Permission[] = [
    ['warehouses.view','عرض المخازن','View warehouses','المخازن والمخزون','Warehouses and inventory'], ['warehouses.manage','إدارة المخازن','Manage warehouses','المخازن والمخزون','Warehouses and inventory'],
    ['inventory.view','عرض المخزون والحركات','View inventory and movements','المخازن والمخزون','Warehouses and inventory'], ['inventory.manage','تسجيل حركات المخزون','Record inventory movements','المخازن والمخزون','Warehouses and inventory'],
    ['production.view','عرض الإنتاج','View production','الإنتاج والجودة','Production and quality'], ['production.manage','إدارة الإنتاج','Manage production','الإنتاج والجودة','Production and quality'], ['production.approve','اعتماد أوامر الإنتاج','Approve production orders','الإنتاج والجودة','Production and quality'], ['boms.approve','اعتماد تركيبات الإنتاج','Approve recipes','الإنتاج والجودة','Production and quality'], ['batches.view','عرض التشغيلات','View batches','الإنتاج والجودة','Production and quality'],
    ['quality.view','عرض الجودة','View quality records','الإنتاج والجودة','Production and quality'], ['quality.manage','إدارة فحوص الجودة','Manage quality tests','الإنتاج والجودة','Production and quality'],
    ['purchases.view','عرض المشتريات والموردين','View purchases and suppliers','المشتريات','Purchasing'], ['purchases.manage','إدارة المشتريات والموردين','Manage purchases and suppliers','المشتريات','Purchasing'],
    ['orders.view','عرض الطلبات','View orders','الطلبات والعملاء','Orders and customers'], ['orders.manage','إدارة الطلبات','Manage orders','الطلبات والعملاء','Orders and customers'], ['customers.view','عرض العملاء','View customers','الطلبات والعملاء','Orders and customers'], ['customers.manage','إدارة العملاء','Manage customers','الطلبات والعملاء','Orders and customers'], ['reports.view','عرض التقارير التشغيلية','View operational reports','التقارير والسجل','Reports and audit log'], ['audit.view','عرض سجل النشاط','View activity log','التقارير والسجل','Reports and audit log'],
  ].map(([key, ar, en, groupAr, groupEn]) => ({ key, ar, en, groupAr, groupEn }));
  get permissions(): Permission[] { return [...this.basePermissions, ...this.factoryPermissions, ...[
    ['inventory.transfer.approve','اعتماد تحويلات المخزون','Approve stock transfers','المخازن والمخزون','Warehouses and inventory'],
    ['stocktakes.approve','اعتماد تسويات الجرد','Approve stock adjustments','المخازن والمخزون','Warehouses and inventory'],
    ['purchases.approve','Approve supply requests','Approve supply requests','Purchasing','Purchasing'],
    ['approvals.view','عرض الموافقات','View approvals','الموافقات','Approvals'], ['approvals.manage','إدارة الموافقات','Manage approvals','الموافقات','Approvals'],
    ['notifications.view','عرض الإشعارات','View notifications','الإشعارات','Notifications'], ['notifications.manage','إدارة الإشعارات','Manage notifications','الإشعارات','Notifications'],
    ['documents.view','عرض المستندات','View documents','المستندات','Documents'], ['documents.manage','إدارة المستندات','Manage documents','المستندات','Documents'],
  ].map(([key, ar, en, groupAr, groupEn]) => ({ key, ar, en, groupAr, groupEn }))]; }
  roles: RoleDefinition[] = this.storage.read('salalah-roles', this.defaultRoles());
  syncError = '';
  constructor() { void this.loadFirebaseRoles(); }
  private async loadFirebaseRoles(): Promise<void> {
    if (!this.firebase.isConfigured) { this.cdr.markForCheck(); return; }
    try {
      const remote = await this.firebase.list<RoleDefinition>('roles');
      if (remote.length) {
        const defaults = this.defaultRoles();
        this.roles = remote.map(({ id: _id, ...role }) => {
          const current = role as RoleDefinition & { factoryPermissionsVersion?: number };
          const fallback = defaults.find((item) => item.key === current.key);
          if (fallback && (current.factoryPermissionsVersion ?? 0) < 6) {
            const factoryKeys = [...this.factoryPermissions.map((permission) => permission.key), 'boms.approve','stocktakes.approve','inventory.transfer.approve','approvals.view','approvals.manage','notifications.view','notifications.manage','documents.view','documents.manage','purchases.approve','production.approve'];
            current.grants = [...new Set([...current.grants, ...fallback.grants.filter((key) => factoryKeys.includes(key))])];
            current.factoryPermissionsVersion = 6;
            if (this.canManage) void this.firebase.save('roles', current.key, current);
          }
          return current;
        });
      } else if (this.canManage) await Promise.all(this.roles.map((role) => this.firebase.save('roles', role.key, role)));
      this.storage.write('salalah-roles', this.roles);
    } catch { this.syncError = this.text('تعذر تحميل الأدوار من Firebase.', 'Could not load roles from Firebase.'); }
    finally { this.cdr.markForCheck(); }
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
      { key: 'manager', ar: 'مدير', en: 'Manager', descAr: 'إدارة عمليات المصنع.', descEn: 'Manage factory operations.', grants: ['dashboard.view','products.view','products.manage','products.delete','categories.manage','requests.manage','requests.delete','users.view','roles.view','purchases.approve', ...this.factoryPermissions.map((permission) => permission.key)] },
      { key: 'editor', ar: 'محرر', en: 'Editor', descAr: 'إدارة العمليات اليومية.', descEn: 'Manage day-to-day factory operations.', grants: ['dashboard.view','products.view','products.manage','categories.manage','requests.manage','warehouses.view','inventory.view','inventory.manage','production.view','production.manage','batches.view','quality.view','quality.manage','purchases.view','purchases.manage','orders.view','orders.manage','customers.view','customers.manage','reports.view'] },
      { key: 'viewer', ar: 'مشاهد', en: 'Viewer', descAr: 'عرض البيانات التشغيلية.', descEn: 'View operational data.', grants: ['dashboard.view','products.view','roles.view','warehouses.view','inventory.view','production.view','purchases.view','orders.view','customers.view','quality.view','batches.view','reports.view'] },
    ];
  }
}
