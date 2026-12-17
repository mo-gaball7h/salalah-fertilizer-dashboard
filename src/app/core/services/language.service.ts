import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { DemoStorage } from './demo-storage';

export type UiLanguage = 'ar' | 'en';

const copy: Record<string, { ar: string; en: string }> = {
  users: { ar: 'المستخدمون', en: 'Users' }, usersPermissions: { ar: 'المستخدمون والصلاحيات', en: 'Users & permissions' }, distribution: { ar: 'التوزيع', en: 'Distribution' }, roles: { ar: 'الأدوار والصلاحيات', en: 'Roles & permissions' }, settings: { ar: 'الإعدادات', en: 'Settings' }, signIn: { ar: 'تسجيل الدخول', en: 'Sign in' },
  rawMaterials: { ar: 'المواد الخام', en: 'Raw materials' }, boms: { ar: 'تركيبات الإنتاج', en: 'Bills of materials' },
  stocktakes: { ar: 'الجرد', en: 'Stocktakes' }, transfers: { ar: 'تحويلات المخزون', en: 'Stock transfers' }, productionLines: { ar: 'خطوط الإنتاج', en: 'Production lines' }, maintenance: { ar: 'الصيانة', en: 'Maintenance' }, employees: { ar: 'العاملون', en: 'Employees' }, approvals: { ar: 'الموافقات', en: 'Approvals' }, documents: { ar: 'المستندات', en: 'Documents' },
  warehouses: { ar: 'المخازن', en: 'Warehouses' }, stockMovements: { ar: 'حركات المخزون', en: 'Stock movements' }, stockAlerts: { ar: 'تنبيهات المخزون', en: 'Stock alerts' }, production: { ar: 'الإنتاج', en: 'Production' }, batches: { ar: 'التشغيلات', en: 'Batches' }, quality: { ar: 'الجودة', en: 'Quality' }, purchases: { ar: 'الموردون والمشتريات', en: 'Suppliers & purchases' }, orders: { ar: 'طلبات العملاء', en: 'Customer orders' }, customers: { ar: 'العملاء', en: 'Customers' }, reports: { ar: 'التقارير', en: 'Reports' }, audit: { ar: 'سجل النشاط', en: 'Activity log' },
  dashboard: { ar: 'الرئيسية', en: 'Dashboard' }, products: { ar: 'المنتجات', en: 'Products' },
  categories: { ar: 'الأقسام', en: 'Categories' }, requests: { ar: 'طلبات الأسعار', en: 'Quote requests' },
  brandName: { ar: 'صلالة الخضراء', en: 'Salalah Green' },
  workspace: { ar: 'القائمة الرئيسية', en: 'WORKSPACE' }, brandTag: { ar: 'لوحة الإدارة', en: 'ADMIN DASHBOARD' },
  needHelp: { ar: 'تحتاج إلى مساعدة؟', en: 'Need a hand?' }, helpCopy: { ar: 'فريقنا جاهز لمساعدتك في إدارة منتجاتك.', en: 'Our team is here to help you manage your catalog.' },
  support: { ar: 'تواصل مع الدعم', en: 'Contact support' }, storeAdmin: { ar: 'مدير المتجر', en: 'Store admin' }, administrator: { ar: 'مسؤول النظام', en: 'Administrator' },
  workspaceCrumb: { ar: 'لوحة الإدارة', en: 'Workspace' }, notifications: { ar: 'الإشعارات', en: 'Notifications' },
  lightMode: { ar: 'التبديل إلى الوضع الفاتح', en: 'Switch to light mode' }, darkMode: { ar: 'التبديل إلى الوضع الداكن', en: 'Switch to dark mode' },
  language: { ar: 'اللغة', en: 'Language' },
  overview: { ar: 'نظرة عامة', en: 'OVERVIEW' }, welcome: { ar: 'مرحبًا بعودتك، مدير النظام', en: 'Welcome back, Store admin' },
  overviewCopy: { ar: 'إليك ملخص سريع لأداء المتجر اليوم.', en: 'Here is a quick look at your store today.' }, addProduct: { ar: 'إضافة منتج', en: 'Add product' },
  totalProducts: { ar: 'إجمالي المنتجات', en: 'Total products' }, productCatalogNote: { ar: 'منتج في الكتالوج', en: 'products in your catalog' },
  categoryCount: { ar: 'الأقسام', en: 'Categories' }, mainCategories: { ar: 'أقسام رئيسية', en: 'main categories' },
  quoteRequests: { ar: 'طلبات الأسعار', en: 'Quote requests' }, thisMonth: { ar: 'هذا الشهر', en: 'this month' },
  catalogVisits: { ar: 'زيارات الكتالوج', en: 'Catalog visits' }, last30Days: { ar: 'آخر 30 يومًا', en: 'last 30 days' },
  catalogActivity: { ar: 'نشاط الكتالوج', en: 'Catalog activity' }, weekVisits: { ar: 'زيارات المنتجات خلال هذا الأسبوع', en: 'Product visits this week' }, thisWeek: { ar: 'هذا الأسبوع', en: 'This week' }, productVisits: { ar: 'زيارات المنتجات', en: 'Product visits' },
  categoryDistribution: { ar: 'توزيع الأقسام', en: 'Products by category' }, categoryDistributionCopy: { ar: 'عدد المنتجات في كل قسم', en: 'Products grouped by category' }, product: { ar: 'منتج', en: 'products' },
  latestProducts: { ar: 'أحدث المنتجات', en: 'Recent products' }, latestProductsCopy: { ar: 'آخر المنتجات المضافة إلى الكتالوج', en: 'Your latest catalog additions' }, viewAllProducts: { ar: 'عرض كل المنتجات', en: 'View all products' },
  item: { ar: 'المنتج', en: 'Product' }, category: { ar: 'القسم', en: 'Category' }, productCode: { ar: 'رمز المنتج', en: 'Product ID' }, status: { ar: 'الحالة', en: 'Status' },
  demoNotice: { ar: 'بيانات تجريبية للمعاينة — ستظهر بياناتك الفعلية بعد ربط Firebase.', en: 'Sample data is shown until Firebase is connected.' },
  catalog: { ar: 'كتالوج المنتجات', en: 'PRODUCT CATALOG' }, productManagement: { ar: 'إدارة المنتجات المعروضة في كتالوج صلالة الخضراء.', en: 'Search and manage the products in your Salalah Green catalog.' },
  available: { ar: 'متوفر', en: 'Available' }, hidden: { ar: 'مخفي', en: 'Hidden' }, productList: { ar: 'قائمة المنتجات', en: 'Products' },
  productListCopy: { ar: 'ابحث عن منتج أو صفّ القائمة حسب القسم والحالة.', en: 'Track, search and manage catalog products.' }, searchProduct: { ar: 'ابحث بالاسم أو الرمز...', en: 'Search description or product ID…' },
  allCategories: { ar: 'كل الأقسام', en: 'All categories' }, allStatuses: { ar: 'كل الحالات', en: 'All statuses' }, clearFilters: { ar: 'مسح الفلاتر', en: 'Clear filters' },
  result: { ar: 'منتج', en: 'products' }, inquiryResult: { ar: 'طلب', en: 'requests' }, filtersApplied: { ar: 'توجد فلاتر مفعّلة', en: 'Filters applied' }, actions: { ar: 'الإجراءات', en: 'Actions' },
  edit: { ar: 'تعديل', en: 'Edit' }, delete: { ar: 'حذف', en: 'Delete' }, show: { ar: 'إظهار', en: 'Show' }, hide: { ar: 'إخفاء', en: 'Hide' }, noProducts: { ar: 'لا توجد منتجات مطابقة', en: 'No products found' },
  changeFilters: { ar: 'جرّب تغيير كلمات البحث أو عوامل التصفية.', en: 'Try changing your filters or search.' },
  showRows: { ar: 'عدد الصفوف', en: 'Rows per page' }, showing: { ar: 'عرض', en: 'Showing' }, previousPage: { ar: 'الصفحة السابقة', en: 'Previous page' }, nextPage: { ar: 'الصفحة التالية', en: 'Next page' }, page: { ar: 'صفحة', en: 'Page' }, of: { ar: 'من', en: 'of' },
  localChanges: { ar: 'تغييرات المعاينة تُحفظ على هذا المتصفح فقط؛ ستُحفظ مركزيًا بعد ربط Firebase.', en: 'Preview changes are saved in this browser until Firebase is connected.' },
  editProduct: { ar: 'تعديل المنتج', en: 'Edit product' }, newProduct: { ar: 'إضافة منتج جديد', en: 'Add product' }, enterProduct: { ar: 'أدخل بيانات المنتج في الكتالوج.', en: 'Enter the product information below.' },
  productName: { ar: 'اسم المنتج', en: 'Description' }, productNamePlaceholder: { ar: 'مثال: سماد عضوي محسن', en: 'Enter a product name' }, description: { ar: 'وصف مختصر', en: 'Notes' }, descriptionPlaceholder: { ar: 'اكتب وصفًا مختصرًا للمنتج', en: 'Add a short description' }, visibility: { ar: 'حالة العرض', en: 'Visibility' }, save: { ar: 'حفظ', en: 'Save' }, cancel: { ar: 'إلغاء', en: 'Cancel' }, close: { ar: 'إغلاق', en: 'Close' },
  categorySetup: { ar: 'تنظيم الكتالوج', en: 'CONFIGURATION' }, categoryIntro: { ar: 'رتّب المنتجات في أقسام واضحة تسهّل تصفح الكتالوج.', en: 'Organize products into clear categories.' }, addCategory: { ar: 'إضافة قسم', en: 'Add category' }, searchCategory: { ar: 'ابحث عن قسم...', en: 'Search categories…' },
  categoriesFor: { ar: 'لتنظيم منتجات صلالة الخضراء', en: 'Product categories used across the catalog.' }, productsCount: { ar: 'منتجات', en: 'products' }, editCategory: { ar: 'تعديل القسم', en: 'Edit category' }, newCategory: { ar: 'إضافة قسم جديد', en: 'Add a category' }, categoryName: { ar: 'اسم القسم', en: 'Category name' }, categoryDescription: { ar: 'وصف القسم', en: 'Description' }, categoryDescriptionPlaceholder: { ar: 'وصف مختصر يساعد على فهم القسم', en: 'Add a short category description' }, categoryNamePlaceholder: { ar: 'مثال: الأسمدة العضوية', en: 'Enter a category name' },
  active: { ar: 'نشط', en: 'Active' },
  noCategories: { ar: 'لا توجد أقسام مطابقة', en: 'No categories found' }, changeCategorySearch: { ar: 'غيّر كلمة البحث أو أضف قسمًا جديدًا.', en: 'Try another search or add a category.' },
  customerMessages: { ar: 'طلبات العملاء', en: 'CUSTOMER MESSAGES' }, inquiryIntro: { ar: 'تابع استفسارات العملاء وردّ عليهم في الوقت المناسب.', en: 'Review and follow up on customer requests.' }, totalRequests: { ar: 'طلبات', en: 'requests' }, newRequests: { ar: 'طلبات جديدة', en: 'New requests' }, newStatus: { ar: 'جديد', en: 'New' }, inProgress: { ar: 'قيد المتابعة', en: 'In progress' }, completed: { ar: 'مكتمل', en: 'Completed' }, allRequests: { ar: 'كل الطلبات', en: 'All requests' }, inquiryListCopy: { ar: 'افتح الطلب لمراجعة بيانات العميل وتحديث حالته.', en: 'Review the customer details and update request status.' },
  all: { ar: 'الكل', en: 'All' }, searchInquiry: { ar: 'ابحث عن عميل أو منتج...', en: 'Search description or notes…' }, requestId: { ar: 'رقم الطلب', en: 'Request ID' }, customer: { ar: 'العميل', en: 'Customer' }, requestedProduct: { ar: 'المنتج المطلوب', en: 'Product' }, requestDate: { ar: 'تاريخ الطلب', en: 'Date' }, quantity: { ar: 'الكمية', en: 'Qty' },
  noRequests: { ar: 'لا توجد طلبات مطابقة', en: 'No requests found' }, changeInquiryFilters: { ar: 'جرّب تغيير البحث أو اختيار حالة أخرى.', en: 'Try changing your filters or search.' },
  sampleCustomers: { ar: 'بيانات العملاء تجريبية؛ زر المراسلة يفتح برنامج البريد ولا يرسل تلقائيًا.', en: 'Sample customer data; email opens your mail app and does not send automatically.' }, requestDetails: { ar: 'تفاصيل الطلب', en: 'Request details' }, email: { ar: 'البريد الإلكتروني', en: 'Email' }, phone: { ar: 'رقم الهاتف', en: 'Phone' }, customerMessage: { ar: 'رسالة العميل', en: 'Customer message' }, requestStatus: { ar: 'حالة الطلب', en: 'Request status' }, emailCustomer: { ar: 'مراسلة العميل', en: 'Email customer' },
  editSection: { ar: 'تعديل القسم', en: 'Edit category' }, sampleOnly: { ar: 'التغييرات تُحفظ على هذا المتصفح فقط إلى حين ربط Firebase.', en: 'Preview changes are saved in this browser until Firebase is connected.' },
};

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly storage = inject(DemoStorage);
  private readonly document = inject(DOCUMENT);
  readonly current = signal<UiLanguage>(this.storage.read<UiLanguage>('salalah-language', 'ar'));
  readonly direction = computed(() => this.current() === 'ar' ? 'rtl' : 'ltr');
  private currentPath = '/';

  constructor() { this.applyDocumentLanguage(); }

  t(key: string): string { return copy[key]?.[this.current()] ?? key; }

  set(language: UiLanguage): void {
    this.current.set(language);
    this.storage.write('salalah-language', language);
    this.applyDocumentLanguage();
  }

  setPage(path: string): void {
    this.currentPath = path.split('?')[0];
    this.updateTitle();
  }

  formatToday(): string {
    const locale = this.current() === 'ar' ? 'ar-EG' : 'en-GB';
    return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  }

  number(value: number, minimumIntegerDigits = 1): string {
    return new Intl.NumberFormat(this.current() === 'ar' ? 'ar-EG' : 'en-US', { minimumIntegerDigits }).format(value);
  }

  categoryName(name: string): string {
    const english: Record<string, string> = {
      'الأسمدة العضوية': 'Organic fertilizers',
      'محسنات التربة': 'Soil conditioners',
      'الأسمدة المركبة': 'Compound fertilizers',
      'المغذيات': 'Nutrients',
    };
    return this.current() === 'en' ? english[name] ?? name : name;
  }

  catalogName(value: string): string {
    if (this.current() === 'ar') return value;
    const names: Record<string, string> = {
      'سماد عضوي محسن للتربة': 'Enhanced organic fertilizer', 'هيوميك أسيد سائل': 'Liquid humic acid', 'سماد بوتاسيوم مركز': 'Concentrated potassium fertilizer',
      'مغذيات العناصر الصغرى': 'Micronutrient blend', 'كمبوست نباتي طبيعي': 'Natural plant compost', 'محسن ملوحة التربة': 'Soil salinity conditioner',
      'NPK متوازن 20-20-20': 'Balanced NPK 20-20-20', 'كالسيوم بورون': 'Calcium boron', 'كمبوست عضوي محبب': 'Granular organic compost',
      'مخصب طبيعي للنخيل': 'Natural palm fertilizer', 'NPK عالي الفوسفور': 'High-phosphorus NPK', 'أحماض أمينية للنبات': 'Plant amino acids',
    };
    return names[value] ?? value;
  }

  catalogDescription(value: string): string {
    if (this.current() === 'ar') return value;
    const descriptions: Record<string, string> = {
      'سماد عضوي يحسن بنية التربة ويعزز نمو الجذور.': 'Improves soil structure and supports healthy root growth.',
      'مستخلص هيوميك سائل لزيادة امتصاص العناصر الغذائية.': 'Liquid humic extract that supports nutrient uptake.',
      'تركيبة مركزة لدعم نمو الثمار وجودتها.': 'Concentrated formula to support fruit growth and quality.',
      'مزيج متوازن من العناصر الصغرى للنبات.': 'Balanced blend of essential micronutrients.',
      'مادة عضوية طبيعية لدعم خصوبة التربة.': 'Natural organic matter to support soil fertility.',
      'يساعد على تحسين خواص التربة المتأثرة بالأملاح.': 'Helps improve soil affected by salinity.',
      'سماد مركب متوازن للاستخدام خلال مراحل النمو.': 'Balanced compound fertilizer for different growth stages.',
      'تركيبة كالسيوم وبورون لدعم النبات.': 'Calcium and boron formula to support plant health.',
      'كمبوست محبب لتحسين خواص التربة الزراعية.': 'Granular compost to improve agricultural soil.',
      'مزيج عضوي للعناية بالنخيل والمحاصيل.': 'Organic blend for palms and crops.',
      'تركيبة داعمة لنمو الجذور وبداية الموسم.': 'Supports root growth at the start of the season.',
      'مركب أحماض أمينية لدعم نمو النبات.': 'Amino acid compound to support plant growth.',
    };
    return descriptions[value] ?? value;
  }

  inquiryCopy(value: string): string {
    if (this.current() === 'ar') return value;
    const english: Record<string, string> = {
      'أحمد السالمي': 'Ahmed Al Salmi', 'سالم المعشني': 'Salim Al Maashani', 'خالد الشنفري': 'Khalid Al Shanfari', 'مريم الكثيرية': 'Maryam Al Kathiri', 'ناصر العمري': 'Nasser Al Omari', 'مدير النظام': 'System administrator', 'مدير المبيعات': 'Sales manager', 'مسؤول المنتجات': 'Catalog manager', 'مشاهد التقارير': 'Reports viewer',
      'مزارع الوادي': 'Al Wadi Farms', 'مزارع ظفار الحديثة': 'Modern Dhofar Farms', 'مشتل السعادة': 'Al Saadah Nursery', 'مزارع النخيل': 'Palm Farms', 'مؤسسة الواحة الزراعية': 'Al Waha Agriculture',
      '٢٠٠ كيس': '200 bags', '١٠٠ لتر': '100 liters', '٥٠ عبوة': '50 containers', '٨٠ كيس': '80 bags', '٣٠٠ كيس': '300 bags',
      '٩ ديسمبر ٢٠٢٦': 'Dec 9, 2026', '٨ ديسمبر ٢٠٢٦': 'Dec 8, 2026', '٧ ديسمبر ٢٠٢٦': 'Dec 7, 2026', '٥ ديسمبر ٢٠٢٦': 'Dec 5, 2026', '٣ ديسمبر ٢٠٢٦': 'Dec 3, 2026',
      'نرغب في معرفة سعر الجملة وموعد التوصيل إلى المزرعة.': 'Please share wholesale pricing and delivery timing to our farm.',
      'يرجى إرسال عرض سعر للكميات المذكورة مع تفاصيل الشحن.': 'Please send a quotation for the requested quantities, including shipping details.',
      'هل المنتج مناسب للاستخدام في البيوت المحمية؟': 'Is this product suitable for use in greenhouses?',
      'أحتاج عرضًا للطلب السنوي وخيارات التوريد المتاحة.': 'Please quote our annual order and available supply options.',
      'نرجو تزويدنا بسعر الكميات الكبيرة.': 'Please provide pricing for bulk quantities.',
    };
    return english[value] ?? this.catalogName(value);
  }

  categoryDescription(description: string): string {
    const english: Record<string, string> = {
      'حلول طبيعية لتحسين خصوبة التربة.': 'Natural solutions to improve soil fertility.',
      'منتجات تساعد على تحسين خواص التربة.': 'Products that help improve soil conditions.',
      'تركيبات متوازنة لتغذية النبات.': 'Balanced formulas to nourish plants.',
      'عناصر أساسية لدعم نمو المحاصيل.': 'Essential nutrients for healthy crop growth.',
    };
    return this.current() === 'en' ? english[description] ?? description : description;
  }

  productStatus(status: string): string {
    if (status === 'متوفر') return this.t('available');
    if (status === 'مخفي') return this.t('hidden');
    return status;
  }

  weekday(day: string): string {
    if (this.current() === 'ar') return day;
    const english: Record<string, string> = { الأحد: 'Sun', الإثنين: 'Mon', الثلاثاء: 'Tue', الأربعاء: 'Wed', الخميس: 'Thu', الجمعة: 'Fri', السبت: 'Sat' };
    return english[day] ?? day;
  }

  private applyDocumentLanguage(): void {
    this.document.documentElement.lang = this.current();
    this.document.documentElement.dir = this.direction();
    this.updateTitle();
  }

  private updateTitle(): void {
    const key = this.currentPath.startsWith('/login') ? 'signIn'
      : this.currentPath.startsWith('/products') ? 'products'
      : this.currentPath.startsWith('/raw-materials') ? 'rawMaterials'
        : this.currentPath.startsWith('/boms') ? 'boms'
      : this.currentPath.startsWith('/categories') ? 'categories'
        : this.currentPath.startsWith('/inquiries') ? 'requests' : 'dashboard';
    this.document.title = `${this.t(key)} | ${this.t('brandName')}`;
  }
}
