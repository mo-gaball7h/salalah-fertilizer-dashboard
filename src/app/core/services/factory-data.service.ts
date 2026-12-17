import { Injectable, inject } from '@angular/core';
import type { Firestore } from 'firebase/firestore';
import { DemoStorage } from './demo-storage';
import { FirebaseBackendService } from './firebase-backend.service';
import { Batch, BillOfMaterials, FactoryOrder, InventoryBalance, InventoryChange, ProductionDowntime, ProductionOrder, ProvisionalInvoice, PurchaseOrder, QualityTest, StockMovement, WarehouseTransfer } from '../models/factory.models';

@Injectable({ providedIn: 'root' })
export class FactoryDataService {
  private readonly storage = inject(DemoStorage);
  private readonly firebase = inject(FirebaseBackendService);

  async list<T extends { id: string }>(collection: string): Promise<T[]> {
    if (this.firebase.isConfigured) {
      const rows = await this.firebase.list<T>(collection);
      this.storage.write(`factory-${collection}`, rows);
      return rows;
    }
    return this.storage.read<T[]>(`factory-${collection}`, []);
  }

  async save<T extends { id: string }>(collection: string, item: T): Promise<void> {
    if (this.firebase.isConfigured) await this.firebase.save(collection, item.id, item);
    const rows = this.storage.read<T[]>(`factory-${collection}`, []);
    this.storage.write(`factory-${collection}`, [...rows.filter((row) => row.id !== item.id), item]);
    if (collection !== 'auditLogs' && collection !== 'stockMovements' && collection !== 'inventory') {
      const actor = this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null);
      const log = { id: `AUD-${Date.now().toString(36)}-${item.id}`, actor: actor?.name || actor?.username || 'Administrator', action: `${collection}.save`, entity: collection, reference: item.id, createdAt: Date.now() };
      if (this.firebase.isConfigured) await this.firebase.save('auditLogs', log.id, log);
      const audit = this.storage.read<Array<Record<string, unknown>>>('factory-auditLogs', []);
      this.storage.write('factory-auditLogs', [log, ...audit]);
    }
  }

  async remove<T extends { id: string }>(collection: string, item: T): Promise<void> {
    if (this.firebase.isConfigured) await this.firebase.remove(collection, item.id);
    this.storage.write<T[]>(`factory-${collection}`, this.storage.read<T[]>(`factory-${collection}`, []).filter((row) => row.id !== item.id));
    const actor = this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null);
    const log = { id: `AUD-${Date.now().toString(36)}-${item.id}`, actor: actor?.name || actor?.username || 'Administrator', action: `${collection}.archive`, entity: collection, reference: item.id, createdAt: Date.now() };
    if (this.firebase.isConfigured) await this.firebase.save('auditLogs', log.id, log);
    const audit = this.storage.read<Array<Record<string, unknown>>>('factory-auditLogs', []);
    this.storage.write('factory-auditLogs', [log, ...audit]);
  }

  async saveMany(entries: Array<{ collection: string; item: { id: string } & Record<string, unknown> }>, action: string): Promise<void> {
    const actor = this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null);
    const now = Date.now();
    const auditEntries = entries.map(({ collection, item }, index) => ({
      collection: 'auditLogs',
      id: `AUD-${now.toString(36)}-${index}-${item.id}`,
      data: { actor: actor?.name || actor?.username || 'Administrator', action, entity: collection, reference: item.id, createdAt: now },
    }));
    if (this.firebase.isConfigured) {
      await this.firebase.saveBatch([
        ...entries.map(({ collection, item }) => ({ collection, id: item.id, data: item })),
        ...auditEntries,
      ]);
    }
    for (const { collection, item } of entries) {
      const key = `factory-${collection}`;
      const rows = this.storage.read<Array<{ id: string }>>(key, []);
      this.storage.write(key, [...rows.filter((row) => row.id !== item.id), item]);
    }
    const audit = this.storage.read<Array<Record<string, unknown>>>('factory-auditLogs', []);
    this.storage.write('factory-auditLogs', [...auditEntries.map(({ id, data }) => ({ id, ...data })), ...audit]);
  }

  async recordMovement(input: Omit<StockMovement, 'createdAt' | 'createdBy'>): Promise<void> {
    const session = this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null);
    const movement: StockMovement = {
      ...input,
      createdAt: Date.now(),
      createdBy: session?.name || session?.username || 'Administrator',
    };
    const applied = this.firebase.isConfigured ? await this.applyRemoteMovement(movement) : true;
    if (!applied) return;
    if (this.firebase.isConfigured) await this.syncRemote(['inventory', 'stockMovements']);
    else {
      const balances = this.storage.read<Array<{ id: string; warehouseId: string; productId: string; quantity: number; reservedQuantity?: number; lastMovementAt: number }>>('factory-inventory', []);
      this.storage.write('factory-inventory', this.applyLocalChanges(balances, movement.changes, movement.createdAt));
    }
    const movements = this.storage.read<StockMovement[]>('factory-stockMovements', []);
    this.storage.write('factory-stockMovements', [movement, ...movements.filter((item) => item.id !== movement.id)]);
    const audit = this.storage.read<Array<Record<string, unknown>>>('factory-auditLogs', []);
    this.storage.write('factory-auditLogs', [{ id: movement.id, actor: movement.createdBy, action: 'inventory.movement', entity: movement.type, reference: movement.reference, createdAt: movement.createdAt }, ...audit]);
  }

  async approveStocktake(session: { id: string; warehouseId: string; status: string; lines: Array<{ productId: string; systemQuantity: number; physicalQuantity: number | null }>; [key: string]: unknown }): Promise<void> {
    if (session.status !== 'pending' || session.lines.some((line) => line.physicalQuantity === null)) throw new Error('INVALID_STOCKTAKE');
    if (new Set(session.lines.map((line) => line.productId)).size !== session.lines.length || session.lines.some((line) => !Number.isFinite(line.physicalQuantity) || (line.physicalQuantity ?? 0) < 0)) throw new Error('INVALID_STOCKTAKE');
    const actor = this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null);
    const createdAt = Date.now();
    const changes = session.lines.map((line) => ({ warehouseId: session.warehouseId, productId: line.productId, delta: (line.physicalQuantity ?? line.systemQuantity) - line.systemQuantity })).filter((change) => change.delta !== 0);
    const movement: StockMovement = { id: `ADJ-${session.id}`, type: 'adjustment', reference: session.id, note: `Approved physical stocktake ${session.id}`, changes, createdAt, createdBy: actor?.name || actor?.username || 'Warehouse manager' };
    const approved = { ...session, status: 'approved', approvedAt: createdAt };
    let committed = true;
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction, serverTimestamp }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase);
      const db = getFirestore(app) as Firestore;
      committed = await runTransaction(db, async (transaction) => {
        const sessionRef = doc(db, 'stocktakes', session.id);
        const sessionSnapshot = await transaction.get(sessionRef);
        if (sessionSnapshot.data()?.['status'] === 'approved') return false;
        if (!sessionSnapshot.exists() || sessionSnapshot.data()?.['status'] !== 'pending') throw new Error('INVALID_STOCKTAKE');
        const movementRef = doc(db, 'stockMovements', movement.id);
        const movementSnapshot = await transaction.get(movementRef);
        if (movementSnapshot.exists()) throw new Error('STOCKTAKE_ALREADY_POSTED');
        const refs = session.lines.map((line) => ({ line, ref: doc(db, 'inventory', `${session.warehouseId}__${line.productId}`) }));
        const snapshots = await Promise.all(refs.map(({ ref }) => transaction.get(ref)));
        const differences = refs.map(({ line }, index) => ({ line, current: Number(snapshots[index].data()?.['quantity'] ?? 0), reserved: Number(snapshots[index].data()?.['reservedQuantity'] ?? 0) }));
        const stale = differences.find(({ line, current }) => current !== line.systemQuantity);
        if (stale) throw new Error('BALANCE_CHANGED');
        if (differences.some(({ line, reserved }) => (line.physicalQuantity ?? 0) < reserved)) throw new Error('RESERVED_STOCK');
        for (const [index, { line, ref }] of refs.entries()) {
          const delta = (line.physicalQuantity ?? line.systemQuantity) - line.systemQuantity;
          if (line.systemQuantity + delta < 0) throw new Error('INVALID_STOCKTAKE');
          if (delta !== 0) transaction.set(ref, { id: ref.id, warehouseId: session.warehouseId, productId: line.productId, quantity: line.systemQuantity + delta, reservedQuantity: differences[index].reserved, lastMovementAt: createdAt, lastMovementId: movement.id, updatedAt: serverTimestamp() });
        }
        if (changes.length) transaction.set(movementRef, movement);
        transaction.set(doc(db, 'auditLogs', movement.id), { id: movement.id, actor: movement.createdBy, action: 'inventory.stocktake.approve', entity: 'stocktake', reference: session.id, createdAt });
        transaction.set(sessionRef, approved);
        return true;
      });
    }
    if (!committed) return;
    if (this.firebase.isConfigured) { await this.syncRemote(['stocktakes', 'inventory', 'stockMovements']); return; }
    const sessions = this.storage.read<Array<{ id: string } & Record<string, unknown>>>('factory-stocktakes', []);
    this.storage.write('factory-stocktakes', [...sessions.filter((row) => row.id !== session.id), approved]);
    const balances = this.storage.read<Array<{ id: string; warehouseId: string; productId: string; quantity: number; reservedQuantity?: number; lastMovementAt: number }>>('factory-inventory', []);
    this.storage.write('factory-inventory', this.applyLocalChanges(balances, changes, createdAt));
    if (changes.length) {
      const movements = this.storage.read<StockMovement[]>('factory-stockMovements', []);
      this.storage.write('factory-stockMovements', [movement, ...movements.filter((item) => item.id !== movement.id)]);
    }
  }

  async deliverReleasedBatches(order: FactoryOrder): Promise<void> {
    if (order.status !== 'ready' || !Number.isFinite(order.quantity) || order.quantity <= 0) throw new Error('ORDER_NOT_READY');
    const eligible = (await this.list<Batch>('batches')).filter((batch) => batch.productId === order.productId && batch.warehouseId === order.warehouseId && batch.status === 'released').sort((a, b) => (a.expiresAt ?? Number.MAX_SAFE_INTEGER) - (b.expiresAt ?? Number.MAX_SAFE_INTEGER) || a.producedAt - b.producedAt);
    const allocations = (order.reservedBatches ?? []).map((allocation) => ({ batch: eligible.find((item) => item.id === allocation.batchId), quantity: allocation.quantity }));
    if (!allocations.length || allocations.some((item) => !item.batch) || allocations.reduce((total, item) => total + item.quantity, 0) !== order.quantity) throw new Error('ORDER_RESERVATION_MISSING');
    const session = this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null);
    const createdAt = Date.now();
    const movement: StockMovement = { id: `DLV-${order.id}`, type: 'order-delivery', reference: order.id, note: 'Customer delivery from quality-released batches', createdAt, createdBy: session?.name || session?.username || 'Warehouse operator', changes: [{ warehouseId: order.warehouseId, productId: order.productId, delta: -order.quantity }] };
    const dispatched = { ...order, status: 'dispatched' as const, dispatchedAt: createdAt };
    if (!this.firebase.isConfigured) {
      const current = this.storage.read<FactoryOrder[]>('factory-orders', []).find((item) => item.id === order.id);
      if (current?.status === 'dispatched' || current?.status === 'delivered') return;
      if (current?.status !== 'ready') throw new Error('ORDER_NOT_READY');
    }
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction, serverTimestamp }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase);
      const db = getFirestore(app) as Firestore;
      const posted = await runTransaction(db, async (transaction) => {
        const orderRef = doc(db, 'orders', order.id);
        const orderSnapshot = await transaction.get(orderRef);
        if (orderSnapshot.data()?.['status'] === 'dispatched' || orderSnapshot.data()?.['status'] === 'delivered') return false;
        const savedOrder = orderSnapshot.data();
        if (!orderSnapshot.exists() || savedOrder?.['status'] !== 'ready' || savedOrder?.['productId'] !== order.productId || savedOrder?.['warehouseId'] !== order.warehouseId || Number(savedOrder?.['quantity']) !== order.quantity || JSON.stringify(savedOrder?.['reservedBatches'] ?? []) !== JSON.stringify(order.reservedBatches ?? [])) throw new Error('ORDER_NOT_READY');
        const movementRef = doc(db, 'stockMovements', movement.id);
        const movementSnapshot = await transaction.get(movementRef);
        if (movementSnapshot.exists()) throw new Error('DELIVERY_ALREADY_POSTED');
        const inventoryRef = doc(db, 'inventory', `${order.warehouseId}__${order.productId}`);
        const inventorySnapshot = await transaction.get(inventoryRef);
        const batchRefs = allocations.map(({ batch }) => ({ batch: batch!, ref: doc(db, 'batches', batch!.id) }));
        const batchSnapshots = await Promise.all(batchRefs.map(({ ref }) => transaction.get(ref)));
        if (Number(inventorySnapshot.data()?.['quantity'] ?? 0) < order.quantity || Number(inventorySnapshot.data()?.['reservedQuantity'] ?? 0) < order.quantity) throw new Error('INSUFFICIENT_STOCK');
        const staleBatch = allocations.find((allocation, index) => batchSnapshots[index].data()?.['status'] !== 'released' || Number(batchSnapshots[index].data()?.['remainingQuantity'] ?? batchSnapshots[index].data()?.['quantity'] ?? 0) < allocation.quantity || Number(batchSnapshots[index].data()?.['reservedQuantity'] ?? 0) < allocation.quantity);
        if (staleBatch) throw new Error('BATCH_STOCK_CHANGED');
        transaction.set(inventoryRef, { id: inventoryRef.id, warehouseId: order.warehouseId, productId: order.productId, quantity: Number(inventorySnapshot.data()?.['quantity'] ?? 0) - order.quantity, reservedQuantity: Number(inventorySnapshot.data()?.['reservedQuantity'] ?? 0) - order.quantity, lastMovementAt: createdAt, lastMovementId: movement.id, lastOrderId: order.id, updatedAt: serverTimestamp() });
        transaction.set(movementRef, movement);
        transaction.set(doc(db, 'auditLogs', movement.id), { id: movement.id, actor: movement.createdBy, action: 'orders.dispatch', entity: 'order', reference: order.id, createdAt });
        allocations.forEach(({ quantity }, index) => transaction.set(batchRefs[index].ref, { ...batchSnapshots[index].data(), remainingQuantity: Number(batchSnapshots[index].data()?.['remainingQuantity'] ?? batchSnapshots[index].data()?.['quantity'] ?? 0) - quantity, reservedQuantity: Number(batchSnapshots[index].data()?.['reservedQuantity'] ?? 0) - quantity, lastOrderId: order.id }));
        transaction.set(orderRef, dispatched);
        return true;
      });
      if (!posted) return;
      await this.syncRemote(['inventory', 'stockMovements', 'orders', 'batches']);
      return;
    }
    const balances = this.storage.read<Array<{ id: string; warehouseId: string; productId: string; quantity: number; reservedQuantity?: number; lastMovementAt: number }>>('factory-inventory', []);
    this.storage.write('factory-inventory', this.applyLocalChanges(balances, movement.changes, createdAt));
    this.storage.write('factory-stockMovements', [movement, ...this.storage.read<StockMovement[]>('factory-stockMovements', []).filter((item) => item.id !== movement.id)]);
    this.storage.write('factory-orders', [...this.storage.read<FactoryOrder[]>('factory-orders', []).filter((item) => item.id !== order.id), dispatched]);
    const batches = this.storage.read<Batch[]>('factory-batches', []);
    this.storage.write('factory-batches', batches.map((batch) => { const allocation = allocations.find((item) => item.batch?.id === batch.id); return allocation ? { ...batch, remainingQuantity: Math.max(0, (batch.remainingQuantity ?? batch.quantity) - allocation.quantity), reservedQuantity: Math.max(0, (batch.reservedQuantity ?? 0) - allocation.quantity) } : batch; }));
    this.writeLocalAudit({ id: movement.id, actor: movement.createdBy, action: 'orders.dispatch', entity: 'order', reference: order.id, createdAt });
  }

  async confirmOrderDelivery(order: FactoryOrder, receivedBy: string): Promise<void> {
    if (order.status !== 'dispatched' || !receivedBy.trim()) throw new Error('ORDER_NOT_DISPATCHED');
    if (!this.firebase.isConfigured && this.storage.read<FactoryOrder[]>('factory-orders', []).find((item) => item.id === order.id)?.status === 'delivered') return;
    const deliveredAt = Date.now(); const delivered = { ...order, status: 'delivered' as const, deliveredAt, receivedBy: receivedBy.trim() };
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase); const db = getFirestore(app) as Firestore;
      const committed = await runTransaction(db, async (transaction) => {
        const orderRef = doc(db, 'orders', order.id); const orderSnapshot = await transaction.get(orderRef); const saved = orderSnapshot.data();
        if (orderSnapshot.exists() && saved?.['status'] === 'delivered') return false;
        if (!orderSnapshot.exists() || saved?.['status'] !== 'dispatched' || saved?.['dispatchedAt'] !== order.dispatchedAt) throw new Error('ORDER_NOT_DISPATCHED');
        const invoiceRef = order.invoiceId ? doc(db, 'provisionalInvoices', order.invoiceId) : null;
        const invoiceSnapshot = invoiceRef ? await transaction.get(invoiceRef) : null;
        transaction.set(orderRef, delivered);
        if (invoiceRef && invoiceSnapshot?.exists()) transaction.set(invoiceRef, { ...invoiceSnapshot.data(), status: 'delivered' });
        transaction.set(doc(db, 'auditLogs', `RCV-${order.id}`), { id: `RCV-${order.id}`, actor: receivedBy.trim(), action: 'orders.delivery.confirm', entity: 'order', reference: order.id, createdAt: deliveredAt });
        return true;
      });
      if (committed) await this.syncRemote(['orders', 'provisionalInvoices']);
      return;
    }
    this.storage.write('factory-orders', [...this.storage.read<FactoryOrder[]>('factory-orders', []).filter((item) => item.id !== order.id), delivered]);
    if (order.invoiceId) this.storage.write('factory-provisionalInvoices', this.storage.read<ProvisionalInvoice[]>('factory-provisionalInvoices', []).map((invoice) => invoice.id === order.invoiceId ? { ...invoice, status: 'delivered' } : invoice));
    this.writeLocalAudit({ id: `RCV-${order.id}`, actor: receivedBy.trim(), action: 'orders.delivery.confirm', entity: 'order', reference: order.id, createdAt: deliveredAt });
  }

  async reserveOrder(order: FactoryOrder): Promise<FactoryOrder> {
    if (order.status !== 'requested' || !Number.isFinite(order.quantity) || order.quantity <= 0) throw new Error('ORDER_NOT_RESERVABLE');
    const released = (await this.list<Batch>('batches')).filter((batch) => batch.productId === order.productId && batch.warehouseId === order.warehouseId && batch.status === 'released').sort((a, b) => (a.expiresAt ?? Number.MAX_SAFE_INTEGER) - (b.expiresAt ?? Number.MAX_SAFE_INTEGER) || a.producedAt - b.producedAt);
    let needed = order.quantity;
    const allocations: Array<{ batchId: string; quantity: number }> = [];
    for (const batch of released) {
      const available = Math.max(0, (batch.remainingQuantity ?? batch.quantity) - (batch.reservedQuantity ?? 0));
      const quantity = Math.min(needed, available);
      if (quantity > 0) allocations.push({ batchId: batch.id, quantity });
      needed -= quantity;
      if (needed <= 0) break;
    }
    if (needed > 0) throw new Error('INSUFFICIENT_RELEASED_BATCHES');
    const reserved: FactoryOrder = { ...order, status: 'processing', reservedBatches: allocations };
    const now = Date.now();
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction, serverTimestamp }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase);
      const db = getFirestore(app) as Firestore;
      await runTransaction(db, async (transaction) => {
        const orderRef = doc(db, 'orders', order.id);
        const orderSnapshot = await transaction.get(orderRef);
        const savedOrder = orderSnapshot.data();
        if (!orderSnapshot.exists() || savedOrder?.['status'] !== 'requested' || savedOrder?.['productId'] !== order.productId || savedOrder?.['warehouseId'] !== order.warehouseId || Number(savedOrder?.['quantity']) !== order.quantity) throw new Error('ORDER_NOT_RESERVABLE');
        const inventoryRef = doc(db, 'inventory', `${order.warehouseId}__${order.productId}`);
        const inventorySnapshot = await transaction.get(inventoryRef);
        const refs = allocations.map((allocation) => ({ allocation, ref: doc(db, 'batches', allocation.batchId) }));
        const snapshots = await Promise.all(refs.map(({ ref }) => transaction.get(ref)));
        const invoiceRef = order.invoiceId ? doc(db, 'provisionalInvoices', order.invoiceId) : null;
        const invoiceSnapshot = invoiceRef ? await transaction.get(invoiceRef) : null;
        const physical = Number(inventorySnapshot.data()?.['quantity'] ?? 0);
        const alreadyReserved = Number(inventorySnapshot.data()?.['reservedQuantity'] ?? 0);
        if (physical - alreadyReserved < order.quantity) throw new Error('INSUFFICIENT_STOCK');
        const stale = refs.find(({ allocation }, index) => { const batch = snapshots[index].data(); return batch?.['status'] !== 'released' || Number(batch?.['remainingQuantity'] ?? batch?.['quantity'] ?? 0) - Number(batch?.['reservedQuantity'] ?? 0) < allocation.quantity; });
        if (stale) throw new Error('BATCH_STOCK_CHANGED');
        transaction.set(inventoryRef, { id: inventoryRef.id, warehouseId: order.warehouseId, productId: order.productId, quantity: physical, reservedQuantity: alreadyReserved + order.quantity, lastMovementAt: Number(inventorySnapshot.data()?.['lastMovementAt'] ?? now), lastOrderId: order.id, updatedAt: serverTimestamp() });
        refs.forEach(({ allocation }, index) => transaction.set(refs[index].ref, { ...snapshots[index].data(), remainingQuantity: Number(snapshots[index].data()?.['remainingQuantity'] ?? snapshots[index].data()?.['quantity'] ?? 0), reservedQuantity: Number(snapshots[index].data()?.['reservedQuantity'] ?? 0) + allocation.quantity, lastOrderId: order.id }));
        transaction.set(orderRef, reserved);
        transaction.set(doc(db, 'auditLogs', `RES-${order.id}`), { id: `RES-${order.id}`, actor: this.storage.read<{ name?: string } | null>('salalah-session', null)?.name ?? 'Warehouse operator', action: 'orders.reserve', entity: 'order', reference: order.id, createdAt: now });
      });
      await this.syncRemote(['inventory', 'batches', 'orders']);
      return reserved;
    }
    const inventory = this.storage.read<Array<InventoryBalance & { id: string }>>('factory-inventory', []);
    const currentBalance = inventory.find((item) => item.warehouseId === order.warehouseId && item.productId === order.productId);
    if (!this.firebase.isConfigured && (currentBalance?.quantity ?? 0) - (currentBalance?.reservedQuantity ?? 0) < order.quantity) throw new Error('INSUFFICIENT_STOCK');
    this.storage.write('factory-inventory', inventory.map((item) => item.warehouseId === order.warehouseId && item.productId === order.productId ? { ...item, reservedQuantity: (item.reservedQuantity ?? 0) + order.quantity } : item));
    const batches = this.storage.read<Batch[]>('factory-batches', []);
    this.storage.write('factory-batches', batches.map((batch) => { const allocation = allocations.find((item) => item.batchId === batch.id); return allocation ? { ...batch, reservedQuantity: (batch.reservedQuantity ?? 0) + allocation.quantity } : batch; }));
    this.storage.write('factory-orders', [...this.storage.read<FactoryOrder[]>('factory-orders', []).filter((item) => item.id !== order.id), reserved]);
    return reserved;
  }

  async cancelOrderReservation(order: FactoryOrder): Promise<void> {
    if (!['requested', 'processing', 'ready'].includes(order.status)) throw new Error('ORDER_NOT_CANCELLABLE');
    const cancelled: FactoryOrder = { ...order, status: 'cancelled' };
    const allocations = order.reservedBatches ?? [];
    const now = Date.now();
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction, serverTimestamp }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase);
      const db = getFirestore(app) as Firestore;
      await runTransaction(db, async (transaction) => {
        const orderRef = doc(db, 'orders', order.id);
        const orderSnapshot = await transaction.get(orderRef);
        const savedOrder = orderSnapshot.data();
        if (!orderSnapshot.exists() || !['requested', 'processing', 'ready'].includes(String(savedOrder?.['status'])) || savedOrder?.['productId'] !== order.productId || savedOrder?.['warehouseId'] !== order.warehouseId || Number(savedOrder?.['quantity']) !== order.quantity || JSON.stringify(savedOrder?.['reservedBatches'] ?? []) !== JSON.stringify(order.reservedBatches ?? [])) throw new Error('ORDER_NOT_CANCELLABLE');
        const invoiceRef = order.invoiceId ? doc(db, 'provisionalInvoices', order.invoiceId) : null;
        const invoiceSnapshot = invoiceRef ? await transaction.get(invoiceRef) : null;
        const inventoryRef = allocations.length ? doc(db, 'inventory', `${order.warehouseId}__${order.productId}`) : null;
        const inventorySnapshot = inventoryRef ? await transaction.get(inventoryRef) : null;
        const refs = allocations.map((allocation) => ({ allocation, ref: doc(db, 'batches', allocation.batchId) }));
        const snapshots = await Promise.all(refs.map(({ ref }) => transaction.get(ref)));
        if (allocations.length && Number(inventorySnapshot?.data()?.['reservedQuantity'] ?? 0) < order.quantity) throw new Error('RESERVATION_MISMATCH');
        if (refs.some(({ allocation }, index) => Number(snapshots[index].data()?.['reservedQuantity'] ?? 0) < allocation.quantity)) throw new Error('RESERVATION_MISMATCH');
        if (inventoryRef && inventorySnapshot) transaction.set(inventoryRef, { ...inventorySnapshot.data(), reservedQuantity: Number(inventorySnapshot.data()?.['reservedQuantity'] ?? 0) - order.quantity, lastOrderId: order.id, updatedAt: serverTimestamp() });
        refs.forEach(({ allocation }, index) => transaction.set(refs[index].ref, { ...snapshots[index].data(), reservedQuantity: Number(snapshots[index].data()?.['reservedQuantity'] ?? 0) - allocation.quantity, lastOrderId: order.id }));
        transaction.set(orderRef, cancelled);
        if (invoiceRef && invoiceSnapshot?.exists()) transaction.set(invoiceRef, { ...invoiceSnapshot.data(), status: 'cancelled' });
        transaction.set(doc(db, 'auditLogs', `CANCEL-${order.id}`), { id: `CANCEL-${order.id}`, actor: this.storage.read<{ name?: string } | null>('salalah-session', null)?.name ?? 'Order operator', action: 'orders.cancel', entity: 'order', reference: order.id, createdAt: now });
      });
      await this.syncRemote(['inventory', 'batches', 'orders', 'provisionalInvoices']);
      return;
    }
    const inventory = this.storage.read<InventoryBalance[]>('factory-inventory', []);
    this.storage.write('factory-inventory', inventory.map((item) => item.warehouseId === order.warehouseId && item.productId === order.productId ? { ...item, reservedQuantity: Math.max(0, (item.reservedQuantity ?? 0) - (allocations.length ? order.quantity : 0)) } : item));
    this.storage.write('factory-batches', this.storage.read<Batch[]>('factory-batches', []).map((batch) => { const allocation = allocations.find((item) => item.batchId === batch.id); return allocation ? { ...batch, reservedQuantity: Math.max(0, (batch.reservedQuantity ?? 0) - allocation.quantity) } : batch; }));
    this.storage.write('factory-orders', [...this.storage.read<FactoryOrder[]>('factory-orders', []).filter((item) => item.id !== order.id), cancelled]);
    if (order.invoiceId) this.storage.write('factory-provisionalInvoices', this.storage.read<ProvisionalInvoice[]>('factory-provisionalInvoices', []).map((invoice) => invoice.id === order.invoiceId ? { ...invoice, status: 'cancelled' } : invoice));
  }

  async approveTransfer(transfer: WarehouseTransfer): Promise<void> {
    if (transfer.status !== 'requested' || transfer.sourceWarehouseId === transfer.destinationWarehouseId || transfer.quantity <= 0) throw new Error('INVALID_TRANSFER');
    const actor = this.storage.read<{ name?: string } | null>('salalah-session', null)?.name ?? 'Warehouse manager';
    const sourceBatches = (await this.list<Batch>('batches')).filter((batch) => batch.productId === transfer.productId && batch.warehouseId === transfer.sourceWarehouseId && batch.status === 'released').sort((a, b) => (a.expiresAt ?? Number.MAX_SAFE_INTEGER) - (b.expiresAt ?? Number.MAX_SAFE_INTEGER) || a.producedAt - b.producedAt);
    let remainingToAllocate = transfer.quantity;
    const batchAllocations: NonNullable<WarehouseTransfer['batchAllocations']> = [];
    for (const batch of sourceBatches) {
      const available = Math.max(0, (batch.remainingQuantity ?? batch.quantity) - (batch.reservedQuantity ?? 0));
      const quantity = Math.min(remainingToAllocate, available);
      if (quantity > 0) batchAllocations.push({ batchId: batch.id, quantity, status: batch.status, producedAt: batch.producedAt, expiresAt: batch.expiresAt, productionOrderId: batch.productionOrderId, purchaseOrderId: batch.purchaseOrderId });
      remainingToAllocate -= quantity;
      if (remainingToAllocate <= 1e-9) break;
    }
    if (sourceBatches.length && remainingToAllocate > 1e-9) throw new Error('INSUFFICIENT_RELEASED_BATCHES');
    const approved: WarehouseTransfer = { ...transfer, batchAllocations, status: 'approved', approvedBy: actor, approvedAt: Date.now() };
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction, serverTimestamp }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase); const db = getFirestore(app) as Firestore;
      await runTransaction(db, async (transaction) => {
        const transferRef = doc(db, 'transferRequests', transfer.id); const transferSnapshot = await transaction.get(transferRef);
        const savedTransfer = transferSnapshot.data();
        if (!transferSnapshot.exists() || savedTransfer?.['status'] !== 'requested' || savedTransfer?.['productId'] !== transfer.productId || savedTransfer?.['sourceWarehouseId'] !== transfer.sourceWarehouseId || savedTransfer?.['destinationWarehouseId'] !== transfer.destinationWarehouseId || Number(savedTransfer?.['quantity']) !== transfer.quantity) throw new Error('INVALID_TRANSFER');
        const inventoryRef = doc(db, 'inventory', `${transfer.sourceWarehouseId}__${transfer.productId}`); const snapshot = await transaction.get(inventoryRef);
        const batchRefs = batchAllocations.map((allocation) => ({ allocation, ref: doc(db, 'batches', allocation.batchId) }));
        const batchSnapshots = await Promise.all(batchRefs.map(({ ref }) => transaction.get(ref)));
        const quantity = Number(snapshot.data()?.['quantity'] ?? 0); const reserved = Number(snapshot.data()?.['reservedQuantity'] ?? 0);
        if (quantity - reserved < transfer.quantity) throw new Error('INSUFFICIENT_STOCK');
        if (batchRefs.some(({ allocation }, index) => { const data = batchSnapshots[index].data(); return !batchSnapshots[index].exists() || data?.['status'] !== 'released' || Number(data?.['remainingQuantity'] ?? data?.['quantity'] ?? 0) - Number(data?.['reservedQuantity'] ?? 0) < allocation.quantity; })) throw new Error('BATCH_STOCK_CHANGED');
        transaction.set(inventoryRef, { id: inventoryRef.id, warehouseId: transfer.sourceWarehouseId, productId: transfer.productId, quantity, reservedQuantity: reserved + transfer.quantity, lastMovementAt: Number(snapshot.data()?.['lastMovementAt'] ?? Date.now()), lastTransferRequestId: transfer.id, updatedAt: serverTimestamp() });
        batchRefs.forEach(({ allocation, ref }, index) => transaction.set(ref, { ...batchSnapshots[index].data(), reservedQuantity: Number(batchSnapshots[index].data()?.['reservedQuantity'] ?? 0) + allocation.quantity, lastTransferRequestId: transfer.id }));
        transaction.set(transferRef, approved);
        transaction.set(doc(db, 'auditLogs', `TR-APPROVE-${transfer.id}`), { id: `TR-APPROVE-${transfer.id}`, actor, action: 'inventory.transfer.approve', entity: 'transfer', reference: transfer.id, createdAt: approved.approvedAt });
      });
      await this.syncRemote(['transferRequests', 'inventory', 'batches']); return;
    }
    const balances = this.storage.read<InventoryBalance[]>('factory-inventory', []); const balance = balances.find((item) => item.warehouseId === transfer.sourceWarehouseId && item.productId === transfer.productId);
    if (!balance || balance.quantity - (balance.reservedQuantity ?? 0) < transfer.quantity) throw new Error('INSUFFICIENT_STOCK');
    this.storage.write('factory-inventory', balances.map((item) => item.id === balance.id ? { ...item, reservedQuantity: (item.reservedQuantity ?? 0) + transfer.quantity } : item));
    this.storage.write('factory-batches', this.storage.read<Batch[]>('factory-batches', []).map((batch) => { const allocation = batchAllocations.find((item) => item.batchId === batch.id); return allocation ? { ...batch, reservedQuantity: (batch.reservedQuantity ?? 0) + allocation.quantity } : batch; }));
    this.storage.write('factory-transferRequests', [...this.storage.read<WarehouseTransfer[]>('factory-transferRequests', []).filter((item) => item.id !== transfer.id), approved]);
  }

  async dispatchTransfer(transfer: WarehouseTransfer): Promise<void> {
    if (transfer.status !== 'approved') throw new Error('INVALID_TRANSFER');
    const now = Date.now(); const movementId = `TR-OUT-${transfer.id}`; const actor = this.storage.read<{ name?: string } | null>('salalah-session', null)?.name ?? 'Warehouse operator';
    const movement: StockMovement = { id: movementId, type: 'transfer', reference: transfer.id, note: `Transfer dispatched to ${transfer.destinationWarehouseId}`, createdAt: now, createdBy: actor, changes: [{ warehouseId: transfer.sourceWarehouseId, productId: transfer.productId, delta: -transfer.quantity }] };
    const dispatched: WarehouseTransfer = { ...transfer, status: 'dispatched', dispatchedAt: now };
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction, serverTimestamp }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase); const db = getFirestore(app) as Firestore;
      await runTransaction(db, async (transaction) => {
        const transferRef = doc(db, 'transferRequests', transfer.id); const transferSnapshot = await transaction.get(transferRef);
        const savedTransfer = transferSnapshot.data();
        if (!transferSnapshot.exists() || savedTransfer?.['status'] !== 'approved' || savedTransfer?.['productId'] !== transfer.productId || savedTransfer?.['sourceWarehouseId'] !== transfer.sourceWarehouseId || savedTransfer?.['destinationWarehouseId'] !== transfer.destinationWarehouseId || Number(savedTransfer?.['quantity']) !== transfer.quantity || JSON.stringify(savedTransfer?.['batchAllocations'] ?? []) !== JSON.stringify(transfer.batchAllocations ?? [])) throw new Error('INVALID_TRANSFER');
        const inventoryRef = doc(db, 'inventory', `${transfer.sourceWarehouseId}__${transfer.productId}`); const inventorySnapshot = await transaction.get(inventoryRef);
        const movementRef = doc(db, 'stockMovements', movementId); const movementSnapshot = await transaction.get(movementRef);
        const allocations = transfer.batchAllocations ?? [];
        const batchRefs = allocations.map((allocation) => ({ allocation, ref: doc(db, 'batches', allocation.batchId) }));
        const batchSnapshots = await Promise.all(batchRefs.map(({ ref }) => transaction.get(ref)));
        if (movementSnapshot.exists()) throw new Error('TRANSFER_ALREADY_POSTED');
        const quantity = Number(inventorySnapshot.data()?.['quantity'] ?? 0); const reserved = Number(inventorySnapshot.data()?.['reservedQuantity'] ?? 0);
        if (quantity < transfer.quantity || reserved < transfer.quantity) throw new Error('RESERVATION_MISMATCH');
        if (batchRefs.some(({ allocation }, index) => { const data = batchSnapshots[index].data(); return !batchSnapshots[index].exists() || data?.['status'] !== 'released' || Number(data?.['remainingQuantity'] ?? data?.['quantity'] ?? 0) < allocation.quantity || Number(data?.['reservedQuantity'] ?? 0) < allocation.quantity; })) throw new Error('BATCH_STOCK_CHANGED');
        transaction.set(inventoryRef, { id: inventoryRef.id, warehouseId: transfer.sourceWarehouseId, productId: transfer.productId, quantity: quantity - transfer.quantity, reservedQuantity: reserved - transfer.quantity, lastMovementAt: now, lastMovementId: movementId, updatedAt: serverTimestamp() });
        batchRefs.forEach(({ allocation, ref }, index) => transaction.set(ref, { ...batchSnapshots[index].data(), remainingQuantity: Number(batchSnapshots[index].data()?.['remainingQuantity'] ?? batchSnapshots[index].data()?.['quantity'] ?? 0) - allocation.quantity, reservedQuantity: Number(batchSnapshots[index].data()?.['reservedQuantity'] ?? 0) - allocation.quantity, lastTransferId: transfer.id }));
        transaction.set(movementRef, movement);
        transaction.set(doc(db, 'auditLogs', movementId), { id: movementId, actor, action: 'inventory.transfer.dispatch', entity: 'transfer', reference: transfer.id, createdAt: now });
        transaction.set(transferRef, dispatched);
      });
      await this.syncRemote(['transferRequests', 'inventory', 'stockMovements', 'batches']); return;
    }
    const balances = this.storage.read<InventoryBalance[]>('factory-inventory', []);
    this.storage.write('factory-inventory', balances.map((item) => item.warehouseId === transfer.sourceWarehouseId && item.productId === transfer.productId ? { ...item, quantity: item.quantity - transfer.quantity, reservedQuantity: Math.max(0, (item.reservedQuantity ?? 0) - transfer.quantity), lastMovementAt: now } : item));
    this.storage.write('factory-batches', this.storage.read<Batch[]>('factory-batches', []).map((batch) => { const allocation = (transfer.batchAllocations ?? []).find((item) => item.batchId === batch.id); return allocation ? { ...batch, remainingQuantity: (batch.remainingQuantity ?? batch.quantity) - allocation.quantity, reservedQuantity: Math.max(0, (batch.reservedQuantity ?? 0) - allocation.quantity), lastTransferId: transfer.id } : batch; }));
    this.storage.write('factory-stockMovements', [movement, ...this.storage.read<StockMovement[]>('factory-stockMovements', [])]);
    this.storage.write('factory-transferRequests', [...this.storage.read<WarehouseTransfer[]>('factory-transferRequests', []).filter((item) => item.id !== transfer.id), dispatched]);
  }

  async receiveTransfer(transfer: WarehouseTransfer, receivedBy: string): Promise<void> {
    if (transfer.status !== 'dispatched' || !receivedBy.trim()) throw new Error('INVALID_TRANSFER');
    const now = Date.now(); const movementId = `TR-IN-${transfer.id}`; const actor = receivedBy.trim();
    const movement: StockMovement = { id: movementId, type: 'transfer', reference: transfer.id, note: `Transfer received from ${transfer.sourceWarehouseId}`, createdAt: now, createdBy: actor, changes: [{ warehouseId: transfer.destinationWarehouseId, productId: transfer.productId, delta: transfer.quantity }] };
    const received: WarehouseTransfer = { ...transfer, status: 'received', receivedAt: now, receivedBy: actor };
    const inboundBatches: Batch[] = (transfer.batchAllocations ?? []).map((allocation, index) => ({ id: `B-${transfer.id}-${index + 1}`, parentBatchId: allocation.batchId, transferId: transfer.id, productId: transfer.productId, productionOrderId: allocation.productionOrderId, purchaseOrderId: allocation.purchaseOrderId, warehouseId: transfer.destinationWarehouseId, producedAt: allocation.producedAt, expiresAt: allocation.expiresAt, quantity: allocation.quantity, remainingQuantity: allocation.quantity, reservedQuantity: 0, status: allocation.status }));
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction, serverTimestamp }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase); const db = getFirestore(app) as Firestore;
      await runTransaction(db, async (transaction) => {
        const transferRef = doc(db, 'transferRequests', transfer.id); const transferSnapshot = await transaction.get(transferRef);
        const savedTransfer = transferSnapshot.data();
        if (!transferSnapshot.exists() || savedTransfer?.['status'] !== 'dispatched' || savedTransfer?.['productId'] !== transfer.productId || savedTransfer?.['sourceWarehouseId'] !== transfer.sourceWarehouseId || savedTransfer?.['destinationWarehouseId'] !== transfer.destinationWarehouseId || Number(savedTransfer?.['quantity']) !== transfer.quantity || JSON.stringify(savedTransfer?.['batchAllocations'] ?? []) !== JSON.stringify(transfer.batchAllocations ?? [])) throw new Error('INVALID_TRANSFER');
        const inventoryRef = doc(db, 'inventory', `${transfer.destinationWarehouseId}__${transfer.productId}`); const inventorySnapshot = await transaction.get(inventoryRef);
        const movementRef = doc(db, 'stockMovements', movementId); if ((await transaction.get(movementRef)).exists()) throw new Error('TRANSFER_ALREADY_POSTED');
        const inboundRefs = inboundBatches.map((batch) => ({ batch, ref: doc(db, 'batches', batch.id) }));
        const inboundSnapshots = await Promise.all(inboundRefs.map(({ ref }) => transaction.get(ref)));
        if (inboundSnapshots.some((snapshot) => snapshot.exists())) throw new Error('TRANSFER_BATCH_ALREADY_RECEIVED');
        const quantity = Number(inventorySnapshot.data()?.['quantity'] ?? 0); const reserved = Number(inventorySnapshot.data()?.['reservedQuantity'] ?? 0);
        transaction.set(inventoryRef, { id: inventoryRef.id, warehouseId: transfer.destinationWarehouseId, productId: transfer.productId, quantity: quantity + transfer.quantity, reservedQuantity: reserved, lastMovementAt: now, lastMovementId: movementId, updatedAt: serverTimestamp() });
        inboundRefs.forEach(({ ref, batch }) => transaction.set(ref, batch));
        transaction.set(movementRef, movement);
        transaction.set(doc(db, 'auditLogs', movementId), { id: movementId, actor, action: 'inventory.transfer.receive', entity: 'transfer', reference: transfer.id, createdAt: now });
        transaction.set(transferRef, received);
      });
      await this.syncRemote(['transferRequests', 'inventory', 'stockMovements', 'batches']); return;
    }
    const balances = this.storage.read<InventoryBalance[]>('factory-inventory', []);
    this.storage.write('factory-inventory', this.applyLocalChanges(balances, movement.changes, now));
    this.storage.write('factory-batches', [...this.storage.read<Batch[]>('factory-batches', []).filter((batch) => !inboundBatches.some((item) => item.id === batch.id)), ...inboundBatches]);
    this.storage.write('factory-stockMovements', [movement, ...this.storage.read<StockMovement[]>('factory-stockMovements', [])]);
    this.storage.write('factory-transferRequests', [...this.storage.read<WarehouseTransfer[]>('factory-transferRequests', []).filter((item) => item.id !== transfer.id), received]);
  }

  async receivePurchaseOrder(order: PurchaseOrder): Promise<void> {
    if (!['approved', 'ordered'].includes(order.status) || !Number.isFinite(order.quantity) || order.quantity <= 0) throw new Error('PURCHASE_NOT_RECEIVABLE');
    const now = Date.now();
    const session = this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null);
    const batch: Batch = { id: `B-${order.id}`, productId: order.productId, purchaseOrderId: order.id, warehouseId: order.warehouseId, producedAt: now, quantity: order.quantity, remainingQuantity: order.quantity, reservedQuantity: 0, status: 'quarantine' };
    const movement: StockMovement = { id: `RCV-${order.id}`, type: 'purchase-receipt', reference: order.id, note: 'Supplier receipt registered in quality quarantine', createdAt: now, createdBy: session?.name || session?.username || 'Receiving operator', changes: [{ warehouseId: order.warehouseId, productId: order.productId, delta: order.quantity }] };
    const received: PurchaseOrder = { ...order, status: 'received', receivedAt: now, batchId: batch.id };
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction, serverTimestamp }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase); const db = getFirestore(app) as Firestore;
      const committed = await runTransaction(db, async (transaction) => {
        const orderRef = doc(db, 'purchaseOrders', order.id); const orderSnapshot = await transaction.get(orderRef); const saved = orderSnapshot.data();
        if (saved?.['status'] === 'received') return false;
        if (!orderSnapshot.exists() || !['approved', 'ordered'].includes(String(saved?.['status'])) || saved?.['productId'] !== order.productId || saved?.['warehouseId'] !== order.warehouseId || Number(saved?.['quantity']) !== order.quantity) throw new Error('PURCHASE_NOT_RECEIVABLE');
        const movementRef = doc(db, 'stockMovements', movement.id); const movementSnapshot = await transaction.get(movementRef);
        if (movementSnapshot.exists()) throw new Error('RECEIPT_ALREADY_POSTED');
        const inventoryRef = doc(db, 'inventory', `${order.warehouseId}__${order.productId}`); const inventorySnapshot = await transaction.get(inventoryRef);
        const quantity = Number(inventorySnapshot.data()?.['quantity'] ?? 0) + order.quantity;
        transaction.set(inventoryRef, { id: inventoryRef.id, warehouseId: order.warehouseId, productId: order.productId, quantity, reservedQuantity: Number(inventorySnapshot.data()?.['reservedQuantity'] ?? 0), lastMovementAt: now, lastMovementId: movement.id, updatedAt: serverTimestamp() });
        transaction.set(doc(db, 'batches', batch.id), batch); transaction.set(movementRef, movement);
        transaction.set(doc(db, 'auditLogs', movement.id), { id: movement.id, actor: movement.createdBy, action: 'purchases.receive', entity: 'purchaseOrder', reference: order.id, createdAt: now });
        transaction.set(orderRef, received); return true;
      });
      if (committed) await this.syncRemote(['purchaseOrders', 'inventory', 'batches', 'stockMovements']);
      return;
    }
    const purchases = this.storage.read<PurchaseOrder[]>('factory-purchaseOrders', []);
    const saved = purchases.find((item) => item.id === order.id);
    if (!saved || !['approved', 'ordered'].includes(saved.status)) throw new Error('PURCHASE_NOT_RECEIVABLE');
    this.storage.write('factory-purchaseOrders', [...purchases.filter((item) => item.id !== order.id), received]);
    const inventory = this.storage.read<InventoryBalance[]>('factory-inventory', []);
    this.storage.write('factory-inventory', this.applyLocalChanges(inventory, movement.changes, now));
    this.storage.write('factory-batches', [...this.storage.read<Batch[]>('factory-batches', []).filter((item) => item.id !== batch.id), batch]);
    const movements = this.storage.read<StockMovement[]>('factory-stockMovements', []);
    this.storage.write('factory-stockMovements', [movement, ...movements.filter((item) => item.id !== movement.id)]);
  }

  async approvePurchaseOrder(order: PurchaseOrder): Promise<void> {
    if (order.status !== 'requested') throw new Error('PURCHASE_NOT_APPROVABLE');
    const now = Date.now();
    const session = this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null);
    const actor = session?.name || session?.username || 'Purchasing approver';
    const approved: PurchaseOrder = { ...order, status: 'approved', approvedAt: now, approvedBy: actor };
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase); const db = getFirestore(app) as Firestore;
      const committed = await runTransaction(db, async (transaction) => {
        const orderRef = doc(db, 'purchaseOrders', order.id); const snapshot = await transaction.get(orderRef); const saved = snapshot.data();
        if (!snapshot.exists() || saved?.['status'] !== 'requested' || saved?.['productId'] !== order.productId || Number(saved?.['quantity']) !== order.quantity || saved?.['warehouseId'] !== order.warehouseId) throw new Error('PURCHASE_NOT_APPROVABLE');
        transaction.set(orderRef, approved);
        transaction.set(doc(db, 'auditLogs', `APR-${order.id}`), { id: `APR-${order.id}`, actor, action: 'purchases.approve', entity: 'purchaseOrder', reference: order.id, createdAt: now });
        return true;
      });
      if (committed) await this.syncRemote(['purchaseOrders']);
      return;
    }
    const orders = this.storage.read<PurchaseOrder[]>('factory-purchaseOrders', []);
    const saved = orders.find((item) => item.id === order.id);
    if (!saved || saved.status !== 'requested') throw new Error('PURCHASE_NOT_APPROVABLE');
    this.storage.write('factory-purchaseOrders', [...orders.filter((item) => item.id !== order.id), approved]);
    const audit = this.storage.read<Array<Record<string, unknown>>>('factory-auditLogs', []);
    this.storage.write('factory-auditLogs', [{ id: `APR-${order.id}`, actor, action: 'purchases.approve', entity: 'purchaseOrder', reference: order.id, createdAt: now }, ...audit]);
  }

  async recordQualityTest(test: QualityTest): Promise<void> {
    const batches = this.storage.read<Batch[]>('factory-batches', []);
    const batch = batches.find((item) => item.id === test.batchId);
    if (!batch || batch.status !== 'quarantine') throw new Error('BATCH_NOT_IN_QUARANTINE');
    const status: Batch['status'] = test.result === 'accepted' ? 'released' : test.result === 'rejected' ? 'rejected' : 'quarantine';
    const updatedBatch = { ...batch, status, lastQualityTestId: test.id };
    const actor = test.inspector || 'Quality inspector';
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase); const db = getFirestore(app) as Firestore;
      const saved = await runTransaction(db, async (transaction) => {
        const batchRef = doc(db, 'batches', test.batchId); const batchSnapshot = await transaction.get(batchRef);
        if (!batchSnapshot.exists() || batchSnapshot.data()?.['status'] !== 'quarantine') throw new Error('BATCH_NOT_IN_QUARANTINE');
        const testRef = doc(db, 'qualityTests', test.id); const existing = await transaction.get(testRef);
        if (existing.exists()) throw new Error('QUALITY_TEST_ALREADY_EXISTS');
        transaction.set(testRef, test); transaction.set(batchRef, { ...batchSnapshot.data(), status, lastQualityTestId: test.id });
        transaction.set(doc(db, 'auditLogs', test.id), { id: test.id, actor, action: `quality.${test.result}`, entity: 'batch', reference: test.batchId, createdAt: test.createdAt });
        return true;
      });
      if (saved) await this.syncRemote(['qualityTests', 'batches']);
      return;
    }
    await this.save('qualityTests', test);
    this.storage.write('factory-batches', batches.map((item) => item.id === batch.id ? updatedBatch : item));
  }

  async approveProductionOrder(order: ProductionOrder, recipe: BillOfMaterials): Promise<void> {
    if (!['pending-approval', 'planned'].includes(order.status) || recipe.productId !== order.productId || recipe.status !== 'approved') throw new Error('INVALID_PRODUCTION_APPROVAL');
    const session = this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null);
    const approved: ProductionOrder = { ...order, status: 'approved', bomId: recipe.id, approvedBomSnapshot: { ...recipe, items: recipe.items.map((item) => ({ ...item })) }, approvedAt: Date.now(), approvedBy: session?.name || session?.username || 'Production approver' };
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase); const db = getFirestore(app) as Firestore;
      await runTransaction(db, async (transaction) => {
        const ref = doc(db, 'productionOrders', order.id); const snapshot = await transaction.get(ref); const current = snapshot.data();
        const recipeRef = doc(db, 'boms', recipe.id); const recipeSnapshot = await transaction.get(recipeRef); const currentRecipe = recipeSnapshot.data();
        if (!snapshot.exists() || !['pending-approval', 'planned'].includes(String(current?.['status'])) || current?.['productId'] !== order.productId || Number(current?.['targetQuantity']) !== order.targetQuantity) throw new Error('INVALID_PRODUCTION_APPROVAL');
        if (!recipeSnapshot.exists() || currentRecipe?.['status'] !== 'approved' || currentRecipe?.['productId'] !== order.productId || Number(currentRecipe?.['version']) !== recipe.version || Number(currentRecipe?.['referenceOutputQuantity']) !== recipe.referenceOutputQuantity || currentRecipe?.['referenceOutputUnit'] !== recipe.referenceOutputUnit || JSON.stringify(currentRecipe?.['items'] ?? []) !== JSON.stringify(recipe.items)) throw new Error('INVALID_APPROVED_RECIPE');
        transaction.set(ref, approved);
        transaction.set(doc(db, 'auditLogs', `APR-${order.id}`), { id: `APR-${order.id}`, actor: approved.approvedBy, action: 'production.order.approve', entity: 'productionOrder', reference: order.id, createdAt: approved.approvedAt });
      });
      await this.syncRemote(['productionOrders']);
      return;
    }
    const rows = this.storage.read<ProductionOrder[]>('factory-productionOrders', []);
    if (!rows.some((row) => row.id === order.id && ['pending-approval', 'planned'].includes(row.status))) throw new Error('INVALID_PRODUCTION_APPROVAL');
    this.storage.write('factory-productionOrders', [...rows.filter((row) => row.id !== order.id), approved]);
    this.writeLocalAudit({ id: `APR-${order.id}`, actor: approved.approvedBy!, action: 'production.order.approve', entity: 'productionOrder', reference: order.id, createdAt: approved.approvedAt! });
  }

  async issueProductionMaterials(order: ProductionOrder, recipe: BillOfMaterials): Promise<void> {
    if (order.status !== 'approved' || !order.rawWarehouseId || !order.approvedBomSnapshot || order.approvedBomSnapshot.id !== recipe.id || recipe.status !== 'approved' || recipe.referenceOutputQuantity <= 0) throw new Error('INVALID_PRODUCTION_START');
    const approvedBom = order.approvedBomSnapshot;
    const products = await this.list<import('../models/factory.models').FactoryProduct>('products');
    const outputProduct = products.find((product) => product.id === order.productId);
    if (!outputProduct?.unit) throw new Error('OUTPUT_UNIT_NOT_CONFIGURED');
    const factor = (product: import('../models/factory.models').FactoryProduct, unit: string): number | null => {
      if (!product.unit) return null;
      if (product.unit.trim().toLocaleLowerCase() === unit.trim().toLocaleLowerCase()) return 1;
      const conversion = product.unitConversions?.find((item) => item.unit.trim().toLocaleLowerCase() === unit.trim().toLocaleLowerCase());
      return conversion && Number.isFinite(conversion.toBaseFactor) && conversion.toBaseFactor > 0 ? conversion.toBaseFactor : null;
    };
    const outputFactor = factor(outputProduct, order.unit ?? outputProduct.unit);
    const referenceFactor = factor(outputProduct, recipe.referenceOutputUnit);
    if (outputFactor === null || referenceFactor === null) throw new Error('OUTPUT_UNIT_CONVERSION_MISSING');
    const scale = order.targetQuantity * outputFactor / (recipe.referenceOutputQuantity * referenceFactor);
    const availableBatches = (await this.list<Batch>('batches')).filter((batch) => batch.status === 'released' && batch.warehouseId === order.rawWarehouseId && (batch.remainingQuantity ?? batch.quantity) > (batch.reservedQuantity ?? 0)).sort((a, b) => (a.expiresAt ?? Number.MAX_SAFE_INTEGER) - (b.expiresAt ?? Number.MAX_SAFE_INTEGER) || a.producedAt - b.producedAt);
    const requirements = new Map<string, number>();
    for (const item of recipe.items) {
      const material = products.find((product) => product.id === item.rawMaterialId);
      const materialFactor = material ? factor(material, item.unit) : null;
      if (!material || material.kind !== 'raw-material' || materialFactor === null) throw new Error('MATERIAL_UNIT_CONVERSION_MISSING');
      requirements.set(item.rawMaterialId, (requirements.get(item.rawMaterialId) ?? 0) + item.quantity * materialFactor * scale);
    }
    const allocations: Array<{ batchId: string; productId: string; quantity: number }> = [];
    for (const [productId, required] of requirements) {
      let needed = required;
      for (const batch of availableBatches.filter((item) => item.productId === productId)) {
        const available = Math.max(0, (batch.remainingQuantity ?? batch.quantity) - (batch.reservedQuantity ?? 0));
        const quantity = Math.min(needed, available);
        if (quantity > 0) allocations.push({ batchId: batch.id, productId, quantity });
        needed -= quantity;
        if (needed <= 1e-9) break;
      }
      if (needed > 1e-9) throw new Error('INSUFFICIENT_RELEASED_BATCHES');
    }
    const changes = [...requirements].map(([productId, quantity]) => ({ warehouseId: order.rawWarehouseId!, productId, delta: -quantity }));
    const now = Date.now(); const session = this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null);
    const movement: StockMovement = { id: `ISS-${order.id}`, type: 'production-input', reference: order.id, note: `Issue per approved recipe ${recipe.id}`, createdAt: now, createdBy: session?.name || session?.username || 'Production operator', changes };
    const started: ProductionOrder = { ...order, bomId: recipe.id, inputBatches: allocations, status: 'in-progress', startedAt: now };
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction, serverTimestamp }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase); const db = getFirestore(app) as Firestore;
      const committed = await runTransaction(db, async (transaction) => {
        const orderRef = doc(db, 'productionOrders', order.id); const orderSnapshot = await transaction.get(orderRef); const currentOrder = orderSnapshot.data();
        if (!orderSnapshot.exists() || currentOrder?.['status'] !== 'approved' || currentOrder?.['productId'] !== order.productId || Number(currentOrder?.['targetQuantity']) !== order.targetQuantity || currentOrder?.['rawWarehouseId'] !== order.rawWarehouseId || currentOrder?.['approvedAt'] !== order.approvedAt) throw new Error('INVALID_PRODUCTION_START');
        const recipeRef = doc(db, 'boms', recipe.id); const recipeSnapshot = await transaction.get(recipeRef); const currentRecipe = recipeSnapshot.data();
        const savedBom = currentOrder?.['approvedBomSnapshot'] as BillOfMaterials | undefined;
        const normalizeItems = (items: BillOfMaterials['items']): string => JSON.stringify(items.map((item) => [item.rawMaterialId, item.quantity, item.unit]));
        if (!recipeSnapshot.exists() || !['approved', 'retired'].includes(String(currentRecipe?.['status'])) || currentRecipe?.['productId'] !== recipe.productId || Number(currentRecipe?.['version']) !== recipe.version || Number(currentRecipe?.['referenceOutputQuantity']) !== recipe.referenceOutputQuantity || currentRecipe?.['referenceOutputUnit'] !== recipe.referenceOutputUnit || JSON.stringify(currentRecipe?.['items'] ?? []) !== JSON.stringify(recipe.items) || savedBom?.id !== approvedBom.id || savedBom?.version !== approvedBom.version || savedBom?.referenceOutputQuantity !== approvedBom.referenceOutputQuantity || savedBom?.referenceOutputUnit !== approvedBom.referenceOutputUnit || normalizeItems(savedBom?.items ?? []) !== normalizeItems(approvedBom.items)) throw new Error('INVALID_APPROVED_RECIPE');
        const movementRef = doc(db, 'stockMovements', movement.id); if ((await transaction.get(movementRef)).exists()) throw new Error('PRODUCTION_ISSUE_ALREADY_POSTED');
        const inventoryRefs = changes.map((change) => ({ change, ref: doc(db, 'inventory', `${change.warehouseId}__${change.productId}`) }));
        const inventorySnapshots = await Promise.all(inventoryRefs.map(({ ref }) => transaction.get(ref)));
        const batchRefs = allocations.map((allocation) => ({ allocation, ref: doc(db, 'batches', allocation.batchId) }));
        const batchSnapshots = await Promise.all(batchRefs.map(({ ref }) => transaction.get(ref)));
        for (const [index, { change, ref }] of inventoryRefs.entries()) {
          const data = inventorySnapshots[index].data(); const quantity = Number(data?.['quantity'] ?? 0); const reserved = Number(data?.['reservedQuantity'] ?? 0);
          if (quantity - reserved < -change.delta) throw new Error('INSUFFICIENT_INVENTORY');
          transaction.set(ref, { id: ref.id, warehouseId: change.warehouseId, productId: change.productId, quantity: quantity + change.delta, reservedQuantity: reserved, lastMovementAt: now, lastMovementId: movement.id, updatedAt: serverTimestamp() });
        }
        for (const [index, { allocation, ref }] of batchRefs.entries()) {
          const data = batchSnapshots[index].data(); const remaining = Number(data?.['remainingQuantity'] ?? data?.['quantity'] ?? 0); const reserved = Number(data?.['reservedQuantity'] ?? 0);
          if (!batchSnapshots[index].exists() || data?.['status'] !== 'released' || remaining - reserved < allocation.quantity) throw new Error('BATCH_STOCK_CHANGED');
          transaction.set(ref, { ...data, remainingQuantity: remaining - allocation.quantity, lastMovementId: movement.id });
        }
        transaction.set(movementRef, movement); transaction.set(orderRef, started);
        transaction.set(doc(db, 'auditLogs', movement.id), { id: movement.id, actor: movement.createdBy, action: 'production.materials.issue', entity: 'productionOrder', reference: order.id, createdAt: now });
        return true;
      });
      if (committed) await this.syncRemote(['productionOrders', 'inventory', 'batches', 'stockMovements']);
      return;
    }
    const inventory = this.storage.read<InventoryBalance[]>('factory-inventory', []);
    const nextInventory = this.applyLocalChanges(inventory, changes, now);
    this.storage.write('factory-inventory', nextInventory);
    this.storage.write('factory-batches', this.storage.read<Batch[]>('factory-batches', []).map((batch) => { const allocation = allocations.find((item) => item.batchId === batch.id); return allocation ? { ...batch, remainingQuantity: (batch.remainingQuantity ?? batch.quantity) - allocation.quantity } : batch; }));
    this.storage.write('factory-productionOrders', [...this.storage.read<ProductionOrder[]>('factory-productionOrders', []).filter((item) => item.id !== order.id), started]);
    const movements = this.storage.read<StockMovement[]>('factory-stockMovements', []); this.storage.write('factory-stockMovements', [movement, ...movements.filter((item) => item.id !== movement.id)]);
  }

  async startProductionDowntime(order: ProductionOrder, reason: string): Promise<ProductionDowntime> {
    if (order.status !== 'in-progress' || order.activeDowntimeId || !reason.trim()) throw new Error(order.activeDowntimeId ? 'DOWNTIME_ALREADY_OPEN' : 'INVALID_DOWNTIME');
    const actor = this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null);
    const downtime: ProductionDowntime = { id: `DT-${order.id}-${Date.now().toString(36)}`, productionOrderId: order.id, productionLine: order.productionLine, reason: reason.trim(), reportedBy: actor?.name || actor?.username || 'Production operator', startedAt: Date.now(), endedAt: null };
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase); const db = getFirestore(app) as Firestore;
      await runTransaction(db, async (transaction) => {
        const orderRef = doc(db, 'productionOrders', order.id); const orderSnapshot = await transaction.get(orderRef);
        if (!orderSnapshot.exists() || orderSnapshot.data()?.['status'] !== 'in-progress') throw new Error('INVALID_PRODUCTION_STATE');
        if (orderSnapshot.data()?.['activeDowntimeId']) throw new Error('DOWNTIME_ALREADY_OPEN');
        transaction.set(doc(db, 'downtimeLogs', downtime.id), downtime);
        transaction.update(orderRef, { activeDowntimeId: downtime.id });
        transaction.set(doc(db, 'auditLogs', downtime.id), { id: downtime.id, actor: downtime.reportedBy, action: 'production.downtime.start', entity: 'productionOrder', reference: order.id, createdAt: downtime.startedAt });
      });
    } else {
      const current = this.storage.read<ProductionOrder[]>('factory-productionOrders', []).find((item) => item.id === order.id);
      if (current?.activeDowntimeId) throw new Error('DOWNTIME_ALREADY_OPEN');
    }
    const rows = this.storage.read<ProductionDowntime[]>('factory-downtimeLogs', []); this.storage.write('factory-downtimeLogs', [downtime, ...rows]);
    this.storage.write('factory-productionOrders', this.storage.read<ProductionOrder[]>('factory-productionOrders', []).map((item) => item.id === order.id ? { ...item, activeDowntimeId: downtime.id } : item));
    if (!this.firebase.isConfigured) this.writeLocalAudit({ id: downtime.id, actor: downtime.reportedBy, action: 'production.downtime.start', entity: 'productionOrder', reference: order.id, createdAt: downtime.startedAt });
    return downtime;
  }

  async endProductionDowntime(entry: ProductionDowntime): Promise<void> {
    if (entry.endedAt) throw new Error('DOWNTIME_ALREADY_CLOSED');
    const endedAt = Date.now(); const closed = { ...entry, endedAt };
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase); const db = getFirestore(app) as Firestore;
      await runTransaction(db, async (transaction) => {
        const ref = doc(db, 'downtimeLogs', entry.id); const snapshot = await transaction.get(ref); const saved = snapshot.data();
        if (!snapshot.exists() || saved?.['productionOrderId'] !== entry.productionOrderId || saved?.['endedAt'] != null || Number(saved?.['startedAt']) !== entry.startedAt) throw new Error('INVALID_DOWNTIME_STATE');
        const orderRef = doc(db, 'productionOrders', entry.productionOrderId); const orderSnapshot = await transaction.get(orderRef);
        if (!orderSnapshot.exists() || orderSnapshot.data()?.['activeDowntimeId'] !== entry.id) throw new Error('INVALID_DOWNTIME_STATE');
        transaction.update(ref, { endedAt });
        transaction.update(orderRef, { activeDowntimeId: null });
        transaction.set(doc(db, 'auditLogs', `END-${entry.id}`), { id: `END-${entry.id}`, actor: this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null)?.name || 'Production operator', action: 'production.downtime.end', entity: 'productionOrder', reference: entry.productionOrderId, createdAt: endedAt });
      });
    }
    this.storage.write('factory-downtimeLogs', this.storage.read<ProductionDowntime[]>('factory-downtimeLogs', []).map((row) => row.id === entry.id ? closed : row));
    this.storage.write('factory-productionOrders', this.storage.read<ProductionOrder[]>('factory-productionOrders', []).map((item) => item.id === entry.productionOrderId ? { ...item, activeDowntimeId: undefined } : item));
    if (!this.firebase.isConfigured) this.writeLocalAudit({ id: `END-${entry.id}`, actor: this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null)?.name || 'Production operator', action: 'production.downtime.end', entity: 'productionOrder', reference: entry.productionOrderId, createdAt: endedAt });
  }

  async completeProduction(order: ProductionOrder, batch: Batch, wasteQuantity = 0, actualInputs: Array<{ productId: string; quantity: number }> = []): Promise<void> {
    if (order.status !== 'in-progress' || order.activeDowntimeId || !order.finishedWarehouseId || !Number.isFinite(batch.quantity) || batch.quantity <= 0 || !Number.isFinite(wasteQuantity) || wasteQuantity < 0) throw new Error('INVALID_PRODUCTION_COMPLETION');
    const issuedByProduct = new Map<string, number>();
    for (const allocation of order.inputBatches ?? []) issuedByProduct.set(allocation.productId, (issuedByProduct.get(allocation.productId) ?? 0) + allocation.quantity);
    if ((order.inputBatches ?? []).length && (actualInputs.length !== issuedByProduct.size || actualInputs.some((item) => !issuedByProduct.has(item.productId) || !Number.isFinite(item.quantity) || item.quantity < 0 || item.quantity > (issuedByProduct.get(item.productId) ?? 0)) || [...issuedByProduct.keys()].some((productId) => !actualInputs.some((item) => item.productId === productId)))) throw new Error('INVALID_ACTUAL_CONSUMPTION');
    const returnsByBatch = new Map<string, number>();
    for (const [productId, issued] of issuedByProduct) {
      let toReturn = issued - (actualInputs.find((item) => item.productId === productId)?.quantity ?? issued);
      for (const allocation of [...(order.inputBatches ?? [])].reverse().filter((item) => item.productId === productId)) {
        const returned = Math.min(toReturn, allocation.quantity);
        if (returned > 0) returnsByBatch.set(allocation.batchId, returned);
        toReturn -= returned;
        if (toReturn <= 1e-9) break;
      }
      if (toReturn > 1e-9) throw new Error('INVALID_ACTUAL_CONSUMPTION');
    }
    const returnChanges = [...issuedByProduct.keys()].map((productId) => ({ warehouseId: order.rawWarehouseId!, productId, delta: issuedByProduct.get(productId)! - (actualInputs.find((item) => item.productId === productId)?.quantity ?? issuedByProduct.get(productId)!) })).filter((change) => change.delta > 0);
    const actor = this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null);
    const createdAt = Date.now();
    const movement: StockMovement = { id: `OUT-${order.id}`, type: 'production-output', reference: order.id, note: 'Finished production batch awaiting quality release', createdAt, createdBy: actor?.name || actor?.username || 'Production operator', changes: [{ warehouseId: order.finishedWarehouseId, productId: order.productId, delta: batch.quantity }] };
    const completed: ProductionOrder = { ...order, status: 'completed', actualQuantity: batch.quantity, wasteQuantity, actualInputs, completedAt: createdAt, batchId: batch.id };
    const returned: StockMovement | null = returnChanges.length ? { id: `RET-${order.id}`, type: 'return', reference: order.id, note: 'Unused issued materials returned after production consumption reconciliation', createdAt, createdBy: movement.createdBy, changes: returnChanges } : null;
    let posted = true;
    if (this.firebase.isConfigured) {
      const [{ getFirestore, doc, runTransaction, serverTimestamp }, { getApps, initializeApp }, { environment }] = await Promise.all([import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment')]);
      const app = getApps()[0] ?? initializeApp(environment.firebase);
      const db = getFirestore(app) as Firestore;
      posted = await runTransaction(db, async (transaction) => {
        const orderRef = doc(db, 'productionOrders', order.id);
        const currentOrder = await transaction.get(orderRef);
        if (currentOrder.data()?.['status'] === 'completed') return false;
        if (!currentOrder.exists() || currentOrder.data()?.['status'] !== 'in-progress' || currentOrder.data()?.['activeDowntimeId']) throw new Error('INVALID_PRODUCTION_COMPLETION');
        const movementRef = doc(db, 'stockMovements', movement.id);
        const existingMovement = await transaction.get(movementRef);
        if (existingMovement.exists()) throw new Error('PRODUCTION_OUTPUT_ALREADY_POSTED');
        const inventoryRef = doc(db, 'inventory', `${order.finishedWarehouseId}__${order.productId}`);
        const currentInventory = await transaction.get(inventoryRef);
        const inputBatchRefs = [...returnsByBatch.entries()].map(([batchId, quantity]) => ({ batchId, quantity, ref: doc(db, 'batches', batchId) }));
        const inputBatchSnapshots = await Promise.all(inputBatchRefs.map(({ ref }) => transaction.get(ref)));
        const returnInventoryRefs = returnChanges.map((change) => ({ change, ref: doc(db, 'inventory', `${change.warehouseId}__${change.productId}`) }));
        const returnInventorySnapshots = await Promise.all(returnInventoryRefs.map(({ ref }) => transaction.get(ref)));
        const nextQuantity = Number(currentInventory.data()?.['quantity'] ?? 0) + batch.quantity;
        transaction.set(inventoryRef, { id: inventoryRef.id, warehouseId: order.finishedWarehouseId, productId: order.productId, quantity: nextQuantity, reservedQuantity: Number(currentInventory.data()?.['reservedQuantity'] ?? 0), lastMovementAt: createdAt, lastMovementId: movement.id, updatedAt: serverTimestamp() });
        for (const [index, { change, ref }] of returnInventoryRefs.entries()) {
          const data = returnInventorySnapshots[index].data();
          transaction.set(ref, { id: ref.id, warehouseId: change.warehouseId, productId: change.productId, quantity: Number(data?.['quantity'] ?? 0) + change.delta, reservedQuantity: Number(data?.['reservedQuantity'] ?? 0), lastMovementAt: createdAt, lastMovementId: returned!.id, updatedAt: serverTimestamp() });
        }
        for (const [index, { quantity, ref }] of inputBatchRefs.entries()) {
          const data = inputBatchSnapshots[index].data();
          if (!inputBatchSnapshots[index].exists() || data?.['status'] !== 'released') throw new Error('INPUT_BATCH_NO_LONGER_RELEASED');
          transaction.set(ref, { ...data, remainingQuantity: Number(data?.['remainingQuantity'] ?? data?.['quantity'] ?? 0) + quantity, lastMovementId: returned!.id, lastProductionOrderId: order.id });
        }
        transaction.set(movementRef, movement);
        if (returned) transaction.set(doc(db, 'stockMovements', returned.id), returned);
        transaction.set(doc(db, 'auditLogs', movement.id), { id: movement.id, actor: movement.createdBy, action: 'production.output', entity: 'productionOrder', reference: order.id, createdAt });
        if (returned) transaction.set(doc(db, 'auditLogs', returned.id), { id: returned.id, actor: returned.createdBy, action: 'production.materials.reconcile', entity: 'productionOrder', reference: order.id, createdAt });
        transaction.set(doc(db, 'batches', batch.id), { ...batch, lastMovementId: movement.id });
        transaction.set(orderRef, completed);
        return true;
      });
    }
    if (!posted) return;
    if (this.firebase.isConfigured) { await this.syncRemote(['inventory', 'stockMovements', 'batches', 'productionOrders']); return; }
    const currentLocalOrder = this.storage.read<ProductionOrder[]>('factory-productionOrders', []).find((item) => item.id === order.id);
    if (currentLocalOrder?.activeDowntimeId) throw new Error('INVALID_PRODUCTION_COMPLETION');
    const balances = this.storage.read<Array<{ id: string; warehouseId: string; productId: string; quantity: number; reservedQuantity?: number; lastMovementAt: number }>>('factory-inventory', []);
    const completedBalances = this.applyLocalChanges(balances, [...returnChanges, ...movement.changes], createdAt);
    this.storage.write('factory-inventory', completedBalances);
    const existingMovements = this.storage.read<StockMovement[]>('factory-stockMovements', []);
    this.storage.write('factory-stockMovements', [movement, ...(returned ? [returned] : []), ...existingMovements.filter((item) => item.id !== movement.id && item.id !== returned?.id)]);
    this.storage.write('factory-batches', this.storage.read<Batch[]>('factory-batches', []).map((item) => { const quantity = returnsByBatch.get(item.id) ?? 0; return quantity ? { ...item, remainingQuantity: (item.remainingQuantity ?? item.quantity) + quantity } : item; }));
    this.storage.write('factory-batches', [...this.storage.read<Array<{ id: string }>>('factory-batches', []).filter((item) => item.id !== batch.id), batch]);
    this.storage.write('factory-productionOrders', [...this.storage.read<Array<{ id: string }>>('factory-productionOrders', []).filter((item) => item.id !== order.id), completed]);
  }

  private applyLocalChanges(
    balances: Array<{ id: string; warehouseId: string; productId: string; quantity: number; reservedQuantity?: number; lastMovementAt: number }>,
    changes: InventoryChange[],
    timestamp: number,
  ) {
    const next = [...balances];
    for (const change of changes) {
      const id = `${change.warehouseId}__${change.productId}`;
      const current = next.find((balance) => balance.id === id);
      const quantity = (current?.quantity ?? 0) + change.delta;
      if (quantity < (current?.reservedQuantity ?? 0)) throw new Error(`Insufficient available stock for product ${change.productId}.`);
      if (current) { current.quantity = quantity; current.lastMovementAt = timestamp; }
      else next.push({ id, warehouseId: change.warehouseId, productId: change.productId, quantity, lastMovementAt: timestamp });
    }
    return next;
  }

  private writeLocalAudit(entry: { id: string; actor: string; action: string; entity: string; reference: string; createdAt: number }): void {
    const rows = this.storage.read<Array<typeof entry>>('factory-auditLogs', []);
    this.storage.write('factory-auditLogs', [entry, ...rows.filter((row) => row.id !== entry.id)]);
  }

  private async applyRemoteMovement(movement: StockMovement): Promise<boolean> {
    const [{ getFirestore, doc, runTransaction, serverTimestamp }, { getApps, initializeApp }, { environment }] = await Promise.all([
      import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment'),
    ]);
    const app = getApps()[0] ?? initializeApp(environment.firebase);
    const db = getFirestore(app) as Firestore;
    return runTransaction(db, async (transaction) => {
      const movementRef = doc(db, 'stockMovements', movement.id);
      if ((await transaction.get(movementRef)).exists()) return false;
      const refs = movement.changes.map((change) => ({
        change,
        ref: doc(db, 'inventory', `${change.warehouseId}__${change.productId}`),
      }));
      const snapshots = await Promise.all(refs.map(({ ref }) => transaction.get(ref)));
      refs.forEach(({ change, ref }, index) => {
        const existing = snapshots[index].data();
        const quantity = Number(existing?.['quantity'] ?? 0) + change.delta;
        const reservedQuantity = Number(existing?.['reservedQuantity'] ?? 0);
        if (quantity < reservedQuantity) throw new Error(`Insufficient available stock for product ${change.productId}.`);
        transaction.set(ref, { id: ref.id, warehouseId: change.warehouseId, productId: change.productId, quantity, reservedQuantity, lastMovementAt: Date.now(), lastMovementId: movement.id, updatedAt: serverTimestamp() });
      });
      transaction.set(movementRef, movement);
      transaction.set(doc(db, 'auditLogs', movement.id), { id: movement.id, actor: movement.createdBy, action: 'inventory.movement', entity: movement.type, reference: movement.reference, createdAt: movement.createdAt });
      return true;
    });
  }

  private async syncRemote(collections: string[]): Promise<void> {
    await Promise.all(collections.map(async (collection) => {
      const rows = await this.firebase.list<Record<string, unknown>>(collection);
      this.storage.write(`factory-${collection}`, rows);
    }));
  }
}
