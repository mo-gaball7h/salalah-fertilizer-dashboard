import { Component, inject } from '@angular/core';
import { LanguageService } from '../../core/services/language.service';
import { AccessService } from '../../core/services/access.service';

@Component({ selector: 'app-settings-page', templateUrl: './settings-page.html' })
export class SettingsPage {
  readonly language = inject(LanguageService);
  readonly access = inject(AccessService);
  get canReset(): boolean { return this.access.has('settings.reset'); }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  resetDemo(): void {
    const prompt = this.text('سيتم حذف تغييرات العرض وإعادة المنتجات والطلبات والمستخدمين والصلاحيات إلى بياناتها الافتراضية. هل تريد المتابعة؟', 'This removes demo changes and restores the default products, requests, users and permissions. Continue?');
    if (typeof window === 'undefined' || !window.confirm(prompt)) return;
    for (const key of ['salalah-products','salalah-categories','salalah-category-names','salalah-inquiries','salalah-users','salalah-roles']) window.localStorage.removeItem(key);
    window.location.reload();
  }
}
