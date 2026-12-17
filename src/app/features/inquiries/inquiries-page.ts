import { ChangeDetectorRef, Component, inject } from '@angular/core';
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
export class InquiriesPage { private readonly cdr = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  private readonly demoStorage = inject(DemoStorage);
  readonly access = inject(AccessService);
  readonly firebase = inject(FirebaseBackendService);
  inquiries: Inquiry[] = this.demoStorage.read<Inquiry[]>('salalah-inquiries', []);
  readonly filters = [
    { key: 'all', value: 'الكل' },
    { key: 'newStatus', value: 'جديد' },
    { key: 'inProgress', value: 'قيد المتابعة' },
    { key: 'completed', value: 'مكتمل' },
  ];
  loading = true;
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
    this.loading = true;
    try {
      this.inquiries = this.firebase.isConfigured
        ? await this.firebase.list<Inquiry>('inquiries').then((rows) => rows.map(({ id: _id, ...inquiry }) => inquiry as Inquiry))
        : this.demoStorage.read<Inquiry[]>('salalah-inquiries', []);
      this.demoStorage.write('salalah-inquiries', this.inquiries);
      this.syncError = '';
    } catch {
      this.inquiries = [];
      this.syncError = 'Could not load requests from Firebase. Check Firestore permissions.';
    } finally { this.loading = false; this.cdr.markForCheck(); }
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
