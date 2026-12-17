import {
  collection,
  deleteDoc,
  deleteField,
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
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AuthorizedAccount,
  EquipmentItem,
  EquipmentRequest,
  HeadUnit,
  PublicBrandingSettings,
  ServiceRequest,
  SystemSettings,
  UserRole,
} from '../types';
import {
  deduplicateAuthorizedAccounts,
  isAllowedEmail,
  isSafeImageUrl,
  normalizeFirestoreRole,
  resolveEffectiveRole,
  resolveFinalUserAccess,
  stripUndefined,
  UNAUTHORIZED_EMAIL_MESSAGE,
} from '../utils/workflow';

export {
  deduplicateAuthorizedAccounts,
  isAllowedEmail,
  isSafeImageUrl,
  normalizeFirestoreRole,
  resolveEffectiveRole,
  resolveFinalUserAccess,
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
  publicBrandingDoc: 'settings/public',
  roleAssignments: 'roleAssignments',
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

export function extractPublicBranding(settings: SystemSettings): PublicBrandingSettings {
  return {
    schoolName: settings.schoolName,
    centerName: settings.centerName,
    logoDataUrl: settings.logoDataUrl || '',
    landingHeroImageUrl:
      settings.landingHeroImageUrl && isSafeImageUrl(settings.landingHeroImageUrl)
        ? settings.landingHeroImageUrl.trim()
        : '',
    activeAcademicYear: settings.activeAcademicYear,
    workingHoursStart: settings.workingHoursStart,
    workingHoursEnd: settings.workingHoursEnd,
  };
}

/**
 * Public pre-login subscription for non-sensitive branding (school name, logo, landing hero image).
 * Silently falls back to defaults if `settings/public` does not exist or rules have not been updated yet.
 */
export function subscribePublicBranding(
  onData: (branding: Partial<PublicBrandingSettings> | null) => void
): Unsubscribe {
  const ref = doc(db, 'settings', 'public');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as Partial<PublicBrandingSettings>);
    },
    () => {
      // Non-blocking fallback for unauthenticated landing screen before public rules are deployed
      onData(null);
    }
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
    // Check if Admin pre-assigned a role for this email before their first login
    let assignedRole: UserRole = 'user';
    let assignedHeadUnit: HeadUnit | undefined;
    let assignedTitle: string | undefined;
    let assignedDepartment: string | undefined;

    try {
      const assignSnap = await getDoc(doc(db, FIRESTORE_PATHS.roleAssignments, cleanEmail));
      if (assignSnap.exists()) {
        const assignData = assignSnap.data() as Record<string, unknown>;
        const parsedRole = normalizeFirestoreRole(assignData.role);
        if (parsedRole) {
          assignedRole = parsedRole;
          if (parsedRole === 'head') {
            assignedHeadUnit = assignData.headUnit === 'av_head' ? 'av_head' : 'media_head';
          }
          if (typeof assignData.title === 'string' && assignData.title.trim()) {
            assignedTitle = assignData.title.trim();
          }
          if (typeof assignData.department === 'string' && assignData.department.trim()) {
            assignedDepartment = assignData.department.trim();
          }
        }
      }
    } catch {
      // Ignore if roleAssignments rules are not deployed yet; default safely to 'user'
    }

    const newDoc = stripUndefined({
      uid: params.uid,
      email: cleanEmail,
      displayName: params.displayName || cleanEmail.split('@')[0],
      photoURL: params.photoURL || '',
      role: assignedRole,
      headUnit: assignedHeadUnit,
      title: assignedTitle,
      department: assignedDepartment,
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
    });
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
      role: assignedRole,
      headUnit: assignedHeadUnit,
      title: assignedTitle,
      department: assignedDepartment,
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
  const sanitizedSettings: SystemSettings = {
    ...settings,
    landingHeroImageUrl:
      settings.landingHeroImageUrl && isSafeImageUrl(settings.landingHeroImageUrl)
        ? settings.landingHeroImageUrl.trim()
        : '',
    authorizedAccounts: deduplicateAuthorizedAccounts(settings.authorizedAccounts),
  };

  try {
    await setDoc(doc(db, 'settings', 'system'), stripUndefined(sanitizedSettings));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, FIRESTORE_PATHS.settingsDoc);
  }

  // Keep public branding document in sync for pre-login LandingView (best-effort if rules not updated yet)
  try {
    await setDoc(
      doc(db, 'settings', 'public'),
      stripUndefined(extractPublicBranding(sanitizedSettings))
    );
  } catch (error) {
    console.warn('Could not sync settings/public (check Firestore rules for settings/public):', error);
  }
}

/**
 * Immediately synchronizes an Admin-assigned email role to:
 * 1. `roleAssignments/{cleanEmail}` (applies automatically on future first logins)
 * 2. Every existing `users/{uid}` document matching that email (applies live in real-time)
 */
export async function syncRoleAssignmentToFirestore(
  account: AuthorizedAccount
): Promise<{
  updatedUserDocs: number;
  roleAssignmentSynced: boolean;
  userSyncPermissionDenied: boolean;
}> {
  const cleanEmail = account.email.trim().toLowerCase();
  const normalizedRole = normalizeFirestoreRole(account.role) ?? 'user';
  const normalizedHeadUnit: HeadUnit | undefined =
    normalizedRole === 'head' ? account.headUnit || 'media_head' : undefined;

  let roleAssignmentSynced = false;
  try {
    await setDoc(
      doc(db, FIRESTORE_PATHS.roleAssignments, cleanEmail),
      stripUndefined({
        email: cleanEmail,
        name: account.name.trim(),
        title: account.title.trim(),
        department: account.department.trim(),
        role: normalizedRole,
        headUnit: normalizedHeadUnit,
        updatedAt: serverTimestamp(),
      })
    );
    roleAssignmentSynced = true;
  } catch (error) {
    console.warn('Could not write roleAssignments doc (check Firestore rules):', error);
  }

  let updatedUserDocs = 0;
  let userSyncPermissionDenied = false;
  try {
    const usersQuery = query(
      collection(db, FIRESTORE_PATHS.users),
      where('email', '==', cleanEmail),
      limit(10)
    );
    const snap = await getDocs(usersQuery);
    for (const userDoc of snap.docs) {
      await updateDoc(userDoc.ref, {
        role: normalizedRole,
        headUnit: normalizedHeadUnit ?? deleteField(),
        title: account.title.trim(),
        department: account.department.trim(),
        updatedAt: serverTimestamp(),
      });
      updatedUserDocs += 1;
    }
  } catch (error) {
    if (isPermissionError(error)) {
      userSyncPermissionDenied = true;
      console.warn(
        `Could not update users collection for ${cleanEmail} (update firestore.rules to allow Admin users read/update):`,
        error
      );
    } else {
      handleFirestoreError(error, OperationType.UPDATE, `${FIRESTORE_PATHS.users}?email=${cleanEmail}`);
    }
  }

  return { updatedUserDocs, roleAssignmentSynced, userSyncPermissionDenied };
}

/**
 * Removes an email's role assignment from `roleAssignments/{cleanEmail}` and
 * immediately resets matching `users/{uid}` documents back to `'user'`.
 */
export async function removeRoleAssignmentFromFirestore(
  email: string
): Promise<{ downgradedUserDocs: number; userSyncPermissionDenied: boolean }> {
  const cleanEmail = email.trim().toLowerCase();

  try {
    await deleteDoc(doc(db, FIRESTORE_PATHS.roleAssignments, cleanEmail));
  } catch (error) {
    console.warn('Could not delete roleAssignments doc (check Firestore rules):', error);
  }

  let downgradedUserDocs = 0;
  let userSyncPermissionDenied = false;
  try {
    const usersQuery = query(
      collection(db, FIRESTORE_PATHS.users),
      where('email', '==', cleanEmail),
      limit(10)
    );
    const snap = await getDocs(usersQuery);
    for (const userDoc of snap.docs) {
      await updateDoc(userDoc.ref, {
        role: 'user',
        headUnit: deleteField(),
        updatedAt: serverTimestamp(),
      });
      downgradedUserDocs += 1;
    }
  } catch (error) {
    if (isPermissionError(error)) {
      userSyncPermissionDenied = true;
      console.warn(
        `Could not downgrade users collection for ${cleanEmail} (update firestore.rules to allow Admin users read/update):`,
        error
      );
    } else {
      handleFirestoreError(error, OperationType.UPDATE, `${FIRESTORE_PATHS.users}?email=${cleanEmail}`);
    }
  }

  return { downgradedUserDocs, userSyncPermissionDenied };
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

    try {
      await setDoc(
        doc(db, 'settings', 'public'),
        stripUndefined(extractPublicBranding(cleanSettings))
      );
    } catch {
      // Ignore if public branding rules are not yet deployed
    }

    return {
      deletedRequests: reqSnap.size,
      deletedEquipment: equipSnap.size,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'batch:clear-operational-data');
  }
}
