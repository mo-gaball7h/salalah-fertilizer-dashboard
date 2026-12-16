import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RouterLink } from '@angular/router';
import { DemoStorage } from '../../core/services/demo-storage';
import { LanguageService } from '../../core/services/language.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';

@Component({ selector: 'app-login-page', imports: [FormsModule, RouterLink], templateUrl: './login-page.html' })
export class LoginPage {
  readonly language = inject(LanguageService);
  private readonly storage = inject(DemoStorage);
  private readonly router = inject(Router);
  readonly firebase = inject(FirebaseBackendService);
  username = '';
  password = '';
  error = '';
  showPassword = false;
  showRecovery = false;
  resetSent = false;
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  async signIn(): Promise<void> {
    this.error = '';
    if (this.firebase.isConfigured) {
      try {
        const authenticated = await this.firebase.signIn(this.username.trim(), this.password);
        const profile = await this.firebase.get<{ name?: string; role?: string; active?: boolean }>('users', authenticated.uid);
        if (!profile || profile.active === false || !profile.role) {
          await this.firebase.signOut();
          this.error = this.text('الحساب غير مضاف أو غير مفعّل في قائمة المستخدمين.', 'This account has no active user profile. Ask an administrator to add it.');
          return;
        }
        const roles = await this.firebase.list<{ key: string; grants: string[]; ar: string; en: string; descAr: string; descEn: string }>('roles');
        if (roles.length) this.storage.write('salalah-roles', roles.map(({ id: _id, ...role }) => role));
        this.storage.write('salalah-session', { uid: authenticated.uid, username: authenticated.email, name: profile.name || authenticated.displayName || authenticated.email || '', role: profile.role });
        await this.router.navigateByUrl('/');
      } catch {
        this.error = this.text('تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور وإعدادات Firebase.', 'Sign in failed. Check your email, password and Firebase setup.');
      }
      return;
    }
    const accounts: Record<string, { password: string; name: string; role: string }> = {
      admin: { password: '123456', name: 'مدير النظام', role: 'admin' },
      manager: { password: '123456', name: 'مدير المبيعات', role: 'manager' },
      editor: { password: '123456', name: 'مسؤول المنتجات', role: 'editor' },
      viewer: { password: '123456', name: 'مشاهد التقارير', role: 'viewer' },
    };
    const account = accounts[this.username.trim().toLowerCase()];
    if (!account || account.password !== this.password) { this.error = this.text('اسم المستخدم أو كلمة المرور غير صحيحة.', 'Incorrect username or password.'); return; }
    this.storage.write('salalah-session', { username: this.username.trim(), name: account.name, role: account.role });
    this.router.navigateByUrl('/');
  }

  async requestPasswordReset(): Promise<void> {
    this.error = '';
    this.resetSent = false;
    if (!this.username.trim()) {
      this.error = this.text('اكتب بريدك الإلكتروني أولًا.', 'Enter your email address first.');
      return;
    }
    try {
      await this.firebase.sendPasswordReset(this.username.trim());
      this.resetSent = true;
    } catch {
      this.error = this.text('تعذر إرسال رابط الاستعادة. تحقق من البريد وإعداد Firebase.', 'Could not send the reset link. Check the email and Firebase setup.');
    }
  }
}
