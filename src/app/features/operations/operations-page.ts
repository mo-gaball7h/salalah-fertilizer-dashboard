import { ChangeDetectorRef, Component, Input, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AccessService } from '../../core/services/access.service';
import { FirebaseBackendService } from '../../core/services/firebase-backend.service';
import { FactoryDataService } from '../../core/services/factory-data.service';
import { LanguageService } from '../../core/services/language.service';

type Field = { key: string; ar: string; en: string; kind?: 'number' | 'date' | 'textarea' | 'select' | 'file'; options?: string[] };
type Module = { collection: string; key: string; ar: string; en: string; permission: string; manage: string; fields: Field[] };
type RecordRow = { id: string; [key: string]: unknown };
const modules: Record<string, Module> = {
  stocktakes: { collection: 'stocktakes', key: 'stocktakes', ar: 'جلسات الجرد', en: 'Stocktakes', permission: 'inventory.view', manage: 'inventory.manage', fields: [
    { key: 'warehouse', ar: 'المخزن', en: 'Warehouse' }, { key: 'reference', ar: 'مرجع الجرد', en: 'Reference' }, { key: 'countedBy', ar: 'القائم بالجرد', en: 'Counted by' }, { key: 'linesCounted', ar: 'عدد الأصناف التي تمت مراجعتها', en: 'Items counted', kind: 'number' }, { key: 'status', ar: 'الحالة', en: 'Status', kind: 'select', options: ['planned', 'counting', 'review', 'completed'] }, { key: 'notes', ar: 'ملاحظات', en: 'Notes', kind: 'textarea' },
  ] },
  productionLines: { collection: 'productionLines', key: 'productionLines', ar: 'خطوط الإنتاج', en: 'Production lines', permission: 'production.view', manage: 'production.manage', fields: [
    { key: 'code', ar: 'رمز الخط', en: 'Line code' }, { key: 'name', ar: 'اسم الخط', en: 'Line name' }, { key: 'productTypes', ar: 'أنواع المنتجات', en: 'Product types' }, { key: 'capacity', ar: 'الطاقة التشغيلية', en: 'Operating capacity', kind: 'number' }, { key: 'capacityUnit', ar: 'وحدة الطاقة', en: 'Capacity unit' }, { key: 'status', ar: 'الحالة', en: 'Status', kind: 'select', options: ['active', 'maintenance', 'inactive'] },
  ] },
  maintenance: { collection: 'maintenanceRecords', key: 'maintenance', ar: 'الصيانة', en: 'Maintenance', permission: 'production.view', manage: 'production.manage', fields: [
    { key: 'equipment', ar: 'المعدة / الخط', en: 'Equipment / line' }, { key: 'maintenanceType', ar: 'نوع الصيانة', en: 'Maintenance type' }, { key: 'priority', ar: 'الأولوية', en: 'Priority', kind: 'select', options: ['low', 'normal', 'urgent'] }, { key: 'assignedTo', ar: 'المسؤول', en: 'Assigned to' }, { key: 'scheduledAt', ar: 'موعد الصيانة', en: 'Scheduled date', kind: 'date' }, { key: 'status', ar: 'الحالة', en: 'Status', kind: 'select', options: ['planned', 'in-progress', 'completed', 'cancelled'] }, { key: 'notes', ar: 'ملاحظات', en: 'Notes', kind: 'textarea' },
  ] },
  employees: { collection: 'employees', key: 'employees', ar: 'العاملون', en: 'Employees', permission: 'users.view', manage: 'users.manage', fields: [
    { key: 'employeeNo', ar: 'الرقم الوظيفي', en: 'Employee number' }, { key: 'name', ar: 'الاسم', en: 'Name' }, { key: 'position', ar: 'المسمى الوظيفي', en: 'Job title' }, { key: 'department', ar: 'القسم', en: 'Department' }, { key: 'phone', ar: 'الهاتف', en: 'Phone' }, { key: 'status', ar: 'الحالة', en: 'Status', kind: 'select', options: ['active', 'leave', 'inactive'] },
  ] },
  approvals: { collection: 'approvals', key: 'approvals', ar: 'الموافقات', en: 'Approvals', permission: 'approvals.view', manage: 'approvals.manage', fields: [
    { key: 'requestType', ar: 'نوع الطلب', en: 'Request type' }, { key: 'reference', ar: 'رقم المرجع', en: 'Reference' }, { key: 'requestedBy', ar: 'مقدم الطلب', en: 'Requested by' }, { key: 'assignedTo', ar: 'المعتمد', en: 'Approver' }, { key: 'status', ar: 'الحالة', en: 'Status', kind: 'select', options: ['pending', 'approved', 'rejected'] }, { key: 'notes', ar: 'ملاحظات القرار', en: 'Decision notes', kind: 'textarea' },
  ] },
  notifications: { collection: 'notifications', key: 'notifications', ar: 'الإشعارات', en: 'Notifications', permission: 'notifications.view', manage: 'notifications.manage', fields: [
    { key: 'title', ar: 'العنوان', en: 'Title' }, { key: 'message', ar: 'نص الإشعار', en: 'Message', kind: 'textarea' }, { key: 'audience', ar: 'المستلمون', en: 'Audience' }, { key: 'status', ar: 'الحالة', en: 'Status', kind: 'select', options: ['draft', 'sent', 'read'] },
  ] },
  documents: { collection: 'documents', key: 'documents', ar: 'المستندات التشغيلية', en: 'Operational documents', permission: 'documents.view', manage: 'documents.manage', fields: [
    { key: 'title', ar: 'اسم المستند', en: 'Document name' }, { key: 'documentType', ar: 'نوع المستند', en: 'Document type' }, { key: 'reference', ar: 'مرجع مرتبط', en: 'Related reference' }, { key: 'file', ar: 'ملف (PDF أو صورة)', en: 'File (PDF or image)', kind: 'file' }, { key: 'owner', ar: 'المسؤول', en: 'Owner' }, { key: 'notes', ar: 'ملاحظات', en: 'Notes', kind: 'textarea' },
  ] },
};

@Component({ selector: 'app-operations-page', imports: [FormsModule], templateUrl: './operations-page.html' })
export class OperationsPage implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly data = inject(FactoryDataService);
  private readonly firebase = inject(FirebaseBackendService);
  readonly language = inject(LanguageService);
  readonly access = inject(AccessService);
  module: Module = modules['stocktakes'];
  @Input() embeddedModuleKey = '';
  rows: RecordRow[] = [];
  draft: RecordRow = { id: '' };
  loading = true; saving = false; error = ''; editor = false; editing = false; query = '';
  selectedFile: File | null = null;
  ngOnInit(): void { this.module = modules[this.embeddedModuleKey || this.route.snapshot.data['opsModule']] ?? modules['stocktakes']; void this.load(); }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  label(field: Field): string { return this.text(field.ar, field.en); }
  display(row: RecordRow, field: Field): unknown { return field.kind === 'file' ? row['storagePath'] || '—' : row[field.key] || '—'; }
  get canManage(): boolean { return this.access.has(this.module.manage); }
  get visible(): RecordRow[] { const term = this.query.trim().toLowerCase(); return this.rows.filter((row) => !term || JSON.stringify(row).toLowerCase().includes(term)); }
  async load(): Promise<void> { this.loading = true; try { this.rows = (await this.data.list<RecordRow>(this.module.collection)).sort((a, b) => Number(b['createdAt'] ?? 0) - Number(a['createdAt'] ?? 0)); } catch (error) { this.error = `Could not load records (${(error as { code?: string })?.code ?? 'connection error'}).`; } finally { this.loading = false; this.cdr.markForCheck(); } }
  add(): void { if (!this.canManage) return; this.editing = false; this.selectedFile = null; this.draft = { id: '', ...Object.fromEntries(this.module.fields.map((field) => [field.key, field.kind === 'select' ? field.options?.[0] ?? '' : ''])) }; this.editor = true; this.error = ''; }
  edit(row: RecordRow): void { if (!this.canManage) return; this.editing = true; this.selectedFile = null; this.draft = { ...row }; this.editor = true; this.error = ''; }
  chooseFile(event: Event): void { const input = event.target as HTMLInputElement; const file = input.files?.[0] ?? null; if (file && (file.size > 10 * 1024 * 1024 || !['application/pdf','image/jpeg','image/png','image/webp'].includes(file.type))) { this.error = this.text('الملف يجب أن يكون PDF أو صورة JPG/PNG/WebP وأقل من 10 ميجابايت.','Choose a PDF or JPG/PNG/WebP image smaller than 10 MB.'); input.value = ''; return; } this.error = ''; this.selectedFile = file; }
  async save(): Promise<void> {
    if (!this.canManage || this.saving) return;
    const missing = this.module.fields.filter((field) => !(this.module.key === 'approvals' && field.key === 'status') && field.kind !== 'file').find((field) => typeof this.draft[field.key] !== 'number' && !String(this.draft[field.key] ?? '').trim());
    if (missing) { this.error = this.text(`أكمل الحقل: ${missing.ar}`, `Complete the ${missing.en} field.`); return; }
    this.saving = true;
    const now = Date.now();
    const row: RecordRow = { ...this.draft, ...(this.module.key === 'approvals' ? { status: this.editing ? this.draft['status'] : 'pending' } : {}), id: this.draft.id || `${this.module.collection}-${now.toString(36)}`, updatedAt: now, ...(this.editing ? {} : { createdAt: now }) };
    try { if (this.module.key === 'documents' && this.selectedFile) row['storagePath'] = await this.firebase.uploadOperationalDocument(this.selectedFile, row.id); delete row['file']; await this.data.save(this.module.collection, row); this.editor = false; await this.load(); }
    catch (error) { this.error = `Could not save record (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }
  async archive(row: RecordRow): Promise<void> {
    if (!this.canManage || this.saving) return;
    this.saving = true;
    try { await this.data.save(this.module.collection, { ...row, status: 'archived', archivedAt: Date.now() }); await this.load(); }
    catch (error) { this.error = `Could not archive record (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }
  async setApproval(row: RecordRow, status: 'approved' | 'rejected'): Promise<void> { if (this.module.key !== 'approvals' || !this.access.has('approvals.manage')) return; await this.data.save(this.module.collection, { ...row, status, decidedAt: Date.now() }); await this.load(); }
  async openDocument(row: RecordRow): Promise<void> { const path = row['storagePath']; if (typeof path !== 'string' || !path) return; try { const blob = await this.firebase.downloadOperationalDocument(path); const url = URL.createObjectURL(blob); window.open(url, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(url), 60_000); } catch (error) { this.error = `Could not open document (${(error as { code?: string })?.code ?? 'connection error'}).`; this.cdr.markForCheck(); } }
  close(): void { if (!this.saving) this.editor = false; }
}
