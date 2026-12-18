import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  EquipmentItem,
  EquipmentRequest,
  HeadUnit,
  PublicBrandingSettings,
  QuickPreset,
  RequesterInfo,
  ServiceRequest,
  SignatureSize,
  StudioRoom,
  SystemSettings,
  UserRole,
} from '../types';
import {
  isAllowedEmail,
  isSafeImageUrl,
  isSafeSignatureDataUrl,
  normalizeEmailKey,
  normalizeFirestoreRole,
  normalizeHeadDepartment,
  normalizeSignatureSize,
  resolveEquipmentCategories,
  resolveQuickPresets,
  resolveUserAccessFromDoc,
  sanitizeQuickPresets,
  stripUndefined,
  UNAUTHORIZED_EMAIL_MESSAGE,
} from '../utils/workflow';

export {
  isAllowedEmail,
  isSafeImageUrl,
  normalizeEmailKey,
  normalizeFirestoreRole,
  normalizeHeadDepartment,
  resolveUserAccessFromDoc,
  stripUndefined,
  UNAUTHORIZED_EMAIL_MESSAGE,
};

export interface FirestoreUserProfile {
  email: string; // Document ID in `users/{emailKey}` (always lowercase)
  uid?: string;
  displayName: string;
  photoURL: string;
  role: UserRole; // Strictly 'admin' | 'staff' | 'head' | 'user'
  headDepartment?: HeadUnit; // Stored separately for Head sub-department
  title?: string;
  department?: string;
  signatureDataUrl?: string;
  signatureSize?: SignatureSize;
  savedRequesterInfo?: RequesterInfo;
}

export const FIRESTORE_PATHS = {
  settingsDoc: 'settings/system',
  publicBrandingDoc: 'settings/public',
  equipment: 'equipment',
  studios: 'studios',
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

const PUBLIC_BRANDING_CACHE_KEY = 'srinan_public_branding_cache_v1';

export const PUBLIC_SETTINGS_RULE_SNIPPET = `match /settings/public {
  allow read: if true;
  allow write: if isAdmin();
}`;

export const STUDIOS_RULE_SNIPPET = `match /studios/{studioId} {
  allow read: if isAuthorizedSchoolUser();
  allow create, update: if isStaffOrHigher()
    && request.resource.data.name is string
    && request.resource.data.name.size() > 0
    && request.resource.data.capacity is number
    && request.resource.data.capacity >= 1;
  allow delete: if isStaffOrHigher();
}`;

export const QUICK_PRESETS_HEAD_RULE_SNIPPET = `match /settings/system {
  allow read: if isAuthorizedSchoolUser();
  allow write: if isAdmin()
    || (
      isSchoolEmail()
      && userRole() == 'head'
      && resource != null
      && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['quickPresets'])
    );
}`;

export function loadCachedPublicBranding(): Partial<PublicBrandingSettings> | null {
  try {
    const raw = window.localStorage.getItem(PUBLIC_BRANDING_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PublicBrandingSettings>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      schoolName: typeof parsed.schoolName === 'string' ? parsed.schoolName : undefined,
      centerName: typeof parsed.centerName === 'string' ? parsed.centerName : undefined,
      logoDataUrl:
        typeof parsed.logoDataUrl === 'string' && isSafeImageUrl(parsed.logoDataUrl)
          ? parsed.logoDataUrl.trim()
          : '',
      landingHeroImageUrl:
        typeof parsed.landingHeroImageUrl === 'string' &&
        isSafeImageUrl(parsed.landingHeroImageUrl)
          ? parsed.landingHeroImageUrl.trim()
          : '',
      activeAcademicYear:
        typeof parsed.activeAcademicYear === 'string' ? parsed.activeAcademicYear : undefined,
      workingHoursStart:
        typeof parsed.workingHoursStart === 'string' ? parsed.workingHoursStart : undefined,
      workingHoursEnd:
        typeof parsed.workingHoursEnd === 'string' ? parsed.workingHoursEnd : undefined,
    };
  } catch {
    return null;
  }
}

export function saveCachedPublicBranding(branding: Partial<PublicBrandingSettings>): void {
  try {
    window.localStorage.setItem(PUBLIC_BRANDING_CACHE_KEY, JSON.stringify(branding));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function extractPublicBranding(settings: SystemSettings): PublicBrandingSettings {
  return {
    schoolName: settings.schoolName,
    centerName: settings.centerName,
    logoDataUrl:
      settings.logoDataUrl && isSafeImageUrl(settings.logoDataUrl)
        ? settings.logoDataUrl.trim()
        : '',
    landingHeroImageUrl:
      settings.landingHeroImageUrl && isSafeImageUrl(settings.landingHeroImageUrl)
        ? settings.landingHeroImageUrl.trim()
        : '',
    activeAcademicYear: settings.activeAcademicYear,
    workingHoursStart: settings.workingHoursStart,
    workingHoursEnd: settings.workingHoursEnd,
  };
}

export async function syncPublicBrandingToFirestore(
  settings: SystemSettings
): Promise<{ ok: boolean; error?: unknown }> {
  const payload = extractPublicBranding(settings);
  saveCachedPublicBranding(payload);
  try {
    await setDoc(doc(db, 'settings', 'public'), stripUndefined(payload));
    return { ok: true };
  } catch (error) {
    console.warn('Could not sync settings/public (check Firestore rules for settings/public):', error);
    return { ok: false, error };
  }
}

/**
 * Probes Firestore REST API WITHOUT auth headers to verify whether unauthenticated
 * pre-login visitors can actually read `settings/public`.
 */
export async function checkPublicBrandingReadable(): Promise<
  'readable' | 'missing' | 'permission_denied' | 'unknown'
> {
  try {
    const projectId = db.app.options.projectId;
    if (!projectId) return 'unknown';
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/(default)/documents/settings/public`;
    const res = await fetch(url, { method: 'GET', cache: 'no-store' });
    if (res.status === 200) return 'readable';
    if (res.status === 404) return 'missing';
    if (res.status === 403 || res.status === 401) return 'permission_denied';
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

/**
 * Public pre-login subscription for non-sensitive branding (school name, logo, landing hero image).
 * Preserves local browser cache if `settings/public` is blocked by Firestore rules before deployment.
 */
export function subscribePublicBranding(
  onData: (branding: Partial<PublicBrandingSettings> | null) => void,
  onPermissionDenied?: () => void
): Unsubscribe {
  const ref = doc(db, 'settings', 'public');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        return;
      }
      const data = snap.data() as Partial<PublicBrandingSettings>;
      saveCachedPublicBranding(data);
      onData(data);
    },
    (error) => {
      if (isPermissionError(error)) {
        onPermissionDenied?.();
      }
      // Keep any previously cached branding instead of wiping it to null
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

export function subscribeStudios(
  onData: (rooms: StudioRoom[]) => void,
  onPermissionDenied?: () => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(collection(db, FIRESTORE_PATHS.studios), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const rooms = snapshot.docs
        .map((d) => ({ ...(d.data() as Omit<StudioRoom, 'id'>), id: d.id }))
        .sort((a, b) => (a.code || a.name).localeCompare(b.code || b.name, 'th'));
      onData(rooms);
    },
    (error) => {
      if (isPermissionError(error)) {
        onPermissionDenied?.();
        return;
      }
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, FIRESTORE_PATHS.studios);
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

function parseUserProfileDoc(
  docId: string,
  data: Record<string, unknown>
): FirestoreUserProfile {
  const emailKey = normalizeEmailKey(
    typeof data.email === 'string' && data.email.trim() ? data.email : docId
  );
  const role = normalizeFirestoreRole(data.role) ?? 'user';
  const headDepartment =
    role === 'head'
      ? normalizeHeadDepartment(data.headDepartment ?? data.subRole ?? data.headUnit) ??
        'media_head'
      : undefined;
  const displayName =
    typeof data.displayName === 'string' && data.displayName.trim()
      ? data.displayName.trim()
      : typeof data.name === 'string' && data.name.trim()
      ? data.name.trim()
      : emailKey.split('@')[0] || '';

  const rawSigUrl =
    typeof data.signatureDataUrl === 'string' && isSafeSignatureDataUrl(data.signatureDataUrl)
      ? data.signatureDataUrl.trim()
      : undefined;

  let savedRequesterInfo: RequesterInfo | undefined;
  if (data.savedRequesterInfo && typeof data.savedRequesterInfo === 'object') {
    const sr = data.savedRequesterInfo as Record<string, unknown>;
    const srType = sr.type === 'student' ? 'student' : sr.type === 'teacher' ? 'teacher' : null;
    const srName = typeof sr.fullName === 'string' ? sr.fullName.trim() : '';
    const srPhone = typeof sr.phone === 'string' ? sr.phone.trim() : '';
    if (srType && (srName || srPhone)) {
      savedRequesterInfo = stripUndefined({
        type: srType,
        fullName: srName,
        phone: srPhone,
        position: typeof sr.position === 'string' ? sr.position : undefined,
        department: typeof sr.department === 'string' ? sr.department : undefined,
        grade: typeof sr.grade === 'string' ? sr.grade : undefined,
        studentNumber: typeof sr.studentNumber === 'string' ? sr.studentNumber : undefined,
        studentId: typeof sr.studentId === 'string' ? sr.studentId : undefined,
        advisorName: typeof sr.advisorName === 'string' ? sr.advisorName : undefined,
        subject: typeof sr.subject === 'string' ? sr.subject : undefined,
      });
    }
  }

  return {
    email: emailKey,
    uid: typeof data.uid === 'string' && data.uid.trim() ? data.uid.trim() : undefined,
    displayName,
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : '',
    role,
    headDepartment,
    title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : undefined,
    department:
      typeof data.department === 'string' && data.department.trim()
        ? data.department.trim()
        : undefined,
    signatureDataUrl: rawSigUrl,
    signatureSize: normalizeSignatureSize(data.signatureSize),
    savedRequesterInfo,
  };
}

const LOCAL_SIGNATURE_STORAGE_PREFIX = 'srinan_user_signature_v1:';

export function readLocalUserSignature(email: string): {
  signatureDataUrl?: string;
  signatureSize?: SignatureSize;
} {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  const emailKey = normalizeEmailKey(email);
  if (!emailKey) return {};
  try {
    const raw = window.localStorage.getItem(`${LOCAL_SIGNATURE_STORAGE_PREFIX}${emailKey}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const signatureDataUrl =
      typeof parsed.signatureDataUrl === 'string' && isSafeSignatureDataUrl(parsed.signatureDataUrl)
        ? parsed.signatureDataUrl.trim()
        : undefined;
    const signatureSize =
      parsed.signatureSize !== undefined ? normalizeSignatureSize(parsed.signatureSize) : undefined;
    return { signatureDataUrl, signatureSize };
  } catch {
    return {};
  }
}

function writeLocalUserSignature(
  email: string,
  signatureDataUrl: string,
  signatureSize: SignatureSize
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const emailKey = normalizeEmailKey(email);
  if (!emailKey) return;
  try {
    const key = `${LOCAL_SIGNATURE_STORAGE_PREFIX}${emailKey}`;
    if (!signatureDataUrl) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(
      key,
      JSON.stringify({ signatureDataUrl, signatureSize })
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Checks `doc(db, 'users', email.trim().toLowerCase())` on sign-in:
 * - If the document ALREADY exists (e.g. admin, head, staff):
 *   reads its `role`, `title`, and `headDepartment`, and updates ONLY `uid`, `photoURL`,
 *   and `lastLoginAt` (never overwriting `role` or `headDepartment`).
 * - If the document does NOT exist (`!userSnap.exists()`):
 *   DOES NOT call `setDoc` or create a Firestore document.
 *   Returns an in-memory regular-user profile (`role: 'user'`) built from Firebase Auth.
 */
export async function ensureUserProfileDocument(params: {
  uid: string;
  email: string;
  displayName?: string | null;
  photoURL?: string | null;
}): Promise<FirestoreUserProfile> {
  const emailKey = normalizeEmailKey(params.email);
  const userRef = doc(db, FIRESTORE_PATHS.users, emailKey);
  const path = `${FIRESTORE_PATHS.users}/${emailKey}`;

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!userSnap.exists()) {
    const localSig = readLocalUserSignature(emailKey);
    return {
      email: emailKey,
      uid: params.uid,
      displayName: params.displayName?.trim() || emailKey.split('@')[0],
      photoURL: params.photoURL || '',
      role: 'user',
      signatureDataUrl: localSig.signatureDataUrl,
      signatureSize: localSig.signatureSize,
    };
  }

  const existing = userSnap.data() as Record<string, unknown>;
  const parsed = parseUserProfileDoc(emailKey, existing);
  const nextPhotoURL = params.photoURL ?? parsed.photoURL;

  const updatePayload: Record<string, unknown> = {
    uid: params.uid,
    photoURL: nextPhotoURL,
    lastLoginAt: serverTimestamp(),
  };

  // Fill displayName only if the existing doc has no displayName yet (never touch role/headDepartment)
  const hasExistingDisplayName =
    (typeof existing.displayName === 'string' && existing.displayName.trim().length > 0) ||
    (typeof existing.name === 'string' && existing.name.trim().length > 0);
  if (!hasExistingDisplayName && params.displayName?.trim()) {
    updatePayload.displayName = params.displayName.trim();
  }

  try {
    await updateDoc(userRef, updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return {
    ...parsed,
    uid: params.uid,
    photoURL: nextPhotoURL,
    displayName:
      !hasExistingDisplayName && params.displayName?.trim()
        ? params.displayName.trim()
        : parsed.displayName,
  };
}

/**
 * Real-time listener on `doc(db, 'users', email.trim().toLowerCase())`.
 */
export function subscribeUserProfile(
  email: string,
  onData: (profile: FirestoreUserProfile | null) => void,
  onError: (error: unknown) => void
): Unsubscribe {
  const emailKey = normalizeEmailKey(email);
  const userRef = doc(db, FIRESTORE_PATHS.users, emailKey);
  return onSnapshot(
    userRef,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(parseUserProfileDoc(emailKey, snap.data() as Record<string, unknown>));
    },
    (error) => {
      onError(error);
    }
  );
}

const ROLE_SORT_ORDER: Record<UserRole, number> = {
  admin: 0,
  head: 1,
  staff: 2,
  user: 3,
};

/**
 * Real-time listener on `collection(db, 'users')` for Admin role management.
 * Filters strictly to email-keyed `@srinan.ac.th` documents (`users/{emailKey}`).
 */
export function subscribeAllUsers(
  onData: (users: FirestoreUserProfile[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(collection(db, FIRESTORE_PATHS.users), limit(500));
  return onSnapshot(
    q,
    (snapshot) => {
      const users = snapshot.docs
        .filter((d) => isAllowedEmail(d.id))
        .map((d) => parseUserProfileDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => {
          const orderDiff = ROLE_SORT_ORDER[a.role] - ROLE_SORT_ORDER[b.role];
          if (orderDiff !== 0) return orderDiff;
          return a.email.localeCompare(b.email);
        });
      onData(users);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, FIRESTORE_PATHS.users);
      }
    }
  );
}

/**
 * Creates or updates a user's permission directly at `doc(db, 'users', emailKey)`.
 * - Enforces lowercase email as Document ID (never addDoc).
 * - Enforces standard lowercase `role`: 'admin' | 'staff' | 'head' | 'user'.
 * - Stores Head sub-department separately in `headDepartment` (cleared when role !== 'head').
 */
export async function upsertUserRoleInFirestore(params: {
  email: string;
  displayName: string;
  title?: string;
  department?: string;
  role: UserRole;
  headDepartment?: HeadUnit;
}): Promise<void> {
  const emailKey = normalizeEmailKey(params.email);
  if (!isAllowedEmail(emailKey)) {
    throw new Error(UNAUTHORIZED_EMAIL_MESSAGE);
  }
  const normalizedRole = normalizeFirestoreRole(params.role) ?? 'user';
  const normalizedHeadDept: HeadUnit | undefined =
    normalizedRole === 'head' ? params.headDepartment || 'media_head' : undefined;

  const userRef = doc(db, FIRESTORE_PATHS.users, emailKey);
  const path = `${FIRESTORE_PATHS.users}/${emailKey}`;

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const cleanDisplayName = params.displayName.trim() || emailKey.split('@')[0];
  const cleanTitle = params.title?.trim() || '';
  const cleanDepartment = params.department?.trim() || 'ศูนย์พัฒนาสื่อ นวัตกรรมฯ';

  if (existingSnap.exists()) {
    try {
      await updateDoc(userRef, {
        email: emailKey,
        displayName: cleanDisplayName,
        title: cleanTitle,
        department: cleanDepartment,
        role: normalizedRole,
        headDepartment: normalizedHeadDept ?? deleteField(),
        headUnit: deleteField(),
        subRole: deleteField(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  const newDoc = stripUndefined({
    email: emailKey,
    displayName: cleanDisplayName,
    photoURL: '',
    title: cleanTitle,
    department: cleanDepartment,
    role: normalizedRole,
    headDepartment: normalizedHeadDept,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(userRef, newDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Deletes a user permission document directly at `doc(db, 'users', emailKey)`.
 */
export async function deleteUserRoleFromFirestore(email: string): Promise<void> {
  const emailKey = normalizeEmailKey(email);
  const path = `${FIRESTORE_PATHS.users}/${emailKey}`;
  try {
    await deleteDoc(doc(db, FIRESTORE_PATHS.users, emailKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Updates the current user's personal signature image & display size.
 * - If `users/{emailKey}` exists in Firestore, updates it without touching `role` or `headDepartment`.
 * - If `users/{emailKey}` does NOT exist (regular `@srinan.ac.th` user), stores it locally
 *   without creating a `users` document in Firestore.
 */
export async function updateUserSignatureInFirestore(params: {
  email: string;
  signatureDataUrl?: string;
  signatureSize: SignatureSize;
}): Promise<void> {
  const emailKey = normalizeEmailKey(params.email);
  if (!isAllowedEmail(emailKey)) {
    throw new Error(UNAUTHORIZED_EMAIL_MESSAGE);
  }
  const userRef = doc(db, FIRESTORE_PATHS.users, emailKey);
  const path = `${FIRESTORE_PATHS.users}/${emailKey}`;
  const cleanUrl =
    params.signatureDataUrl && isSafeSignatureDataUrl(params.signatureDataUrl)
      ? params.signatureDataUrl.trim()
      : '';
  const size = normalizeSignatureSize(params.signatureSize);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    writeLocalUserSignature(emailKey, cleanUrl, size);
    return;
  }

  try {
    await updateDoc(userRef, {
      signatureDataUrl: cleanUrl ? cleanUrl : deleteField(),
      signatureSize: size,
      updatedAt: serverTimestamp(),
    });
    writeLocalUserSignature(emailKey, '', size);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Persists the user's most recently filled requester details on `users/{emailKey}`
 * ONLY if their document already exists in `users` (regular users without a `users` doc
 * auto-fill seamlessly from their latest submitted request in `requests`).
 */
export async function saveUserRequesterInfoInFirestore(
  email: string,
  requester: RequesterInfo
): Promise<void> {
  const emailKey = normalizeEmailKey(email);
  if (!isAllowedEmail(emailKey)) return;
  const userRef = doc(db, FIRESTORE_PATHS.users, emailKey);
  const path = `${FIRESTORE_PATHS.users}/${emailKey}`;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    await updateDoc(userRef, {
      savedRequesterInfo: stripUndefined(requester),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveSystemSettingsToFirestore(
  settings: SystemSettings
): Promise<{ publicSynced: boolean; publicSyncError?: unknown }> {
  const sanitizedSettings: SystemSettings = {
    schoolName: settings.schoolName,
    centerName: settings.centerName,
    logoDataUrl:
      settings.logoDataUrl && isSafeImageUrl(settings.logoDataUrl)
        ? settings.logoDataUrl.trim()
        : '',
    landingHeroImageUrl:
      settings.landingHeroImageUrl && isSafeImageUrl(settings.landingHeroImageUrl)
        ? settings.landingHeroImageUrl.trim()
        : '',
    activeAcademicYear: settings.activeAcademicYear,
    academicYears: settings.academicYears,
    equipmentCategories: resolveEquipmentCategories(settings),
    quickPresets: resolveQuickPresets(settings),
    workingHoursStart: settings.workingHoursStart,
    workingHoursEnd: settings.workingHoursEnd,
    afterHoursWarningText: settings.afterHoursWarningText,
    equipmentTermsText: settings.equipmentTermsText,
    studioNoticeText: settings.studioNoticeText,
    staffOfficerName: settings.staffOfficerName,
    staffOfficerTitle: settings.staffOfficerTitle,
    mediaHeadName: settings.mediaHeadName,
    mediaHeadTitle: settings.mediaHeadTitle,
    avHeadName: settings.avHeadName,
    avHeadTitle: settings.avHeadTitle,
  };

  try {
    await setDoc(doc(db, 'settings', 'system'), stripUndefined(sanitizedSettings));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, FIRESTORE_PATHS.settingsDoc);
  }

  // Keep public branding document in sync for pre-login LandingView
  const syncRes = await syncPublicBrandingToFirestore(sanitizedSettings);
  return {
    publicSynced: syncRes.ok,
    publicSyncError: syncRes.error,
  };
}

/**
 * Updates only `quickPresets` inside the existing `settings/system` document
 * so both `admin` and `head` roles can manage Quick Presets without creating a new collection.
 */
export async function saveQuickPresetsToFirestore(quickPresets: QuickPreset[]): Promise<void> {
  const sanitized = sanitizeQuickPresets(quickPresets);
  const ref = doc(db, 'settings', 'system');
  try {
    await updateDoc(ref, { quickPresets: stripUndefined(sanitized) });
  } catch (error) {
    const code = (error as { code?: string })?.code ?? '';
    if (code === 'not-found') {
      await setDoc(ref, { quickPresets: stripUndefined(sanitized) }, { merge: true });
      return;
    }
    throw error;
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

export async function addStudioToFirestore(room: StudioRoom): Promise<void> {
  const path = `${FIRESTORE_PATHS.studios}/${room.id}`;
  try {
    await setDoc(doc(db, FIRESTORE_PATHS.studios, room.id), stripUndefined(room));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudioInFirestore(
  id: string,
  patch: Partial<StudioRoom>
): Promise<void> {
  const path = `${FIRESTORE_PATHS.studios}/${id}`;
  try {
    await updateDoc(doc(db, FIRESTORE_PATHS.studios, id), stripUndefined(patch));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudioFromFirestore(id: string): Promise<void> {
  const path = `${FIRESTORE_PATHS.studios}/${id}`;
  try {
    await deleteDoc(doc(db, FIRESTORE_PATHS.studios, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
