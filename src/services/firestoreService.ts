import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  EquipmentItem,
  EquipmentRequest,
  HeadUnit,
  ServiceRequest,
  SystemSettings,
  UserRole,
} from '../types';
import {
  isAllowedEmail,
  normalizeFirestoreRole,
  resolveEffectiveRole,
  stripUndefined,
  UNAUTHORIZED_EMAIL_MESSAGE,
} from '../utils/workflow';

export {
  isAllowedEmail,
  normalizeFirestoreRole,
  resolveEffectiveRole,
  stripUndefined,
  UNAUTHORIZED_EMAIL_MESSAGE,
};

export interface FirestoreUserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  headUnit?: HeadUnit;
  title?: string;
  department?: string;
}

export const FIRESTORE_PATHS = {
  settingsDoc: 'settings/system',
  equipment: 'equipment',
  requests: 'requests',
  users: 'users',
} as const;

const ACTIVE_LOAN_STATUSES = ['borrowed', 'return_pending_staff', 'return_pending_head'];

export function isPermissionError(error: unknown): boolean {
  if (!error) return false;
  const code = (error as { code?: string }).code ?? '';
  const msg = error instanceof Error ? error.message : String(error);
  return (
    code === 'permission-denied' ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('permission-denied')
  );
}

export function subscribeSystemSettings(
  onData: (settings: Partial<SystemSettings> | null) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const ref = doc(db, 'settings', 'system');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as Partial<SystemSettings>);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.GET, FIRESTORE_PATHS.settingsDoc);
      }
    }
  );
}

export function subscribeEquipment(
  onData: (items: EquipmentItem[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(collection(db, FIRESTORE_PATHS.equipment), limit(500));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ ...(d.data() as Omit<EquipmentItem, 'id'>), id: d.id }))
        .sort((a, b) => a.code.localeCompare(b.code, 'th'));
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, FIRESTORE_PATHS.equipment);
      }
    }
  );
}

export function subscribeRequests(
  onData: (items: ServiceRequest[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(collection(db, FIRESTORE_PATHS.requests), limit(500));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ ...(d.data() as Omit<ServiceRequest, 'id'>), id: d.id }) as ServiceRequest)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, FIRESTORE_PATHS.requests);
      }
    }
  );
}

/**
 * Safely ensures a user profile document exists at `users/{uid}`:
 * - First checks `getDoc(userRef)`.
 * - ONLY when `!userSnap.exists()` (first-ever login) creates the document with `role: 'user'`.
 * - When `userSnap.exists()`, NEVER calls `setDoc` and NEVER touches `role`;
 *   only updates `displayName`, `photoURL`, and `lastLoginAt` via `updateDoc`.
 */
export async function ensureUserProfileDocument(params: {
  uid: string;
  email: string;
  displayName?: string | null;
  photoURL?: string | null;
}): Promise<FirestoreUserProfile> {
  const userRef = doc(db, FIRESTORE_PATHS.users, params.uid);
  const path = `${FIRESTORE_PATHS.users}/${params.uid}`;
  const cleanEmail = params.email.trim().toLowerCase();

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!userSnap.exists()) {
    const newDoc = {
      uid: params.uid,
      email: cleanEmail,
      displayName: params.displayName || cleanEmail.split('@')[0],
      photoURL: params.photoURL || '',
      role: 'user' as UserRole,
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
    };
    try {
      await setDoc(userRef, newDoc);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return {
      uid: params.uid,
      email: cleanEmail,
      displayName: newDoc.displayName,
      photoURL: newDoc.photoURL,
      role: 'user',
    };
  }

  const existing = userSnap.data() as Record<string, unknown>;
  const existingDisplayName =
    typeof existing.displayName === 'string' && existing.displayName.trim()
      ? existing.displayName
      : typeof existing.name === 'string' && existing.name.trim()
      ? existing.name
      : '';

  const nextDisplayName = params.displayName?.trim() || existingDisplayName || cleanEmail.split('@')[0];
  const nextPhotoURL = params.photoURL ?? (typeof existing.photoURL === 'string' ? existing.photoURL : '');

  try {
    await updateDoc(userRef, {
      displayName: nextDisplayName,
      photoURL: nextPhotoURL,
      lastLoginAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const normalizedRole = normalizeFirestoreRole(existing.role) ?? 'user';
  return {
    uid: params.uid,
    email: typeof existing.email === 'string' ? existing.email.trim().toLowerCase() : cleanEmail,
    displayName: nextDisplayName,
    photoURL: nextPhotoURL,
    role: normalizedRole,
    headUnit: existing.headUnit === 'av_head' || existing.headUnit === 'media_head' ? existing.headUnit : undefined,
    title: typeof existing.title === 'string' ? existing.title : undefined,
    department: typeof existing.department === 'string' ? existing.department : undefined,
  };
}

/**
 * Real-time listener on `users/{uid}` that reads `role` directly from Firestore
 * and normalizes it with `.trim().toLowerCase()`.
 */
export function subscribeUserProfile(
  uid: string,
  onData: (profile: FirestoreUserProfile | null) => void,
  onError: (error: unknown) => void
): Unsubscribe {
  const userRef = doc(db, FIRESTORE_PATHS.users, uid);
  return onSnapshot(
    userRef,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as Record<string, unknown>;
      const normalizedRole = normalizeFirestoreRole(data.role);
      const displayName =
        typeof data.displayName === 'string' && data.displayName.trim()
          ? data.displayName
          : typeof data.name === 'string' && data.name.trim()
          ? data.name
          : '';
      onData({
        uid,
        email: typeof data.email === 'string' ? data.email.trim().toLowerCase() : '',
        displayName,
        photoURL: typeof data.photoURL === 'string' ? data.photoURL : '',
        role: normalizedRole ?? 'user',
        headUnit:
          data.headUnit === 'av_head' || data.headUnit === 'media_head'
            ? data.headUnit
            : undefined,
        title: typeof data.title === 'string' ? data.title : undefined,
        department: typeof data.department === 'string' ? data.department : undefined,
      });
    },
    (error) => {
      onError(error);
    }
  );
}

export async function saveSystemSettingsToFirestore(settings: SystemSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'system'), stripUndefined(settings));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, FIRESTORE_PATHS.settingsDoc);
  }
}

export async function createRequestInFirestore(request: ServiceRequest): Promise<void> {
  const path = `${FIRESTORE_PATHS.requests}/${request.id}`;
  try {
    await setDoc(doc(db, FIRESTORE_PATHS.requests, request.id), stripUndefined(request));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRequestInFirestore(
  requestId: string,
  patch: Record<string, unknown>
): Promise<void> {
  const path = `${FIRESTORE_PATHS.requests}/${requestId}`;
  try {
    await updateDoc(doc(db, FIRESTORE_PATHS.requests, requestId), stripUndefined(patch));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Atomically updates a request and adjusts equipment availableQty in a single Firestore transaction.
 * deltaMultiplier = -1 for deduction (approval/borrow), +1 for restoration (return acknowledged).
 */
export async function updateRequestWithStockTransaction(
  request: ServiceRequest,
  requestPatch: Record<string, unknown>,
  deltaMultiplier: -1 | 1 | 0
): Promise<void> {
  const reqRef = doc(db, FIRESTORE_PATHS.requests, request.id);
  const path = `${FIRESTORE_PATHS.requests}/${request.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const equipUpdates: Array<{ ref: ReturnType<typeof doc>; nextAvailable: number }> = [];

      if (request.type === 'equipment' && deltaMultiplier !== 0) {
        const qtyById = new Map<string, number>();
        for (const line of request.items) {
          qtyById.set(line.equipmentId, (qtyById.get(line.equipmentId) ?? 0) + line.quantity);
        }

        for (const [equipmentId, qty] of qtyById.entries()) {
          const eqRef = doc(db, FIRESTORE_PATHS.equipment, equipmentId);
          const eqSnap = await tx.get(eqRef);
          if (eqSnap.exists()) {
            const data = eqSnap.data() as EquipmentItem;
            const rawNext = data.availableQty + deltaMultiplier * qty;
            const clamped = Math.max(0, Math.min(data.totalQty, rawNext));
            equipUpdates.push({ ref: eqRef, nextAvailable: clamped });
          }
        }
      }

      tx.update(reqRef, stripUndefined(requestPatch));
      for (const upd of equipUpdates) {
        tx.update(upd.ref, { availableQty: upd.nextAvailable });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function replaceRequestWithStockSync(
  oldReq: ServiceRequest,
  updatedReq: ServiceRequest
): Promise<void> {
  const reqRef = doc(db, FIRESTORE_PATHS.requests, updatedReq.id);
  const path = `${FIRESTORE_PATHS.requests}/${updatedReq.id}`;
  const oldHeldStock =
    oldReq.type === 'equipment' && ACTIVE_LOAN_STATUSES.includes(oldReq.status);
  const newHoldsStock =
    updatedReq.type === 'equipment' && ACTIVE_LOAN_STATUSES.includes(updatedReq.status);

  try {
    await runTransaction(db, async (tx) => {
      const deltaById = new Map<string, number>();
      if (oldHeldStock && oldReq.type === 'equipment') {
        for (const line of oldReq.items) {
          deltaById.set(line.equipmentId, (deltaById.get(line.equipmentId) ?? 0) + line.quantity);
        }
      }
      if (newHoldsStock && updatedReq.type === 'equipment') {
        for (const line of updatedReq.items) {
          deltaById.set(line.equipmentId, (deltaById.get(line.equipmentId) ?? 0) - line.quantity);
        }
      }

      const equipUpdates: Array<{ ref: ReturnType<typeof doc>; nextAvailable: number }> = [];
      for (const [equipmentId, delta] of deltaById.entries()) {
        if (delta === 0) continue;
        const eqRef = doc(db, FIRESTORE_PATHS.equipment, equipmentId);
        const eqSnap = await tx.get(eqRef);
        if (eqSnap.exists()) {
          const data = eqSnap.data() as EquipmentItem;
          const clamped = Math.max(0, Math.min(data.totalQty, data.availableQty + delta));
          equipUpdates.push({ ref: eqRef, nextAvailable: clamped });
        }
      }

      tx.set(reqRef, stripUndefined(updatedReq));
      for (const upd of equipUpdates) {
        tx.update(upd.ref, { availableQty: upd.nextAvailable });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteRequestWithStockRestore(target: ServiceRequest): Promise<void> {
  const reqRef = doc(db, FIRESTORE_PATHS.requests, target.id);
  const path = `${FIRESTORE_PATHS.requests}/${target.id}`;
  const needsRestore =
    target.type === 'equipment' && ACTIVE_LOAN_STATUSES.includes(target.status);

  try {
    await runTransaction(db, async (tx) => {
      const equipUpdates: Array<{ ref: ReturnType<typeof doc>; nextAvailable: number }> = [];
      if (needsRestore && target.type === 'equipment') {
        const qtyById = new Map<string, number>();
        for (const line of (target as EquipmentRequest).items) {
          qtyById.set(line.equipmentId, (qtyById.get(line.equipmentId) ?? 0) + line.quantity);
        }
        for (const [equipmentId, qty] of qtyById.entries()) {
          const eqRef = doc(db, FIRESTORE_PATHS.equipment, equipmentId);
          const eqSnap = await tx.get(eqRef);
          if (eqSnap.exists()) {
            const data = eqSnap.data() as EquipmentItem;
            const clamped = Math.max(0, Math.min(data.totalQty, data.availableQty + qty));
            equipUpdates.push({ ref: eqRef, nextAvailable: clamped });
          }
        }
      }

      tx.delete(reqRef);
      for (const upd of equipUpdates) {
        tx.update(upd.ref, { availableQty: upd.nextAvailable });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addEquipmentToFirestore(item: EquipmentItem): Promise<void> {
  const path = `${FIRESTORE_PATHS.equipment}/${item.id}`;
  try {
    await setDoc(doc(db, FIRESTORE_PATHS.equipment, item.id), stripUndefined(item));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEquipmentInFirestore(
  id: string,
  patch: Partial<EquipmentItem>
): Promise<void> {
  const path = `${FIRESTORE_PATHS.equipment}/${id}`;
  try {
    await updateDoc(doc(db, FIRESTORE_PATHS.equipment, id), stripUndefined(patch));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEquipmentFromFirestore(id: string): Promise<void> {
  const path = `${FIRESTORE_PATHS.equipment}/${id}`;
  try {
    await deleteDoc(doc(db, FIRESTORE_PATHS.equipment, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Admin cleanup helper: removes all documents in `requests` and `equipment`
 * and resets `settings/system` to clean defaults (never deletes `users/{uid}`).
 */
export async function clearAllOperationalDataInFirestore(
  cleanSettings: SystemSettings
): Promise<{ deletedRequests: number; deletedEquipment: number }> {
  try {
    const [reqSnap, equipSnap] = await Promise.all([
      getDocs(collection(db, FIRESTORE_PATHS.requests)),
      getDocs(collection(db, FIRESTORE_PATHS.equipment)),
    ]);

    const refsToDelete = [
      ...reqSnap.docs.map((d) => d.ref),
      ...equipSnap.docs.map((d) => d.ref),
    ];

    const BATCH_LIMIT = 400;
    for (let i = 0; i < refsToDelete.length; i += BATCH_LIMIT) {
      const batch = writeBatch(db);
      for (const ref of refsToDelete.slice(i, i + BATCH_LIMIT)) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    await setDoc(doc(db, 'settings', 'system'), stripUndefined(cleanSettings));

    return {
      deletedRequests: reqSnap.size,
      deletedEquipment: equipSnap.size,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'batch:clear-operational-data');
  }
}
