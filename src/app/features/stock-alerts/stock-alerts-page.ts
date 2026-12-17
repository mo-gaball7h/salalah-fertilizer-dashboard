import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { FactoryDataService } from '../../core/services/factory-data.service';
import { LanguageService } from '../../core/services/language.service';
import { Batch, InventoryBalance, Warehouse } from '../../core/models/factory.models';

type Product = { id: string; name: string; sku?: string; code?: string; minimumStock?: number; maximumStock?: number; active?: boolean };
type Alert = { id: string; kind: 'out' | 'low' | 'high' | 'stale' | 'expiry' | 'expired'; product: string; warehouse: string; quantity: number; detail: string; date?: number };

@Component({ selector: 'app-stock-alerts-page', imports: [RouterLink, FormsModule], templateUrl: './stock-alerts-page.html' })
export class StockAlertsPage { private readonly cdr = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  private readonly data = inject(FactoryDataService);
  alerts: Alert[] = [];
  loading = true;
  error = '';
  filter = 'all';
  readonly expiryWindowDays = 60;
  constructor() { void this.load(); }
  text(ar: string, en: string): string { return this.language.current() === 'ar' ? ar : en; }
  get outCount(): number { return this.alerts.filter((item) => item.kind === 'out').length; }
  get lowCount(): number { return this.alerts.filter((item) => item.kind === 'low').length; }
  get expiryCount(): number { return this.alerts.filter((item) => item.kind === 'expiry' || item.kind === 'expired').length; }
  get visibleAlerts(): Alert[] { return this.filter === 'all' ? this.alerts : this.alerts.filter((item) => item.kind === this.filter); }
  async load(): Promise<void> {
    this.loading = true; this.error = '';
    try {
      const [products, balances, warehouses, batches] = await Promise.all([
        this.data.list<Product>('products'), this.data.list<InventoryBalance>('inventory'),
        this.data.list<Warehouse>('warehouses'), this.data.list<Batch>('batches'),
      ]);
      const productsById = new Map(products.map((product) => [product.id, product]));
      const warehousesById = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse]));
      const alerts: Alert[] = [];
      for (const balance of balances) {
        const product = productsById.get(balance.productId);
        if (!product || product.active === false) continue;
        const label = product.name || product.sku || balance.productId;
        const warehouse = warehousesById.get(balance.warehouseId)?.name ?? balance.warehouseId;
        const onHand = Number(balance.quantity ?? 0);
        const available = Math.max(0, onHand - Number(balance.reservedQuantity ?? 0));
        const minimum = Number(product.minimumStock ?? 0);
        const maximum = Number(product.maximumStock ?? 0);
        if (available === 0) alerts.push({ id: `out-${balance.id}`, kind: 'out', product: label, warehouse, quantity: 0, detail: this.text('\u0644\u0627 \u062a\u0648\u062c\u062f \u0643\u0645\u064a\u0629 \u0645\u062a\u0627\u062d\u0629 \u0644\u0644\u0635\u0631\u0641.','No unreserved quantity is available.') });
        else if (minimum > 0 && available <= minimum) alerts.push({ id: `low-${balance.id}`, kind: 'low', product: label, warehouse, quantity: available, detail: this.text(`\u0627\u0644\u0645\u062a\u0627\u062d \u0623\u0642\u0644 \u0645\u0646 \u062d\u062f \u0625\u0639\u0627\u062f\u0629 \u0627\u0644\u0637\u0644\u0628 (${minimum}).`, `Available stock is at or below reorder threshold (${minimum}).`) });
        if (maximum > 0 && onHand > maximum) alerts.push({ id: `high-${balance.id}`, kind: 'high', product: label, warehouse, quantity: onHand, detail: this.text(`\u0627\u0644\u0631\u0635\u064a\u062f \u0627\u0644\u0641\u0639\u0644\u064a \u062a\u062c\u0627\u0648\u0632 \u0627\u0644\u062d\u062f \u0627\u0644\u0623\u0639\u0644\u0649 (${maximum}).`, `On-hand stock is above the maximum level (${maximum}).`) });
        if (available > 0 && balance.lastMovementAt && Date.now() - balance.lastMovementAt > 90 * 86400000) alerts.push({ id: `stale-${balance.id}`, kind: 'stale', product: label, warehouse, quantity: available, detail: this.text('\u0644\u0645 \u062a\u0633\u062c\u0644 \u062d\u0631\u0643\u0629 \u0639\u0644\u0649 \u0627\u0644\u0635\u0646\u0641 \u0645\u0646\u0630 \u0623\u0643\u062b\u0631 \u0645\u0646 90 \u064a\u0648\u0645\u064b\u0627.', 'No movement recorded for more than 90 days.') });
      }      const today = Date.now();
      for (const batch of batches) {
        const remaining = batch.remainingQuantity ?? batch.quantity; if (!batch.expiresAt || batch.status === 'rejected' || remaining <= 0) continue;
        const product = productsById.get(batch.productId);
        const days = Math.ceil((batch.expiresAt - today) / 86400000);
        if (days < 0) alerts.push({ id: `expired-${batch.id}`, kind: 'expired', product: product?.name ?? batch.productId, warehouse: warehousesById.get(batch.warehouseId)?.name ?? batch.warehouseId, quantity: remaining, detail: this.text('انتهت صلاحية التشغيلة.', 'Batch has expired.'), date: batch.expiresAt });
        else if (days <= this.expiryWindowDays) alerts.push({ id: `expiry-${batch.id}`, kind: 'expiry', product: product?.name ?? batch.productId, warehouse: warehousesById.get(batch.warehouseId)?.name ?? batch.warehouseId, quantity: remaining, detail: this.text(`تنتهي صلاحية التشغيلة خلال ${days} يومًا.`, `Batch expires in ${days} days.`), date: batch.expiresAt });
      }
      this.alerts = alerts.sort((a, b) => (a.date ?? 0) - (b.date ?? 0));
    } catch { this.error = this.text('تعذر حساب تنبيهات المخزون.','Could not calculate stock alerts.'); }
    finally { this.loading = false; this.cdr.markForCheck(); }
  }
  alertName(kind: Alert['kind']): string {
    const labels: Record<Alert['kind'], [string, string]> = { out: ['نفاد','Out of stock'], low: ['نقص','Low stock'], high: ['زيادة','Overstock'], stale: ['راكد','No recent movement'], expiry: ['قرب انتهاء','Expiring soon'], expired: ['منتهي','Expired'] };
    return labels[kind][this.language.current() === 'ar' ? 0 : 1];
  }
}
