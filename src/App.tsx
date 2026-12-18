import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  Settings,
  ShieldCheck,
  UserCog,
  Video,
  X,
} from 'lucide-react';
import {
  applyAuthPersistence,
  auth,
  buildFirestoreErrorInfo,
  googleProvider,
  OperationType,
  testConnection,
} from './firebase';
import {
  addEquipmentToFirestore,
  addStudioToFirestore,
  checkPublicBrandingReadable,
  createRequestInFirestore,
  deleteEquipmentFromFirestore,
  deleteRequestWithStockRestore,
  deleteStudioFromFirestore,
  deleteUserRoleFromFirestore,
  ensureUserProfileDocument,
  extractPublicBranding,
  FIRESTORE_PATHS,
  isAllowedEmail,
  isPermissionError,
  loadCachedPublicBranding,
  normalizeEmailKey,
  readLocalUserSignature,
  replaceRequestWithStockSync,
  resolveUserAccessFromDoc,
  saveCachedPublicBranding,
  saveQuickPresetsToFirestore,
  saveSystemSettingsToFirestore,
  saveUserRequesterInfoInFirestore,
  subscribeAllUsers,
  subscribeEquipment,
  subscribePublicBranding,
  subscribeRequests,
  subscribeStudios,
  subscribeSystemSettings,
  subscribeUserProfile,
  syncPublicBrandingToFirestore,
  UNAUTHORIZED_EMAIL_MESSAGE,
  updateEquipmentInFirestore,
  updateRequestInFirestore,
  updateRequestWithStockTransaction,
  updateStudioInFirestore,
  updateUserSignatureInFirestore,
  upsertUserRoleInFirestore,
  type FirestoreUserProfile,
} from './services/firestoreService';
import { DEFAULT_SYSTEM_SETTINGS } from './data/defaultSettings';
import type {
  EquipmentItem,
  EquipmentRequest,
  HeadUnit,
  NavTab,
  PublicBrandingSettings,
  QuickPreset,
  ReturnCondition,
  ServiceRequest,
  SignatureSize,
  StudioRequest,
  StudioRoom,
  SystemSettings,
  UserProfile,
  UserRole,
} from './types';
import {
  canDeleteRequest,
  canEditRequest,
  generateDocNumber,
  getAllowedTabsForRole,
  isStaffOrHigher,
  resolveEquipmentCategories,
  resolveEquipmentRequestHeadUnit,
  resolveQuickPresets,
  resolveRoleSignatory,
  resolveSavedRequesterInfo,
  syncSignatoriesFromUsers,
  toLocalDateTimeIso,
} from './utils/workflow';
import { AnalyticsView } from './components/AnalyticsView';
import { DashboardView } from './components/DashboardView';
import { EditRequestModal } from './components/EditRequestModal';
import { EquipmentFormView } from './components/EquipmentFormView';
import { InventoryView } from './components/InventoryView';
import { LandingView } from './components/LandingView';
import { LoginView } from './components/LoginView';
import { PrintPreviewModal } from './components/PrintPreviewModal';
import { RequestsCenterView } from './components/RequestsCenterView';
import { SchoolCrest } from './components/SchoolCrest';
import { SettingsView } from './components/SettingsView';
import { SignatureModal } from './components/SignatureModal';
import { StudioFormView } from './components/StudioFormView';

const ROLE_LABELS: Record<UserRole, string> = {
  user: 'ผู้ใช้งานทั่วไป (ครู/นักเรียน)',
  staff: 'เจ้าหน้าที่สื่อและโสตฯ (Staff)',
  head: 'หัวหน้างานฯ (Head)',
  admin: 'ผู้ดูแลระบบ (Admin)',
};

const NAV_ITEMS: Array<{
  tab: NavTab;
  label: string;
  shortRoleLabel?: Partial<Record<UserRole, string>>;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    tab: 'dashboard',
    label: 'แดชบอร์ดและคิวห้อง',
    icon: LayoutDashboard,
  },
  {
    tab: 'form-01',
    label: 'ขอยืมอุปกรณ์ (ศน.ศส.01)',
    icon: FilePlus2,
  },
  {
    tab: 'form-02',
    label: 'ขอใช้ห้องสตูดิโอ (ศน.ศส.02)',
    icon: Video,
  },
  {
    tab: 'requests',
    label: 'ติดตามและจัดการคำร้อง',
    shortRoleLabel: {
      user: 'คำร้องของฉัน',
      staff: 'ศูนย์ตรวจสอบคำร้อง',
      head: 'ศูนย์อนุมัติคำร้อง',
      admin: 'จัดการคำร้องทั้งหมด',
    },
    icon: ClipboardList,
  },
  {
    tab: 'inventory',
    label: 'คลังอุปกรณ์และห้องฯ',
    icon: Boxes,
  },
  {
    tab: 'analytics',
    label: 'สถิติและรายงาน',
    icon: BarChart3,
  },
  {
    tab: 'settings',
    label: 'ตั้งค่าระบบ',
    shortRoleLabel: {
      head: 'ชุดอุปกรณ์ยอดนิยม',
    },
    icon: Settings,
  },
];

function mergeSystemSettings(partial: Partial<SystemSettings> | null): SystemSettings {
  if (!partial) return DEFAULT_SYSTEM_SETTINGS;
  return {
    ...DEFAULT_SYSTEM_SETTINGS,
    ...partial,
    academicYears:
      partial.academicYears && partial.academicYears.length > 0
        ? partial.academicYears
        : DEFAULT_SYSTEM_SETTINGS.academicYears,
    equipmentCategories: resolveEquipmentCategories(partial),
    quickPresets: resolveQuickPresets(partial),
    activeAcademicYear: partial.activeAcademicYear || DEFAULT_SYSTEM_SETTINGS.activeAcademicYear,
    workingHoursStart: partial.workingHoursStart || DEFAULT_SYSTEM_SETTINGS.workingHoursStart,
    workingHoursEnd: partial.workingHoursEnd || DEFAULT_SYSTEM_SETTINGS.workingHoursEnd,
    afterHoursWarningText:
      partial.afterHoursWarningText || DEFAULT_SYSTEM_SETTINGS.afterHoursWarningText,
  };
}

function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'ยกเลิกการเข้าสู่ระบบด้วย Google กรุณากดปุ่มเข้าสู่ระบบใหม่อีกครั้ง';
    case 'auth/popup-blocked':
      return 'เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป Google Sign-In กรุณาอนุญาตป๊อปอัปแล้วลองใหม่อีกครั้ง';
    case 'auth/unauthorized-domain':
      return 'โดเมนปัจจุบันยังไม่ได้เพิ่มใน Authorized domains ของ Firebase Authentication กรุณาเพิ่มโดเมนนี้ใน Firebase Console > Authentication > Settings > Authorized domains';
    case 'auth/operation-not-allowed':
      return 'ยังไม่ได้เปิดใช้งาน Google Sign-In ใน Firebase Console > Authentication > Sign-in method';
    case 'auth/network-request-failed':
      return 'ไม่สามารถเชื่อมต่อเครือข่าย Firebase ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่';
    default:
      return `ไม่สามารถเข้าสู่ระบบได้ (${code || (error instanceof Error ? error.message : 'ไม่ทราบสาเหตุ')})`;
  }
}

export default function App() {
  // Firebase Auth state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('srinan_remember_login');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const handleToggleRememberMe = useCallback((checked: boolean) => {
    setRememberMe(checked);
    try {
      window.localStorage.setItem('srinan_remember_login', String(checked));
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  // Firestore user profile (`users/{emailKey}`) real-time state
  const [userProfile, setUserProfile] = useState<FirestoreUserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileRetryTick, setProfileRetryTick] = useState(0);

  // Admin real-time list of users from `collection(db, 'users')`
  const [managedUsers, setManagedUsers] = useState<FirestoreUserProfile[]>([]);
  const [usersLoadError, setUsersLoadError] = useState('');

  // Public pre-login branding (school logo & custom Landing Page hero image)
  const [publicBranding, setPublicBranding] = useState<Partial<PublicBrandingSettings> | null>(
    () => loadCachedPublicBranding()
  );
  const [checkingPublicAccess, setCheckingPublicAccess] = useState(false);

  // Firestore real-time collections state (zero localStorage / zero mock data)
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [inventory, setInventory] = useState<EquipmentItem[]>([]);
  const [studios, setStudios] = useState<StudioRoom[]>([]);
  const [studiosRuleWarning, setStudiosRuleWarning] = useState(false);
  const [quickPresetsRuleWarning, setQuickPresetsRuleWarning] = useState(false);
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SYSTEM_SETTINGS);
  const [settingsLoadedFromServer, setSettingsLoadedFromServer] = useState(false);
  const [publicSyncWarning, setPublicSyncWarning] = useState('');
  const [dataLoading, setDataLoading] = useState(false);
  const [firestorePermissionNotice, setFirestorePermissionNotice] = useState('');

  // UI & navigation state
  const [viewAsRole, setViewAsRole] = useState<UserRole | null>(null);
  const [headUnit, setHeadUnit] = useState<HeadUnit>('media_head');
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [prefillStudioDate, setPrefillStudioDate] = useState<string | undefined>(undefined);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [secondarySidebarOpen, setSecondarySidebarOpen] = useState(true);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [selectedAcademicYear, setSelectedAcademicYear] = useState<string>(
    () => DEFAULT_SYSTEM_SETTINGS.activeAcademicYear
  );
  const [printTarget, setPrintTarget] = useState<ServiceRequest | null>(null);
  const [editTarget, setEditTarget] = useState<ServiceRequest | null>(null);
  const [showSignatureModal, setShowSignatureModal] = useState(false);
  const [toast, setToast] = useState<{ message: string; isError?: boolean } | null>(null);

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
    window.setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 4500);
  }, []);

  const triggerTransition = useCallback(() => {
    setIsTransitioning(true);
    window.setTimeout(() => {
      setIsTransitioning(false);
    }, 240);
  }, []);

  // 1. Validate Firestore connection & subscribe to public landing branding
  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    const unsubPublic = subscribePublicBranding((branding) => {
      if (branding) {
        setPublicBranding(branding);
      }
    });
    return () => {
      unsubPublic();
    };
  }, [firebaseUser?.uid]);

  // 2. Listen to Firebase Authentication state — STRICT domain check FIRST
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setFirebaseUser(null);
        setUserProfile(null);
        setProfileLoading(false);
        setProfileError('');
        setViewAsRole(null);
        setRequests([]);
        setInventory([]);
        setStudios([]);
        setStudiosRuleWarning(false);
        setSettingsLoadedFromServer(false);
        setPublicSyncWarning('');
        setFirestorePermissionNotice('');
        setAuthReady(true);
        return;
      }

      // Check @srinan.ac.th BEFORE setting currentUser/firebaseUser state or touching Firestore
      if (!isAllowedEmail(user.email)) {
        setFirebaseUser(null);
        setUserProfile(null);
        setProfileLoading(false);
        setProfileError('');
        setViewAsRole(null);
        setRequests([]);
        setInventory([]);
        setStudios([]);
        setStudiosRuleWarning(false);
        setFirestorePermissionNotice('');
        setAuthError(UNAUTHORIZED_EMAIL_MESSAGE);
        setAuthReady(true);
        try {
          await signOut(auth);
        } catch {
          // Even if signOut fails, state stays null and user is strictly blocked from Dashboard
        }
        return;
      }

      setAuthError('');
      setProfileLoading(true);
      setProfileError('');
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // 2b. Ensure & subscribe in real-time to `doc(db, 'users', emailKey)` (never overwrite existing role)
  useEffect(() => {
    if (!authReady || !firebaseUser || !isAllowedEmail(firebaseUser.email)) {
      setUserProfile(null);
      setProfileLoading(false);
      return;
    }

    let cancelled = false;
    let unsubProfile: (() => void) | null = null;
    const uid = firebaseUser.uid;
    const emailKey = normalizeEmailKey(firebaseUser.email);

    setProfileLoading(true);
    setProfileError('');

    const initAndSubscribe = async () => {
      try {
        // 1. Check `doc(db, 'users', emailKey)` first:
        //    - If document exists (admin / head / staff): read its role & headDepartment
        //      and update ONLY uid, photoURL, lastLoginAt (never overwriting role or headDepartment)
        //    - If !exists(): DO NOT create a Firestore doc; use in-memory 'user' profile from firebaseUser
        const ensured = await ensureUserProfileDocument({
          uid,
          email: emailKey,
          displayName: firebaseUser.displayName,
          photoURL: firebaseUser.photoURL,
        });
        if (!cancelled) {
          setUserProfile(ensured);
          if (ensured.headDepartment) {
            setHeadUnit(ensured.headDepartment);
          }
          setProfileLoading(false);
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        console.error('Failed to read user profile from Firestore:', err);
        if (!cancelled) {
          setProfileError(
            isPermissionError(err)
              ? `ไม่สามารถอ่านโปรไฟล์สิทธิ์ผู้ใช้ที่ users/${emailKey} ได้ (permission-denied) กรุณาตรวจสอบ Firestore Security Rules`
              : `เกิดข้อผิดพลาดในการโหลดโปรไฟล์สิทธิ์ผู้ใช้จาก Firestore: ${errMsg}`
          );
          setProfileLoading(false);
        }
      }

      if (cancelled) return;

      // 2. Real-time onSnapshot listener on doc(db, 'users', emailKey)
      //    When no document exists (regular user or revoked privileged role), stay in-memory as role: 'user'.
      unsubProfile = subscribeUserProfile(
        emailKey,
        (profile) => {
          if (cancelled) return;
          if (profile) {
            setUserProfile(profile);
            if (profile.headDepartment) {
              setHeadUnit(profile.headDepartment);
            }
          } else {
            const localSig = readLocalUserSignature(emailKey);
            setUserProfile({
              email: emailKey,
              uid,
              displayName: firebaseUser.displayName?.trim() || emailKey.split('@')[0],
              photoURL: firebaseUser.photoURL || '',
              role: 'user',
              signatureDataUrl: localSig.signatureDataUrl,
              signatureSize: localSig.signatureSize,
            });
          }
          setProfileError('');
          setProfileLoading(false);
        },
        (err) => {
          const info = buildFirestoreErrorInfo(
            err,
            OperationType.GET,
            `${FIRESTORE_PATHS.users}/${emailKey}`
          );
          console.error('Firestore User Profile Listener Error:', JSON.stringify(info));
          if (!cancelled) {
            setProfileError(
              isPermissionError(err)
                ? `ไม่สามารถอ่านสิทธิ์ผู้ใช้จาก users/${emailKey} ได้ (permission-denied) กรุณาตรวจสอบ Firestore Security Rules`
                : `เกิดข้อผิดพลาดในการซิงก์สิทธิ์ผู้ใช้แบบเรียลไทม์: ${info.error}`
            );
            setProfileLoading(false);
          }
        }
      );
    };

    void initAndSubscribe();

    return () => {
      cancelled = true;
      if (unsubProfile) unsubProfile();
    };
  }, [authReady, firebaseUser?.uid, firebaseUser?.email, profileRetryTick]);

  // 3. Subscribe to Cloud Firestore collections ONLY when authenticated with a valid @srinan.ac.th email
  useEffect(() => {
    if (!authReady || !firebaseUser || !isAllowedEmail(firebaseUser.email)) {
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    setFirestorePermissionNotice('');
    let loadedSettings = false;
    let loadedEquip = false;
    let loadedReqs = false;

    const markLoaded = () => {
      if (loadedSettings && loadedEquip && loadedReqs) {
        setDataLoading(false);
      }
    };

    const handleListenerError = (op: OperationType, path: string, err: unknown) => {
      const info = buildFirestoreErrorInfo(err, op, path);
      console.error('Firestore Error: ', JSON.stringify(info));
      if (isPermissionError(err)) {
        setFirestorePermissionNotice(
          'ยังไม่มีสิทธิ์อ่าน/เขียนฐานข้อมูล Cloud Firestore กรุณาตรวจสอบ Firestore Security Rules ใน Firebase Console (โปรเจกต์ srinan-media-center) ให้รองรับบัญชีที่เข้าสู่ระบบ'
        );
      } else {
        setFirestorePermissionNotice(
          `ไม่สามารถเชื่อมต่อฐานข้อมูล Cloud Firestore ได้ชั่วคราว: ${info.error}`
        );
      }
      setDataLoading(false);
    };

    const unsubSettings = subscribeSystemSettings(
      (docData) => {
        const merged = mergeSystemSettings(docData);
        setSettings(merged);
        const extracted = extractPublicBranding(merged);
        setPublicBranding(extracted);
        saveCachedPublicBranding(extracted);
        setSettingsLoadedFromServer(true);
        loadedSettings = true;
        markLoaded();
      },
      (err) => {
        loadedSettings = true;
        handleListenerError(OperationType.GET, FIRESTORE_PATHS.settingsDoc, err);
      }
    );

    const unsubEquipment = subscribeEquipment(
      (items) => {
        setInventory(items);
        loadedEquip = true;
        markLoaded();
      },
      (err) => {
        loadedEquip = true;
        handleListenerError(OperationType.LIST, FIRESTORE_PATHS.equipment, err);
      }
    );

    const unsubRequests = subscribeRequests(
      (items) => {
        setRequests(items);
        loadedReqs = true;
        markLoaded();
      },
      (err) => {
        loadedReqs = true;
        handleListenerError(OperationType.LIST, FIRESTORE_PATHS.requests, err);
      }
    );

    const unsubStudios = subscribeStudios(
      (items) => {
        setStudios(items);
        setStudiosRuleWarning(false);
      },
      () => {
        setStudiosRuleWarning(true);
      },
      (err) => {
        console.warn('Could not subscribe to studios collection:', err);
      }
    );

    return () => {
      unsubSettings();
      unsubEquipment();
      unsubRequests();
      unsubStudios();
    };
  }, [authReady, firebaseUser?.uid]);

  // 4. Single authoritative role per account strictly from `doc(db, 'users', emailKey)`.
  //    Only real Admins can temporarily preview other roles; all other accounts are strictly locked to 1 role.
  const finalAccess = useMemo(
    () =>
      resolveUserAccessFromDoc({
        email: firebaseUser?.email,
        userDoc: userProfile,
      }),
    [firebaseUser?.email, userProfile]
  );

  const actualRole: UserRole = finalAccess.role;
  const role: UserRole = actualRole === 'admin' && viewAsRole ? viewAsRole : actualRole;
  const effectiveHeadUnit: HeadUnit =
    actualRole === 'admin' ? headUnit : finalAccess.headDepartment || headUnit;
  const isAuthenticated = Boolean(firebaseUser && isAllowedEmail(firebaseUser.email));

  // Subscribe to `collection(db, 'users')` in real-time for Admin Role Management (Section 3)
  useEffect(() => {
    if (!authReady || !firebaseUser || !isAllowedEmail(firebaseUser.email) || actualRole !== 'admin') {
      setManagedUsers([]);
      setUsersLoadError('');
      return;
    }

    const unsubUsers = subscribeAllUsers(
      (users) => {
        setManagedUsers(users);
        setUsersLoadError('');
      },
      (err) => {
        console.error('Failed to subscribe to users collection:', err);
        setUsersLoadError(
          isPermissionError(err)
            ? 'ไม่มีสิทธิ์อ่านคอลเลกชัน users จาก Firestore กรุณาอัปเดต Firestore Security Rules ให้รองรับการอ่าน users โดย Admin'
            : 'ไม่สามารถโหลดรายชื่อสิทธิ์ผู้ใช้งานจาก Firestore ได้ชั่วคราว'
        );
      }
    );

    return () => {
      unsubUsers();
    };
  }, [authReady, firebaseUser?.uid, firebaseUser?.email, actualRole]);

  // Clear preview role whenever account is not an actual Admin
  useEffect(() => {
    if (actualRole !== 'admin' && viewAsRole !== null) {
      setViewAsRole(null);
    }
  }, [actualRole, viewAsRole]);

  // Keep headUnit synced with assigned headDepartment for Head accounts
  useEffect(() => {
    if (finalAccess.headDepartment) {
      setHeadUnit(finalAccess.headDepartment);
    }
  }, [finalAccess.headDepartment]);

  const verifyPublicLandingAccess = useCallback(async (targetSettings: SystemSettings) => {
    setCheckingPublicAccess(true);
    try {
      const writeRes = await syncPublicBrandingToFirestore(targetSettings);
      if (!writeRes.ok) {
        setPublicSyncWarning(
          'ไม่สามารถบันทึกข้อมูลสาธารณะไปยัง settings/public ได้ กรุณาเพิ่มกฎใน Firebase Console > Firestore Database > Rules เพื่อให้หน้าแรกก่อนเข้าสู่ระบบแสดงโลโก้และรูปภาพที่ตั้งค่าไว้'
        );
        return false;
      }

      const readStatus = await checkPublicBrandingReadable();
      if (readStatus === 'permission_denied') {
        setPublicSyncWarning(
          'บันทึกโลโก้ลงฐานข้อมูลแล้ว แต่ Firestore Security Rules บน Firebase Console ยังไม่อนุญาตให้หน้าแรกก่อนเข้าสู่ระบบอ่านเอกสาร settings/public (Error 403) จึงทำให้ผู้ที่ยังไม่ล็อกอินเห็นตราสัญลักษณ์เริ่มต้น กรุณาเพิ่มกฎด้านล่างลงใน Firebase Console > Firestore Database > Rules แล้วกด Publish'
        );
        return false;
      }

      setPublicSyncWarning('');
      return true;
    } finally {
      setCheckingPublicAccess(false);
    }
  }, []);

  // Auto-sync `settings/system` -> `settings/public` & verify unauthenticated read when Admin logs in
  useEffect(() => {
    if (!isAuthenticated || actualRole !== 'admin' || !settingsLoadedFromServer) return;
    void verifyPublicLandingAccess(settings);
  }, [isAuthenticated, actualRole, settingsLoadedFromServer, settings, verifyPublicLandingAccess]);

  // Merge public pre-login branding into landingSettings so custom Hero Image & Logo show before sign-in
  const landingSettings: SystemSettings = useMemo(() => {
    if (!publicBranding) return settings;
    return {
      ...settings,
      schoolName: publicBranding.schoolName || settings.schoolName,
      centerName: publicBranding.centerName || settings.centerName,
      logoDataUrl:
        publicBranding.logoDataUrl !== undefined
          ? publicBranding.logoDataUrl
          : settings.logoDataUrl,
      landingHeroImageUrl:
        publicBranding.landingHeroImageUrl !== undefined
          ? publicBranding.landingHeroImageUrl
          : settings.landingHeroImageUrl,
      activeAcademicYear: publicBranding.activeAcademicYear || settings.activeAcademicYear,
      workingHoursStart: publicBranding.workingHoursStart || settings.workingHoursStart,
      workingHoursEnd: publicBranding.workingHoursEnd || settings.workingHoursEnd,
    };
  }, [settings, publicBranding]);

  // Keep selectedAcademicYear valid when Firestore settings change
  useEffect(() => {
    if (
      selectedAcademicYear !== 'all' &&
      !settings.academicYears.includes(selectedAcademicYear)
    ) {
      setSelectedAcademicYear(settings.activeAcademicYear);
    }
  }, [settings.academicYears, settings.activeAcademicYear, selectedAcademicYear]);

  const allowedTabs = useMemo(() => getAllowedTabsForRole(role), [role]);

  // Ensure activeTab is permitted for current role
  useEffect(() => {
    if (!allowedTabs.includes(activeTab)) {
      setActiveTab('dashboard');
    }
  }, [allowedTabs, activeTab]);

  // Requests scoped by selected academic year
  const scopedRequests = useMemo(() => {
    if (selectedAcademicYear === 'all') return requests;
    return requests.filter((req) => req.academicYear === selectedAcademicYear);
  }, [requests, selectedAcademicYear]);

  const currentUser: UserProfile = useMemo(() => {
    const email = normalizeEmailKey(firebaseUser?.email);
    if (!firebaseUser || !email || !isAllowedEmail(email)) {
      return {
        role: 'user',
        name: 'ผู้ใช้งานทั่วไป',
        title: 'ครู / นักเรียน',
        department: '',
        email: '',
      };
    }
    return {
      role,
      name: userProfile?.displayName || firebaseUser.displayName || email.split('@')[0],
      title: userProfile?.title || ROLE_LABELS[role],
      department: userProfile?.department || '',
      email,
      headUnit: role === 'head' ? effectiveHeadUnit : undefined,
      signatureDataUrl: userProfile?.signatureDataUrl,
      signatureSize: userProfile?.signatureSize,
      savedRequesterInfo: userProfile?.savedRequesterInfo,
    };
  }, [firebaseUser, userProfile, role, effectiveHeadUnit]);

  const savedRequesterInfo = useMemo(
    () =>
      resolveSavedRequesterInfo({
        profileRequester: userProfile?.savedRequesterInfo,
        requests,
        currentUserEmail: currentUser.email,
      }),
    [userProfile?.savedRequesterInfo, requests, currentUser.email]
  );

  // --- Firebase Authentication Handlers ---
  const handleGoogleSignIn = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setAuthError('');
    try {
      await applyAuthPersistence(rememberMe);
      const result = await signInWithPopup(auth, googleProvider);
      if (!isAllowedEmail(result.user.email)) {
        setFirebaseUser(null);
        setUserProfile(null);
        setProfileLoading(false);
        setProfileError('');
        setViewAsRole(null);
        setRequests([]);
        setInventory([]);
        setStudios([]);
        setStudiosRuleWarning(false);
        setAuthError(UNAUTHORIZED_EMAIL_MESSAGE);
        try {
          await signOut(auth);
        } catch {
          // Keep state strictly cleared even if signOut network call fails
        }
        return;
      }
      const email = result.user.email!.trim().toLowerCase();
      setAuthError('');
      setShowLoginModal(false);
      triggerTransition();
      showToast(`เข้าสู่ระบบด้วย ${email} เรียบร้อยแล้ว`);
    } catch (error) {
      setAuthError(mapFirebaseAuthError(error));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      triggerTransition();
      setMobileMenuOpen(false);
      setActiveTab('dashboard');
      setViewAsRole(null);
      await signOut(auth);
      showToast('ออกจากระบบเรียบร้อยแล้ว');
    } catch (error) {
      showToast(mapFirebaseAuthError(error), true);
    }
  };

  const handleAdminPreviewRoleChange = (nextRole: UserRole) => {
    if (actualRole !== 'admin') return;
    triggerTransition();
    setViewAsRole(nextRole === 'admin' ? null : nextRole);
    const nextAllowed = getAllowedTabsForRole(nextRole);
    if (!nextAllowed.includes(activeTab)) {
      setActiveTab('dashboard');
    }
    showToast(`สลับมุมมองหน้าจอเป็น: ${ROLE_LABELS[nextRole]}`);
  };

  const handleNavigate = (tab: NavTab, prefillDate?: string) => {
    if (tab === 'form-02' && prefillDate) {
      setPrefillStudioDate(prefillDate);
    }
    if (!allowedTabs.includes(tab)) {
      showToast('บทบาทปัจจุบันไม่มีสิทธิ์เข้าถึงเมนูนี้', true);
      return;
    }
    if (tab !== activeTab) {
      triggerTransition();
    }
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const handleFirestoreActionError = (fallbackMsg: string, error: unknown) => {
    console.error(fallbackMsg, error);
    let deniedPath = '';
    if (error instanceof Error) {
      try {
        const parsed = JSON.parse(error.message) as { path?: string };
        if (parsed?.path) deniedPath = parsed.path;
      } catch {
        // Not structured JSON error
      }
    }
    if (isPermissionError(error)) {
      showToast(
        deniedPath
          ? `ไม่มีสิทธิ์บันทึกข้อมูลที่ ${deniedPath} ใน Firestore กรุณาอัปเดต Firestore Rules และตรวจสอบฟิลด์ role ของบัญชีนี้`
          : 'ไม่มีสิทธิ์บันทึกข้อมูลใน Firestore กรุณาตรวจสอบ Firestore Rules และสิทธิ์บัญชี',
        true
      );
    } else {
      showToast(fallbackMsg, true);
    }
  };

  // --- Cloud Firestore Workflow Mutations ---
  const handleSubmitEquipmentRequest = async (
    payload: Omit<
      EquipmentRequest,
      'id' | 'docNumber' | 'academicYear' | 'status' | 'createdAt' | 'createdByEmail'
    >
  ) => {
    const targetYear = settings.activeAcademicYear;
    const docNumber = generateDocNumber('equipment', requests, targetYear);
    const nowIso = toLocalDateTimeIso();
    const created: EquipmentRequest = {
      ...payload,
      id: `req-${Date.now()}`,
      docNumber,
      academicYear: targetYear,
      status: 'pending_staff',
      createdAt: nowIso,
      createdByEmail: currentUser.email,
      requesterSignatureUrl: userProfile?.signatureDataUrl,
      requesterSignatureSize: userProfile?.signatureSize,
    };
    try {
      await createRequestInFirestore(created);
      setUserProfile((prev) =>
        prev ? { ...prev, savedRequesterInfo: payload.requester } : prev
      );
      void saveUserRequesterInfoInFirestore(currentUser.email, payload.requester).catch((err) => {
        console.warn('Could not save requester info to user profile:', err);
      });
      if (selectedAcademicYear !== 'all' && selectedAcademicYear !== targetYear) {
        setSelectedAcademicYear(targetYear);
      }
      setActiveTab('requests');
      showToast(`บันทึกคำร้องขอยืมอุปกรณ์ ${docNumber} ลงฐานข้อมูลเรียบร้อยแล้ว`);
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถส่งคำร้องขอยืมอุปกรณ์ได้', error);
    }
  };

  const handleSubmitStudioRequest = async (
    payload: Omit<
      StudioRequest,
      'id' | 'docNumber' | 'academicYear' | 'status' | 'createdAt' | 'createdByEmail'
    >
  ) => {
    const targetYear = settings.activeAcademicYear;
    const docNumber = generateDocNumber('studio', requests, targetYear);
    const nowIso = toLocalDateTimeIso();
    const created: StudioRequest = {
      ...payload,
      id: `req-st-${Date.now()}`,
      docNumber,
      academicYear: targetYear,
      status: 'pending_staff',
      createdAt: nowIso,
      createdByEmail: currentUser.email,
      requesterSignatureUrl: userProfile?.signatureDataUrl,
      requesterSignatureSize: userProfile?.signatureSize,
    };
    try {
      await createRequestInFirestore(created);
      setUserProfile((prev) =>
        prev ? { ...prev, savedRequesterInfo: payload.requester } : prev
      );
      void saveUserRequesterInfoInFirestore(currentUser.email, payload.requester).catch((err) => {
        console.warn('Could not save requester info to user profile:', err);
      });
      if (selectedAcademicYear !== 'all' && selectedAcademicYear !== targetYear) {
        setSelectedAcademicYear(targetYear);
      }
      setActiveTab('requests');
      showToast(`บันทึกคำร้องขอใช้ห้องสตูดิโอ ${docNumber} ลงฐานข้อมูลเรียบร้อยแล้ว`);
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถส่งคำร้องขอใช้ห้องสตูดิโอได้', error);
    }
  };

  const handleStaffForward = async (
    requestId: string,
    assignedHeadUnit: HeadUnit,
    note: string
  ) => {
    const nowIso = toLocalDateTimeIso();
    const staffSig = resolveRoleSignatory({
      targetRole: 'staff',
      users: managedUsers,
      settings,
      actingUser: {
        email: currentUser.email,
        name: currentUser.name,
        title: currentUser.title,
        actualRole,
      },
    });
    try {
      await updateRequestInFirestore(requestId, {
        status: 'pending_head',
        staffReview: {
          reviewedBy: staffSig.name || settings.staffOfficerName,
          reviewedByEmail: currentUser.email,
          reviewedByTitle: staffSig.title,
          reviewedAt: nowIso,
          decision: 'forwarded',
          assignedHeadUnit,
          note,
          signatureDataUrl: userProfile?.signatureDataUrl,
          signatureSize: userProfile?.signatureSize,
        },
      });
      showToast('ส่งต่อคำร้องไปยังหัวหน้างานฯ เรียบร้อยแล้ว');
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถส่งต่อคำร้องได้', error);
    }
  };

  const handleStaffReject = async (requestId: string, reason: string) => {
    const nowIso = toLocalDateTimeIso();
    const staffSig = resolveRoleSignatory({
      targetRole: 'staff',
      users: managedUsers,
      settings,
      actingUser: {
        email: currentUser.email,
        name: currentUser.name,
        title: currentUser.title,
        actualRole,
      },
    });
    try {
      await updateRequestInFirestore(requestId, {
        status: 'rejected',
        staffReview: {
          reviewedBy: staffSig.name || settings.staffOfficerName,
          reviewedByEmail: currentUser.email,
          reviewedByTitle: staffSig.title,
          reviewedAt: nowIso,
          decision: 'rejected',
          note: reason,
          signatureDataUrl: userProfile?.signatureDataUrl,
          signatureSize: userProfile?.signatureSize,
        },
      });
      showToast('บันทึกสถานะไม่อนุญาตคำร้องเรียบร้อยแล้ว');
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถบันทึกสถานะไม่อนุญาตได้', error);
    }
  };

  const handleHeadApprove = async (requestId: string, comment: string) => {
    const target = requests.find((r) => r.id === requestId);
    if (!target) return;

    const configuredCategories = resolveEquipmentCategories(settings);
    const unit: HeadUnit =
      target.staffReview?.assignedHeadUnit ||
      (target.type === 'studio'
        ? 'media_head'
        : resolveEquipmentRequestHeadUnit(target, inventory, configuredCategories));
    const headSig = resolveRoleSignatory({
      targetRole: 'head',
      unit,
      users: managedUsers,
      settings,
      actingUser: {
        email: currentUser.email,
        name: currentUser.name,
        title: currentUser.title,
        actualRole,
        actualHeadUnit: finalAccess.headDepartment,
      },
    });
    const nowIso = toLocalDateTimeIso();

    try {
      await updateRequestWithStockTransaction(
        target,
        {
          status: target.type === 'equipment' ? 'borrowed' : 'approved',
          headApproval: {
            approvedBy: headSig.name,
            approvedByEmail: currentUser.email,
            approverTitle: headSig.title,
            headUnit: unit,
            approvedAt: nowIso,
            decision: 'approved',
            comment,
            signatureDataUrl: userProfile?.signatureDataUrl,
            signatureSize: userProfile?.signatureSize,
          },
        },
        target.type === 'equipment' ? -1 : 0
      );
      showToast(
        target.type === 'equipment'
          ? `อนุมัติคำร้อง ${target.docNumber} และตัดสต็อกอุปกรณ์บน Firestore อัตโนมัติแล้ว`
          : `อนุมัติจองห้องสตูดิโอ ${target.docNumber} และแสดงบนปฏิทินหลักแล้ว`
      );
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถอนุมัติคำร้องได้', error);
    }
  };

  const handleHeadReject = async (requestId: string, reason: string) => {
    const target = requests.find((r) => r.id === requestId);
    if (!target) return;
    const configuredCategories = resolveEquipmentCategories(settings);
    const unit: HeadUnit =
      target.staffReview?.assignedHeadUnit ||
      (target.type === 'studio'
        ? 'media_head'
        : resolveEquipmentRequestHeadUnit(target, inventory, configuredCategories));
    const headSig = resolveRoleSignatory({
      targetRole: 'head',
      unit,
      users: managedUsers,
      settings,
      actingUser: {
        email: currentUser.email,
        name: currentUser.name,
        title: currentUser.title,
        actualRole,
        actualHeadUnit: finalAccess.headDepartment,
      },
    });
    const nowIso = toLocalDateTimeIso();

    try {
      await updateRequestInFirestore(requestId, {
        status: 'rejected',
        headApproval: {
          approvedBy: headSig.name,
          approvedByEmail: currentUser.email,
          approverTitle: headSig.title,
          headUnit: unit,
          approvedAt: nowIso,
          decision: 'rejected',
          comment: reason,
          signatureDataUrl: userProfile?.signatureDataUrl,
          signatureSize: userProfile?.signatureSize,
        },
      });
      showToast(`บันทึกไม่อนุญาตคำร้อง ${target.docNumber} เรียบร้อยแล้ว`);
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถบันทึกผลการพิจารณาได้', error);
    }
  };

  const handleInitiateReturn = async (requestId: string) => {
    const target = requests.find((r) => r.id === requestId);
    if (!target || target.type !== 'equipment') return;
    const nowIso = toLocalDateTimeIso();
    try {
      await updateRequestInFirestore(requestId, {
        status: 'return_pending_staff',
        returnInfo: {
          ...target.returnInfo,
          initiatedAt: nowIso,
        },
      });
      showToast('แจ้งส่งคืนอุปกรณ์แล้ว กรุณานำอุปกรณ์ส่งมอบให้เจ้าหน้าที่ตรวจรับ');
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถแจ้งส่งคืนอุปกรณ์ได้', error);
    }
  };

  const handleStaffInspectReturn = async (
    requestId: string,
    condition: ReturnCondition,
    note: string
  ) => {
    const target = requests.find((r) => r.id === requestId);
    if (!target || target.type !== 'equipment') return;
    const nowIso = toLocalDateTimeIso();
    const staffSig = resolveRoleSignatory({
      targetRole: 'staff',
      users: managedUsers,
      settings,
      actingUser: {
        email: currentUser.email,
        name: currentUser.name,
        title: currentUser.title,
        actualRole,
      },
    });
    try {
      await updateRequestInFirestore(requestId, {
        status: 'return_pending_head',
        returnInfo: {
          ...target.returnInfo,
          staffCheckedBy: staffSig.name || settings.staffOfficerName,
          staffCheckedByEmail: currentUser.email,
          staffCheckedByTitle: staffSig.title,
          staffCheckedAt: nowIso,
          condition,
          staffNote: note,
          staffSignatureDataUrl: userProfile?.signatureDataUrl,
          staffSignatureSize: userProfile?.signatureSize,
        },
      });
      showToast('บันทึกผลตรวจรับคืนแล้ว ส่งต่อหัวหน้างานฯ เพื่อลงนามรับทราบ');
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถบันทึกผลตรวจรับคืนได้', error);
    }
  };

  const handleHeadAcknowledgeReturn = async (requestId: string) => {
    const target = requests.find((r) => r.id === requestId);
    if (!target || target.type !== 'equipment') return;

    const configuredCategories = resolveEquipmentCategories(settings);
    const unit: HeadUnit =
      target.staffReview?.assignedHeadUnit ||
      resolveEquipmentRequestHeadUnit(target, inventory, configuredCategories);
    const headSig = resolveRoleSignatory({
      targetRole: 'head',
      unit,
      users: managedUsers,
      settings,
      actingUser: {
        email: currentUser.email,
        name: currentUser.name,
        title: currentUser.title,
        actualRole,
        actualHeadUnit: finalAccess.headDepartment,
      },
    });
    const nowIso = toLocalDateTimeIso();

    try {
      await updateRequestWithStockTransaction(
        target,
        {
          status: 'returned',
          returnInfo: {
            ...target.returnInfo,
            headAcknowledgedBy: headSig.name,
            headAcknowledgedByEmail: currentUser.email,
            headAcknowledgedTitle: headSig.title,
            headAcknowledgedAt: nowIso,
            headSignatureDataUrl: userProfile?.signatureDataUrl,
            headSignatureSize: userProfile?.signatureSize,
          },
        },
        1
      );
      showToast(
        `ลงนามรับทราบการคืน ${target.docNumber} และคืนจำนวนอุปกรณ์เข้าสต็อกบน Firestore แล้ว`
      );
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถลงนามรับทราบการคืนได้', error);
    }
  };

  // --- Request Edit & Delete Mutations (with pre-approval rule guard) ---
  const handleUpdateRequest = async (updated: ServiceRequest) => {
    const oldReq = requests.find((r) => r.id === updated.id);
    if (!oldReq) return;
    if (!canEditRequest(oldReq, role, currentUser.email)) {
      setEditTarget(null);
      showToast('คำร้องนี้ผ่านการอนุมัติขั้นต้นแล้ว ไม่สามารถแก้ไขได้', true);
      return;
    }

    try {
      await replaceRequestWithStockSync(oldReq, updated);
      setEditTarget(null);
      showToast(`บันทึกการแก้ไขคำร้อง ${updated.docNumber} เรียบร้อยแล้ว`);
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถบันทึกการแก้ไขคำร้องได้', error);
    }
  };

  const handleDeleteRequest = async (requestId: string) => {
    const target = requests.find((r) => r.id === requestId);
    if (!target) return;
    if (!canDeleteRequest(target, role, currentUser.email)) {
      showToast('คำร้องนี้ผ่านการอนุมัติขั้นต้นแล้ว ไม่สามารถลบได้', true);
      return;
    }

    try {
      await deleteRequestWithStockRestore(target);
      if (printTarget?.id === requestId) setPrintTarget(null);
      if (editTarget?.id === requestId) setEditTarget(null);
      showToast(`ลบคำร้อง ${target.docNumber} ออกจากระบบเรียบร้อยแล้ว`);
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถลบคำร้องได้', error);
    }
  };

  // --- Inventory & Settings Firestore Mutations ---
  const handleAddEquipment = async (item: Omit<EquipmentItem, 'id'>) => {
    const created: EquipmentItem = { ...item, id: `eq-${Date.now()}` };
    try {
      await addEquipmentToFirestore(created);
      showToast(`เพิ่มอุปกรณ์ "${item.name}" เข้าคลังบน Firestore เรียบร้อยแล้ว`);
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถเพิ่มอุปกรณ์เข้าคลังได้', error);
    }
  };

  const handleUpdateEquipment = async (id: string, patch: Partial<EquipmentItem>) => {
    try {
      await updateEquipmentInFirestore(id, patch);
      showToast('อัปเดตสถานะอุปกรณ์เรียบร้อยแล้ว');
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถอัปเดตข้อมูลอุปกรณ์ได้', error);
    }
  };

  const handleDeleteEquipment = async (id: string) => {
    try {
      await deleteEquipmentFromFirestore(id);
      showToast('ลบรายการอุปกรณ์ออกจากคลังแล้ว');
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถลบอุปกรณ์ออกจากคลังได้', error);
    }
  };

  const handleAddStudio = async (room: Omit<StudioRoom, 'id'>) => {
    const created: StudioRoom = { ...room, id: `studio-${Date.now()}` };
    try {
      await addStudioToFirestore(created);
      setStudiosRuleWarning(false);
      showToast(`เพิ่มห้องสตูดิโอ "${room.name}" เข้าสู่ระบบเรียบร้อยแล้ว`);
    } catch (error) {
      if (isPermissionError(error)) setStudiosRuleWarning(true);
      handleFirestoreActionError('ไม่สามารถเพิ่มห้องสตูดิโอได้', error);
    }
  };

  const handleUpdateStudio = async (id: string, patch: Partial<StudioRoom>) => {
    try {
      await updateStudioInFirestore(id, patch);
      setStudiosRuleWarning(false);
      showToast('อัปเดตข้อมูลห้องสตูดิโอเรียบร้อยแล้ว');
    } catch (error) {
      if (isPermissionError(error)) setStudiosRuleWarning(true);
      handleFirestoreActionError('ไม่สามารถอัปเดตข้อมูลห้องสตูดิโอได้', error);
    }
  };

  const handleDeleteStudio = async (id: string) => {
    try {
      await deleteStudioFromFirestore(id);
      setStudiosRuleWarning(false);
      showToast('ลบห้องสตูดิโอออกจากระบบแล้ว');
    } catch (error) {
      if (isPermissionError(error)) setStudiosRuleWarning(true);
      handleFirestoreActionError('ไม่สามารถลบห้องสตูดิโอได้', error);
    }
  };

  const handleSaveSettings = async (next: SystemSettings): Promise<boolean> => {
    try {
      const result = await saveSystemSettingsToFirestore(next);
      setSettings(next);
      const extracted = extractPublicBranding(next);
      setPublicBranding(extracted);
      saveCachedPublicBranding(extracted);

      if (result.publicSynced) {
        const readStatus = await checkPublicBrandingReadable();
        if (readStatus === 'permission_denied') {
          const warningMsg =
            'บันทึกโลโก้ลงฐานข้อมูลแล้ว แต่ Firestore Rules บน Firebase Console ยังปิดสิทธิ์อ่าน settings/public ก่อนล็อกอิน กรุณาคัดลอกกฎในหัวข้อ 2 ไปวางใน Firebase Console';
          setPublicSyncWarning(warningMsg);
          showToast(warningMsg, true);
        } else {
          setPublicSyncWarning('');
          showToast('บันทึกการตั้งค่าระบบลง Cloud Firestore เรียบร้อยแล้ว');
        }
      } else {
        const warningMsg =
          'บันทึกการตั้งค่าระบบแล้ว แต่ไม่สามารถซิงก์ไปยัง settings/public ได้ กรุณาอัปเดต Firestore Rules เพื่อเปิด allow read: if true; allow write: if isAdmin(); สำหรับ /settings/public';
        setPublicSyncWarning(warningMsg);
        showToast(warningMsg, true);
      }
      return true;
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถบันทึกการตั้งค่าระบบได้', error);
      return false;
    }
  };

  const handleSaveQuickPresets = async (nextPresets: QuickPreset[]): Promise<boolean> => {
    try {
      if (actualRole === 'admin') {
        const nextSettings: SystemSettings = { ...settings, quickPresets: nextPresets };
        await saveSystemSettingsToFirestore(nextSettings);
        setSettings(nextSettings);
      } else {
        await saveQuickPresetsToFirestore(nextPresets);
        setSettings((prev) => ({ ...prev, quickPresets: nextPresets }));
      }
      setQuickPresetsRuleWarning(false);
      showToast('บันทึกชุดอุปกรณ์ยอดนิยม (Quick Presets) เรียบร้อยแล้ว');
      return true;
    } catch (error) {
      if (isPermissionError(error)) {
        setQuickPresetsRuleWarning(true);
      }
      handleFirestoreActionError('ไม่สามารถบันทึกชุดอุปกรณ์ยอดนิยมได้', error);
      return false;
    }
  };

  const syncUsersIntoSettings = async (nextUsers: FirestoreUserProfile[]) => {
    const synced = syncSignatoriesFromUsers(nextUsers, settings);
    const hasChanged =
      synced.staffOfficerName !== settings.staffOfficerName ||
      synced.staffOfficerTitle !== settings.staffOfficerTitle ||
      synced.mediaHeadName !== settings.mediaHeadName ||
      synced.mediaHeadTitle !== settings.mediaHeadTitle ||
      synced.avHeadName !== settings.avHeadName ||
      synced.avHeadTitle !== settings.avHeadTitle;
    if (!hasChanged) return;
    try {
      await saveSystemSettingsToFirestore(synced);
      setSettings(synced);
    } catch (err) {
      console.warn('Could not sync updated user signatories to settings/system:', err);
    }
  };

  const handleRenameEquipmentCategory = async (oldName: string, newName: string) => {
    const affected = inventory.filter((item) => item.category === oldName);
    for (const item of affected) {
      try {
        await updateEquipmentInFirestore(item.id, { category: newName });
      } catch (err) {
        console.warn(`Could not propagate renamed category to equipment ${item.id}:`, err);
      }
    }
  };

  const handleUpsertUserRole = async (params: {
    email: string;
    displayName: string;
    title?: string;
    department?: string;
    role: UserRole;
    headDepartment?: HeadUnit;
  }): Promise<boolean> => {
    const emailKey = normalizeEmailKey(params.email);
    try {
      await upsertUserRoleInFirestore(params);
      const nextUsers: FirestoreUserProfile[] = [
        ...managedUsers.filter((u) => normalizeEmailKey(u.email) !== emailKey),
        {
          email: emailKey,
          displayName: params.displayName,
          photoURL: '',
          role: params.role,
          headDepartment: params.role === 'head' ? params.headDepartment : undefined,
          title: params.title,
          department: params.department,
        },
      ];
      await syncUsersIntoSettings(nextUsers);
      showToast(
        `บันทึกสิทธิ์ ${emailKey} เป็น ${ROLE_LABELS[params.role]} ลงคอลเลกชัน users เรียบร้อยแล้ว`
      );
      return true;
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถบันทึกสิทธิ์อีเมลลงคอลเลกชัน users ได้', error);
      return false;
    }
  };

  const handleDeleteUserRole = async (email: string): Promise<boolean> => {
    const emailKey = normalizeEmailKey(email);
    try {
      await deleteUserRoleFromFirestore(emailKey);
      const nextUsers = managedUsers.filter((u) => normalizeEmailKey(u.email) !== emailKey);
      await syncUsersIntoSettings(nextUsers);
      showToast(
        `ถอดสิทธิ์ตำแหน่งของ ${emailKey} เรียบร้อยแล้ว (ยังสามารถเข้าใช้งานในฐานะผู้ใช้งานทั่วไปได้ตามปกติ)`
      );
      return true;
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถลบสิทธิ์อีเมลออกจากคอลเลกชัน users ได้', error);
      return false;
    }
  };

  const handleSaveUserSignature = async (params: {
    signatureDataUrl?: string;
    signatureSize: SignatureSize;
  }): Promise<boolean> => {
    if (!currentUser.email) return false;
    try {
      await updateUserSignatureInFirestore({
        email: currentUser.email,
        signatureDataUrl: params.signatureDataUrl,
        signatureSize: params.signatureSize,
      });
      setUserProfile((prev) =>
        prev
          ? {
              ...prev,
              signatureDataUrl: params.signatureDataUrl,
              signatureSize: params.signatureSize,
            }
          : prev
      );
      showToast(
        params.signatureDataUrl
          ? 'บันทึกลายเซ็นสำหรับพิมพ์เอกสารเรียบร้อยแล้ว'
          : 'ลบลายเซ็นแล้ว (ระบบจะพิมพ์ชื่อ-นามสกุลลงในช่องลงชื่อแทนเมื่อพิมพ์เอกสาร)'
      );
      return true;
    } catch (error) {
      handleFirestoreActionError('ไม่สามารถบันทึกลายเซ็นของคุณได้', error);
      return false;
    }
  };

  const visibleNavItems = NAV_ITEMS.filter((item) => allowedTabs.includes(item.tab));
  const configuredCategories = useMemo(
    () => resolveEquipmentCategories(settings),
    [settings]
  );

  const pendingActionCount = scopedRequests.filter((req) => {
    if (role === 'staff') {
      return req.status === 'pending_staff' || req.status === 'return_pending_staff';
    }
    if (role === 'head') {
      const assignedUnit: HeadUnit =
        req.type === 'studio'
          ? req.staffReview?.assignedHeadUnit || 'media_head'
          : resolveEquipmentRequestHeadUnit(req, inventory, configuredCategories);
      return (
        (req.status === 'pending_head' || req.status === 'return_pending_head') &&
        assignedUnit === effectiveHeadUnit
      );
    }
    if (role === 'admin') {
      return (
        req.status === 'pending_staff' ||
        req.status === 'pending_head' ||
        req.status === 'return_pending_staff' ||
        req.status === 'return_pending_head'
      );
    }
    return false;
  }).length;

  const activeNavLabel =
    visibleNavItems.find((n) => n.tab === activeTab)?.shortRoleLabel?.[role] ||
    visibleNavItems.find((n) => n.tab === activeTab)?.label ||
    'แดชบอร์ด';

  const userInitial =
    (currentUser.name || 'ผ')
      .replace(/^ครู|^นางสาว|^นาง|^นาย|^เด็กหญิง|^เด็กชาย/, '')
      .trim()
      .slice(0, 1) || 'ส';

  // Loading gate while Firebase Auth checks existing session
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F8FA] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-100 rounded-2xl shadow-sm px-8 py-7 flex flex-col items-center gap-3 text-center">
          <SchoolCrest className="w-12 h-12" logoUrl={landingSettings.logoDataUrl} />
          <Loader2 className="w-6 h-6 text-[#009EF7] animate-spin" />
          <div className="text-sm font-semibold text-[#131540]">
            กำลังตรวจสอบสถานะการเข้าสู่ระบบ...
          </div>
        </div>
      </div>
    );
  }

  // Unauthenticated users see the pre-login Landing Page with Google Sign-In
  if (!isAuthenticated) {
    return (
      <>
        <LandingView
          settings={landingSettings}
          inventory={inventory}
          requests={requests}
          isSigningIn={isSigningIn}
          authError={authError}
          rememberMe={rememberMe}
          onToggleRememberMe={handleToggleRememberMe}
          onGoogleSignIn={handleGoogleSignIn}
        />

        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.message}
              role="status"
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className={`no-print fixed bottom-5 right-5 z-40 max-w-md px-4 py-3 rounded-2xl text-white text-sm shadow-lg border border-white/10 flex items-center justify-between gap-3 ${
                toast.isError ? 'bg-[#B91C1C]' : 'bg-[#131540]'
              }`}
            >
              <span className="flex items-center gap-2">
                {toast.isError ? (
                  <AlertTriangle className="w-4 h-4 text-amber-200 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#009EF7] shrink-0" />
                )}
                <span>{toast.message}</span>
              </span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="ปิดข้อความแจ้งเตือน"
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showLoginModal && (
            <LoginView
              key="prelogin-modal"
              schoolName={landingSettings.schoolName}
              centerName={landingSettings.centerName}
              logoUrl={landingSettings.logoDataUrl}
              isSigningIn={isSigningIn}
              errorMessage={authError}
              rememberMe={rememberMe}
              onToggleRememberMe={handleToggleRememberMe}
              onGoogleSignIn={handleGoogleSignIn}
              onClose={() => setShowLoginModal(false)}
            />
          )}
        </AnimatePresence>
      </>
    );
  }

  // Wait for Firestore `users/{uid}` profile so role (e.g. admin) loads cleanly without flashing 'user'
  if (profileLoading && !userProfile && !profileError) {
    return (
      <div className="min-h-screen bg-[#F5F8FA] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-100 rounded-2xl shadow-sm px-8 py-7 flex flex-col items-center gap-3 text-center">
          <SchoolCrest className="w-12 h-12" logoUrl={landingSettings.logoDataUrl} />
          <Loader2 className="w-6 h-6 text-[#009EF7] animate-spin" />
          <div className="text-sm font-semibold text-[#131540]">
            กำลังโหลดข้อมูลสิทธิ์ผู้ใช้งานจาก Firestore...
          </div>
          <div className="text-xs text-slate-500">{firebaseUser?.email}</div>
        </div>
      </div>
    );
  }

  // Explicit error screen if Firestore failed to load `users/{uid}` (NEVER silently fall back to 'user')
  if (profileError && !userProfile) {
    return (
      <div className="min-h-screen bg-[#F5F8FA] flex items-center justify-center p-6">
        <div
          role="alert"
          className="max-w-lg w-full bg-white border border-red-200 rounded-2xl shadow-sm p-7 space-y-4 text-center"
        >
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="font-display text-lg font-bold text-[#131540]">
            ไม่สามารถโหลดข้อมูลสิทธิ์ผู้ใช้จาก Cloud Firestore ได้
          </h1>
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3.5 text-left leading-relaxed">
            {profileError}
          </p>
          <p className="text-xs text-slate-500">
            บัญชีที่เข้าสู่ระบบ: <strong className="text-[#131540]">{firebaseUser?.email}</strong> ·
            UID: <span className="font-mono">{firebaseUser?.uid}</span>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setProfileRetryTick((t) => t + 1)}
              className="px-4 py-2.5 bg-[#131540] hover:bg-[#1E2258] text-white text-xs sm:text-sm font-semibold rounded-xl cursor-pointer"
            >
              ลองโหลดสิทธิ์ใหม่อีกครั้ง
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs sm:text-sm font-medium rounded-xl cursor-pointer"
            >
              ออกจากระบบ
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F8FA] flex">
      {/* Desktop Double Sidebar (Metronic Demo 7 Style) */}
      <div className="no-print hidden lg:flex shrink-0 sticky top-0 h-screen z-30">
        {/* 1. Slim Dark Navy Icon Rail (#1E1E2D, 70px) */}
        <aside
          data-testid="icon-rail"
          className="w-[70px] bg-[#1E1E2D] text-[#A1A5B7] flex flex-col items-center py-4 border-r border-white/[0.06] shrink-0"
        >
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            title={`${settings.schoolName} · หน้าหลัก`}
            aria-label="กลับหน้าแรกแดชบอร์ด"
            className="w-11 h-11 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center mb-5 cursor-pointer"
          >
            <SchoolCrest className="w-8 h-8" logoUrl={settings.logoDataUrl} />
          </button>

          <nav
            aria-label="แถบไอคอนเมนูหลัก"
            className="flex-1 flex flex-col items-center gap-2 w-full px-2.5 overflow-y-auto"
          >
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.tab;
              const displayLabel = item.shortRoleLabel?.[role] || item.label;
              return (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => handleNavigate(item.tab)}
                  title={displayLabel}
                  aria-label={displayLabel}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group relative w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer transition-colors duration-150 ${
                    isActive
                      ? 'text-white'
                      : 'text-[#7E8299] hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="activeNav"
                      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-[#009EF7] shadow-sm"
                    />
                  )}
                  <Icon className="relative z-10 w-5 h-5 shrink-0 transition-transform duration-150 group-hover:scale-105" />
                  {item.tab === 'requests' && pendingActionCount > 0 && (
                    <span className="absolute -top-1 -right-1 z-20 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F1416C] text-white text-[10px] font-bold tabular-nums flex items-center justify-center ring-2 ring-[#1E1E2D]">
                      {pendingActionCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="pt-3 mt-2 border-t border-white/[0.08] flex flex-col items-center gap-2 w-full px-2.5">
            <button
              type="button"
              onClick={() => setShowSignatureModal(true)}
              title="จัดการลายเซ็นพิมพ์เอกสาร"
              aria-label="จัดการลายเซ็นพิมพ์เอกสาร"
              className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors duration-150 ${
                userProfile?.signatureDataUrl
                  ? 'text-[#009EF7] bg-white/[0.08] hover:bg-white/[0.14]'
                  : 'text-[#7E8299] hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <PenTool className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setSecondarySidebarOpen((v) => !v)}
              data-testid="toggle-secondary-sidebar"
              title={secondarySidebarOpen ? 'ย่อแถบเมนูย่อย' : 'ขยายแถบเมนูย่อย'}
              aria-label={secondarySidebarOpen ? 'ย่อแถบเมนูย่อย' : 'ขยายแถบเมนูย่อย'}
              className="w-10 h-10 rounded-xl text-[#7E8299] hover:text-white hover:bg-white/[0.08] flex items-center justify-center cursor-pointer transition-colors duration-150"
            >
              {secondarySidebarOpen ? (
                <PanelLeftClose className="w-5 h-5" />
              ) : (
                <PanelLeftOpen className="w-5 h-5" />
              )}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="ออกจากระบบ"
              aria-label="ออกจากระบบ"
              className="w-10 h-10 rounded-xl text-[#7E8299] hover:text-[#F1416C] hover:bg-white/[0.08] flex items-center justify-center cursor-pointer transition-colors duration-150"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </aside>

        {/* 2. Secondary Clean White Sidebar Panel */}
        <AnimatePresence initial={false}>
          {secondarySidebarOpen && (
            <motion.aside
              key="secondary-sidebar"
              data-testid="secondary-sidebar"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 228, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="bg-white border-r border-slate-200/80 flex flex-col shrink-0 overflow-hidden"
            >
              <div className="w-[228px] flex flex-col h-full">
                <div className="px-5 py-5 border-b border-slate-100">
                  <div className="font-display text-sm font-bold text-[#131540] leading-snug truncate">
                    {settings.schoolName}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500 truncate mt-0.5">
                    ศูนย์พัฒนาสื่อ นวัตกรรมฯ
                  </div>
                </div>

                <nav aria-label="เมนูหลัก" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
                  <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-slate-400">
                    เมนูการใช้งาน
                  </div>
                  {visibleNavItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.tab;
                    const displayLabel = item.shortRoleLabel?.[role] || item.label;
                    return (
                      <button
                        key={item.tab}
                        type="button"
                        onClick={() => handleNavigate(item.tab)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`group relative w-full px-3 py-2.5 rounded-xl text-sm font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors duration-150 ${
                          isActive
                            ? 'text-[#131540] font-semibold'
                            : 'text-slate-600 hover:bg-[#F5F8FA] hover:text-[#131540]'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="activeNavSecondary"
                            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-xl bg-[#F1FAFF]"
                          />
                        )}
                        <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 ${
                              isActive ? 'text-[#009EF7]' : 'text-slate-400 group-hover:text-[#009EF7]'
                            }`}
                          />
                          <span className="truncate">{displayLabel}</span>
                        </span>
                        {item.tab === 'requests' && pendingActionCount > 0 && (
                          <span className="relative z-10 text-xs font-bold tabular-nums text-[#F1416C] shrink-0">
                            {pendingActionCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>

                <div className="p-4 border-t border-slate-100 space-y-2.5 bg-[#FAFCFE]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {firebaseUser?.photoURL ? (
                      <img
                        src={firebaseUser.photoURL}
                        alt={currentUser.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-xl object-cover shrink-0 border border-slate-200"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-xl bg-[#131540] text-white font-display text-sm font-bold flex items-center justify-center shrink-0">
                        {userInitial}
                      </div>
                    )}
                    <div className="min-w-0 text-xs">
                      <div className="font-semibold text-[#131540] truncate">{currentUser.name}</div>
                      <div className="text-slate-500 truncate">{currentUser.email}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSignatureModal(true)}
                    data-testid="sidebar-signature-button"
                    className="w-full px-3 py-2 text-xs font-medium text-[#131540] bg-white hover:bg-[#F1FAFF] border border-slate-200/80 rounded-xl flex items-center justify-between gap-2 cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <PenTool className="w-3.5 h-3.5 text-[#009EF7] shrink-0" />
                      <span className="truncate">ลายเซ็นพิมพ์เอกสาร</span>
                    </span>
                    <span
                      className={`text-[10px] font-semibold shrink-0 ${
                        userProfile?.signatureDataUrl ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    >
                      {userProfile?.signatureDataUrl ? 'ตั้งค่าแล้ว' : 'ยังไม่ตั้งค่า'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full px-3 py-2 text-xs font-medium text-slate-600 hover:text-[#F1416C] bg-white hover:bg-rose-50 border border-slate-200/80 rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>ออกจากระบบ</span>
                  </button>
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* Mobile Drawer Sidebar */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="no-print fixed inset-0 z-40 lg:hidden flex">
            <motion.div
              key="mobile-drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="fixed inset-0 bg-[#151521]/60 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              key="mobile-drawer-panel"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="relative w-72 max-w-[85vw] bg-[#1E1E2D] text-white flex flex-col h-full z-10 shadow-xl"
            >
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <SchoolCrest className="w-8 h-8 shrink-0" logoUrl={settings.logoDataUrl} />
                  <span className="font-display text-sm font-bold truncate">
                    {settings.schoolName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="ปิดเมนูนำทาง"
                  className="p-1.5 text-slate-300 hover:bg-white/10 rounded-xl cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav aria-label="เมนูหลักมือถือ" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.tab;
                  const displayLabel = item.shortRoleLabel?.[role] || item.label;
                  return (
                    <button
                      key={item.tab}
                      type="button"
                      onClick={() => handleNavigate(item.tab)}
                      className={`relative w-full px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors duration-150 ${
                        isActive
                          ? 'text-white'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="activeNavMobile"
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-xl bg-[#009EF7] shadow-xs"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-3 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{displayLabel}</span>
                      </span>
                    </button>
                  );
                })}
              </nav>

              <div className="p-4 border-t border-white/10 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowSignatureModal(true);
                  }}
                  className="w-full px-3 py-2 text-xs font-medium text-sky-200 bg-white/[0.06] hover:bg-white/10 rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>ลายเซ็นสำหรับพิมพ์เอกสาร</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>ออกจากระบบ</span>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area (#F5F8FA canvas) */}
      <div className="no-print flex-1 flex flex-col min-w-0">
        {/* Top Bar with Breadcrumb, Academic Year, Real Role Badge / Admin Preview & Switch Account */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-slate-200/75 px-3 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-2 sm:gap-3 relative">
          {(isTransitioning || dataLoading) && (
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-100 overflow-hidden"
            >
              <div className="h-full w-full bg-gradient-to-r from-[#F1416C] via-[#009EF7] to-[#36B5FF] animate-top-progress" />
            </div>
          )}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="เปิดเมนูนำทาง"
              className="lg:hidden p-2 -ml-1 text-slate-600 hover:text-[#131540] hover:bg-[#F5F8FA] rounded-xl shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <SchoolCrest className="w-7 h-7 shrink-0 lg:hidden" logoUrl={settings.logoDataUrl} />

            <div className="hidden md:flex text-xs sm:text-sm text-slate-500 items-center gap-2 truncate">
              <span className="text-slate-400">ศูนย์พัฒนาสื่อฯ</span>
              <span className="text-slate-300">/</span>
              <span className="font-display font-semibold text-[#131540] truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <CalendarDays className="w-4 h-4 text-slate-400 hidden sm:block shrink-0" />
              <label
                htmlFor="academic-year-filter"
                className="text-xs font-medium text-slate-500 hidden xl:inline whitespace-nowrap"
              >
                ปีการศึกษา:
              </label>
              <select
                id="academic-year-filter"
                aria-label="เลือกปีการศึกษา"
                value={selectedAcademicYear}
                onChange={(e) => {
                  triggerTransition();
                  setSelectedAcademicYear(e.target.value);
                }}
                className="px-2 sm:px-3 py-1.5 text-xs sm:text-sm font-semibold text-[#131540] bg-[#F5F8FA] border border-slate-200 rounded-xl tabular-nums focus:outline-none focus:ring-2 focus:ring-[#009EF7] max-w-[100px] sm:max-w-none cursor-pointer"
              >
                {settings.academicYears.map((yr) => (
                  <option key={yr} value={yr}>
                    ปี {yr}
                    {yr === settings.activeAcademicYear ? ' (ปัจจุบัน)' : ''}
                  </option>
                ))}
                <option value="all">ทุกปีการศึกษา</option>
              </select>
            </div>

            {actualRole === 'admin' ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <UserCog className="w-4 h-4 text-[#009EF7] hidden sm:block shrink-0" />
                <label
                  htmlFor="role-switcher"
                  className="text-xs font-medium text-slate-500 hidden xl:inline whitespace-nowrap"
                >
                  มุมมองสิทธิ์:
                </label>
                <select
                  id="role-switcher"
                  aria-label="สลับมุมมองบทบาทสำหรับผู้ดูแลระบบ"
                  value={role}
                  onChange={(e) => handleAdminPreviewRoleChange(e.target.value as UserRole)}
                  className="px-2 sm:px-3 py-1.5 text-xs sm:text-sm font-medium text-[#131540] bg-[#F1FAFF] border border-sky-200/80 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#009EF7] max-w-[120px] sm:max-w-[205px] cursor-pointer"
                >
                  <option value="admin">ผู้ดูแลระบบ (Admin)</option>
                  <option value="head">หัวหน้างานสื่อฯ / โสตฯ (Head)</option>
                  <option value="staff">เจ้าหน้าที่สื่อและโสตฯ (Staff)</option>
                  <option value="user">ผู้ใช้งานทั่วไป (ครู / นักเรียน)</option>
                </select>
              </div>
            ) : (
              <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#131540] bg-[#F1FAFF] border border-sky-200/80 rounded-xl whitespace-nowrap">
                <ShieldCheck className="w-3.5 h-3.5 text-[#009EF7]" />
                <span>{ROLE_LABELS[actualRole]}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowSignatureModal(true)}
              data-testid="topbar-signature-button"
              className="px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer text-[#131540] bg-[#F5F8FA] hover:bg-[#F1FAFF] border border-slate-200/80 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm"
            >
              <PenTool className="w-3.5 h-3.5 text-[#009EF7]" />
              <span className="hidden sm:inline">ลายเซ็น</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              data-testid="topbar-logout-button"
              className="px-2.5 sm:px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออกจากระบบ</span>
            </button>
          </div>
        </header>

        {/* Live Action Notification Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.message}
              role="status"
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className={`no-print fixed bottom-5 right-5 z-40 max-w-md px-4 py-3 rounded-2xl text-white text-sm shadow-lg border border-white/10 flex items-center justify-between gap-3 ${
                toast.isError ? 'bg-[#B91C1C]' : 'bg-[#131540]'
              }`}
            >
              <span className="flex items-center gap-2">
                {toast.isError ? (
                  <AlertTriangle className="w-4 h-4 text-amber-200 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#009EF7] shrink-0" />
                )}
                <span>{toast.message}</span>
              </span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="ปิดข้อความแจ้งเตือน"
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Active Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto space-y-5">
          {profileError && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-900 rounded-2xl px-5 py-4 flex items-start justify-between gap-3 text-sm"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold">เกิดข้อผิดพลาดในการอ่าน/ซิงก์สิทธิ์ผู้ใช้จาก Firestore</div>
                  <p className="text-xs leading-relaxed text-red-800">{profileError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileRetryTick((t) => t + 1)}
                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                ลองใหม่
              </button>
            </div>
          )}

          {firestorePermissionNotice && (
            <div
              role="alert"
              className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl px-5 py-4 flex items-start gap-3 text-sm"
            >
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">แจ้งเตือนการเชื่อมต่อ Cloud Firestore</div>
                <p className="text-xs leading-relaxed text-amber-800">{firestorePermissionNotice}</p>
              </div>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={`${activeTab}-${selectedAcademicYear}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              {activeTab === 'dashboard' && (
                <DashboardView
                  requests={scopedRequests}
                  inventory={inventory}
                  role={role}
                  headUnit={effectiveHeadUnit}
                  currentUserEmail={currentUser.email}
                  isAuthenticated={isAuthenticated}
                  selectedAcademicYear={selectedAcademicYear}
                  onNavigate={handleNavigate}
                  onPrintRequest={setPrintTarget}
                />
              )}

              {activeTab === 'form-01' && (
                <EquipmentFormView
                  currentUser={currentUser}
                  inventory={inventory}
                  settings={settings}
                  savedRequesterInfo={savedRequesterInfo}
                  onNotify={showToast}
                  onSubmit={handleSubmitEquipmentRequest}
                />
              )}

              {activeTab === 'form-02' && (
                <StudioFormView
                  currentUser={currentUser}
                  requests={requests}
                  studios={studios}
                  settings={settings}
                  savedRequesterInfo={savedRequesterInfo}
                  prefillDate={prefillStudioDate}
                  onSubmit={handleSubmitStudioRequest}
                />
              )}

              {activeTab === 'requests' && (
                <RequestsCenterView
                  requests={scopedRequests}
                  inventory={inventory}
                  studios={studios}
                  role={role}
                  headUnit={effectiveHeadUnit}
                  canSwitchHeadUnit={actualRole === 'admin'}
                  currentUserEmail={currentUser.email}
                  selectedAcademicYear={selectedAcademicYear}
                  settings={settings}
                  onChangeHeadUnit={setHeadUnit}
                  onNavigate={handleNavigate}
                  onEditRequest={setEditTarget}
                  onDeleteRequest={handleDeleteRequest}
                  onStaffForward={handleStaffForward}
                  onStaffReject={handleStaffReject}
                  onHeadApprove={handleHeadApprove}
                  onHeadReject={handleHeadReject}
                  onInitiateReturn={handleInitiateReturn}
                  onStaffInspectReturn={handleStaffInspectReturn}
                  onHeadAcknowledgeReturn={handleHeadAcknowledgeReturn}
                  onPrintRequest={setPrintTarget}
                />
              )}

              {activeTab === 'inventory' && (
                <InventoryView
                  inventory={inventory}
                  studios={studios}
                  requests={requests}
                  settings={settings}
                  canManage={isStaffOrHigher(role)}
                  studiosRuleWarning={studiosRuleWarning}
                  onAddEquipment={handleAddEquipment}
                  onUpdateEquipment={handleUpdateEquipment}
                  onDeleteEquipment={handleDeleteEquipment}
                  onAddStudio={handleAddStudio}
                  onUpdateStudio={handleUpdateStudio}
                  onDeleteStudio={handleDeleteStudio}
                  onPrintRequest={setPrintTarget}
                />
              )}

              {activeTab === 'analytics' && (
                <AnalyticsView
                  requests={scopedRequests}
                  inventory={inventory}
                  selectedAcademicYear={selectedAcademicYear}
                  onPrintRequest={setPrintTarget}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  settings={settings}
                  role={role}
                  headUnit={effectiveHeadUnit}
                  inventory={inventory}
                  currentUserEmail={currentUser.email}
                  usersList={managedUsers}
                  usersLoadError={usersLoadError}
                  publicSyncWarning={publicSyncWarning}
                  quickPresetsRuleWarning={quickPresetsRuleWarning}
                  checkingPublicAccess={checkingPublicAccess}
                  onRecheckPublicAccess={() => {
                    void verifyPublicLandingAccess(settings).then((ok) => {
                      if (ok) {
                        showToast('ซิงก์และตรวจสอบสิทธิ์หน้าแรกก่อนเข้าสู่ระบบเรียบร้อยแล้ว');
                      }
                    });
                  }}
                  onSaveSettings={handleSaveSettings}
                  onSaveQuickPresets={handleSaveQuickPresets}
                  onRenameEquipmentCategory={handleRenameEquipmentCategory}
                  onUpsertUserRole={handleUpsertUserRole}
                  onDeleteUserRole={handleDeleteUserRole}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Firebase Google Sign-In Modal */}
      <AnimatePresence>
        {showLoginModal && (
          <LoginView
            key="app-login-modal"
            schoolName={settings.schoolName}
            centerName={settings.centerName}
            logoUrl={settings.logoDataUrl}
            isSigningIn={isSigningIn}
            errorMessage={authError}
            rememberMe={rememberMe}
            onToggleRememberMe={handleToggleRememberMe}
            onGoogleSignIn={handleGoogleSignIn}
            onClose={() => setShowLoginModal(false)}
          />
        )}
      </AnimatePresence>

      {/* Personal Signature Upload & Sizing Modal (All Accounts) */}
      <AnimatePresence>
        {showSignatureModal && (
          <SignatureModal
            key="app-signature-modal"
            userName={currentUser.name}
            userEmail={currentUser.email}
            initialSignatureUrl={userProfile?.signatureDataUrl}
            initialSignatureSize={userProfile?.signatureSize}
            onSave={handleSaveUserSignature}
            onClose={() => setShowSignatureModal(false)}
          />
        )}
      </AnimatePresence>

      {/* Edit Request Modal */}
      <AnimatePresence>
        {editTarget && (
          <EditRequestModal
            key={`edit-modal-${editTarget.id}`}
            request={editTarget}
            inventory={inventory}
            studios={studios}
            academicYears={settings.academicYears}
            settings={settings}
            canChangeStatus={role === 'admin' || role === 'head'}
            onSave={handleUpdateRequest}
            onClose={() => setEditTarget(null)}
          />
        )}
      </AnimatePresence>

      {/* Official A4 Print-to-PDF Preview Modal */}
      <AnimatePresence>
        {printTarget && (
          <PrintPreviewModal
            key={`print-modal-${printTarget.id}`}
            request={printTarget}
            settings={settings}
            currentUserEmail={currentUser.email}
            currentUserSignatureUrl={userProfile?.signatureDataUrl}
            currentUserSignatureSize={userProfile?.signatureSize}
            onClose={() => setPrintTarget(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
