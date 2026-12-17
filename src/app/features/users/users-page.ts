import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DemoStorage } from '../../core/services/demo-storage';
import { LanguageService } from '../../core/services/language.service';
import { AccessService } from '../../core/services/access.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';

type WorkspaceRole = 'admin' | 'manager' | 'editor' | 'viewer';
type User = { id: string; name: string; email: string; role: WorkspaceRole; active: boolean };

@Component({ selector: 'app-users-page', imports: [FormsModule, RouterLink], templateUrl: './users-page.html' })
export class UsersPage { private readonly cdr = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  private readonly storage = inject(DemoStorage);
  readonly access = inject(AccessService);
  readonly firebase = inject(FirebaseBackendService);
  users: User[] = this.storage.read<User[]>('salalah-users', []);
  loading = true;
  query = '';
  roleFilter = '';
  editorOpen = false;
  draft: User = this.blank();
  syncError = '';

  constructor() { void this.loadFirebaseUsers(); }

  private async loadFirebaseUsers(): Promise<void> {
    this.loading = true;
    try {
      this.users = this.firebase.isConfigured ? await this.firebase.list<User>('users').then((rows) => rows.map(({ id, ...user }) => ({ ...user, id }))) : this.storage.read<User[]>('salalah-users', []);
      this.storage.write('salalah-users', this.users);
      this.syncError = '';
    } catch {
      this.users = [];
      this.syncError = 'Could not load users from Firebase. Check Firestore permissions.';
    } finally { this.loading = false; this.cdr.markForCheck(); }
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
  busy = false;
  newPassword = '';
  add(): void { this.draft = this.blank(); this.newPassword = ''; this.editorOpen = true; this.syncError = ''; }
  edit(user: User): void { this.draft = { ...user }; this.newPassword = ''; this.editorOpen = true; this.syncError = ''; }
  async save(): Promise<void> {
    if (!this.draft.name.trim() || !this.draft.email.trim()) return;
    const existing = this.users.some((user) => user.id === this.draft.id);
    if (this.firebase.isConfigured && !existing && this.newPassword.length < 6) {
      this.syncError = this.text('كلمة المرور يجب أن تكون 6 أحرف على الأقل.', 'Choose a password with at least 6 characters.');
      return;
    }
    this.busy = true; this.syncError = '';
    try {
      const name = this.draft.name.trim();
      const email = this.draft.email.trim();
      let saved: User;
      if (this.firebase.isConfigured) {
        const id = existing ? this.draft.id : await this.firebase.createDashboardUser({ name, email, password: this.newPassword, role: this.draft.role });
        if (existing) await this.firebase.updateDashboardUser({ uid: id, name, email, role: this.draft.role, active: this.draft.active });
        saved = { ...this.draft, id, name, email };
      } else {
        saved = { ...this.draft, id: existing ? this.draft.id : `USR-${String(Date.now()).slice(-6)}`, name, email };
        this.persistLocal(saved, existing);
      }
      if (this.firebase.isConfigured) this.users = existing ? this.users.map((user) => user.id === saved.id ? saved : user) : [saved, ...this.users];
      this.editorOpen = false;
      this.newPassword = '';
    } catch (error) {
      this.syncError = this.text('تعذر حفظ المستخدم. تأكد من نشر وظائف Firebase وصلاحياتك.', 'Could not save the user. Check Cloud Functions deployment and your permissions.');
      console.error(error);
    } finally { this.busy = false; this.cdr.markForCheck(); }
  }
  async toggle(user: User): Promise<void> {
    this.busy = true; this.syncError = '';
    try {
      const changed = { ...user, active: !user.active };
      if (this.firebase.isConfigured) await this.firebase.updateDashboardUser({ uid: user.id, name: user.name, email: user.email, role: user.role, active: changed.active });
      this.users = this.users.map((row) => row.id === user.id ? changed : row);
      if (!this.firebase.isConfigured) this.persist();
    } catch (error) { this.syncError = this.text('تعذر تغيير حالة المستخدم.', 'Could not update user status.'); console.error(error); }
    finally { this.busy = false; this.cdr.markForCheck(); }
  }
  async remove(user: User): Promise<void> {
    const prompt = this.text(`هل تريد حذف المستخدم ${user.name}؟`, `Delete user ${user.name}?`);
    if (typeof window !== 'undefined' && window.confirm(prompt)) {
      this.busy = true; this.syncError = '';
      try {
        if (this.firebase.isConfigured) await this.firebase.deleteDashboardUser(user.id);
        this.users = this.users.filter((row) => row.id !== user.id);
        if (!this.firebase.isConfigured) this.persist();
      } catch (error) { this.syncError = this.text('تعذر حذف حساب المستخدم.', 'Could not delete the user account.'); console.error(error); }
      finally { this.busy = false; this.cdr.markForCheck(); }
    }
  }
  async resetPassword(user: User): Promise<void> {
    this.busy = true; this.syncError = '';
    try {
      await this.firebase.sendPasswordReset(user.email);
      this.syncError = this.text('تم إرسال رابط إعادة تعيين كلمة المرور إلى البريد.', 'Password reset link sent to the user email.');
    } catch (error) {
      this.syncError = this.text('تعذر إرسال رابط إعادة تعيين كلمة المرور.', 'Could not send the password reset link.');
      console.error(error);
    } finally { this.busy = false; this.cdr.markForCheck(); }
  }
  close(): void { if (!this.busy) this.editorOpen = false; }
  private persist(): void { this.storage.write('salalah-users', this.users); }
  private persistLocal(user: User, existing: boolean): void { this.users = existing ? this.users.map((row) => row.id === user.id ? user : row) : [user, ...this.users]; this.persist(); }
  private blank(): User { return { id: '', name: '', email: '', role: 'viewer', active: true }; }
}

