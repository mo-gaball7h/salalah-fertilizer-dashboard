import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RouterLink } from '@angular/router';
import { DemoStorage } from '../../core/services/demo-storage';
import { LanguageService } from '../../core/services/language.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';

@Component({ selector: 'app-login-page', imports: [FormsModule, RouterLink], templateUrl: './login-page.html' })
export class LoginPage { private readonly cdr = inject(ChangeDetectorRef);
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
        if (!profile || profile.active !== true || !profile.role) {
          await this.firebase.signOut();
          this.error = this.text('الحساب غير مضاف أو غير مفعل للمستخدمين.', 'This account is not active in the user directory.');
          return;
        }
        const roles = await this.firebase.list<{ key: string; grants: string[]; ar: string; en: string; descAr: string; descEn: string }>('roles');
        if (roles.length) this.storage.write('salalah-roles', roles.map(({ id: _id, ...role }) => role));
        this.storage.write('salalah-session', { uid: authenticated.uid, username: authenticated.email, name: profile.name || authenticated.displayName || authenticated.email || '', role: profile.role });
        await this.router.navigateByUrl('/');
      } catch {
        this.error = this.text('تعذر تسجيل الدخول. تحقق من بيانات الحساب وإعدادات Firebase.', 'Sign in failed. Check your account and Firebase setup.');
      } finally { this.cdr.markForCheck(); }
      return;
    }
    this.error = this.text('فعّل Firebase Authentication لإضافة حساباتك.', 'Enable Firebase Authentication to sign in with your accounts.');
    this.cdr.markForCheck();
  }

  async requestPasswordReset(): Promise<void> {
    this.error = ''; this.resetSent = false;
    if (!this.username.trim()) { this.error = this.text('اكتب بريدك الإلكتروني أولاً.', 'Enter your account email first.'); this.cdr.markForCheck(); return; }
    try { await this.firebase.sendPasswordReset(this.username.trim()); this.resetSent = true; }
    catch { this.error = this.text('تعذر إرسال رابط الاستعادة. تحقق من البريد وإعدادات Firebase.', 'Could not send the reset link. Check the email and Firebase setup.'); }
    finally { this.cdr.markForCheck(); }
  }
}
