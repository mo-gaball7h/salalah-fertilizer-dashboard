import { Injectable, inject } from '@angular/core';
import type { Firestore } from 'firebase/firestore';
import { DemoStorage } from './demo-storage';
import { FirebaseBackendService } from './firebase-backend.service';
import { InventoryChange, StockMovement } from '../models/factory.models';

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

  async recordMovement(input: Omit<StockMovement, 'createdAt' | 'createdBy'>): Promise<void> {
    const session = this.storage.read<{ name?: string; username?: string } | null>('salalah-session', null);
    const movement: StockMovement = {
      ...input,
      createdAt: Date.now(),
      createdBy: session?.name || session?.username || 'Administrator',
    };
    if (this.firebase.isConfigured) await this.applyRemoteMovement(movement);
    const balances = this.storage.read<Array<{ id: string; warehouseId: string; productId: string; quantity: number; lastMovementAt: number }>>('factory-inventory', []);
    this.storage.write('factory-inventory', this.applyLocalChanges(balances, movement.changes, movement.createdAt));
    const movements = this.storage.read<StockMovement[]>('factory-stockMovements', []);
    this.storage.write('factory-stockMovements', [movement, ...movements]);
    const audit = this.storage.read<Array<Record<string, unknown>>>('factory-auditLogs', []);
    this.storage.write('factory-auditLogs', [{ id: movement.id, actor: movement.createdBy, action: 'inventory.movement', entity: movement.type, reference: movement.reference, createdAt: movement.createdAt }, ...audit]);
  }

  private applyLocalChanges(
    balances: Array<{ id: string; warehouseId: string; productId: string; quantity: number; lastMovementAt: number }>,
    changes: InventoryChange[],
    timestamp: number,
  ) {
    const next = [...balances];
    for (const change of changes) {
      const id = `${change.warehouseId}__${change.productId}`;
      const current = next.find((balance) => balance.id === id);
      const quantity = (current?.quantity ?? 0) + change.delta;
      if (quantity < 0) throw new Error(`Insufficient stock for product ${change.productId}.`);
      if (current) { current.quantity = quantity; current.lastMovementAt = timestamp; }
      else next.push({ id, warehouseId: change.warehouseId, productId: change.productId, quantity, lastMovementAt: timestamp });
    }
    return next;
  }

  private async applyRemoteMovement(movement: StockMovement): Promise<void> {
    const [{ getFirestore, doc, runTransaction, serverTimestamp }, { getApps, initializeApp }, { environment }] = await Promise.all([
      import('firebase/firestore'), import('firebase/app'), import('../../../environments/environment'),
    ]);
    const app = getApps()[0] ?? initializeApp(environment.firebase);
    const db = getFirestore(app) as Firestore;
    await runTransaction(db, async (transaction) => {
      const refs = movement.changes.map((change) => ({
        change,
        ref: doc(db, 'inventory', `${change.warehouseId}__${change.productId}`),
      }));
      const snapshots = await Promise.all(refs.map(({ ref }) => transaction.get(ref)));
      refs.forEach(({ change, ref }, index) => {
        const existing = snapshots[index].data();
        const quantity = Number(existing?.['quantity'] ?? 0) + change.delta;
        if (quantity < 0) throw new Error(`Insufficient stock for product ${change.productId}.`);
        transaction.set(ref, { id: ref.id, warehouseId: change.warehouseId, productId: change.productId, quantity, lastMovementAt: Date.now(), updatedAt: serverTimestamp() });
      });
      transaction.set(doc(db, 'stockMovements', movement.id), movement);
      transaction.set(doc(db, 'auditLogs', movement.id), { id: movement.id, actor: movement.createdBy, action: 'inventory.movement', entity: movement.type, reference: movement.reference, createdAt: movement.createdAt });
    });
  }
}
