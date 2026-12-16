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

## ربط Firebase

1. أنشئ Firebase project وأضف Web App من إعدادات المشروع.
2. فعّل **Authentication → Email/Password** وأنشئ Cloud Firestore.
3. انسخ إعدادات الويب إلى `src/environments/environment.ts`.
4. أنشئ أول حساب إداري من Authentication، ثم أنشئ في Firestore مستندًا في `users` بمعرّف UID نفسه، وحقول `name`, `email`, `role: "admin"`, `active: true`.
5. اختر المشروع ثم انشر قواعد Firestore:

```powershell
firebase use --add
firebase deploy --only firestore:rules
```

بعد تسجيل دخول المسؤول، افتح صفحة **الأدوار والصلاحيات** مرة واحدة لإنشاء الأدوار الافتراضية. عند أول اتصال، ينقل التطبيق بيانات العرض المحلية الحالية إلى Firestore إذا كانت المجموعات فارغة؛ وبعدها تصبح بيانات Firestore هي المصدر المعروض.

إضافة حساب Auth جديد تتم من Firebase Console أو من خادم موثوق، لأن تطبيق المتصفح لا ينشئ حسابات إدارية نيابة عن مستخدم آخر. بعد إنشائه، أضف ملفه من صفحة المستخدمين باستخدام UID. لا تضع مفاتيح Admin SDK أو service-account في تطبيق Angular.

قواعد `firebase/firestore.rules` تستخدم دور المستخدم وصلاحياته المخزنة في `roles`. راجعها قبل نشرها وتأكد من إعداد أول مستخدم إداري كما هو موضح أعلاه؛ لا تستخدم قواعد تسمح بالقراءة أو الكتابة العامة.

## تنظيم التطبيق

- `src/app/core`: إعداد Firebase وتسجيل الدخول والحراس وخدمات البيانات العامة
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

لا توجد بيانات مشروع Firebase مضافة بعد. إلى أن تُملأ إعدادات Web App، يعمل التطبيق بحسابات وبيانات معاينة محلية.
