import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DemoStorage } from '../../core/services/demo-storage';

type InquiryStatus = 'جديد' | 'قيد المتابعة' | 'مكتمل';
type Inquiry = { id: string; name: string; company: string; email: string; phone: string; product: string; quantity: string; date: string; status: InquiryStatus; message: string };

@Component({
  selector: 'app-inquiries-page',
  imports: [FormsModule],
  templateUrl: './inquiries-page.html',
})
export class InquiriesPage {
  private readonly demoStorage = inject(DemoStorage);
  private readonly seedInquiries: Inquiry[] = [
    { id: 'INQ-108', name: 'أحمد السالمي', company: 'مزارع الوادي', email: 'ahmed@example.com', phone: '+968 9123 4567', product: 'سماد عضوي محسن للتربة', quantity: '٢٠٠ كيس', date: '٩ ديسمبر ٢٠٢٦', status: 'جديد', message: 'نرغب في معرفة سعر الجملة وموعد التوصيل إلى المزرعة.' },
    { id: 'INQ-107', name: 'سالم المعشني', company: 'مزارع ظفار الحديثة', email: 'salem@example.com', phone: '+968 9234 5678', product: 'هيوميك أسيد سائل', quantity: '١٠٠ لتر', date: '٨ ديسمبر ٢٠٢٦', status: 'قيد المتابعة', message: 'يرجى إرسال عرض سعر للكميات المذكورة مع تفاصيل الشحن.' },
    { id: 'INQ-106', name: 'خالد الشنفري', company: 'مشتل السعادة', email: 'khalid@example.com', phone: '+968 9345 6789', product: 'مغذيات العناصر الصغرى', quantity: '٥٠ عبوة', date: '٧ ديسمبر ٢٠٢٦', status: 'جديد', message: 'هل المنتج مناسب للاستخدام في البيوت المحمية؟' },
    { id: 'INQ-105', name: 'مريم الكثيرية', company: 'مزارع النخيل', email: 'maryam@example.com', phone: '+968 9456 7890', product: 'سماد بوتاسيوم مركز', quantity: '٨٠ كيس', date: '٥ ديسمبر ٢٠٢٦', status: 'مكتمل', message: 'أحتاج عرضًا للطلب السنوي وخيارات التوريد المتاحة.' },
    { id: 'INQ-104', name: 'ناصر العمري', company: 'مؤسسة الواحة الزراعية', email: 'nasser@example.com', phone: '+968 9567 8901', product: 'كمبوست نباتي طبيعي', quantity: '٣٠٠ كيس', date: '٣ ديسمبر ٢٠٢٦', status: 'قيد المتابعة', message: 'نرجو تزويدنا بسعر الكميات الكبيرة.' },
  ];
  inquiries: Inquiry[] = this.demoStorage.read('salalah-inquiries', this.seedInquiries);
  readonly filters = ['الكل', 'جديد', 'قيد المتابعة', 'مكتمل'] as const;
  query = '';
  statusFilter: string = 'الكل';
  selectedInquiry: Inquiry | null = null;

  get filteredInquiries(): Inquiry[] {
    const query = this.query.trim().toLocaleLowerCase();
    return this.inquiries.filter((inquiry) => {
      const matchesText = !query || `${inquiry.name} ${inquiry.company} ${inquiry.product} ${inquiry.id}`.toLocaleLowerCase().includes(query);
      return matchesText && (this.statusFilter === 'الكل' || inquiry.status === this.statusFilter);
    });
  }

  countFor(filter: string): number {
    return filter === 'الكل' ? this.inquiries.length : this.inquiries.filter((inquiry) => inquiry.status === filter).length;
  }

  updateStatus(inquiry: Inquiry, status: InquiryStatus): void {
    this.inquiries = this.inquiries.map((item) => item.id === inquiry.id ? { ...item, status } : item);
    this.demoStorage.write('salalah-inquiries', this.inquiries);
    if (this.selectedInquiry?.id === inquiry.id) this.selectedInquiry = { ...this.selectedInquiry, status };
  }

  openInquiry(inquiry: Inquiry): void { this.selectedInquiry = inquiry; }
  closeInquiry(): void { this.selectedInquiry = null; }
}
