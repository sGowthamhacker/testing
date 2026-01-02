
// FIX: Import React to provide the 'React' namespace for types.
import React, { useCallback, useEffect, useRef } from 'react';
import { onIdTokenChanged, User as FirebaseUser, signOut } from 'firebase/auth';
import { auth, firebaseConfig } from '../firebaseConfig';
import { User, Notification } from '../types';
import { getUserByFirebaseUid, updateUser } from '../services/database';

interface UseAuthSyncProps {
  appUser: User | null;
  firebaseUser: FirebaseUser | null;
  setFirebaseUser: React.Dispatch<React.SetStateAction<FirebaseUser | null>>;
  performLogin: (newUser: User, firebaseUserFromAuth: FirebaseUser | null) => void;
  setAppUser: React.Dispatch<React.SetStateAction<User | null>>;
  setAllUsers: React.Dispatch<React.SetStateAction<User[]>>;
  addNotification: (notification: Omit<Notification, 'id' | 'timestamp' | 'isRead'>) => void;
  setIsSyncingProfile: React.Dispatch<React.SetStateAction<boolean>>;
}

export const useAuthSync = ({
  appUser,
  firebaseUser,
  setFirebaseUser,
  performLogin,
  setAppUser,
  setAllUsers,
  addNotification,
  setIsSyncingProfile,
}: UseAuthSyncProps) => {
  const lastRefresh = useRef(0);
  const appUserRef = useRef(appUser);
  appUserRef.current = appUser;
  const refreshFailureCount = useRef(0);

  const hardRefreshUser = useCallback(async (reason: string) => {
      const now = Date.now();
      if (now - lastRefresh.current < 3000) { // 3-second cooldown
          console.log(`⏸️ Skipping duplicate refresh (too soon). Triggered by: ${reason}`);
          return;
      }
      lastRefresh.current = now;
  
      if (!navigator.onLine) {
          console.log("🔌 Offline, skipping hard refresh.");
          return;
      }
      
      console.log(`[Auth Sync] Triggered by: ${reason}`);
  
      const user = auth.currentUser;
      if (!user) return;
  
      try {
          const token = await user.getIdToken(true).catch((err) => {
              if (err.code === 'auth/user-token-expired') {
                  console.warn("⚠️ Token expired during refresh. Triggering a safe sign-out.");
                  console.count('Telemetry: Token expiry handler run'); // Telemetry
                  localStorage.setItem("lastSignOutReason", "token_expired"); // Tip 1: Add reason
                  return null; // Signal that re-auth is needed
              }
              throw err; // Re-throw other errors
          });
          
          if (token === null) {
              await signOut(auth);
              // The main onAuthStateChanged listener will now handle the redirect to the login page.
              return;
          }

          const res = await fetch(
              `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`,
              {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ idToken: token }),
              }
          );
  
          if (!res.ok) {
              const errorText = await res.text();
              let errorCode = 'UNKNOWN_ERROR';
              try {
                  const errorJson = JSON.parse(errorText);
                  errorCode = errorJson.error?.message || `HTTP ${res.status}`;
              } catch {
                  errorCode = `HTTP ${res.status}`;
              }
              throw new Error(errorCode);
          }
          
          const data = await res.json();
          const liveData = data.users?.[0];
  
          if (liveData) {
              const justVerified = liveData.emailVerified && firebaseUser && !firebaseUser.emailVerified;
              const emailChanged = appUserRef.current && liveData.email && liveData.email !== appUserRef.current.email;
  
              // Priority 1: Handle just verified state to transition from verify screen
              if (justVerified) {
                  console.log("✅ Email verification detected. Enforcing manual login.");
                  await signOut(auth);
                  addNotification({ 
                      title: 'Email Verified', 
                      message: 'Your email has been verified. Please log in to continue.', 
                      type: 'success',
                      duration: 10000 
                  });
                  return;
              }
  
              // Priority 2: Handle email value change (e.g. from settings)
              if (emailChanged) {
                  console.log(`Email change detected: ${appUserRef.current!.email} -> ${liveData.email}. Syncing...`);
                  setIsSyncingProfile(true);
                  const updatedProfileInDb = await updateUser(appUserRef.current!.email, { email: liveData.email });
                  if (updatedProfileInDb) {
                      setAppUser(updatedProfileInDb);
                      setAllUsers(prev => prev.map(u => u.id === updatedProfileInDb.id ? updatedProfileInDb : u));
                      addNotification({ title: 'Email Updated', message: `Your email has been successfully changed to ${liveData.email}.`, type: 'success' });
                  } else {
                      addNotification({ title: 'Sync Error', message: 'Could not update your email in our records.', type: 'error' });
                      await signOut(auth);
                  }
                  setIsSyncingProfile(false);
              }
              
              // Fallback: always sync SDK state
              await user.reload();
              setFirebaseUser(auth.currentUser);
          }
          // Reset failure count on success
          refreshFailureCount.current = 0;
      } catch (err: any) {
          const errorMessage = err.message || 'Unknown error';
          const errorCode = err.code || (err.message.includes('Failed to fetch') ? 'auth/network-request-failed' : '');
          console.error("❌ Hard user refresh failed:", errorCode, errorMessage);
          
          if (errorCode === 'auth/network-request-failed') {
              addNotification({
                  title: 'Connection Issue',
                  message: 'Could not verify your session. Please check your internet connection. Some features may be temporarily unavailable.',
                  type: 'warning',
                  duration: 8000
              });
          }
          
          // Tip 2: Backoff for repeated failures
          refreshFailureCount.current += 1;
          
          // Back off if we have > 3 failures in a row, or hit a quota limit
          if (refreshFailureCount.current > 3 || errorCode === 'auth/too-many-requests' || errorMessage.includes('RESOURCE_EXHAUSTED')) {
              const backoffSeconds = Math.min(60, 5 * refreshFailureCount.current); // 5s, 10s, 15s... max 60s
              console.warn(`[Auth Sync] Repeated failures detected. Backing off for ${backoffSeconds}s.`);
              // Set the refresh cooldown into the future, subtracting the debounce window
              // so the next attempt isn't immediately skipped.
              lastRefresh.current = Date.now() + (backoffSeconds * 1000) - 3000;
          }
      }
  }, [firebaseUser, addNotification, setAllUsers, setAppUser, performLogin, setIsSyncingProfile, setFirebaseUser]);
  
  useEffect(() => {
    const unsub = onIdTokenChanged(auth, (user) => {
        if (user) {
            hardRefreshUser("onIdTokenChanged");
        }
    });

    const handleFocus = () => hardRefreshUser("focus");
    window.addEventListener("focus", handleFocus);

    return () => {
        unsub();
        window.removeEventListener("focus", handleFocus);
    };
  }, [hardRefreshUser]);
};
