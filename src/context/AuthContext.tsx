import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AppUser,
  PermissionKey,
  PermissionsMap,
  StaffInvite,
  UserRole,
  clampStr,
  createEmptyPermissions,
  emailToInviteId,
  getPresetPermissions,
} from '../types/erp';

const BOOTSTRAP_ADMIN_EMAIL = 'ma1989072@gmail.com';
const OFFLINE_PROFILE_CACHE_KEY = 'taj_offline_user_profile_v1';

function loadCachedUserProfile(uid: string): AppUser | null {
  try {
    const raw = localStorage.getItem(OFFLINE_PROFILE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === 'object' &&
      'uid' in parsed &&
      (parsed as AppUser).uid === uid
    ) {
      return parsed as AppUser;
    }
    return null;
  } catch {
    return null;
  }
}

function saveCachedUserProfile(userProfile: AppUser | null): void {
  try {
    if (!userProfile) {
      localStorage.removeItem(OFFLINE_PROFILE_CACHE_KEY);
    } else {
      localStorage.setItem(OFFLINE_PROFILE_CACHE_KEY, JSON.stringify(userProfile));
    }
  } catch {
    // Ignore storage failure
  }
}

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: AppUser | null;
  effectiveRole: UserRole;
  permissions: PermissionsMap;
  previewRole: UserRole | null;
  setPreviewRole: (role: UserRole | null) => void;
  hasPermission: (key: PermissionKey) => boolean;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  authError: string | null;
  signingIn: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AppUser | null>(null);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(
      auth,
      (user) => {
        setFirebaseUser(user);
        if (!user) {
          setProfile(null);
          setPreviewRole(null);
          setAuthReady(true);
        }
      },
      (err) => {
        setAuthError(err instanceof Error ? err.message : 'تعذر التحقق من حالة الحساب');
        setAuthReady(true);
      }
    );
    return unsubAuth;
  }, []);

  useEffect(() => {
    if (!firebaseUser) return;

    let cancelled = false;
    const cachedProfile = loadCachedUserProfile(firebaseUser.uid);
    if (cachedProfile && typeof navigator !== 'undefined' && !navigator.onLine) {
      setProfile(cachedProfile);
      setAuthError(null);
      setAuthReady(true);
    }

    const userDocRef = doc(db, 'users', firebaseUser.uid);

    const ensureUserProfile = async () => {
      try {
        const snap = await getDoc(userDocRef);
        if (cancelled) return;

        if (!snap.exists()) {
          const email = (firebaseUser.email || '').toLowerCase();
          const isBootAdmin = email === BOOTSTRAP_ADMIN_EMAIL && firebaseUser.emailVerified;

          let role: UserRole = 'pending';
          let isActive = false;
          let permissions = createEmptyPermissions();

          if (isBootAdmin) {
            role = 'admin';
            isActive = true;
            permissions = getPresetPermissions('admin');
          } else if (email && firebaseUser.emailVerified) {
            try {
              const inviteRef = doc(db, 'staff_invites', emailToInviteId(email));
              const inviteSnap = await getDoc(inviteRef);
              if (inviteSnap.exists()) {
                const inviteData = inviteSnap.data() as StaffInvite;
                if (inviteData.email.toLowerCase() === email) {
                  role = inviteData.role;
                  isActive = true;
                  permissions = inviteData.permissions;
                }
              }
            } catch {
              // No invite found or not permitted to read
            }
          }

          await setDoc(userDocRef, {
            uid: firebaseUser.uid,
            email: clampStr(firebaseUser.email || 'user@example.com', 160),
            displayName: clampStr(firebaseUser.displayName || email.split('@')[0] || 'مستخدم', 100),
            photoURL: clampStr(firebaseUser.photoURL || '', 500),
            role,
            isActive,
            permissions,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : 'تعذر تحميل ملف المستخدم';
          const isOfflineErr =
            (typeof navigator !== 'undefined' && !navigator.onLine) ||
            message.toLowerCase().includes('offline');
          const fallback = loadCachedUserProfile(firebaseUser.uid);
          if (isOfflineErr && fallback) {
            setProfile(fallback);
            setAuthError(null);
            setAuthReady(true);
            return;
          }
          setAuthError(message);
          setAuthReady(true);
          try {
            handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
          } catch {
            // Logged inside handleFirestoreError without leaving unhandled promise rejection
          }
        }
      }
    };

    void ensureUserProfile();

    const unsubProfile = onSnapshot(
      userDocRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const nextProfile = docSnap.data() as AppUser;
          saveCachedUserProfile(nextProfile);
          setProfile(nextProfile);
          setAuthError(null);
          setAuthReady(true);
        }
      },
      (error) => {
        const message = error instanceof Error ? error.message : 'تعذر المزامنة مع قاعدة البيانات';
        const isOfflineErr =
          (typeof navigator !== 'undefined' && !navigator.onLine) ||
          message.toLowerCase().includes('offline');
        const fallback = loadCachedUserProfile(firebaseUser.uid);
        if (isOfflineErr && fallback) {
          setProfile(fallback);
          setAuthError(null);
          setAuthReady(true);
          return;
        }
        setAuthError(message);
        setAuthReady(true);
        try {
          handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
        } catch {
          // Logged inside handleFirestoreError
        }
      }
    );

    return () => {
      cancelled = true;
      unsubProfile();
    };
  }, [firebaseUser]);

  const loginWithGoogle = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذر تسجيل الدخول عبر Google';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError(message);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const logout = async () => {
    setPreviewRole(null);
    saveCachedUserProfile(null);
    await signOut(auth);
  };

  const effectiveRole: UserRole = useMemo(() => {
    if (!profile) return 'pending';
    if (profile.role === 'admin' && previewRole) return previewRole;
    return profile.role;
  }, [profile, previewRole]);

  const permissions: PermissionsMap = useMemo(() => {
    if (!profile || !profile.isActive) return createEmptyPermissions();
    if (profile.role === 'admin') {
      if (previewRole) return getPresetPermissions(previewRole);
      return getPresetPermissions('admin');
    }
    return profile.permissions;
  }, [profile, previewRole]);

  const hasPermission = (key: PermissionKey): boolean => {
    if (!profile || !profile.isActive) return false;
    if (profile.role === 'admin' && !previewRole) return true;
    return permissions[key] === true;
  };

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        effectiveRole,
        permissions,
        previewRole,
        setPreviewRole,
        hasPermission,
        loginWithGoogle,
        logout,
        authError,
        signingIn,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
