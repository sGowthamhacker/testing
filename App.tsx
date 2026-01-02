import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { useTheme } from './contexts/ThemeContext';
import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import LandingPage from './pages/LandingPage';
import NotFoundPage from './pages/NotFoundPage';
import { User, ThemeStyle, ThemeMode, Notification, Post, Comment, GlobalNotification } from './types';
import { NotificationProvider } from './contexts/NotificationContext';
import useLocalStorage from './hooks/useLocalStorage';
import { MOCK_USERS } from './data/users';
import { MOCK_POSTS } from './data/posts';
import { auth, googleProvider, githubProvider, firebaseConfig } from './firebaseConfig';
import { 
  onAuthStateChanged, 
  createUserWithEmailAndPassword, 
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
  getAuth,
  deleteUser as deleteFirebaseUser,
  setPersistence,
  browserSessionPersistence,
  browserLocalPersistence,
  sendSignInLinkToEmail,
  EmailAuthProvider,
  reauthenticateWithCredential,
  verifyBeforeUpdateEmail,
  onIdTokenChanged,
  sendPasswordResetEmail,
  updateProfile
} from 'firebase/auth';
import { 
    getAllUsers, addUser, updateUser, getPosts, addPost, updatePost, deletePost, likePost, addCommentToPost, getSupabase, 
    getUserByFirebaseUid, isUsingMockData, addActivityLog, deleteUser as deleteSupabaseUser, sendMagicLinkWithBrevo,
    getNotificationsForUser, addNotificationToDb, updateNotificationInDb, deleteNotificationFromDb, deleteAllNotificationsForUser, markAllNotificationsAsReadForUser,
    sendGlobalNotifications, sanitizePost
} from './services/database';
import { sendWelcomeEmail } from './services/emailService';
import XCircleIcon from './components/icons/XCircleIcon';
import { useAuthSync } from './hooks/useAuthSync';
import MicrochipLoader from './components/MicrochipLoader';
import WelcomeAnimation from './components/WelcomeAnimation';
import DeletionAnimation from './components/DeletionAnimation';
import NotificationContainer from './components/NotificationContainer';

const wittyVerificationMessages = [
  "Still not verified. Did you check the spam folder? 🤔",
  "Nope, not yet. Maybe try a little dance while you wait? 💃",
  "Third time's the charm? Not this time, it seems.",
  "Are you sure you clicked the link? The *actual* link?",
  "Still waiting... The server is getting lonely.",
  "I admire your persistence. The email, however, does not.",
  "Perhaps the verification email is on a coffee break. ☕",
  "It's not verified. Don't make me turn this car around.",
];

const mapDbNotificationToApp = (dbNotif: any): Notification => {
    return {
        ...dbNotif,
        userId: dbNotif.user_id,
        sourceType: dbNotif.source_type,
        fromUser: dbNotif.from_user,
        isRead: dbNotif.is_read,
        targetId: dbNotif.target_id,
        targetType: dbNotif.target_type,
    }
}

// Helper to ensure real-time payloads don't crash the app with null arrays
const sanitizeUserPayload = (user: any): User => {
    return {
        ...user,
        friends: user.friends || [],
        friend_requests: user.friend_requests || [],
        skills: user.skills || [],
        backup_codes: user.backup_codes || [],
        desktop_preferences: user.desktop_preferences || {},
    };
};

// Use the sanitized version from database service to be consistent
const sanitizePostPayload = sanitizePost;

const AnimatedBackground = () => (
  <div className="animated-gradient-background" />
);


const App: React.FC = () => {
  const { themeStyle, themeMode, selectedBackground, setSelectedBackground } = useTheme();
  
  // Initialize showLanding based on URL hash
  const [showLanding, setShowLanding] = useState<boolean>(() => {
      return !window.location.hash.includes('auth');
  });

  // Initialize authPage state based on URL hash
  const [authPage, setAuthPage] = useState<'auth' | null>(() => {
      return window.location.hash.includes('auth') ? 'auth' : null;
  });
  
  const [is404, setIs404] = useState<boolean>(false);

  const [authInitialMode, setAuthInitialMode] = useState<'signin' | 'verify' | '2fa' | '2fa-magic-link' | 'forgot-password'>('signin');
  const [appUser, setAppUser] = useState<User | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [isAuthLoading, setAuthLoading] = useState(true);
  const [isInitialAuthLoading, setIsInitialAuthLoading] = useState(true);
  const [isAuthExiting, setAuthExiting] = useState(false);
  const [showWelcomeAnimation, setShowWelcomeAnimation] = useState(false);
  const [userForWelcome, setUserForWelcome] = useState<User | null>(null);
  const [showDeletionAnimation, setShowDeletionAnimation] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verificationCheckCount, setVerificationCheckCount] = useState(0);
  const [emailFor2FA, setEmailFor2FA] = useState<string | null>(null);
  const [isChecking2FA, setIsChecking2FA] = useState(false);
  const [isVerifying2FA, setIsVerifying2FA] = useState(false);
  const [twoFAError, setTwoFAError] = useState<string | null>(null);
  const [twoFAAttemptFailed, setTwoFAAttemptFailed] = useState(0);
  const is2FASignOutRef = useRef(false);
  const [isSyncingProfile, setIsSyncingProfile] = useState(false);
  const isSigningUpRef = useRef(false);
  
  // NEW: Login orchestration guard to prevent listener races
  const isPerformingLoginRef = useRef(false);

  const authBodyRef = useRef<HTMLDivElement>(null);
  
  // Ref to track the current user to avoid re-triggering login flow on profile updates.
  const appUserRef = useRef(appUser);
  appUserRef.current = appUser;
  
  // --- Centralized State Management ---
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [writeups, setWriteups] = useState<Post[]>([]);
  const [blogPosts, setBlogPosts] = useState<Post[]>([]);
  const [isDbLoading, setDbLoading] = useState(true);
  
  // --- Notification State Management ---
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [toasts, setToasts] = useState<Notification[]>([]);
  const [queuedNotifications, setQueuedNotifications] = useState<Notification[]>([]);

  // Ref to provide a stable reference to notifications in effects that shouldn't re-run when notifications change.
  const notificationsRef = useRef(notifications);
  notificationsRef.current = notifications;
  
  // Use a ref to queue notifications during the welcome animation, preventing race conditions.
  const isWelcomeAnimationRunning = useRef(false);

  // Ref to provide stable access to allUsers in callbacks without re-triggering effects.
  const allUsersRef = useRef(allUsers);
  allUsersRef.current = allUsers;

  // Sync wallpaper from user profile to ThemeContext
  useEffect(() => {
    if (appUser?.wallpaper && appUser.wallpaper !== selectedBackground) {
        setSelectedBackground(appUser.wallpaper);
    }
  }, [appUser?.wallpaper, setSelectedBackground]); 

  // 404 Route Checker
  useEffect(() => {
    const checkRoute = () => {
        if (appUserRef.current) return; 
        
        const hash = window.location.hash;
        const cleanHash = hash.replace(/^#\/?/, ''); 
        const validRoots = ['', '#', '#/'];
        
        const validProtectedApps = ['home', 'writeup', 'blog', 'chat', 'notes', 'todolist', 'settings', 'search', 'start', 'admin', 'notifications', 'mywork', 'resources', 'kali', 'docs'];
        
        const currentApp = cleanHash.split('/')[0];
        
        const isAuthRoute = cleanHash.startsWith('auth');
        const isRootRoute = validRoots.includes(hash) || cleanHash === '';
        const isProtectedAppRoute = validProtectedApps.includes(currentApp);

        if (!isAuthRoute && !isRootRoute && !isProtectedAppRoute) {
            setIs404(true);
            setShowLanding(false);
            setAuthPage(null);
        } else if (isProtectedAppRoute) {
            setIs404(false);
            setShowLanding(true);
            setAuthPage(null);
            if (window.location.hash !== '#/') {
                window.location.hash = '#/';
            }
        } else {
            setIs404(false);
        }
    };

    checkRoute();
    window.addEventListener('hashchange', checkRoute);
    return () => window.removeEventListener('hashchange', checkRoute);
  }, []);

  // Effect to prevent body scroll on mobile when dashboard is active
  useEffect(() => {
    const rootEl = document.documentElement; 
    if (authPage === null && appUser) {
      rootEl.classList.add('dashboard-active');
      document.body.classList.add('dashboard-active');
    } else {
      rootEl.classList.remove('dashboard-active');
      document.body.classList.remove('dashboard-active');
    }

    return () => {
      rootEl.classList.remove('dashboard-active');
      document.body.classList.remove('dashboard-active');
    };
  }, [authPage, appUser]);

  const refreshPosts = useCallback(async () => {
    try {
        const [w, b] = await Promise.all([getPosts('writeup'), getPosts('blog')]);
        setWriteups(w);
        setBlogPosts(b);
    } catch (e) {
        console.error("Failed to refresh posts:", e);
    }
  }, []);

  // Force refresh when user changes to ensure visibility of data
  useEffect(() => {
      if (appUser) {
          refreshPosts();
      }
  }, [appUser, refreshPosts]);

  // Effect to sync post authors with updated user data
  useEffect(() => {
    const syncAuthors = (setPosts: React.Dispatch<React.SetStateAction<Post[]>>) => {
      setPosts(prev => {
        let changed = false;
        const next = prev.map(post => {
          const user = allUsers.find(u => u.id === post.author.id);
          // Check if we have better user data than what's in the post (or if post has placeholder)
          if (user && (post.author.name === 'Loading...' || JSON.stringify(user) !== JSON.stringify(post.author))) {
            changed = true;
            return { ...post, author: user };
          }
          return post;
        });
        return changed ? next : prev;
      });
    };

    if (allUsers.length > 0) {
        syncAuthors(setWriteups);
        syncAuthors(setBlogPosts);
    }
  }, [allUsers]);

  const addNotification = useCallback((notification: Omit<Notification, 'id' | 'timestamp' | 'isRead' | 'userId'>) => {
    const newNotificationStub: Notification = {
        id: `${Date.now()}-${Math.random()}`,
        timestamp: new Date().toISOString(),
        isRead: false,
        ...notification,
    };

    const shouldShowToast = notification.showToast === undefined ? true : notification.showToast;

    if (shouldShowToast) {
        if (isWelcomeAnimationRunning.current) {
            setQueuedNotifications(prev => [...prev, newNotificationStub]);
        } else {
            setToasts(prev => [...prev, newNotificationStub]);
        }
    }

    if (notification.persist) {
        if (!appUserRef.current) return;
        const newNotificationForDb = {
            userId: appUserRef.current.id,
            title: notification.title,
            message: notification.message,
            type: notification.type || 'info',
            sourceType: notification.sourceType,
            fromUser: notification.fromUser,
            actions: notification.actions,
            persist: true,
            targetId: notification.targetId,
            targetType: notification.targetType,
        };
        
        addNotificationToDb(newNotificationForDb)
            .catch(error => {
                console.error("Failed to save notification to database:", error);
                const errorToast: Omit<Notification, 'id' | 'timestamp' | 'isRead'> = {
                    title: "Sync Error",
                    message: "Could not save notification to your account.",
                    type: 'error',
                    persist: false, 
                };
                setToasts(prev => [...prev, { ...errorToast, id: crypto.randomUUID(), timestamp: new Date().toISOString(), isRead: false }]);
            });
    }
  }, []);

  useEffect(() => {
    const handleOffline = () => {
        localStorage.setItem('offlineTimestamp', Date.now().toString());
        addNotification({
            title: "You're Offline",
            message: "Your connection was lost. Some features may be unavailable.",
            type: 'warning',
            duration: 7000,
        });
    };

    const handleOnline = () => {
        const offlineStart = localStorage.getItem('offlineTimestamp');
        if (offlineStart) {
            const offlineDuration = Date.now() - parseInt(offlineStart, 10);
            localStorage.removeItem('offlineTimestamp');

            const OFFLINE_THRESHOLD = 30 * 1000; 

            if (offlineDuration > OFFLINE_THRESHOLD) {
                addNotification({
                    title: "Welcome Back Online!",
                    message: "For a better experience next time, consider installing our app to use it offline.",
                    type: 'info',
                    duration: 10000,
                    persist: true,
                });
            } else {
                 addNotification({
                    title: "Connection Restored",
                    message: "You are back online.",
                    type: 'success',
                    duration: 5000,
                });
            }
        }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
        window.removeEventListener('offline', handleOffline);
        window.removeEventListener('online', handleOnline);
    };
}, [addNotification]);

  const logActivity = useCallback((action: string, target?: string) => {
    if (appUserRef.current) {
        addActivityLog(appUserRef.current.id, action, target);
    }
  }, []);

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const users = await getAllUsers();
        setAllUsers(users.length > 0 ? users : MOCK_USERS);
      } catch (e) {
      }

      // Initial post fetch
      await refreshPosts();
      
      if (isUsingMockData()) {
          addNotification({
              title: "Offline Mode Active",
              message: "Could not connect to database. Using sample data. App is functional for demonstration.",
              type: 'warning',
              duration: 10000,
          });
      }

      setDbLoading(false);
    };

    fetchInitialData();

    const supabase = getSupabase();
    if (supabase) {
        const postsChannel = supabase.channel('public:posts')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, payload => {
                const postType = payload.eventType === 'DELETE' ? (payload.old as any)?.type : (payload.new as Post)?.type;
                const targetStateUpdater = postType === 'writeup' ? setWriteups : postType === 'blog' ? setBlogPosts : null;

                if (!targetStateUpdater) return;

                if (payload.eventType === 'INSERT') {
                    const sanitizedNewPost = sanitizePostPayload(payload.new);
                    // Try to resolve author from local cache if missing or incomplete
                    if (sanitizedNewPost.author.name === 'Deleted User' || !sanitizedNewPost.author.name) {
                         const foundAuthor = allUsersRef.current.find(u => u.id === (payload.new as any).author_id);
                         if (foundAuthor) sanitizedNewPost.author = foundAuthor;
                    }
                    targetStateUpdater(current => {
                        // Avoid duplicates
                        if (current.some(p => p.id === sanitizedNewPost.id)) return current;
                        return [sanitizedNewPost, ...current];
                    });
                }
                if (payload.eventType === 'UPDATE') {
                    targetStateUpdater(current => current.map(p => {
                        if (p.id === payload.new.id) {
                            const rawNew = payload.new as any;
                            const sanitizedNew = sanitizePostPayload(rawNew);
                            
                            // Check if payload.new actually has comments (it might be missing if TOASTed and unchanged).
                            // If missing/null in payload, we should preserve existing comments to avoid wiping them.
                            // sanitizePostPayload defaults it to [], so we must check rawNew.
                            const finalComments = (rawNew.comments === undefined || rawNew.comments === null)
                                ? p.comments
                                : sanitizedNew.comments;

                             // Also preserve content if TOASTed
                            const finalContent = (rawNew.content === undefined || rawNew.content === null)
                                ? p.content
                                : sanitizedNew.content;

                            // Preserve existing author object if the payload doesn't include the join
                            // This prevents the author appearing as "Deleted User" on update
                            const finalAuthor = (sanitizedNew.author.name === 'Deleted User' && p.author.name !== 'Deleted User') 
                                ? p.author 
                                : sanitizedNew.author;

                            return { 
                                ...p, 
                                ...sanitizedNew, 
                                author: finalAuthor,
                                comments: finalComments,
                                content: finalContent
                            };
                        }
                        return p;
                    }));
                }
                if (payload.eventType === 'DELETE') {
                    targetStateUpdater(current => current.filter(p => p.id !== payload.old.id));
                }
            })
            .subscribe();

        const usersChannel = supabase.channel('public:users')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'users' },
            (payload) => {
                if (payload.eventType === 'INSERT') {
                    const newUser = sanitizeUserPayload(payload.new);
                    setAllUsers(prev => [...prev.filter(u => u.id !== newUser.id), newUser]);
                }
                if (payload.eventType === 'UPDATE') {
                    setAllUsers(prevUsers => {
                        const updatedUser = sanitizeUserPayload(payload.new);
                        const userToUpdate = prevUsers.find(u => u.id === updatedUser.id);
                        
                        if (!userToUpdate) {
                            return [...prevUsers, updatedUser];
                        }

                        // Create copies for comparison, ignoring the property that is expected to change.
                        const { desktop_preferences: oldPrefs, ...oldUserRest } = userToUpdate;
                        const { desktop_preferences: newPrefs, ...newUserRest } = updatedUser;
                        
                        // Compare the rest of the user object. A shallow compare is not enough
                        // as nested properties like arrays (e.g., friends) would be missed.
                        if (JSON.stringify(oldUserRest) === JSON.stringify(newUserRest)) {
                            // Only desktop_preferences changed. Return the original array reference
                            // to prevent re-rendering the entire Dashboard.
                            return prevUsers;
                        } else {
                            // A meaningful property (e.g., name, role, friends) has changed.
                            // Return a new array to trigger necessary UI updates.
                            return prevUsers.map(u => (u.id === updatedUser.id ? updatedUser : u));
                        }
                    });
                    
                    if (appUserRef.current?.id === payload.new.id) {
                        const updatedUser = sanitizeUserPayload(payload.new);
                        const oldUser = appUserRef.current;
                        const { desktop_preferences: oldPrefs, ...oldUserRest } = oldUser;
                        const { desktop_preferences: newPrefs, ...newUserRest } = updatedUser;

                        if (JSON.stringify(oldUserRest) !== JSON.stringify(newUserRest)) {
                            setAppUser(updatedUser);
                        }
                    }
                }
                if (payload.eventType === 'DELETE') {
                    const oldUserId = (payload.old as any).id;
                    setAllUsers(prev => prev.filter(u => u.id !== oldUserId));
                }
            })
            .subscribe();
        
        return () => {
            supabase.removeChannel(postsChannel);
            supabase.removeChannel(usersChannel);
        };
    }
  }, [addNotification, refreshPosts]);

  // Realtime listener for persistent notifications
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !appUser) return;

    const notificationsChannel = supabase.channel(`public:notifications-for-${appUser.id}`)
        .on('postgres_changes', { 
            event: 'INSERT', 
            schema: 'public', 
            table: 'notifications',
            filter: `user_id=eq.${appUser.id}`
        }, (payload) => {
            const newNotification = mapDbNotificationToApp(payload.new);
            setNotifications(prev => {
                if (prev.some(n => n.id === newNotification.id)) {
                    return prev;
                }
                return [newNotification, ...prev].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
            });
        })
        .on('postgres_changes', { 
            event: 'UPDATE', 
            schema: 'public', 
            table: 'notifications',
            filter: `user_id=eq.${appUser.id}`
        }, (payload) => {
             if ((payload.new as any).is_deleted) { 
                 setNotifications(prev => prev.filter(n => n.id !== payload.new.id));
             } else {
                 const updatedNotification = mapDbNotificationToApp(payload.new);
                 setNotifications(prev => prev.map(n => n.id === updatedNotification.id ? updatedNotification : n));
             }
        })
        .subscribe();
    
    return () => {
        supabase.removeChannel(notificationsChannel);
    };
}, [appUser]);


const handleWelcomeAnimationEnd = useCallback(() => {
    isWelcomeAnimationRunning.current = false;
    setShowWelcomeAnimation(false);
    
    // Ensure the login flag is removed so subsequent refreshes skip animation
    sessionStorage.removeItem('isNewLogin');

    if (userForWelcome) {
        const details = userForWelcome.role === 'admin' ? 'Admin access granted.' :
                        userForWelcome.status === 'pending' ? 'Your account is pending approval.' : '';

        addNotification({ 
            title: `Successfully Logged In`, 
            message: `Welcome back, ${userForWelcome.name}! ${details}`.trim(), 
            type: 'success',
            persist: true
        });

        logActivity('logged in');
        
        // FIX: Force one more refresh after animation to ensure everything is visible.
        refreshPosts();
    }
    
    if (queuedNotifications.length > 0) {
        setToasts(prevToasts => [...prevToasts, ...queuedNotifications]);
        setQueuedNotifications([]);
    }
    
    setUserForWelcome(null);
    
    // Release guard lock after a short delay to ensure UI has settled
    setTimeout(() => {
        isPerformingLoginRef.current = false;
    }, 100);
}, [addNotification, logActivity, queuedNotifications, userForWelcome, setToasts, setQueuedNotifications, refreshPosts]);

// OPTIMIZED: performLogin with forced refresh
const performLogin = useCallback(async (newUser: User, firebaseUserFromAuth: FirebaseUser | null): Promise<void> => {
    return new Promise(async (resolve) => {
        isPerformingLoginRef.current = true;

        setShowLanding(false);
        setIs404(false); 
        
        // CRITICAL FIX: Refresh posts immediately so we fetch data with the new user's authorized token
        await refreshPosts();

        const isFreshLogin = sessionStorage.getItem('isNewLogin') === 'true';
        
        if (isFreshLogin) {
            // 1. Set Animation State FIRST
            isWelcomeAnimationRunning.current = true;
            setUserForWelcome(newUser);
            setShowWelcomeAnimation(true);
            
            setAuthPage(null); 
            setAuthExiting(true);

            // 2. Delay setting appUser to ensure Animation mounts and takes over the view BEFORE dashboard tries to render
            setTimeout(async () => {
                setAppUser(newUser);
                
                // Background tasks
                if (firebaseUserFromAuth?.emailVerified && !newUser.welcome_email_sent && newUser.role !== 'admin') {
                    sendWelcomeEmail(newUser);
                    updateUser(newUser.email, { welcome_email_sent: true });
                }
                
                const userNotifications = await getNotificationsForUser(newUser.id);
                setNotifications(userNotifications);

                setAuthLoading(false);
                resolve();
            }, 500); // INCREASED to 500ms to prioritize animation render and prevent flicker
        } else {
            // CRITICAL FIX: If welcome animation is running (due to race condition), abort this path
            // to prevent immediate dashboard render from overriding animation.
            if (isWelcomeAnimationRunning.current) {
                resolve();
                return;
            }

            setAuthPage(null); 
            setAuthExiting(true);
            
            // Direct update for non-fresh logins
            setAppUser(newUser);

            const userNotifications = await getNotificationsForUser(newUser.id);
            setNotifications(userNotifications);

            setAuthLoading(false);
            resolve();

            setTimeout(() => {
                isPerformingLoginRef.current = false;
            }, 1000);
        }
    });
}, [setAppUser, setAuthExiting, setAuthLoading, setAuthPage, setNotifications, refreshPosts]);


  // --- Firebase Auth State Listener ---
  useEffect(() => {
    if (isDbLoading) return;

    let unsubscribe: (() => void) | undefined;

    const setupAuthListener = async () => {
        if (!auth) {
            console.error("Firebase auth object is not initialized. Cannot set up auth state listener.");
            addNotification({ title: "Initialization Error", message: "Authentication service failed to load. Please refresh.", type: "error" });
            setAuthLoading(false);
            setIsInitialAuthLoading(false);
            return;
        }
        
        await (auth as any).authStateReady();

        unsubscribe = onAuthStateChanged(auth, async (user) => {
            if (isSigningUpRef.current) {
                // Guard: let handleSignup manage the UI during the signup process.
                return;
            }

            if (user) {
                if (isPerformingLoginRef.current) {
                    // If login is already being performed, don't interfere.
                    // The listener firing here is expected as part of the login process.
                }

                setShowLanding(false);
                setIs404(false);
                
                const redirectPath = localStorage.getItem('redirectAfterLogin');
                localStorage.removeItem('redirectAfterLogin'); 

                if (redirectPath && redirectPath !== '#' && !redirectPath.startsWith('#/auth')) {
                    window.location.hash = redirectPath;
                } else if (window.location.hash.startsWith('#/auth') || window.location.hash === '' || window.location.hash === '#') {
                    window.location.hash = '#/home';
                }
            } else {
                const currentPath = window.location.hash;
                const cleanPath = currentPath.replace(/^#\/?/, '');
                const isPublicPage = currentPath.startsWith("#/auth");
                const isRoot = currentPath === '' || currentPath === '#' || currentPath === '#/';
                
                const validProtectedApps = ['home', 'writeup', 'blog', 'chat', 'notes', 'todolist', 'settings', 'search', 'start', 'admin', 'notifications', 'mywork', 'resources', 'kali', 'docs'];
                const currentApp = cleanPath.split('/')[0];
                const isProtectedAppRoute = validProtectedApps.includes(currentApp);

                if (!isPublicPage && !isRoot && !isProtectedAppRoute) {
                    setIs404(true);
                    setShowLanding(false);
                    setAuthPage(null);
                } else {
                    setIs404(false);
                    if (!isPublicPage) {
                        if (currentPath && currentPath !== '#' && currentPath !== '#/') {
                            if (isProtectedAppRoute) {
                                 localStorage.setItem('redirectAfterLogin', currentPath);
                            }
                        }
                        
                        if (currentPath.startsWith('#/auth')) {
                            setShowLanding(false);
                            setAuthPage('auth');
                        } else {
                            if (!is2FASignOutRef.current && !isPerformingLoginRef.current && !isSigningUpRef.current) {
                                setShowLanding(true);
                                setAuthPage(null); 
                                if (!isRoot) window.location.hash = "#/";
                            } else {
                                setShowLanding(false);
                                setAuthPage('auth');
                            }
                        }
                    } else if (currentPath.startsWith('#/auth')) {
                        setShowLanding(false);
                        setAuthPage('auth');
                    }
                }
            }

            if (isChecking2FA) {
                setIsInitialAuthLoading(false);
                return;
            }

            if (user) {
                await user.reload();
                const freshUser = auth.currentUser; 

                if (!freshUser) {
                    setFirebaseUser(null);
                    setAppUser(null);
                    setNotifications([]);
                    setToasts([]);
                    setShowLanding(true);
                    setIs404(false);
                    setAuthPage(null);
                    setAuthInitialMode('signin');
                    setAuthExiting(false);
                    setAuthLoading(false);
                    setIsInitialAuthLoading(false);
                    return;
                }
                
                setFirebaseUser(freshUser);
        
                if (appUserRef.current && appUserRef.current.email === freshUser.email) {
                    const profileFromState = allUsersRef.current.find(u => u.email === freshUser.email);
                    if (profileFromState && JSON.stringify(appUserRef.current) !== JSON.stringify(profileFromState)) {
                        setAppUser(profileFromState);
                    }
                    setAuthLoading(false);
                    setIsInitialAuthLoading(false);
                    return;
                }
        
                const profileFromDb = await getUserByFirebaseUid(freshUser.uid);

                if (profileFromDb && freshUser.email && profileFromDb.email !== freshUser.email) {
                    console.log(`Email mismatch found. Auth: ${freshUser.email}, DB: ${profileFromDb.email}. Syncing...`);
                    setIsSyncingProfile(true);
                    try {
                        const updatedProfileInDb = await updateUser(profileFromDb.email, { email: freshUser.email });
                        if (updatedProfileInDb) {
                            setAllUsers(prev => prev.map(u => u.id === updatedProfileInDb.id ? updatedProfileInDb : u));
                            await performLogin(updatedProfileInDb, freshUser);
                            addNotification({ title: 'Email Updated', message: `Your email has been successfully changed to ${freshUser.email}.`, type: 'success' });
                        } else {
                            addNotification({ title: 'Sync Error', message: 'Could not update your email in our records. Please contact support.', type: 'error' });
                            signOut(auth);
                        }
                    } finally {
                        setIsSyncingProfile(false);
                    }
                    setIsInitialAuthLoading(false);
                    return;
                }

                if (freshUser.email?.toLowerCase() === 'ragow49@gmail.com') {
                    const adminProfile = await getUserByFirebaseUid(freshUser.uid);
                    if (adminProfile) {
                        await performLogin(adminProfile, freshUser);
                    } else {
                        addNotification({ title: 'Admin Login Error', message: 'Could not find admin profile in database.', type: 'error' });
                        signOut(auth);
                    }
                    setIsInitialAuthLoading(false);
                    return;
                }
        
                if (!freshUser.emailVerified) {
                    setVerificationEmail(freshUser.email);
                    setAppUser(null);
                    setNotifications([]);
                    setToasts([]);
                    setShowLanding(false); 
                    setIs404(false);
                    setAuthPage('auth');
                    setAuthInitialMode('verify');
                    setAuthLoading(false);
                    setIsInitialAuthLoading(false);
                    return;
                }
        
                if (profileFromDb) {
                    switch (profileFromDb.status) {
                        case 'verified':
                        case 'pending':
                            await performLogin(profileFromDb, freshUser);
                            break;
                        case 'unverified': {
                            const updates: Partial<User> = { 
                                status: 'pending', 
                                verified_at: new Date().toISOString(),
                            };
                            const updatedProfile = await updateUser(profileFromDb.email, updates);
                            if (updatedProfile) {
                                setAllUsers(prev => prev.map(u => u.id === updatedProfile.id ? updatedProfile : u));
                                await performLogin(updatedProfile, freshUser);
                                addNotification({ title: 'Verification Successful', message: 'Your account is pending admin approval for full access.', type: 'success' });
                            } else {
                                addNotification({ title: 'Update Error', message: 'Could not update your account status.', type: 'error' });
                                signOut(auth);
                            }
                            setAuthLoading(false);
                            break;
                        }
                        default: 
                            addNotification({ title: 'Access Denied', message: 'Your account is not active.', type: 'error' });
                            signOut(auth);
                            break;
                    }
                } else {
                    if (freshUser.email) {
                        const newUser: User = {
                            id: freshUser.uid,
                            name: freshUser.displayName || freshUser.email.split('@')[0],
                            email: freshUser.email,
                            avatar: freshUser.photoURL || `https://i.pravatar.cc/150?u=${freshUser.email}`,
                            role: 'user',
                            writeup_access: 'none',
                            status: freshUser.emailVerified ? 'pending' : 'unverified',
                            created_at: new Date().toISOString(),
                            admin_verified: false,
                            welcome_email_sent: false,
                        };
                        const addedUser = await addUser(newUser);
                        if (addedUser) {
                            setAllUsers(prev => [...prev, addedUser]);
                            if (!freshUser.emailVerified) {
                                setVerificationEmail(freshUser.email);
                                setShowLanding(false);
                                setIs404(false);
                                setAuthPage('auth');
                                setAuthInitialMode('verify');
                                setAuthLoading(false);
                            } else {
                                await performLogin(addedUser, freshUser);
                            }
                        } else {
                            addNotification({ title: 'Profile Creation Failed', message: 'Could not create your user profile.', type: 'error' });
                            signOut(auth);
                        }
                    } else {
                        addNotification({ title: 'Login Error', message: 'User profile not found and could not be created (missing email).', type: 'error' });
                        signOut(auth);
                    }
                }
            } else {
                if (appUserRef.current && !is2FASignOutRef.current) {
                    addNotification({ title: 'Logout Successful', message: 'You have been successfully signed out.', type: 'info' });
                }

                const signOutReason = localStorage.getItem('lastSignOutReason');
                if (signOutReason === 'token_expired') {
                    setTimeout(() => {
                        addNotification({
                            title: 'Session Expired',
                            message: 'For your security, please sign in again.',
                            type: 'info',
                            duration: 7000,
                        });
                    }, 500);
                    localStorage.removeItem('lastSignOutReason');
                }
                
                if (is2FASignOutRef.current) {
                    is2FASignOutRef.current = false;
                    setAuthLoading(false);
                    setIsInitialAuthLoading(false);
                    return;
                }
                
                setFirebaseUser(null);
                setAppUser(null);
                setNotifications([]);
                
                if (window.location.hash.startsWith('#/auth')) {
                    setShowLanding(false);
                    setIs404(false);
                    setAuthPage('auth');
                } else if (is404) {
                    setShowLanding(false);
                    setAuthPage(null);
                } else {
                    if (!isPerformingLoginRef.current && !isSigningUpRef.current) {
                        setShowLanding(true);
                        setIs404(false);
                        setAuthPage(null);
                    }
                }
                
                setAuthInitialMode('signin');
                setAuthExiting(false);
                setAuthLoading(false);
            }
            setIsInitialAuthLoading(false);
        });
    };

    setupAuthListener();
  
    return () => {
        if (unsubscribe) {
            unsubscribe();
        }
    };
}, [isDbLoading, addNotification, isChecking2FA, performLogin, refreshPosts]);


  // Cooldown timers
  useEffect(() => {
    if (resendCooldown > 0) {
      const timerId = setTimeout(() => setResendCooldown(c => c - 1), 1000);
      return () => clearTimeout(timerId);
    }
  }, [resendCooldown]);

  useAuthSync({
    appUser,
    firebaseUser,
    setFirebaseUser,
    performLogin,
    setAppUser,
    setAllUsers,
    addNotification,
    setIsSyncingProfile,
  });
  
  // ... (Rest of the component remains unchanged)
  const removeNotification = useCallback(async (id: string) => {
    const success = await deleteNotificationFromDb(id);
    if (!success) {
        addNotification({
            title: 'Sync Error',
            message: 'Could not remove notification permanently. It might reappear on refresh.',
            type: 'error',
        });
    }
  }, [addNotification]);
  
  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const markAsRead = useCallback(async (id: string) => {
    const success = await updateNotificationInDb(id, { isRead: true });
    if (!success) {
        addNotification({
            title: 'Update Failed',
            message: 'Could not mark notification as read.',
            type: 'error',
        });
    }
  }, [addNotification]);

  const markAllAsRead = useCallback(async () => {
      if (!appUser) return;
      const unreadCount = notificationsRef.current.filter(n => !n.isRead).length;
      if (unreadCount === 0) return;
      
      // Optimistic update
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));

      const success = await markAllNotificationsAsReadForUser(appUser.id);
      if (!success) {
          // Revert/Refetch on failure
          const fresh = await getNotificationsForUser(appUser.id);
          setNotifications(fresh);
          
          addNotification({
              title: 'Update Failed',
              message: 'Could not mark all notifications as read. Please try again.',
              type: 'error',
          });
      }
  }, [appUser, addNotification]);

  const clearAll = useCallback(async () => {
      if (!appUser) return;
      
      // Optimistic update
      setNotifications([]);
      setToasts([]);

      const success = await deleteAllNotificationsForUser(appUser.id);
      if (!success) {
        // Revert/Refetch on failure
        const fresh = await getNotificationsForUser(appUser.id);
        setNotifications(fresh);
        addNotification({ title: 'Error', message: 'Could not clear all notifications.', type: 'error' });
      }
  }, [appUser, addNotification]);
  
  const handleProfileUpdate = useCallback(async (email: string, updatedData: Partial<User>, silent: boolean = false) => {
    const updatedUserFromDb = await updateUser(email, updatedData);
    if (updatedUserFromDb) {
        setAllUsers(prev => {
            const userToUpdate = prev.find(u => u.email === email);
            if (!userToUpdate) return [...prev, updatedUserFromDb];

            const { desktop_preferences: oldPrefs, ...oldUserRest } = userToUpdate;
            const { desktop_preferences: newPrefs, ...newUserRest } = updatedUserFromDb;

            if (silent && JSON.stringify(oldUserRest) === JSON.stringify(newUserRest)) {
                return prev; // Return original array reference
            }
            return prev.map(u => (u.email === email ? updatedUserFromDb : u));
        });
        
        if (appUserRef.current && appUserRef.current.email === email) {
            if (!silent) {
                setAppUser(updatedUserFromDb);
            }
        }
            
        if (!silent) {
            const message = (appUserRef.current && appUserRef.current.email === email)
                ? 'Your profile has been updated.'
                : `${updatedUserFromDb.name}'s profile has been updated.`;
                
            addNotification({ title: 'Profile Updated', message, type: 'success' });
            if (appUserRef.current && appUserRef.current.email === email) {
                logActivity('updated their profile');
            }
        }
    } else {
        if (!silent) {
            addNotification({ title: 'Update Failed', message: 'Could not save your changes.', type: 'error' });
        }
    }
  }, [addNotification, logActivity]);
  
  // Handlers
  const handleReceivedGlobalNotification = useCallback((notif: any, isOfflineCatchup: boolean) => {
      const fromUser = notif.from_user;
      const commonProps = {
        fromUser,
        persist: true,
        targetId: notif.target_id,
        targetType: notif.target_type,
      };
      
      switch (notif.type) {
          case 'friend_request':
              addNotification({
                  ...commonProps,
                  title: 'New Friend Request',
                  message: isOfflineCatchup ? `${fromUser.name} sent you a request while you were away.` : `${fromUser.name} has sent you a friend request.`,
                  type: 'info',
                  sourceType: 'friend_request',
                  showToast: false, 
                  actions: [
                      { label: 'Accept', actionType: 'accept_friend_request', type: 'primary' },
                      { label: 'Reject', actionType: 'reject_friend_request', type: 'secondary' },
                  ]
              });
              break;
            case 'friend_request_accepted':
               addNotification({
                  ...commonProps,
                  title: 'Friend Request Accepted',
                  message: `${fromUser.name} accepted your friend request.`,
                  type: 'success',
                  sourceType: 'friend_request_accepted',
               });
               break;
            case 'writeup_access_request':
                if (appUserRef.current?.role === 'admin') {
                   addNotification({
                      ...commonProps,
                      title: 'Writeup Access Request',
                      message: `${fromUser.name} has requested writeup access.`,
                      type: 'info',
                      sourceType: 'writeup_access_request',
                      actions: [
                          { label: 'Approve', actionType: 'approve_writeup_access', type: 'primary' },
                          { label: 'Reject', actionType: 'reject_writeup_access', type: 'secondary' },
                      ]
                   });
                }
                break;
           default:
              if (notif.type) {
                 addNotification({
                  ...commonProps,
                  title: notif.title || 'Notification',
                  message: notif.message,
                  type: 'info',
                  sourceType: notif.type as any,
                 });
              }
      }
  }, [addNotification]);

    const processMissedNotifications = useCallback(async () => {
        if (!appUser) return;
        const supabase = getSupabase();
        if (!supabase) return;

        try {
            const { data: missedNotifications, error } = await supabase
                .from('global_notifications')
                .select('*')
                .eq('to_email', appUser.email.toLowerCase());

            if (error) throw error;

            if (missedNotifications && missedNotifications.length > 0) {
                missedNotifications.forEach(notif => handleReceivedGlobalNotification(notif, true));
                
                const idsToDelete = missedNotifications.map(n => n.id);
                await supabase.from('global_notifications').delete().in('id', idsToDelete);
            } 
        } catch (err) {
            console.error("[Sync] Error fetching missed notifications:", err);
        }
    }, [appUser, handleReceivedGlobalNotification]);

    useEffect(() => {
        const supabase = getSupabase();
        if (!supabase || !appUser) return;
    
        const channel = supabase.channel(`global-notifications-for-${appUser.id}`)
          .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'global_notifications',
            filter: `to_email=eq.${appUser.email.toLowerCase()}`
          }, async (payload) => {
            handleReceivedGlobalNotification(payload.new, false); 
            await supabase!.from('global_notifications').delete().eq('id', payload.new.id);
          })
          .subscribe((status, err) => {
              if (status === 'SUBSCRIBED') {
                  processMissedNotifications();
              }
          });
    
        return () => {
            supabase.removeChannel(channel);
        };
    }, [appUser, handleReceivedGlobalNotification, processMissedNotifications]);

  const handleSendFriendRequest = useCallback(async (fromUser: User, toUserEmail: string) => {
    if (!appUserRef.current) return;
    
    // 1. Check if user exists
    const targetUser = allUsersRef.current.find(u => u.email === toUserEmail);
    if (!targetUser) {
        addNotification({ title: 'Error', message: 'User not found.', type: 'error' });
        return;
    }

    // 2. Validation
    if (targetUser.email === fromUser.email) {
        addNotification({ title: 'Error', message: "You can't add yourself.", type: 'error' });
        return;
    }
    if (targetUser.friends?.includes(fromUser.email)) {
        addNotification({ title: 'Info', message: "You are already friends.", type: 'info' });
        return;
    }
    if (targetUser.friend_requests?.includes(fromUser.email)) {
        addNotification({ title: 'Info', message: "Friend request already sent.", type: 'info' });
        return;
    }

    // 3. Update Target User
    const currentRequests = targetUser.friend_requests || [];
    const updatedRequests = [...currentRequests, fromUser.email];
    
    try {
        await updateUser(targetUser.email, { friend_requests: updatedRequests });
        
        // 4. Send Notification
        const notification: GlobalNotification = {
            id: crypto.randomUUID(),
            to: targetUser.email,
            from: {
                email: fromUser.email,
                name: fromUser.name,
                avatar: fromUser.avatar,
                role: fromUser.role
            },
            type: 'friend_request',
            title: 'New Friend Request',
            message: `${fromUser.name} sent you a friend request.`
        };
        await sendGlobalNotifications([notification]);

        addNotification({ title: 'Success', message: `Friend request sent to ${targetUser.name}.`, type: 'success' });
        logActivity('sent a friend request to', targetUser.name);

    } catch (error) {
        console.error("Failed to send friend request:", error);
        addNotification({ title: 'Error', message: "Failed to send request.", type: 'error' });
    }
  }, [addNotification, logActivity]);

  const handleAcceptFriendRequest = useCallback(async (requestor: { email: string; name: string }) => {
      if (!appUserRef.current) return;
      const currentUser = appUserRef.current;

      // 1. Update Current User: Add friend, remove request
      const myNewFriends = [...(currentUser.friends || []), requestor.email];
      const myNewRequests = (currentUser.friend_requests || []).filter(email => email !== requestor.email);
      
      // 2. Update Requestor: Add friend
      const requestorUser = allUsersRef.current.find(u => u.email === requestor.email);
      if (!requestorUser) {
           // Fallback if not in current view, fetch logic inside updateUser handles it
      }
      const theirNewFriends = [...(requestorUser?.friends || []), currentUser.email];

      try {
          // Parallel updates
          await Promise.all([
              updateUser(currentUser.email, { friends: myNewFriends, friend_requests: myNewRequests }),
              updateUser(requestor.email, { friends: theirNewFriends })
          ]);
          
          // Notify Requestor
           const notification: GlobalNotification = {
            id: crypto.randomUUID(),
            to: requestor.email,
            from: {
                email: currentUser.email,
                name: currentUser.name,
                avatar: currentUser.avatar,
                role: currentUser.role
            },
            type: 'friend_request_accepted',
            title: 'Friend Request Accepted',
            message: `${currentUser.name} accepted your friend request.`
        };
        await sendGlobalNotifications([notification]);

        addNotification({ title: 'Success', message: `You are now friends with ${requestor.name}.`, type: 'success' });
        logActivity('became friends with', requestor.name);

      } catch (error) {
          addNotification({ title: 'Error', message: "Failed to accept request.", type: 'error' });
      }
  }, [addNotification, logActivity]);

  const handleRejectFriendRequest = useCallback(async (requestor: { email: string; name: string; }) => {
      if (!appUserRef.current) return;
      const currentUser = appUserRef.current;
      
      const myNewRequests = (currentUser.friend_requests || []).filter(email => email !== requestor.email);
      
      try {
          await updateUser(currentUser.email, { friend_requests: myNewRequests });
          addNotification({ title: 'Ignored', message: `Friend request from ${requestor.name} ignored.`, type: 'info' });
          
          // Notify Requestor (Optional)
           const notification: GlobalNotification = {
            id: crypto.randomUUID(),
            to: requestor.email,
            from: {
                email: currentUser.email,
                name: currentUser.name,
                avatar: currentUser.avatar,
                role: currentUser.role
            },
            type: 'friend_request_rejected',
            title: 'Friend Request Rejected',
            message: `${currentUser.name} rejected your friend request.`
        };
        await sendGlobalNotifications([notification]);

      } catch (error) {
           addNotification({ title: 'Error', message: "Failed to reject request.", type: 'error' });
      }
  }, [addNotification]);

  const handleRemoveFriend = useCallback(async (friendToRemove: { email: string; name: string }) => {
      if (!appUserRef.current) return;
      const currentUser = appUserRef.current;

      const myNewFriends = (currentUser.friends || []).filter(email => email !== friendToRemove.email);
      
      const friendUser = allUsersRef.current.find(u => u.email === friendToRemove.email);
      // Even if not found in local state, update user by email
      const theirNewFriends = (friendUser?.friends || []).filter(email => email !== currentUser.email);

      try {
          await Promise.all([
              updateUser(currentUser.email, { friends: myNewFriends }),
              updateUser(friendToRemove.email, { friends: theirNewFriends }) // Using passed email
          ]);
          addNotification({ title: 'Removed', message: `${friendToRemove.name} removed from friends.`, type: 'success' });
      } catch (error) {
           addNotification({ title: 'Error', message: "Failed to remove friend.", type: 'error' });
      }
  }, [addNotification]);

  const handleRequestWriteupAccess = useCallback(async () => {
    if (!appUserRef.current) return;
    try {
        await updateUser(appUserRef.current.email, { has_requested_writeup_access: true });
        // Notify Admins
        const admins = allUsersRef.current.filter(u => u.role === 'admin');
        const notificationsToSend: GlobalNotification[] = admins.map(admin => ({
            id: crypto.randomUUID(),
            to: admin.email,
            from: {
                email: appUserRef.current!.email,
                name: appUserRef.current!.name,
                avatar: appUserRef.current!.avatar,
                role: appUserRef.current!.role
            },
            type: 'writeup_access_request',
            title: 'Writeup Access Request',
            message: `${appUserRef.current!.name} has requested writeup access.`
        }));
        await sendGlobalNotifications(notificationsToSend);
        
        setAppUser(prev => prev ? ({...prev, has_requested_writeup_access: true}) : null);
        addNotification({ title: 'Request Sent', message: 'Admin has been notified.', type: 'success' });
    } catch (e) {
        addNotification({ title: 'Error', message: 'Failed to send request.', type: 'error' });
    }
  }, [addNotification]);

  const handleApproveWriteupAccess = useCallback(async (requestor: { email: string; name: string; }) => {
     try {
        await updateUser(requestor.email, { writeup_access: 'write', has_requested_writeup_access: false });
        
        // Notify User
        const notification: GlobalNotification = {
            id: crypto.randomUUID(),
            to: requestor.email,
            from: {
                 email: appUserRef.current!.email, // Admin
                 name: appUserRef.current!.name,
                 avatar: appUserRef.current!.avatar,
                 role: 'admin'
            },
            type: 'admin_message', 
            title: 'Access Granted',
            message: 'Your request for writeup access has been approved.'
        };
        await sendGlobalNotifications([notification]);
        
        addNotification({ title: 'Approved', message: `Access granted to ${requestor.name}`, type: 'success' });
    } catch (e) {
        addNotification({ title: 'Error', message: 'Failed to approve.', type: 'error' });
    }
  }, [addNotification]);

  const handleRejectWriteupAccess = useCallback(async (requestor: { email: string; name: string; }) => {
      try {
        await updateUser(requestor.email, { has_requested_writeup_access: false });
        
        // Notify User
        const notification: GlobalNotification = {
            id: crypto.randomUUID(),
            to: requestor.email,
            from: {
                 email: appUserRef.current!.email, // Admin
                 name: appUserRef.current!.name,
                 avatar: appUserRef.current!.avatar,
                 role: 'admin'
            },
            type: 'writeup_access_rejected',
            title: 'Access Rejected',
            message: 'Your request for writeup access has been rejected.'
        };
        await sendGlobalNotifications([notification]);

        addNotification({ title: 'Rejected', message: `Request from ${requestor.name} rejected.`, type: 'info' });
      } catch (e) {
          addNotification({ title: 'Error', message: 'Failed to reject.', type: 'error' });
      }
  }, [addNotification]);

  const handleNotificationAction = useCallback(async (notificationId: string, actionType: 'accept_friend_request' | 'reject_friend_request' | 'approve_writeup_access' | 'reject_writeup_access') => {
      if (!appUserRef.current) return;
      
      const notification = notifications.find(n => n.id === notificationId);
      if (!notification) return;

      // Optimistically mark as handled/deleted
      removeNotification(notificationId); 

      if (actionType === 'accept_friend_request') {
          if (notification.fromUser) {
              await handleAcceptFriendRequest(notification.fromUser);
          }
      } else if (actionType === 'reject_friend_request') {
          if (notification.fromUser) {
              await handleRejectFriendRequest(notification.fromUser);
          }
      } else if (actionType === 'approve_writeup_access') {
           if (notification.fromUser) {
               await handleApproveWriteupAccess(notification.fromUser);
           }
      } else if (actionType === 'reject_writeup_access') {
           if (notification.fromUser) {
               await handleRejectWriteupAccess(notification.fromUser);
           }
      }
  }, [notifications, handleAcceptFriendRequest, handleRejectFriendRequest, handleApproveWriteupAccess, handleRejectWriteupAccess, removeNotification]);

  const createPostNotification = useCallback((post: Post, liker: User, type: 'like_post' | 'comment_post', message: string) => {
      if (post.author.email === liker.email) return; // Don't notify self

      const notification: GlobalNotification = {
          id: crypto.randomUUID(),
          to: post.author.email,
          from: {
              email: liker.email,
              name: liker.name,
              avatar: liker.avatar,
              role: liker.role
          },
          type: type,
          title: type === 'like_post' ? 'New Like' : 'New Comment',
          message: message,
          targetId: post.id,
          targetType: post.type
      };
      sendGlobalNotifications([notification]);
  }, []);
  
  const notificationContextValue = useMemo(() => ({
    notifications, toasts, addNotification, dismissToast, markAsRead, markAllAsRead, clearAll,
    handleAction: handleNotificationAction,
    removeNotification
  }), [notifications, toasts, addNotification, dismissToast, markAsRead, markAllAsRead, clearAll, handleNotificationAction, removeNotification]);
  
  // Auth Handlers - Full Implementation
  const handleLogin = async (email: string, password: string, rememberMe: boolean): Promise<string | void> => {
      setIsChecking2FA(true);
      isPerformingLoginRef.current = true;
      setShowLanding(false);
      setIs404(false);
      sessionStorage.setItem('isNewLogin', 'true');
      
      try {
        await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
        await signInWithEmailAndPassword(auth, email, password);
        // The onAuthStateChanged listener handles the rest
        setIsChecking2FA(false);
      } catch (error: any) {
          console.error("Login Error:", error);
          setIsChecking2FA(false);
          sessionStorage.removeItem('isNewLogin');
          isPerformingLoginRef.current = false;
          
          if (error.code === 'auth/invalid-credential' || error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password') {
              return "Invalid email or password.";
          }
          return error.message;
      }
  };

  const handleSignup = async (name: string, email: string, password: string): Promise<string | void> => {
      isSigningUpRef.current = true;
      try {
          // 1. Create Auth User
          const userCredential = await createUserWithEmailAndPassword(auth, email, password);
          const user = userCredential.user;

          // 2. Send Verification Email
          await sendEmailVerification(user);

          // 3. Create DB Profile
          const newUser: User = {
              id: user.uid,
              name: name,
              email: email,
              avatar: `https://i.pravatar.cc/150?u=${email}`,
              role: 'user',
              writeup_access: 'none',
              status: 'unverified',
              created_at: new Date().toISOString(),
              admin_verified: false,
              welcome_email_sent: false,
          };

          const addedUser = await addUser(newUser);

          if (!addedUser) {
              // Rollback auth if DB fails
              await deleteFirebaseUser(user);
              throw new Error("Failed to create user profile. Please try again.");
          }

          // 4. Update State to Verify Screen
          setVerificationEmail(email);
          setAppUser(null);
          setAuthPage('auth');
          setAuthInitialMode('verify');
          setShowLanding(false);
          setIs404(false);

      } catch (error: any) {
          console.error("Signup Error:", error);
          if (error.code === 'auth/email-already-in-use') {
              return "That email address is already in use.";
          }
          return error.message || "Signup failed.";
      } finally {
           isSigningUpRef.current = false;
      }
  };

  const handleSocialLogin = async (providerName: 'google' | 'github'): Promise<string | void> => {
      isPerformingLoginRef.current = true;
      setShowLanding(false);
      setIs404(false);
      sessionStorage.setItem('isNewLogin', 'true');
      
      try {
          const provider = providerName === 'google' ? googleProvider : githubProvider;
          await signInWithPopup(auth, provider);
          // onAuthStateChanged handles the rest (creating profile if missing, etc.)
      } catch (error: any) {
          console.error("Social Login Error:", error);
          isPerformingLoginRef.current = false;
          sessionStorage.removeItem('isNewLogin');
          return error.message;
      }
  };

  const handleForgotPassword = async (email: string): Promise<string | void> => {
      try {
          await sendPasswordResetEmail(auth, email);
      } catch (error: any) {
          console.error("Forgot Password Error:", error);
          return error.message;
      }
  };

  const handleVerify2FACode = async (code: string): Promise<void> => {
     setIsVerifying2FA(true);
     setTwoFAError(null);
     
     // Simulated verification against local state backup codes
     // In production, this logic might be server-side or check hash
     if (appUserRef.current && appUserRef.current.backup_codes && appUserRef.current.backup_codes.includes(code)) {
         await performLogin(appUserRef.current, firebaseUser);
         setAuthPage(null);
         setAuthExiting(true);
     } else {
         setTwoFAError("Invalid code. Please try again.");
         setTwoFAAttemptFailed(prev => prev + 1);
     }
     setIsVerifying2FA(false);
  };
  
  const handleResendMagicLink = async () => { 
      if (!appUserRef.current || !appUserRef.current.backup_codes || appUserRef.current.backup_codes.length === 0) {
          setTwoFAError("No backup codes available to verify. Please contact support.");
          return;
      }
      // Send magic link using the first backup code as token for simplicity in this demo
      // Real implementation would generate a temporary token
      const result = await sendMagicLinkWithBrevo(appUserRef.current.email, appUserRef.current.backup_codes[0]);
      if (result.success) {
          setAuthInitialMode('2fa-magic-link');
      } else {
          setTwoFAError(result.error || "Failed to send magic link.");
      }
  };

  const handleResendVerification = async () => { 
      if (firebaseUser) {
          setIsResending(true);
          try {
              await sendEmailVerification(firebaseUser);
              setResendCooldown(60);
              addNotification({ title: 'Email Sent', message: 'Verification email resent.', type: 'success' });
          } catch (error: any) {
               addNotification({ title: 'Error', message: error.message, type: 'error' });
          } finally {
              setIsResending(false);
          }
      }
  };
  
  const checkVerificationStatus = async () => { 
       if (firebaseUser) {
           await firebaseUser.reload();
           if (firebaseUser.emailVerified) {
               // The auth listener handles the rest
           } else {
               const msg = wittyVerificationMessages[verificationCheckCount % wittyVerificationMessages.length];
               setVerificationCheckCount(prev => prev + 1);
               addNotification({ title: 'Status', message: msg, type: 'info' });
           }
       }
  };
  
  const handleLogout = async () => { 
      signOut(auth); 
      is2FASignOutRef.current = false;
  };
  
  const handlePostDeletionAnimation = useCallback(() => { setShowDeletionAnimation(false); }, []);
  
  const handleDeleteAccount = useCallback(async (): Promise<string | void> => { 
      if (!appUserRef.current) return;
      
      setShowDeletionAnimation(true);
      // Actual deletion logic happens after animation in a real app, 
      // but here we trigger DB delete then wait for animation
      const success = await deleteSupabaseUser(appUserRef.current.id);
      
      if (success && auth.currentUser) {
          await deleteFirebaseUser(auth.currentUser);
      }
      // Animation component handles redirect/UI cleanup visually
  }, []);

  const handleVerifyPassword = useCallback(async (password: string): Promise<boolean> => { 
      if (!auth.currentUser || !auth.currentUser.email) return false;
      try {
          const credential = EmailAuthProvider.credential(auth.currentUser.email, password);
          await reauthenticateWithCredential(auth.currentUser, credential);
          return true;
      } catch (e) {
          return false;
      }
  }, []);

  const handleEmailChange = useCallback(async (newEmail: string): Promise<string | void> => { 
       if (!auth.currentUser) return "No user logged in.";
       try {
           await verifyBeforeUpdateEmail(auth.currentUser, newEmail);
           return; // Success (email sent)
       } catch (error: any) {
           return error.message;
       }
  }, []);
  
  const handleContactAdmin = useCallback((from: GlobalNotification['from'], message: string) => { 
      // This is handled via database service primarily, but we can add local notification
      addNotification({ title: 'Message Sent', message: 'Your message has been sent to the admin.', type: 'success' });
  }, [addNotification]);

  // Post Handlers
  const handleSavePost = useCallback(async (postData: any, type: 'writeup' | 'blog') => { return addPost(postData); }, []);
  const handleDeletePost = useCallback(async (postId: string, type: 'writeup' | 'blog') => { await deletePost(postId); }, []);
  
  // OPTIMISTIC UPDATE
  const handleLikePost = useCallback(async (post: Post, liker: User) => { 
      const isLiked = post.liked_by.includes(liker.id);
      const newLikes = isLiked ? post.liked_by.filter(id => id !== liker.id) : [...post.liked_by, liker.id];
      const optimisticPost = { ...post, liked_by: newLikes };
      
      const updater = post.type === 'writeup' ? setWriteups : setBlogPosts;
      updater(prev => prev.map(p => p.id === post.id ? optimisticPost : p));
      
      await likePost(post.id, post, liker.id); 
      
      if (!isLiked) {
          createPostNotification(post, liker, 'like_post', `${liker.name} liked your ${post.type}.`);
      }
  }, [createPostNotification]);
  
  const handleAddCommentToPost = useCallback(async (post: Post, commentText: string) => {
      const newComment = { id: crypto.randomUUID(), author: appUser!, text: commentText, created_at: new Date().toISOString() };
      const updated = await addCommentToPost(post.id, post, newComment);
      if (updated) {
          await refreshPosts();
          createPostNotification(post, appUser!, 'comment_post', `${appUser!.name} commented on your ${post.type}.`);
      }
  }, [appUser, refreshPosts, createPostNotification]);
  
  const handleDeleteCommentFromPost = useCallback(async (post: Post, commentId: string) => { 
       // Implementation requires backend support for specific comment deletion, 
       // currently mapped to updating post comments array
       const updatedComments = post.comments.filter(c => c.id !== commentId);
       const updatedPost = await updatePost(post.id, { comments: updatedComments });
       if (updatedPost) {
           await refreshPosts();
           addNotification({ title: 'Deleted', message: 'Comment deleted.', type: 'success' });
       }
  }, [refreshPosts, addNotification]);

  const backgroundStyle: React.CSSProperties = {
    backgroundImage: (authPage || showLanding || is404) ? 'none' : `url(${selectedBackground})`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
  
  if (isInitialAuthLoading || isDbLoading) {
    return (
        <div style={backgroundStyle} className={`min-h-screen font-sans flex items-center justify-center`}>
            <div className="text-center">
                <MicrochipLoader />
                <h1 className="text-xl font-bold text-slate-800 dark:text-white mt-4">Loading workspace...</h1>
            </div>
        </div>
    );
  }

  const handleNavigateToAuth = (mode: 'signin' | 'signup') => {
      setShowLanding(false);
      setAuthPage('auth');
      setAuthInitialMode(mode);
      window.location.hash = '#/auth';
  };

  const handleBackToLanding = () => {
      setShowLanding(true);
      setAuthPage(null);
      window.location.hash = "#/";
  };

  if (is404) {
      return (
        <div style={backgroundStyle} className={`min-h-screen font-sans`}>
            <NotFoundPage />
        </div>
      );
  }

  return (
    <NotificationProvider value={notificationContextValue}>
      <div style={backgroundStyle} className={`${(authPage === null && appUser) ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'} font-sans relative`}>
        {appUser && !showLanding && <AnimatedBackground />}
        <NotificationContainer />
        
        {(showWelcomeAnimation || isWelcomeAnimationRunning.current) && userForWelcome ? (
             <WelcomeAnimation onComplete={handleWelcomeAnimationEnd} username={userForWelcome.name.split(' ')[0]} />
        ) : (
            <>
                {appUser && !showLanding && (
                  <main className="h-full w-full overflow-hidden">
                    <DashboardPage 
                      user={appUser} 
                      allUsers={allUsers}
                      writeups={writeups}
                      blogPosts={blogPosts}
                      setAllUsers={setAllUsers} 
                      onLogout={handleLogout} 
                      onSendFriendRequest={handleSendFriendRequest} 
                      onAcceptFriendRequest={handleAcceptFriendRequest}
                      onRejectFriendRequest={handleRejectFriendRequest}
                      onRemoveFriend={handleRemoveFriend} 
                      onProfileUpdate={handleProfileUpdate}
                      onSavePost={handleSavePost}
                      onDeletePost={handleDeletePost}
                      onLikePost={handleLikePost}
                      onAddCommentToPost={handleAddCommentToPost}
                      onDeleteCommentFromPost={handleDeleteCommentFromPost}
                      onRequestWriteupAccess={handleRequestWriteupAccess}
                      onApproveWriteupAccess={handleApproveWriteupAccess}
                      onRejectWriteupAccess={handleRejectWriteupAccess}
                      onDeleteAccount={handleDeleteAccount}
                      onVerifyPassword={handleVerifyPassword}
                      onEmailChange={handleEmailChange}
                      isSyncingProfile={isSyncingProfile}
                    />
                  </main>
                )}
                
                {!appUser && showLanding && !authPage && !isPerformingLoginRef.current && !userForWelcome && (
                    <LandingPage 
                        onGetStarted={() => handleNavigateToAuth('signup')}
                        onSignIn={() => handleNavigateToAuth('signin')}
                        onContactAdmin={handleContactAdmin}
                        allUsers={allUsers}
                    />
                )}

                {authPage && !appUser && !userForWelcome && (
                  <div ref={authBodyRef} className="fixed inset-0 z-50 transition-opacity duration-300 auth-body">
                    <AuthPage 
                      isExiting={isAuthExiting}
                      initialMode={authInitialMode}
                      onLogin={handleLogin}
                      onSignup={handleSignup}
                      onSocialLogin={handleSocialLogin}
                      onForgotPassword={handleForgotPassword}
                      email={verificationEmail || emailFor2FA}
                      onResend={handleResendVerification}
                      onGoToLogin={() => { 
                        if (auth.currentUser) {
                          signOut(auth); 
                        }
                        setAuthInitialMode('signin');
                      }}
                      isResending={isResending}
                      resendCooldown={resendCooldown}
                      onCheckStatus={checkVerificationStatus}
                      onResendMagicLink={handleResendMagicLink}
                      onVerify2FACode={handleVerify2FACode}
                      isVerifying2FACode={isVerifying2FA}
                      twoFACodeError={twoFAError}
                      twoFAAttemptFailed={twoFAAttemptFailed}
                      onClear2FAError={() => setTwoFAError(null)}
                      onContactAdmin={handleContactAdmin}
                      onBackToHome={handleBackToLanding} 
                    />
                  </div>
                )}
            </>
        )}
        
        {showDeletionAnimation && (
            <DeletionAnimation onAnimationEnd={handlePostDeletionAnimation} />
        )}
      </div>
    </NotificationProvider>
  );
};

export default App;