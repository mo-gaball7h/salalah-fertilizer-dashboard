import { Injectable, inject } from '@angular/core';
import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { environment, firebaseConfigured } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class FirebaseBackendService {
  private readonly appPromise: Promise<FirebaseApp> | null = firebaseConfigured ? import('firebase/app').then(({ getApps, initializeApp }) => getApps()[0] ?? initializeApp(environment.firebase)) : null;
  readonly isConfigured = firebaseConfigured;

  async list<T>(path: string): Promise<Array<T & { id: string }>> {
    const { collection, getDocs } = await import('firebase/firestore');
    const db = await this.firestore();
    const snapshot = await getDocs(collection(db, path));
    return snapshot.docs.map((item) => ({ ...item.data(), id: item.id }) as T & { id: string });
  }

  async get<T>(path: string, id: string): Promise<(T & { id: string }) | null> {
    const { doc, getDoc } = await import('firebase/firestore');
    const snapshot = await getDoc(doc(await this.firestore(), path, id));
    return snapshot.exists() ? ({ ...snapshot.data(), id: snapshot.id } as T & { id: string }) : null;
  }

  async save<T extends object>(path: string, id: string, value: T): Promise<void> {
    const { doc, setDoc } = await import('firebase/firestore');
    const { id: _ignored, ...data } = value as T & { id?: string };
    await setDoc(doc(await this.firestore(), path, id), data, { merge: true });
  }

  async remove(path: string, id: string): Promise<void> {
    const { deleteDoc, doc } = await import('firebase/firestore');
    await deleteDoc(doc(await this.firestore(), path, id));
  }

  async uploadProductImage(file: File, productCode: string): Promise<string> {
    const { getStorage, ref, uploadBytes, getDownloadURL } = await import('firebase/storage');
    const storage = getStorage(await this.app());
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const imageRef = ref(storage, `products/${encodeURIComponent(productCode)}/${Date.now()}-${safeName}`);
    const uploaded = await uploadBytes(imageRef, file, { contentType: file.type });
    return getDownloadURL(uploaded.ref);
  }

  async signIn(email: string, password: string): Promise<{ uid: string; email: string | null; displayName: string | null }> {
    const { getAuth, signInWithEmailAndPassword } = await import('firebase/auth');
    const result = await signInWithEmailAndPassword(getAuth(await this.app()), email, password);
    return { uid: result.user.uid, email: result.user.email, displayName: result.user.displayName };
  }

  async signOut(): Promise<void> {
    if (!this.isConfigured) return;
    const { getAuth, signOut } = await import('firebase/auth');
    await signOut(getAuth(await this.app()));
  }

  async sendPasswordReset(email: string): Promise<void> {
    const { getAuth, sendPasswordResetEmail } = await import('firebase/auth');
    await sendPasswordResetEmail(getAuth(await this.app()), email);
  }

  private async app(): Promise<FirebaseApp> {
    if (!this.appPromise) throw new Error('Firebase is not configured.');
    return this.appPromise;
  }

  private async firestore(): Promise<Firestore> {
    const { getFirestore } = await import('firebase/firestore');
    return getFirestore(await this.app());
  }
}
