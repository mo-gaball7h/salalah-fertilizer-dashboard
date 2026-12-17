import { Component, inject } from '@angular/core';
import { LanguageService } from '../../core/services/language.service';
import { AccessService } from '../../core/services/access.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';

@Component({ selector: 'app-settings-page', templateUrl: './settings-page.html' })
export class SettingsPage {
  readonly language = inject(LanguageService);
  readonly access = inject(AccessService);
  readonly firebase = inject(FirebaseBackendService);
  get canReset(): boolean { return this.access.has('settings.reset'); }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  setLanguage(value: 'ar' | 'en'): void { this.language.set(value); }
  resetDemo(): void {
    if (this.firebase.isConfigured || !this.canReset) return;
    const prompt = this.text('سيتم حذف تغييرات العرض وإعادة المنتجات والطلبات والمستخدمين والصلاحيات إلى بياناتها الافتراضية. هل تريد المتابعة؟', 'This removes demo changes and restores the default products, requests, users and permissions. Continue?');
    if (typeof window === 'undefined' || !window.confirm(prompt)) return;
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith('factory-') || ['salalah-products', 'salalah-categories', 'salalah-category-names', 'salalah-inquiries', 'salalah-users', 'salalah-roles'].includes(key)) {
        window.localStorage.removeItem(key);
      }
    }
    window.location.reload();
  }
}
