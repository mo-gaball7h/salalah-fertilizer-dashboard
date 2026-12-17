import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AccessService } from '../../core/services/access.service';
import { FactoryDataService } from '../../core/services/factory-data.service';
import { DemoStorage } from '../../core/services/demo-storage';
import { FactoryProduct, InventoryBalance, StockMovement, Warehouse } from '../../core/models/factory.models';
import { LanguageService } from '../../core/services/language.service';

type CountLine = { productId: string; systemQuantity: number; physicalQuantity: number | null };
type Stocktake = { id: string; warehouseId: string; status: 'counting' | 'pending' | 'approved'; createdAt: number; countedBy: string; notes: string; lines: CountLine[]; approvedAt?: number };

@Component({ selector: 'app-stocktakes-page', imports: [FormsModule, DatePipe], templateUrl: './stocktakes-page.html' })
export class StocktakesPage {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly data = inject(FactoryDataService);
  private readonly storage = inject(DemoStorage);
  readonly language = inject(LanguageService);
  readonly access = inject(AccessService);
  sessions: Stocktake[] = []; warehouses: Warehouse[] = []; products: FactoryProduct[] = []; balances: InventoryBalance[] = [];
  current: Stocktake | null = null; loading = true; saving = false; error = '';
  constructor() { void this.load(); }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  get canCount(): boolean { return this.access.has('inventory.manage'); }
  get canApprove(): boolean { return this.access.has('inventory.manage') && this.access.has('stocktakes.approve'); }
  warehouseName(id: string): string { return this.warehouses.find((item) => item.id === id)?.name ?? id; }
  productName(id: string): string { return this.products.find((item) => item.id === id)?.name ?? id; }
  variance(line: CountLine): number | null { return line.physicalQuantity === null ? null : line.physicalQuantity - line.systemQuantity; }
  async load(): Promise<void> {
    this.loading = true;
    try { [this.sessions, this.warehouses, this.products, this.balances] = await Promise.all([this.data.list<Stocktake>('stocktakes'), this.data.list<Warehouse>('warehouses'), this.data.list<FactoryProduct>('products'), this.data.list<InventoryBalance>('inventory')]); this.sessions.sort((a, b) => b.createdAt - a.createdAt); }
    catch (error) { this.error = `Could not load stocktakes (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.loading = false; this.cdr.markForCheck(); }
  }
  async start(warehouseId: string): Promise<void> {
    if (!this.canCount || !warehouseId || this.saving) return;
    const eligible = this.products.filter((item) => item.active && (item.kind === 'finished' || item.kind === 'raw-material' || item.kind === 'packaging'));
    const session = this.dataActor();
    this.current = { id: `ST-${Date.now().toString(36).toUpperCase()}`, warehouseId, status: 'counting', createdAt: Date.now(), countedBy: session, notes: '', lines: eligible.map((product) => ({ productId: product.id, systemQuantity: this.balances.find((balance) => balance.warehouseId === warehouseId && balance.productId === product.id)?.quantity ?? 0, physicalQuantity: null })) };
  }
  async saveDraft(): Promise<void> { if (!this.current || !this.canCount || this.saving) return; await this.persist(this.current); }
  resume(session: Stocktake): void { if (this.canCount && session.status === 'counting') this.current = { ...session, lines: session.lines.map((line) => ({ ...line })) }; }
  async submit(): Promise<void> {
    if (!this.current || !this.canCount || this.current.lines.some((line) => line.physicalQuantity === null || line.physicalQuantity < 0)) { this.error = this.text('أدخل العد الفعلي لكل الأصناف قبل إرسال الجرد.','Enter a physical count for each item before submitting.'); return; }
    this.current.status = 'pending'; await this.persist(this.current);
  }
  async approve(session: Stocktake): Promise<void> {
    if (!this.canApprove || this.saving || session.status !== 'pending') return;
    this.saving = true; this.error = '';
    try {
      await this.data.approveStocktake(session);
      await this.load();
    } catch (error) { this.error = error instanceof Error && error.message === 'BALANCE_CHANGED' ? this.text('تغير رصيد المخزن بعد بدء الجرد. أعد الجرد قبل الاعتماد.','Warehouse balances changed after the count began. Recount before approving.') : `Could not approve stocktake (${(error as { code?: string })?.code ?? 'connection error'}).`; }
    finally { this.saving = false; this.cdr.markForCheck(); }
  }
  close(): void { this.current = null; }
  private async persist(session: Stocktake): Promise<void> { this.saving = true; this.error = ''; try { await this.data.save('stocktakes', session); this.current = null; await this.load(); } catch (error) { this.error = `Could not save stocktake (${(error as { code?: string })?.code ?? 'connection error'}).`; } finally { this.saving = false; this.cdr.markForCheck(); } }
  private dataActor(): string { return this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null)?.name ?? 'Warehouse operator'; }
}
