import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccessService } from '../../core/services/access.service';
import { FactoryDataService } from '../../core/services/factory-data.service';
import { FactoryProduct, Warehouse, WarehouseTransfer } from '../../core/models/factory.models';
import { LanguageService } from '../../core/services/language.service';
import { DemoStorage } from '../../core/services/demo-storage';

@Component({ selector: 'app-transfers-page', imports: [FormsModule], templateUrl: './transfers-page.html' })
export class TransfersPage {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly data = inject(FactoryDataService);
  private readonly storage = inject(DemoStorage);
  readonly access = inject(AccessService);
  readonly language = inject(LanguageService);
  transfers: WarehouseTransfer[] = []; warehouses: Warehouse[] = []; products: FactoryProduct[] = [];
  loading = true; saving = false; editor = false; error = '';
  productId = ''; sourceWarehouseId = ''; destinationWarehouseId = ''; quantity: number | null = null; note = ''; receivedBy = '';
  constructor() { void this.load(); }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  get canManage(): boolean { return this.access.has('inventory.manage'); }
  get canApprove(): boolean { return this.access.has('inventory.transfer.approve'); }
  productName(id: string): string { return this.products.find((item) => item.id === id)?.name ?? id; }
  warehouseName(id: string): string { return this.warehouses.find((item) => item.id === id)?.name ?? id; }
  status(value: WarehouseTransfer['status']): string { const labels: Record<WarehouseTransfer['status'], [string,string]> = { requested: ['بانتظار الاعتماد','Pending approval'], approved: ['معتمد','Approved'], dispatched: ['في الطريق','In transit'], received: ['تم الاستلام','Received'], cancelled: ['ملغي','Cancelled'] }; return labels[value][this.language.current() === 'ar' ? 0 : 1]; }
  async load(): Promise<void> { this.loading = true; this.error = ''; try { [this.transfers, this.warehouses, this.products] = await Promise.all([this.data.list<WarehouseTransfer>('transferRequests'), this.data.list<Warehouse>('warehouses'), this.data.list<FactoryProduct>('products')]); this.transfers.sort((a,b)=>b.requestedAt-a.requestedAt); } catch (error) { this.error = `Could not load transfers (${(error as {code?:string})?.code ?? 'connection error'}).`; } finally { this.loading = false; this.cdr.markForCheck(); } }
  open(): void { if (!this.canManage) return; this.productId = this.products.find((item)=>item.active)?.id ?? ''; this.sourceWarehouseId = this.warehouses.find((item)=>item.active)?.id ?? ''; this.destinationWarehouseId = this.warehouses.find((item)=>item.active&&item.id!==this.sourceWarehouseId)?.id ?? ''; this.quantity = null; this.note=''; this.editor=true; }
  async create(): Promise<void> { if (!this.canManage || !this.productId || !this.sourceWarehouseId || !this.destinationWarehouseId || this.sourceWarehouseId===this.destinationWarehouseId || !this.quantity || this.quantity<=0 || this.saving) return; const session=this.storage.read<{name?:string;username?:string}|null>('salalah-session',null); const now=Date.now(); const transfer:WarehouseTransfer={id:`TR-${now.toString(36).toUpperCase()}`,productId:this.productId,quantity:this.quantity,sourceWarehouseId:this.sourceWarehouseId,destinationWarehouseId:this.destinationWarehouseId,status:'requested',requestedBy:session?.name||session?.username||'Warehouse operator',requestedAt:now,note:this.note.trim()}; this.saving=true; try { await this.data.save('transferRequests',transfer); this.editor=false; await this.load(); } catch(error) { this.error=`Could not create transfer (${(error as {code?:string})?.code ?? 'connection error'}).`; } finally { this.saving=false; this.cdr.markForCheck(); } }
  async approve(transfer:WarehouseTransfer):Promise<void>{if(!this.canManage||!this.canApprove||this.saving)return;this.saving=true;try{await this.data.approveTransfer(transfer);await this.load();}catch(error){this.error=error instanceof Error&&error.message==='INSUFFICIENT_STOCK'?this.text('الرصيد المتاح في مخزن المصدر غير كافٍ.','Available source stock is insufficient.'): `Could not approve transfer (${(error as {code?:string})?.code ?? 'connection error'}).`;}finally{this.saving=false;this.cdr.markForCheck();}}
  async dispatch(transfer:WarehouseTransfer):Promise<void>{if(!this.canManage||this.saving)return;this.saving=true;try{await this.data.dispatchTransfer(transfer);await this.load();}catch(error){this.error=`Could not dispatch transfer (${(error as {code?:string})?.code ?? 'connection error'}).`;}finally{this.saving=false;this.cdr.markForCheck();}}
  async receive(transfer:WarehouseTransfer):Promise<void>{if(!this.canManage||this.saving||!this.receivedBy.trim())return;this.saving=true;try{await this.data.receiveTransfer(transfer,this.receivedBy);this.receivedBy='';await this.load();}catch(error){this.error=`Could not receive transfer (${(error as {code?:string})?.code ?? 'connection error'}).`;}finally{this.saving=false;this.cdr.markForCheck();}}
}
