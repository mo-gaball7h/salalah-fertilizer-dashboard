import { Injectable, inject } from '@angular/core';
import { DemoStorage } from './demo-storage';

type RoleGrants = { key: string; grants: string[] };
type Session = { role: string };

@Injectable({ providedIn: 'root' })
export class AccessService {
  private readonly storage = inject(DemoStorage);
  private readonly defaults: Record<string, string[]> = {
    admin: ['dashboard.view','products.view','products.manage','products.delete','categories.view','categories.manage','requests.view','requests.manage','users.view','users.manage','roles.view','roles.manage','settings.view','settings.reset'],
    manager: ['dashboard.view','products.view','products.manage','products.delete','categories.view','categories.manage','requests.view','requests.manage','requests.delete','users.view','roles.view','settings.view'],
    editor: ['dashboard.view','products.view','products.manage','categories.view','categories.manage','requests.view','requests.manage'],
    viewer: ['dashboard.view','products.view','categories.view','requests.view','roles.view'],
  };
  has(permission: string): boolean {
    const session = this.storage.read<Session | null>('salalah-session', null);
    if (!session) return false;
    const stored = this.storage.read<RoleGrants[]>('salalah-roles', []);
    const role = stored.find((item) => item.key === session.role);
    return role ? role.grants.includes(permission) : (this.defaults[session.role] ?? []).includes(permission);
  }
}
