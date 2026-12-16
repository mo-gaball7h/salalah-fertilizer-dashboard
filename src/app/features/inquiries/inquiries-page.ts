import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DemoStorage } from '../../core/services/demo-storage';
import { LanguageService } from '../../core/services/language.service';
import { AccessService } from '../../core/services/access.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';

type InquiryStatus = 'جديد' | 'قيد المتابعة' | 'مكتمل';
type Inquiry = { id: string; name: string; company: string; email: string; phone: string; product: string; quantity: string; date: string; status: InquiryStatus; message: string };

@Component({
  selector: 'app-inquiries-page',
  imports: [FormsModule],
  templateUrl: './inquiries-page.html',
})
export class InquiriesPage {
  readonly language = inject(LanguageService);
  private readonly demoStorage = inject(DemoStorage);
  readonly access = inject(AccessService);
  readonly firebase = inject(FirebaseBackendService);
  private readonly seedInquiries: Inquiry[] = [
    { id: 'INQ-108', name: 'أحمد السالمي', company: 'مزارع الوادي', email: 'ahmed@example.com', phone: '+968 9123 4567', product: 'سماد عضوي محسن للتربة', quantity: '٢٠٠ كيس', date: '٩ ديسمبر ٢٠٢٦', status: 'جديد', message: 'نرغب في معرفة سعر الجملة وموعد التوصيل إلى المزرعة.' },
    { id: 'INQ-107', name: 'سالم المعشني', company: 'مزارع ظفار الحديثة', email: 'salem@example.com', phone: '+968 9234 5678', product: 'هيوميك أسيد سائل', quantity: '١٠٠ لتر', date: '٨ ديسمبر ٢٠٢٦', status: 'قيد المتابعة', message: 'يرجى إرسال عرض سعر للكميات المذكورة مع تفاصيل الشحن.' },
    { id: 'INQ-106', name: 'خالد الشنفري', company: 'مشتل السعادة', email: 'khalid@example.com', phone: '+968 9345 6789', product: 'مغذيات العناصر الصغرى', quantity: '٥٠ عبوة', date: '٧ ديسمبر ٢٠٢٦', status: 'جديد', message: 'هل المنتج مناسب للاستخدام في البيوت المحمية؟' },
    { id: 'INQ-105', name: 'مريم الكثيرية', company: 'مزارع النخيل', email: 'maryam@example.com', phone: '+968 9456 7890', product: 'سماد بوتاسيوم مركز', quantity: '٨٠ كيس', date: '٥ ديسمبر ٢٠٢٦', status: 'مكتمل', message: 'أحتاج عرضًا للطلب السنوي وخيارات التوريد المتاحة.' },
    { id: 'INQ-104', name: 'ناصر العمري', company: 'مؤسسة الواحة الزراعية', email: 'nasser@example.com', phone: '+968 9567 8901', product: 'كمبوست نباتي طبيعي', quantity: '٣٠٠ كيس', date: '٣ ديسمبر ٢٠٢٦', status: 'قيد المتابعة', message: 'نرجو تزويدنا بسعر الكميات الكبيرة.' },
  ];
  inquiries: Inquiry[] = this.demoStorage.read('salalah-inquiries', this.seedInquiries);
  readonly filters = [
    { key: 'all', value: 'الكل' },
    { key: 'newStatus', value: 'جديد' },
    { key: 'inProgress', value: 'قيد المتابعة' },
    { key: 'completed', value: 'مكتمل' },
  ];
  query = '';
  statusFilter: string = 'الكل';
  page = 1;
  rowsPerPage = 8;
  selectedInquiry: Inquiry | null = null;
  syncError = '';
  get canManage(): boolean { return this.access.has('requests.manage'); }
  get canDelete(): boolean { return this.access.has('requests.delete'); }

  constructor() { void this.loadFirebaseInquiries(); }

  private async loadFirebaseInquiries(): Promise<void> {
    if (!this.firebase.isConfigured) return;
    try {
      const remote = await this.firebase.list<Inquiry>('inquiries');
      if (remote.length) this.inquiries = remote.map(({ id: _id, ...inquiry }) => inquiry as Inquiry);
      else if (this.inquiries.length && this.canManage) await Promise.all(this.inquiries.map((inquiry) => this.firebase.save('inquiries', inquiry.id, inquiry)));
      else this.inquiries = [];
      this.demoStorage.write('salalah-inquiries', this.inquiries);
    } catch {
      this.syncError = this.language.current() === 'ar' ? 'تعذر تحميل الطلبات من Firebase. تحقق من الصلاحيات.' : 'Could not load requests from Firebase. Check permissions.';
    }
  }

  get filteredInquiries(): Inquiry[] {
    const query = this.query.trim().toLocaleLowerCase();
    return this.inquiries.filter((inquiry) => {
      const matchesText = !query || `${inquiry.name} ${inquiry.company} ${inquiry.product} ${inquiry.id}`.toLocaleLowerCase().includes(query);
      return matchesText && (this.statusFilter === 'الكل' || inquiry.status === this.statusFilter);
    });
  }

  get totalPages(): number { return Math.max(1, Math.ceil(this.filteredInquiries.length / this.rowsPerPage)); }
  get visibleInquiries(): Inquiry[] {
    const start = (this.page - 1) * this.rowsPerPage;
    return this.filteredInquiries.slice(start, start + this.rowsPerPage);
  }
  get pageStart(): number { return this.filteredInquiries.length ? (this.page - 1) * this.rowsPerPage + 1 : 0; }
  get pageEnd(): number { return Math.min(this.page * this.rowsPerPage, this.filteredInquiries.length); }

  countFor(filter: string): number {
    return filter === 'الكل' ? this.inquiries.length : this.inquiries.filter((inquiry) => inquiry.status === filter).length;
  }

  statusLabel(status: InquiryStatus): string {
    return this.language.t(status === 'جديد' ? 'newStatus' : status === 'قيد المتابعة' ? 'inProgress' : 'completed');
  }

  clearFilters(): void { this.query = ''; this.statusFilter = 'الكل'; this.page = 1; }

  updateStatus(inquiry: Inquiry, status: InquiryStatus): void {
    if (!this.canManage) return;
    this.inquiries = this.inquiries.map((item) => item.id === inquiry.id ? { ...item, status } : item);
    this.demoStorage.write('salalah-inquiries', this.inquiries);
    if (this.firebase.isConfigured) void this.firebase.save('inquiries', inquiry.id, { ...inquiry, status }).catch(() => this.syncError = this.language.current() === 'ar' ? 'فشل حفظ حالة الطلب في Firebase.' : 'Could not save the request status to Firebase.');
    if (this.selectedInquiry?.id === inquiry.id) this.selectedInquiry = { ...this.selectedInquiry, status };
  }

  openInquiry(inquiry: Inquiry): void { this.selectedInquiry = inquiry; }
  closeInquiry(): void { this.selectedInquiry = null; }
  deleteInquiry(inquiry: Inquiry): void {
    if (!this.canDelete) return;
    const prompt = this.language.current() === 'ar' ? `حذف طلب ${inquiry.id}؟` : `Delete request ${inquiry.id}?`;
    if (typeof window === 'undefined' || !window.confirm(prompt)) return;
    this.inquiries = this.inquiries.filter((item) => item.id !== inquiry.id);
    this.demoStorage.write('salalah-inquiries', this.inquiries);
    if (this.firebase.isConfigured) void this.firebase.remove('inquiries', inquiry.id).catch(() => this.syncError = this.language.current() === 'ar' ? 'فشل حذف الطلب من Firebase.' : 'Could not delete request from Firebase.');
    if (this.selectedInquiry?.id === inquiry.id) this.selectedInquiry = null;
    this.page = Math.min(this.page, this.totalPages);
  }
}
