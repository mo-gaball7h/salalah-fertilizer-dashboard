import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccessService } from '../../core/services/access.service';
import { FactoryDataService } from '../../core/services/factory-data.service';
import { Batch, QualityTest } from '../../core/models/factory.models';
import { LanguageService } from '../../core/services/language.service';

@Component({ selector: 'app-quality-page', imports: [FormsModule], templateUrl: './quality-page.html' })
export class QualityPage {
  private readonly cdr = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  readonly access = inject(AccessService);
  private readonly data = inject(FactoryDataService);
  batches: Batch[] = [];
  tests: QualityTest[] = [];
  loading = true;
  saving = false;
  error = '';
  editor = false;
  batchId = '';
  inspector = '';
  moisturePercent: number | null = null;
  compositionResult = '';
  result: QualityTest['result'] = 'pending';
  notes = '';

  constructor() { void this.load(); }
  get canManage(): boolean { return this.access.has('quality.manage'); }
  get quarantined(): Batch[] { return this.batches.filter((batch) => batch.status === 'quarantine'); }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  batchStatus(batchId: string): string { const batch = this.batches.find((item) => item.id === batchId); return batch ? this.status(batch.status) : '—'; }

  async load(): Promise<void> {
    this.loading = true;
    try {
      [this.batches, this.tests] = await Promise.all([this.data.list<Batch>('batches'), this.data.list<QualityTest>('qualityTests')]);
      this.tests.sort((a, b) => b.createdAt - a.createdAt);
    } catch (error) { this.error = `Could not load quality tests (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.loading = false; this.cdr.markForCheck(); }
  }

  open(): void {
    this.batchId = this.quarantined[0]?.id ?? '';
    this.inspector = '';
    this.moisturePercent = null;
    this.compositionResult = '';
    this.result = 'pending';
    this.notes = '';
    this.editor = true;
  }

  async save(): Promise<void> {
    if (!this.canManage || !this.batchId || !this.inspector.trim() || this.saving) return;
    this.saving = true;
    const test: QualityTest = {
      id: `QT-${Date.now().toString(36).toUpperCase()}`,
      batchId: this.batchId,
      inspector: this.inspector.trim(),
      moisturePercent: this.moisturePercent ?? undefined,
      compositionResult: this.compositionResult.trim(),
      result: this.result,
      notes: this.notes.trim(),
      createdAt: Date.now(),
    };
    try {
      await this.data.recordQualityTest(test);
      this.editor = false;
      await this.load();
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      this.error = reason === 'BATCH_NOT_IN_QUARANTINE'
        ? this.text('\u0627\u0644\u062a\u0634\u063a\u064a\u0644\u0629 \u0644\u064a\u0633\u062a \u0642\u064a\u062f \u0627\u0644\u062d\u062c\u0631 \u0628\u0639\u062f. \u062d\u062f\u0651\u062b \u0627\u0644\u0635\u0641\u062d\u0629.','This batch is no longer in quarantine. Refresh and review its current status.')
        : `Could not save quality inspection (${((error as { code?: string })?.code ?? reason) || 'connection error'}).`;
    } finally { this.saving = false; this.cdr.markForCheck(); }
  }

  status(status: Batch['status']): string {
    return ({ quarantine: this.text('\u0642\u064a\u062f \u0627\u0644\u062d\u062c\u0631','Quarantine'), released: this.text('\u0645\u0641\u0631\u062c \u0639\u0646\u0647\u0627','Released'), rejected: this.text('\u0645\u0631\u0641\u0648\u0636','Rejected'), expired: this.text('\u0645\u0646\u062a\u0647\u064a','Expired') })[status];
  }
}
