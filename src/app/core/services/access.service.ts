import { Injectable, inject } from '@angular/core';
import { DemoStorage } from './demo-storage';

type RoleGrants = { key: string; grants: string[] };
type Session = { role: string };
const allFactoryPermissions = ['warehouses.view','warehouses.manage','inventory.view','inventory.manage','inventory.transfer.approve','stocktakes.approve','production.view','production.manage','production.approve','boms.approve','purchases.view','purchases.manage','purchases.approve','orders.view','orders.manage','customers.view','customers.manage','quality.view','quality.manage','batches.view','reports.view','audit.view','approvals.view','approvals.manage','notifications.view','notifications.manage','documents.view','documents.manage'];

@Injectable({ providedIn: 'root' })
export class AccessService {
  private readonly storage = inject(DemoStorage);
  private readonly defaults: Record<string, string[]> = {
    admin: ['dashboard.view','products.view','products.manage','products.delete','categories.view','categories.manage','requests.view','requests.manage','users.view','users.manage','roles.view','roles.manage','settings.view','settings.reset', ...allFactoryPermissions],
    manager: ['dashboard.view','products.view','products.manage','products.delete','categories.view','categories.manage','requests.view','requests.manage','requests.delete','users.view','roles.view','settings.view', ...allFactoryPermissions],
    editor: ['dashboard.view','products.view','products.manage','categories.view','categories.manage','requests.view','requests.manage','warehouses.view','inventory.view','production.view','production.manage','batches.view','quality.view'],
    viewer: ['dashboard.view','products.view','categories.view','requests.view','roles.view','warehouses.view','inventory.view','production.view','purchases.view','orders.view','customers.view','quality.view','batches.view','reports.view'],
  };
  has(permission: string): boolean {
    const session = this.storage.read<Session | null>('salalah-session', null);
    if (!session) return false;
    const stored = this.storage.read<RoleGrants[]>('salalah-roles', []);
    const role = stored.find((item) => item.key === session.role);
    return role ? role.grants.includes(permission) : (this.defaults[session.role] ?? []).includes(permission);
  }
}
