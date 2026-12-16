import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DemoStorage } from '../../core/services/demo-storage';
import { LanguageService } from '../../core/services/language.service';
import { AccessService } from '../../core/services/access.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';

type WorkspaceRole = 'admin' | 'manager' | 'editor' | 'viewer';
type User = { id: string; name: string; email: string; role: WorkspaceRole; active: boolean };

@Component({ selector: 'app-users-page', imports: [FormsModule], templateUrl: './users-page.html' })
export class UsersPage {
  readonly language = inject(LanguageService);
  private readonly storage = inject(DemoStorage);
  readonly access = inject(AccessService);
  readonly firebase = inject(FirebaseBackendService);
  private readonly seed: User[] = [
    { id: 'USR-001', name: 'مدير النظام', email: 'admin@salalahgreen.com', role: 'admin', active: true },
    { id: 'USR-002', name: 'مدير المبيعات', email: 'sales@salalahgreen.com', role: 'manager', active: true },
    { id: 'USR-003', name: 'مسؤول المنتجات', email: 'catalog@salalahgreen.com', role: 'editor', active: true },
    { id: 'USR-004', name: 'مشاهد التقارير', email: 'viewer@salalahgreen.com', role: 'viewer', active: false },
  ];
  users: User[] = this.storage.read('salalah-users', this.seed);
  query = '';
  roleFilter = '';
  editorOpen = false;
  draft: User = this.blank();
  syncError = '';

  constructor() { void this.loadFirebaseUsers(); }

  private async loadFirebaseUsers(): Promise<void> {
    if (!this.firebase.isConfigured) return;
    try {
      const remote = await this.firebase.list<User>('users');
      this.users = remote.map(({ id, ...user }) => ({ ...user, id }));
      this.storage.write('salalah-users', this.users);
    } catch {
      this.syncError = this.text('تعذر تحميل المستخدمين من Firebase. تحقق من صلاحية قراءة قائمة المستخدمين.', 'Could not load users from Firebase. Check directory access.');
    }
  }

  get visibleUsers(): User[] {
    const term = this.query.trim().toLocaleLowerCase();
    return this.users.filter((user) => (!term || `${user.name} ${user.email} ${user.id}`.toLocaleLowerCase().includes(term)) && (!this.roleFilter || user.role === this.roleFilter));
  }
  get activeCount(): number { return this.users.filter((user) => user.active).length; }
  get inactiveCount(): number { return this.users.length - this.activeCount; }
  get roleCount(): number { return new Set(this.users.map((user) => user.role)).size; }

  roleName(role: WorkspaceRole): string {
    const ar: Record<WorkspaceRole, string> = { admin: 'مدير النظام', manager: 'مدير', editor: 'محرر', viewer: 'مشاهد' };
    const en: Record<WorkspaceRole, string> = { admin: 'Administrator', manager: 'Manager', editor: 'Editor', viewer: 'Viewer' };
    return (this.language.current() === 'ar' ? ar : en)[role];
  }

  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  get canManage(): boolean { return this.access.has('users.manage'); }
  add(): void { this.draft = this.blank(); this.editorOpen = true; }
  edit(user: User): void { this.draft = { ...user }; this.editorOpen = true; }
  save(): void {
    if (!this.draft.name.trim() || !this.draft.email.trim()) return;
    const existing = this.users.some((user) => user.id === this.draft.id);
    if (this.firebase.isConfigured && !existing && !this.draft.id.trim()) {
      this.syncError = this.text('أنشئ الحساب في Firebase Authentication أولًا، ثم أدخل UID الخاص به هنا.', 'Create the account in Firebase Authentication first, then enter its UID here.');
      return;
    }
    this.users = existing ? this.users.map((user) => user.id === this.draft.id ? { ...this.draft, name: this.draft.name.trim() } : user)
      : [{ ...this.draft, id: this.firebase.isConfigured ? this.draft.id.trim() : `USR-${String(Date.now()).slice(-6)}`, name: this.draft.name.trim() }, ...this.users];
    this.persist(); this.editorOpen = false;
    if (this.firebase.isConfigured) void this.firebase.save('users', this.draft.id.trim(), this.draft).catch(() => this.syncError = this.text('فشل حفظ ملف المستخدم في Firebase.', 'Could not save the user profile to Firebase.'));
  }
  toggle(user: User): void {
    this.users = this.users.map((row) => row.id === user.id ? { ...row, active: !row.active } : row); this.persist();
    if (this.firebase.isConfigured) void this.firebase.save('users', user.id, { ...user, active: !user.active }).catch(() => this.syncError = this.text('فشل تحديث حالة المستخدم في Firebase.', 'Could not update user status in Firebase.'));
  }
  remove(user: User): void {
    const prompt = this.text(`هل تريد حذف المستخدم ${user.name}؟`, `Delete user ${user.name}?`);
    if (typeof window !== 'undefined' && window.confirm(prompt)) {
      this.users = this.users.filter((row) => row.id !== user.id); this.persist();
      if (this.firebase.isConfigured) void this.firebase.remove('users', user.id).catch(() => this.syncError = this.text('فشل حذف ملف المستخدم من Firebase.', 'Could not delete the user profile from Firebase.'));
    }
  }
  close(): void { this.editorOpen = false; }
  private persist(): void { this.storage.write('salalah-users', this.users); }
  private blank(): User { return { id: '', name: '', email: '', role: 'viewer', active: true }; }
}
