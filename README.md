# Salalah Fertilizer Dashboard

لوحة الإدارة مشروع Angular مستقل داخل مجلد `factory`، منفصل عن موقع الشركة الموجود في `salalah-fertilizer`.

## التقنيات الأساسية

- Angular 21 وTypeScript
- PrimeNG وPrimeIcons وPrimeFlex لواجهة الإدارة
- Chart.js للرسوم البيانية
- Firebase Authentication لتسجيل دخول الإدارة
- Cloud Firestore للمنتجات والأقسام والطلبات
- Firebase Storage لصور المنتجات عند تفعيل المشروع وإعداد خطة Firebase المناسبة
- Firebase CLI لقواعد الأمان والمحاكاة المحلية

## تنظيم التطبيق

- `src/app/core`: إعداد Firebase وتسجيل الدخول والحراس والخدمات العامة
- `src/app/layout`: إطار لوحة التحكم والقائمة الجانبية والرأس
- `src/app/features/overview`: ملخص مؤشرات الإدارة
- `src/app/features/products`: إدارة المنتجات
- `src/app/features/categories`: إدارة الأقسام
- `src/app/features/inquiries`: استفسارات العملاء، تُضاف عند تجهيز مصدر البيانات
- `src/app/shared`: مكونات ونماذج وأدوات مشتركة
- `firebase`: قواعد Firestore وStorage وإعدادات Firebase CLI

## التشغيل

```powershell
npm.cmd start
```

إنشاء مشروع Firebase وربط بيانات التطبيق سيأتي في خطوة مستقلة؛ لا توجد مفاتيح مشروع أو بيانات سرية مضافة حاليًا.
