
import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { User, ActivityLog, ContactRequest, GlobalNotification } from '../types';
import { useNotificationState } from '../contexts/NotificationContext';
import CheckCircleIcon from '../components/icons/CheckCircleIcon';
import XCircleIcon from '../components/icons/XCircleIcon';
import ActivityLogIcon from '../components/icons/ActivityLogIcon';
import { getCloudinaryUrl } from '../utils/imageService';
import { updateUser, getActivityLog, addActivityLog, getSupabase, deleteActivityLog, clearActivityLog, sendGlobalNotifications } from '../services/database';
import MailIcon from '../components/icons/MailIcon';
import UsersIcon from '../components/icons/UsersIcon';
import KeyIcon from '../components/icons/KeyIcon';
import PencilIcon from '../components/icons/PencilIcon';
import ConfirmationModal from '../components/ConfirmationModal';
import RefreshIcon from '../components/icons/RefreshIcon';
import TrashIcon from '../components/icons/TrashIcon';
import PaperAirplaneIcon from '../components/icons/PaperAirplaneIcon';
import SpinnerIcon from '../components/icons/SpinnerIcon';
import SearchIcon from '../components/icons/SearchIcon';
import CheckIcon from '../components/icons/CheckIcon';
import ShieldIcon from '../components/icons/ShieldIcon';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../firebaseConfig';
import ParticlesBackground from '../components/ParticlesBackground';

// EyeIcon for Permissions dropdown
const EyeIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" {...props}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.432 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);

const LockClosedIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" {...props}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
  </svg>
);


type UserFilter = 'pending' | 'verified' | 'unverified' | null;

const StatCard: React.FC<{ title: string; value: string | number; color: string; icon: React.ReactNode; onClick: () => void; isActive: boolean; }> = ({ title, value, color, icon, onClick, isActive }) => (
    <button
        onClick={onClick}
        className={`relative w-full text-left p-6 rounded-2xl transition-all duration-300 overflow-hidden group ${
            isActive 
                ? `bg-white dark:bg-slate-800 ring-2 ring-offset-2 ring-indigo-500 dark:ring-offset-slate-900 shadow-xl scale-[1.02]` 
                : 'bg-white dark:bg-slate-800 hover:shadow-lg hover:-translate-y-1 border border-slate-100 dark:border-slate-700/50'
        }`}
    >
        <div className={`absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity ${color.replace('bg-', 'text-')}`}>
            {React.cloneElement(icon as React.ReactElement, { className: 'w-16 h-16' })}
        </div>
        <div className="relative z-10">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center mb-3 ${color} bg-opacity-20 text-current shadow-sm`}>
                {React.cloneElement(icon as React.ReactElement, { className: 'w-5 h-5' })}
            </div>
            <p className="text-3xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight">{value}</p>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mt-1 uppercase tracking-wide">{title}</p>
        </div>
    </button>
);

const timeAgo = (date: Date): string => {
    const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);
    if (seconds < 5) return "Just now";
    let interval = seconds / 31536000; if (interval > 1) return Math.floor(interval) + "y ago";
    interval = seconds / 2592000; if (interval > 1) return Math.floor(interval) + "mo ago";
    interval = seconds / 86400; if (interval > 1) return Math.floor(interval) + "d ago";
    interval = seconds / 3600; if (interval > 1) return Math.floor(interval) + "h ago";
    interval = seconds / 60; if (interval > 1) return Math.floor(interval) + "m ago";
    return Math.floor(seconds) + "s ago";
};

// New Component for modern permissions dropdown
const PermissionDropdown: React.FC<{
    currentAccess: 'none' | 'read' | 'write';
    onChange: (access: 'none' | 'read' | 'write') => void;
}> = ({ currentAccess, onChange }) => {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const accessConfig = {
        'none': { label: 'None', color: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300', icon: <XCircleIcon className="w-3.5 h-3.5" /> },
        'read': { label: 'Read', color: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300', icon: <EyeIcon className="w-3.5 h-3.5" /> },
        'write': { label: 'Write', color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300', icon: <PencilIcon className="w-3.5 h-3.5" /> }
    };

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleSelect = (access: 'none' | 'read' | 'write') => {
        onChange(access);
        setIsOpen(false);
    };

    return (
        <div className="relative inline-block w-full" ref={dropdownRef}>
            <button 
                onClick={() => setIsOpen(!isOpen)} 
                className={`w-full flex items-center justify-center gap-2 text-xs font-bold px-3 py-2 rounded-lg transition-all border border-transparent hover:border-slate-300 dark:hover:border-slate-600 ${accessConfig[currentAccess].color}`}
            >
                {accessConfig[currentAccess].icon}
                <span>{accessConfig[currentAccess].label}</span>
            </button>
            {isOpen && (
                <div className="absolute left-0 z-20 mt-1 w-full bg-white dark:bg-slate-800 rounded-lg shadow-xl border border-slate-200 dark:border-slate-700 animate-fade-in py-1 overflow-hidden">
                    {(Object.keys(accessConfig) as Array<'none' | 'read' | 'write'>).map(access => (
                        <button
                            key={access}
                            onClick={() => handleSelect(access)}
                            className={`w-full text-left flex items-center gap-3 px-3 py-2 text-xs font-medium transition-colors ${currentAccess === access ? 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400' : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
                        >
                            {React.cloneElement(accessConfig[access].icon, {className: 'w-4 h-4 opacity-70'})}
                            <span>{accessConfig[access].label}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};


const BroadcastChannel: React.FC<{ adminUser: User; allUsers: User[] }> = ({ adminUser, allUsers }) => {
    // ... (No changes to BroadcastChannel component needed for this update, keeping it as is)
    const [mode, setMode] = useState<'all' | 'single'>('all');
    const [targetUserEmail, setTargetUserEmail] = useState('');
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { addNotification } = useNotificationState();
    const [suggestions, setSuggestions] = useState<User[]>([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const broadcastRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (broadcastRef.current && !broadcastRef.current.contains(event.target as Node)) {
                setShowSuggestions(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    const handleSend = async () => {
        if (!title.trim() || !message.trim()) {
            addNotification({ title: 'Error', message: 'Title and message cannot be empty.', type: 'error' });
            return;
        }

        setIsLoading(true);

        const fromPayload = {
            email: adminUser.email,
            name: adminUser.name,
            avatar: adminUser.avatar,
            role: adminUser.role,
        };

        let notificationsToSend: GlobalNotification[] = [];

        if (mode === 'all') {
            notificationsToSend = allUsers
                .filter(u => u.role !== 'admin')
                .map(u => ({
                    id: crypto.randomUUID(),
                    to: u.email,
                    from: fromPayload,
                    type: 'admin_message',
                    title,
                    message,
                }));
        } else {
            if (!targetUserEmail.trim() || !/^\S+@\S+\.\S+$/.test(targetUserEmail.trim())) {
                addNotification({ title: 'Error', message: 'Please enter a valid target user email.', type: 'error' });
                setIsLoading(false);
                return;
            }
             if (!allUsers.some(u => u.email === targetUserEmail.trim())) {
                addNotification({ title: 'Error', message: 'User with that email not found.', type: 'error' });
                setIsLoading(false);
                return;
            }
            notificationsToSend.push({
                id: crypto.randomUUID(),
                to: targetUserEmail.trim(),
                from: fromPayload,
                type: 'admin_message',
                title,
                message,
            });
        }
        
        if (notificationsToSend.length === 0) {
            addNotification({ title: 'Info', message: 'No users to send the message to.', type: 'info' });
            setIsLoading(false);
            return;
        }

        const success = await sendGlobalNotifications(notificationsToSend);
        setIsLoading(false);

        if (success) {
            addNotification({ title: 'Broadcast Sent', message: `Message sent to ${notificationsToSend.length} user(s).`, type: 'success' });
            setTitle('');
            setMessage('');
            setTargetUserEmail('');
        } else {
            addNotification({ title: 'Broadcast Failed', message: 'Could not send the message. Please try again.', type: 'error' });
        }
    };
    
    const handleTargetEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setTargetUserEmail(value);

        if (value.trim()) {
            const filteredUsers = allUsers.filter(user =>
                user.role !== 'admin' &&
                (user.name.toLowerCase().includes(value.toLowerCase()) ||
                 user.email.toLowerCase().includes(value.toLowerCase()))
            );
            setSuggestions(filteredUsers.slice(0, 5)); // Limit suggestions to 5
            setShowSuggestions(true);
        } else {
            setShowSuggestions(false);
            setSuggestions([]);
        }
    };
    
    const handleSuggestionClick = (user: User) => {
        setTargetUserEmail(user.email);
        setShowSuggestions(false);
    };

    return (
        <div ref={broadcastRef} className="space-y-6 animate-fade-in" key="broadcast">
            <p className="text-slate-500 dark:text-slate-400">Send a message to all users or a specific user.</p>
            <div className="bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 p-6 max-w-2xl">
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium mb-2">Recipient</label>
                        <div className="flex gap-2 rounded-lg p-1 bg-slate-200 dark:bg-slate-700 max-w-xs">
                            <button onClick={() => setMode('all')} className={`flex-1 p-2 rounded-md text-sm font-semibold transition-colors ${mode === 'all' ? 'bg-white dark:bg-slate-900 shadow' : 'hover:bg-white/50 dark:hover:bg-slate-600/50'}`}>All Users</button>
                            <button onClick={() => setMode('single')} className={`flex-1 p-2 rounded-md text-sm font-semibold transition-colors ${mode === 'single' ? 'bg-white dark:bg-slate-900 shadow' : 'hover:bg-white/50 dark:hover:bg-slate-600/50'}`}>Single User</button>
                        </div>
                    </div>
                    {mode === 'single' && (
                         <div className="animate-fade-in relative">
                            <label htmlFor="target-user" className="block text-sm font-medium mb-1">Target User Email</label>
                            <input
                                id="target-user"
                                type="email"
                                value={targetUserEmail}
                                onChange={handleTargetEmailChange}
                                onFocus={handleTargetEmailChange}
                                placeholder="e.g., user@example.com"
                                className="modern-input"
                                autoComplete="off"
                            />
                             {showSuggestions && suggestions.length > 0 && (
                                <div className="absolute z-10 w-full mt-1 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-md shadow-lg max-h-48 overflow-y-auto">
                                    <ul>
                                        {suggestions.map(user => (
                                            <li key={user.id}>
                                                <button
                                                    type="button"
                                                    onClick={() => handleSuggestionClick(user)}
                                                    className="w-full text-left px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-600 flex items-center gap-3"
                                                >
                                                    <img src={getCloudinaryUrl(user.avatar, { width: 24, height: 24, radius: 'max' })} alt={user.name} className="w-6 h-6 rounded-full" />
                                                    <div>
                                                        <div className="text-sm font-medium text-slate-800 dark:text-slate-100">{user.name}</div>
                                                        <div className="text-xs text-slate-500 dark:text-slate-400">{user.email}</div>
                                                    </div>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}
                    <div>
                        <label htmlFor="broadcast-title" className="block text-sm font-medium mb-1">Title</label>
                        <input id="broadcast-title" type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g., Platform Maintenance" className="modern-input" />
                    </div>
                    <div>
                        <label htmlFor="broadcast-message" className="block text-sm font-medium mb-1">Message</label>
                        <textarea id="broadcast-message" value={message} onChange={e => setMessage(e.target.value)} rows={5} className="modern-textarea" placeholder="Enter your message here..."></textarea>
                    </div>
                    <div className="flex justify-end">
                        <button onClick={handleSend} disabled={isLoading} className="btn w-40 flex items-center justify-center">
                            {isLoading ? <SpinnerIcon className="w-5 h-5"/> : 'Send Broadcast'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

// AdminNav Component - Extracted to prevent mounting issues and ensure single rendering
const AdminNav: React.FC<{
    currentView: string;
    onNavigate: (view: string) => void;
    requestsCount: number;
    liveCount: number;
}> = ({ currentView, onNavigate, requestsCount, liveCount }) => {
    return (
        <div className="border-b border-slate-200 dark:border-slate-700">
            <nav className="-mb-px flex space-x-6 overflow-x-auto hide-scrollbar" aria-label="Tabs">
                <button
                    onClick={() => onNavigate('admin/management')}
                    className={`whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm transition-colors flex items-center gap-2 ${
                        currentView === 'management'
                            ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                            : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:border-slate-600'
                    }`}
                >
                    <UsersIcon className="w-5 h-5"/> User Management
                </button>
                <button
                    onClick={() => onNavigate('admin/requests')}
                    className={`whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm transition-colors relative flex items-center gap-2 ${
                        currentView === 'requests'
                            ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                            : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:border-slate-600'
                    }`}
                >
                    <MailIcon className="w-5 h-5"/> Requests
                    {requestsCount > 0 && (
                        <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200">
                            {requestsCount}
                        </span>
                    )}
                </button>
                <button
                    onClick={() => onNavigate('admin/live')}
                    className={`whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm transition-colors relative flex items-center gap-2 ${
                        currentView === 'live'
                            ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                            : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:border-slate-600'
                    }`}
                >
                    <ActivityLogIcon className="w-5 h-5"/> Live Activity
                    {liveCount > 0 && (
                        <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-200">
                            {liveCount}
                        </span>
                    )}
                </button>
                <button
                    onClick={() => onNavigate('admin/broadcast')}
                    className={`whitespace-nowrap py-3 px-1 border-b-2 font-medium text-sm transition-colors flex items-center gap-2 ${
                        currentView === 'broadcast'
                            ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                            : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:border-slate-600'
                    }`}
                >
                    <PaperAirplaneIcon className="w-5 h-5"/> Broadcast Channel
                </button>
            </nav>
        </div>
    );
};

interface AdminDashboardPageProps {
    allUsers: User[];
    setAllUsers: (updater: (currentUsers: User[]) => User[]) => void;
    user: User;
    onApproveWriteupAccess: (requestor: { email: string; name: string; }) => Promise<void>;
    onRejectWriteupAccess: (requestor: { email: string; name: string; }) => Promise<void>;
    deepLinkInfo?: string | null;
    onNavigateWithinApp?: (path: string) => void;
    liveUsers: any[];
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({ allUsers, setAllUsers, user, onApproveWriteupAccess, onRejectWriteupAccess, deepLinkInfo, onNavigateWithinApp = (path: string) => {}, liveUsers }) => {
    const [view, setView] = useState<'management' | 'live' | 'requests' | 'broadcast'>('management');
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState<'created_at' | 'name'>('created_at');
    const [activeFilter, setActiveFilter] = useState<UserFilter>('pending');
    const [activityLog, setActivityLog] = useState<ActivityLog[]>([]);
    const [isClearLogModalOpen, setIsClearLogModalOpen] = useState(false);
    
    const { addNotification } = useNotificationState();
    
    const [resetUser, setResetUser] = useState<User | null>(null);
    const [contactRequests, setContactRequests] = useState<ContactRequest[]>([]);
    
    const memberEmails = useMemo(() => new Set(allUsers.map(u => u.email)), [allUsers]);

    useEffect(() => {
        setView((deepLinkInfo as 'management' | 'live' | 'requests' | 'broadcast') || 'management');
    }, [deepLinkInfo]);

    useEffect(() => {
        const fetchLog = async () => {
            const logs = await getActivityLog(50);
            setActivityLog(logs);
        };
        fetchLog();
    }, []);
    
    useEffect(() => {
        const fetchContactRequests = async () => {
            const supabase = getSupabase();
            if (!supabase) return;

            try {
                const { data, error } = await supabase
                    .from('contact_requests')
                    .select('*')
                    .eq('handled', false)
                    .order('created_at', { ascending: true });

                if (error) throw error;
                setContactRequests(data || []);
            } catch (error) {
                console.error('Error fetching contact requests:', error);
                addNotification({ title: "Error", message: "Could not fetch contact requests.", type: 'error' });
            }
        };

        if (view === 'requests') {
            fetchContactRequests();
        }
    }, [view, addNotification]);

    const writeupAccessRequests = useMemo(() => allUsers.filter(u => u.has_requested_writeup_access), [allUsers]);
    const requestsCount = writeupAccessRequests.length + contactRequests.length;

    useEffect(() => {
        const supabase = getSupabase();
        if (!supabase) return;

        const channel = supabase.channel('public:activity_log')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'activity_log' },
                (payload) => {
                    if (payload.eventType === 'INSERT') {
                        const newLog = payload.new as any;
                        const author = allUsers.find(u => u.id === newLog.user_id);
                        if (author) {
                             setActivityLog(prev => [{ ...newLog, user: author } as ActivityLog, ...prev]);
                        }
                    }
                    if (payload.eventType === 'DELETE') {
                        setActivityLog(prev => prev.filter(l => l.id !== payload.old.id));
                    }
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [allUsers]);

    const logAdminActivity = (action: string, target?: string) => {
        addActivityLog(user.id, action, target).then(async () => {
            // Realtime listener will handle the update
        });
    };
    
    const handleMarkAsHandled = useCallback(async (requestId: string) => {
        const supabase = getSupabase();
        if (!supabase) return;

        try {
            const { error } = await supabase
                .from('contact_requests')
                .update({ handled: true })
                .eq('id', requestId);

            if (error) throw error;
            
            // Optimistically update UI
            setContactRequests(prev => prev.filter(req => req.id !== requestId));
            addNotification({ title: "Success", message: "Request marked as handled.", type: 'success' });
        } catch (error) {
             console.error('Error marking request as handled:', error);
             addNotification({ title: "Error", message: "Could not update the request.", type: 'error' });
        }
    }, [addNotification]);


    const stats = useMemo(() => ({
        pending: allUsers.filter(u => u.status === 'pending' && !u.email.startsWith('deleted-user-')).length,
        verified: allUsers.filter(u => u.status === 'verified' && !u.email.startsWith('deleted-user-')).length,
        unverified: allUsers.filter(u => u.status === 'unverified' && !u.email.startsWith('deleted-user-')).length,
    }), [allUsers]);

    const filteredAndSortedUsers = useMemo(() => {
        let users = [...allUsers].filter(u => 
            u.email !== 'system@local' && 
            u.role !== 'admin' &&
            !u.email.startsWith('deleted-user-')
        );

        if (activeFilter) {
            users = users.filter(u => u.status === activeFilter);
        }
        
        if (searchQuery) {
            const lowercasedQuery = searchQuery.toLowerCase();
            users = users.filter(u => u.name.toLowerCase().includes(lowercasedQuery) || u.email.toLowerCase().includes(lowercasedQuery));
        }
        
        users.sort((a, b) => {
            if (sortBy === 'created_at') {
                return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
            }
            return a.name.localeCompare(b.name);
        });
        
        return users;
    }, [allUsers, searchQuery, sortBy, activeFilter]);
    
    const handleFilterClick = (filter: UserFilter) => {
        setActiveFilter(prev => (prev === filter ? null : filter));
    };

    const handleApprove = async (targetUser: User) => {
        const updates: Partial<User> = { status: 'verified', admin_verified: true, writeup_access: 'write', doc_access: true };
        const updatedUser = await updateUser(targetUser.email, updates);
        if (updatedUser) {
            setAllUsers(prev => prev.map(u => u.email === targetUser.email ? updatedUser : u));
            addNotification({ title: 'User Approved', message: `Access granted for ${targetUser.email}.`, type: 'success' });
            logAdminActivity('approved user', targetUser.name);
        } else {
            addNotification({ title: 'Error', message: 'Could not approve user.', type: 'error' });
        }
    };

    const handleReject = async (targetUser: User) => {
        const updates: Partial<User> = { status: 'unverified', admin_verified: false, verified_at: null, writeup_access: 'none', doc_access: false };
        const updatedUser = await updateUser(targetUser.email, updates);
        if (updatedUser) {
            setAllUsers(prev => prev.map(u => u.email === targetUser.email ? updatedUser : u));
            addNotification({ title: 'User Rejected', message: `${targetUser.email} has been moved to unverified.`, type: 'warning' });
            logAdminActivity('rejected user', targetUser.name);
        } else {
            addNotification({ title: 'Error', message: 'Could not reject user.', type: 'error' });
        }
    };
    
    const handleRevoke = async (targetUser: User) => {
        const updates: Partial<User> = { status: 'pending', admin_verified: false, writeup_access: 'none', doc_access: false };
        const updatedUser = await updateUser(targetUser.email, updates);
        if (updatedUser) {
            setAllUsers(prev => prev.map(u => u.email === targetUser.email ? updatedUser : u));
            addNotification({ title: 'Access Revoked', message: `Access for ${targetUser.email} has been revoked. They are now pending.`, type: 'info' });
            logAdminActivity('revoked access for', targetUser.name);
        } else {
            addNotification({ title: 'Error', message: 'Could not revoke access.', type: 'error' });
        }
    };

    const handleWriteupAccessChange = async (targetUser: User, access: 'none' | 'read' | 'write') => {
        const updates: Partial<User> = { writeup_access: access };
        const updatedUser = await updateUser(targetUser.email, updates);
        if (updatedUser) {
            setAllUsers(prev => prev.map(u => u.email === targetUser.email ? updatedUser : u));
            addNotification({ title: 'Permission Updated', message: `Writeup access for ${targetUser.email} set to "${access}".`, type: 'info' });
            logAdminActivity(`set writeup access to "${access}" for`, targetUser.name);
        } else {
            addNotification({ title: 'Error', message: 'Could not update permission.', type: 'error' });
        }
    };

    const handleDocAccessChange = async (targetUser: User) => {
        const newAccess = !(targetUser.doc_access ?? false);
        const updates: Partial<User> = { doc_access: newAccess };
        const updatedUser = await updateUser(targetUser.email, updates);

        if (updatedUser) {
            setAllUsers(prev => prev.map(u => u.email === targetUser.email ? updatedUser : u));
            addNotification({ title: 'Permission Updated', message: `Doc access for ${targetUser.email} has been ${newAccess ? 'granted' : 'revoked'}.`, type: 'info' });
            logAdminActivity(`${newAccess ? 'granted' : 'revoked'} doc access for`, targetUser.name);
        } else {
            addNotification({ title: 'Error', message: 'Could not update permission.', type: 'error' });
        }
    };

    const handle2FAToggleForUser = async (targetUser: User) => {
        const isEnabling = !targetUser.is_2fa_enabled;
        const updates: Partial<User> = { is_2fa_enabled: isEnabling };
        
        if (isEnabling) {
            // Generate new codes only if enabling, or if they don't exist
            if (!targetUser.backup_codes || targetUser.backup_codes.length === 0) {
                 updates.backup_codes = Array.from({ length: 3 }, () => 
                    Math.floor(100000 + Math.random() * 900000).toString()
                );
            }
        } else {
            updates.backup_codes = []; // Clear codes when disabling for security
        }
        
        const updatedUser = await updateUser(targetUser.email, updates);
        if (updatedUser) {
            setAllUsers(prev => prev.map(u => u.email === targetUser.email ? updatedUser : u));
            addNotification({ 
                title: `2FA ${isEnabling ? 'Enabled' : 'Disabled'}`, 
                message: `2FA has been ${isEnabling ? 'enabled' : 'disabled'} for ${targetUser.name}.`, 
                type: 'success' 
            });
            logAdminActivity(`toggled 2FA ${isEnabling ? 'ON' : 'OFF'} for`, targetUser.name);
        } else {
            addNotification({ title: 'Error', message: 'Could not update 2FA status.', type: 'error' });
        }
    };

    const handleConfirmReset2FACodes = async () => {
        if (!resetUser) return;
        const newCodes = Array.from({ length: 3 }, () => 
            Math.floor(100000 + Math.random() * 900000).toString()
        );
        const updates: Partial<User> = { backup_codes: newCodes };
        
        const updatedUser = await updateUser(resetUser.email, updates);
        if (updatedUser) {
            setAllUsers(prev => prev.map(u => u.email === resetUser.email ? updatedUser : u));
            addNotification({ 
                title: '2FA Codes Reset', 
                message: `New backup codes have been generated for ${resetUser.name}.`, 
                type: 'success' 
            });
            logAdminActivity('reset 2FA codes for', resetUser.name);
        } else {
            addNotification({ title: 'Error', message: 'Could not reset 2FA codes.', type: 'error' });
        }
        setResetUser(null);
    };

    const handleSendPasswordReset = async (targetUser: User) => {
        try {
            await sendPasswordResetEmail(auth, targetUser.email);
            addNotification({ title: 'Email Sent', message: `Password reset link sent to ${targetUser.email}.`, type: 'success' });
            logAdminActivity('sent password reset to', targetUser.name);
        } catch (error: any) {
            addNotification({ title: 'Error', message: error.message || 'Failed to send reset link.', type: 'error' });
        }
    };

    const handleConfirmClearLog = useCallback(async () => {
        const originalLog = [...activityLog];
        setActivityLog([]); // Optimistic update
        setIsClearLogModalOpen(false);

        try {
            await clearActivityLog();
            addNotification({ title: 'Log Cleared', message: 'The activity log has been cleared.', type: 'success' });
        } catch (error) {
            console.error("Failed to clear log, reverting.", error);
            addNotification({ title: "Clear Failed", message: "Could not clear the activity log.", type: "error" });
            setActivityLog(originalLog);
        }
    }, [activityLog, addNotification]);

    const handleDeleteLog = useCallback(async (logId: number) => {
        const originalLog = [...activityLog];
        setActivityLog(prev => prev.filter(l => l.id !== logId));

        try {
            await deleteActivityLog(logId);
            // Success is handled optimistically
        } catch (error) {
            console.error("Failed to delete log, reverting.", error);
            addNotification({ title: "Delete Failed", message: "Could not delete log entry. Check RLS policies.", type: "error" });
            setActivityLog(originalLog);
        }
    }, [activityLog, addNotification]);

    const statusConfig: Record<string, { class: string; label: string; color: string; ring: string }> = {
        'pending': { label: 'Pending', class: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300', color: 'bg-amber-500', ring: 'ring-amber-500' },
        'verified': { label: 'Verified', class: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300', color: 'bg-green-500', ring: 'ring-green-500' },
        'unverified': { label: 'Unverified', class: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300', color: 'bg-red-500', ring: 'ring-red-500' },
    };

    return (
        <div className="h-full flex flex-col overflow-hidden relative">
            <ParticlesBackground />
            <ConfirmationModal
                isOpen={resetUser !== null}
                onClose={() => setResetUser(null)}
                onConfirm={handleConfirmReset2FACodes}
                title="Reset 2FA Backup Codes"
                confirmText="Yes, Reset"
            >
                <p>Are you sure you want to reset the backup codes for <strong className="text-slate-800 dark:text-slate-100">{resetUser?.name}</strong>?</p>
                <p className="mt-2 text-sm text-slate-500">This will invalidate all their existing codes and generate new ones.</p>
            </ConfirmationModal>
            <ConfirmationModal
                isOpen={isClearLogModalOpen}
                onClose={() => setIsClearLogModalOpen(false)}
                onConfirm={handleConfirmClearLog}
                title="Confirm Clear Log"
                confirmText="Yes, Clear Log"
                confirmButtonClass="bg-red-600 hover:bg-red-700"
            >
                <p>Are you sure you want to clear the entire activity log? This action is permanent and cannot be undone.</p>
            </ConfirmationModal>
            
            <div className="flex-shrink-0 p-4 sm:p-6 md:p-8 pb-0">
                <header>
                    <h1 className="text-2xl font-bold">Admin Dashboard</h1>
                </header>
                <div className="mt-4">
                    <AdminNav 
                        currentView={view} 
                        onNavigate={(v) => onNavigateWithinApp(v)} 
                        requestsCount={requestsCount} 
                        liveCount={liveUsers.length} 
                    />
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 pt-6">
                {view === 'management' && (
                    <div className="space-y-6 animate-fade-in" key="management">
                        <p className="text-slate-500 dark:text-slate-400">Approve, reject, or manage user access permissions.</p>
                        
                        {/* Improved Stat Cards with visual flair */}
                        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <StatCard 
                                title="Pending Approval" 
                                value={stats.pending} 
                                color="bg-amber-500" 
                                icon={<MailIcon />}
                                onClick={() => handleFilterClick('pending')} 
                                isActive={activeFilter === 'pending'} 
                            />
                            <StatCard 
                                title="Verified Users" 
                                value={stats.verified} 
                                color="bg-green-500" 
                                icon={<CheckCircleIcon />}
                                onClick={() => handleFilterClick('verified')} 
                                isActive={activeFilter === 'verified'} 
                            />
                            <StatCard 
                                title="Unverified Emails" 
                                value={stats.unverified} 
                                color="bg-red-500" 
                                icon={<XCircleIcon />}
                                onClick={() => handleFilterClick('unverified')} 
                                isActive={activeFilter === 'unverified'} 
                            />
                        </section>

                        <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-md rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700/50 overflow-hidden">
                            {/* Glassmorphic Header */}
                            <div className="p-5 border-b border-slate-200 dark:border-slate-700/50 bg-slate-50/50 dark:bg-slate-900/50 flex flex-col sm:flex-row items-center justify-between gap-4 sticky top-0 z-10 backdrop-blur-md">
                                <div className="relative w-full sm:w-72 group">
                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400 group-focus-within:text-indigo-500 transition-colors">
                                        <SearchIcon className="w-5 h-5" />
                                    </div>
                                    <input 
                                        type="search" 
                                        value={searchQuery} 
                                        onChange={(e) => setSearchQuery(e.target.value)} 
                                        placeholder="Search users..." 
                                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-shadow shadow-sm" 
                                    />
                                </div>
                                
                                <div className="flex items-center gap-3 w-full sm:w-auto">
                                    <select 
                                        value={sortBy} 
                                        onChange={(e) => setSortBy(e.target.value as any)} 
                                        className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm font-medium shadow-sm cursor-pointer"
                                    >
                                        <option value="created_at">Newest First</option>
                                        <option value="name">Name (A-Z)</option>
                                    </select>
                                </div>
                            </div>

                            <div className="w-full">
                                <div className="hidden md:flex bg-slate-50 dark:bg-slate-900/50 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700">
                                    <div className="flex-1 p-4">User Identity</div>
                                    <div className="w-1/4 p-4">Access Control</div>
                                    <div className="w-1/4 p-4 text-right">Actions</div>
                                </div>
                                <div className="flex flex-col gap-4 md:gap-0 md:block md:divide-y md:divide-slate-100 md:dark:divide-slate-800 p-4 md:p-0">
                                    {filteredAndSortedUsers.map(u => (
                                        <div key={u.id} className="flex flex-col md:flex-row bg-white dark:bg-slate-800 md:bg-transparent rounded-xl md:rounded-none shadow-sm md:shadow-none border border-slate-200 dark:border-slate-700 md:border-0 md:border-b md:border-slate-100 md:dark:border-slate-800 overflow-hidden transition-colors group hover:bg-slate-50/80 dark:hover:bg-slate-800/50 relative">
                                            {/* User Identity Section */}
                                            <div className="flex-1 p-4 md:p-5 flex flex-row items-center gap-4 border-b md:border-b-0 border-slate-100 dark:border-slate-700">
                                                <div className="relative flex-shrink-0">
                                                    <div className={`absolute -inset-0.5 rounded-full ${statusConfig[u.status].ring} opacity-0 group-hover:opacity-30 transition-opacity blur-[2px]`}></div>
                                                    <img 
                                                        src={getCloudinaryUrl(u.avatar, { width: 56, height: 56, radius: 'max' })} 
                                                        alt={u.name} 
                                                        className="relative w-12 h-12 md:w-14 md:h-14 rounded-full object-cover border-2 border-white dark:border-slate-800 shadow-sm" 
                                                    />
                                                    <div className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-slate-800 ${statusConfig[u.status].color}`}></div>
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-2 mb-0.5">
                                                        <div className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-slate-900 to-slate-600 dark:from-white dark:to-slate-300 text-base md:text-lg truncate">{u.name}</div>
                                                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${statusConfig[u.status].class}`}>
                                                            {statusConfig[u.status].label}
                                                        </span>
                                                    </div>
                                                    <div className="text-sm text-slate-500 dark:text-slate-400 truncate">{u.email}</div>
                                                    <div className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 font-mono">Joined {timeAgo(new Date(u.created_at))}</div>
                                                </div>
                                            </div>

                                            {/* Access Control Section */}
                                            <div className="w-full md:w-1/4 p-4 md:p-5 border-t md:border-t-0 md:border-l border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/30 md:bg-transparent">
                                                <div className="flex flex-row md:flex-col gap-3 justify-between md:justify-center h-full">
                                                    <div className="flex flex-col gap-1 w-1/2 md:w-full">
                                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Writeups</span>
                                                        <PermissionDropdown 
                                                            currentAccess={u.writeup_access}
                                                            onChange={(access) => handleWriteupAccessChange(u, access)}
                                                        />
                                                    </div>
                                                    <div className="flex flex-col gap-1 w-1/2 md:w-full">
                                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Security & Docs</span>
                                                        <div className="flex flex-col gap-2">
                                                            <button 
                                                                onClick={() => handleDocAccessChange(u)}
                                                                className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                                                                    u.doc_access 
                                                                        ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800 text-green-700 dark:text-green-300' 
                                                                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                                                                }`}
                                                            >
                                                                <span>Docs</span>
                                                                {u.doc_access ? <CheckCircleIcon className="w-3.5 h-3.5"/> : <XCircleIcon className="w-3.5 h-3.5"/>}
                                                            </button>
                                                            
                                                            {/* 2FA Control Pill */}
                                                            <div className="relative group/2fa w-full">
                                                                <button
                                                                    onClick={() => handle2FAToggleForUser(u)}
                                                                    className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg border text-xs font-bold transition-all ${
                                                                        u.is_2fa_enabled
                                                                            ? 'bg-indigo-50 dark:bg-indigo-900/20 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                                                                            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                                                                    }`}
                                                                >
                                                                    <span className="flex items-center gap-1.5">
                                                                        <ShieldIcon className="w-3.5 h-3.5" />
                                                                        2FA: {u.is_2fa_enabled ? 'ON' : 'OFF'}
                                                                    </span>
                                                                </button>
                                                                {u.is_2fa_enabled && (
                                                                    <button 
                                                                        onClick={(e) => { e.stopPropagation(); setResetUser(u); }}
                                                                        className="w-full mt-1 text-[10px] text-center font-medium text-slate-400 hover:text-red-500 hover:underline transition-colors"
                                                                    >
                                                                        Reset Codes
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Actions Section */}
                                            <div className="w-full md:w-1/4 p-4 md:p-5 border-t md:border-t-0 md:border-l border-slate-100 dark:border-slate-800 flex items-center justify-end bg-slate-50/50 dark:bg-slate-900/50 md:bg-transparent">
                                                <div className="flex gap-2 w-full md:w-auto">
                                                     {/* Password Reset Button - Always visible for quick access */}
                                                     <button
                                                        onClick={() => handleSendPasswordReset(u)}
                                                        className="p-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors shadow-sm flex-shrink-0"
                                                        title="Send Password Reset Email"
                                                     >
                                                        <KeyIcon className="w-5 h-5"/>
                                                     </button>

                                                     {u.status === 'pending' && (
                                                        <>
                                                            <button 
                                                                onClick={() => handleApprove(u)} 
                                                                className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 text-white rounded-lg shadow-lg shadow-green-500/30 transition-all transform active:scale-95 text-xs font-bold"
                                                            >
                                                                <CheckCircleIcon className="w-4 h-4"/> Approve
                                                            </button>
                                                            <button 
                                                                onClick={() => handleReject(u)} 
                                                                className="flex-1 md:flex-none flex items-center justify-center p-2 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors" 
                                                                title="Reject"
                                                            >
                                                                <XCircleIcon className="w-5 h-5"/>
                                                            </button>
                                                        </>
                                                     )}
                                                     {u.status === 'verified' && (
                                                        <button 
                                                            onClick={() => handleRevoke(u)} 
                                                            className="w-full md:w-auto px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-red-500 dark:hover:border-red-500 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 rounded-lg transition-all text-xs font-bold shadow-sm"
                                                        >
                                                            Revoke Access
                                                        </button>
                                                     )}
                                                     {u.status === 'unverified' && (
                                                        <button 
                                                            onClick={() => handleApprove(u)} 
                                                            className="w-full md:w-auto px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-lg shadow-lg shadow-indigo-500/30 transition-all transform active:scale-95 text-xs font-bold"
                                                        >
                                                            Verify User
                                                        </button>
                                                     )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                    {filteredAndSortedUsers.length === 0 && (
                                        <div className="px-6 py-12 text-center text-slate-500 dark:text-slate-400">
                                            <div className="flex flex-col items-center gap-3">
                                                <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mb-2">
                                                    <UsersIcon className="w-8 h-8 opacity-50" />
                                                </div>
                                                <p className="text-lg font-medium">No users found</p>
                                                <p className="text-sm">Try adjusting your search or filters.</p>
                                                <button onClick={() => {setSearchQuery(''); setActiveFilter(null);}} className="text-indigo-500 hover:underline text-sm font-semibold mt-2">Clear all filters</button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}
                
                {view === 'requests' && (
                    <div className="space-y-6 animate-fade-in" key="requests">
                        <div className="bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700">
                           <header className="p-4 border-b border-slate-200 dark:border-slate-700">
                               <div className="flex items-center gap-2">
                                 <KeyIcon className="w-5 h-5 text-slate-500"/>
                                 <h3 className="text-lg font-bold">Writeup Access Requests</h3>
                               </div>
                           </header>
                           <div className="p-4">
                               {writeupAccessRequests.length > 0 ? (
                                   <div className="space-y-3">
                                       {writeupAccessRequests.map(requestingUser => (
                                           <div key={requestingUser.id} className="flex items-center justify-between p-3 rounded-md bg-slate-50 dark:bg-slate-700/50">
                                               <div className="flex items-center gap-3">
                                                   <img src={getCloudinaryUrl(requestingUser.avatar, { width: 40, height: 40, radius: 'max' })} alt={requestingUser.name} className="w-10 h-10 rounded-full" />
                                                   <div>
                                                       <p className="font-semibold">{requestingUser.name}</p>
                                                       <p className="text-xs text-slate-500">{requestingUser.email}</p>
                                                   </div>
                                               </div>
                                                <div className="flex gap-2">
                                                    <button onClick={() => onRejectWriteupAccess(requestingUser)} className="px-3 py-1 text-xs font-semibold rounded-md bg-red-100 text-red-700 hover:bg-red-200">Reject</button>
                                                    <button onClick={() => onApproveWriteupAccess(requestingUser)} className="px-3 py-1 text-xs font-semibold rounded-md bg-green-100 text-green-700 hover:bg-green-200">Approve</button>
                                                </div>
                                           </div>
                                       ))}
                                   </div>
                               ) : (
                                   <p className="text-sm text-slate-500 dark:text-slate-400">No pending writeup access requests.</p>
                               )}
                           </div>
                        </div>
                        <div className="bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700">
                           <header className="p-4 border-b border-slate-200 dark:border-slate-700">
                               <div className="flex items-center gap-2">
                                 <MailIcon className="w-5 h-5 text-slate-500"/>
                                 <h3 className="text-lg font-bold">Contact Requests</h3>
                               </div>
                           </header>
                           <div className="p-4">
                               {contactRequests.length > 0 ? (
                                   <div className="space-y-3">
                                       {contactRequests.map(req => {
                                           const isMember = memberEmails.has(req.email);
                                           return (
                                               <div key={req.id} className={`p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border-l-4 ${isMember ? 'border-green-500' : 'border-red-500'}`}>
                                                   <div className="flex items-start justify-between">
                                                       <div className="flex items-center gap-3">
                                                           <img src={getCloudinaryUrl(`https://i.pravatar.cc/150?u=${req.email}`, { width: 40, height: 40, radius: 'max' })} alt={req.name} className="w-10 h-10 rounded-full" />
                                                           <div>
                                                                <div className="flex items-center gap-2">
                                                                    <p className="font-semibold text-slate-800 dark:text-slate-100">{req.name}</p>
                                                                    <span className={`px-2 py-0.5 text-xs font-semibold rounded-full ${isMember ? 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300' : 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300'}`}>
                                                                        {isMember ? 'Member' : 'Non-Member'}
                                                                    </span>
                                                                </div>
                                                                <p className={`text-xs font-medium ${isMember ? 'text-green-600 dark:text-green-500' : 'text-red-600 dark:text-red-500'}`}>{req.email}</p>
                                                           </div>
                                                       </div>
                                                       <button onClick={() => handleMarkAsHandled(req.id)} className="px-3 py-1 text-xs font-semibold rounded-md bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 flex-shrink-0">Handled</button>
                                                   </div>
                                                   <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 p-3 rounded whitespace-pre-wrap">{req.message}</p>
                                               </div>
                                           );
                                       })}
                                   </div>
                               ) : (
                                   <p className="text-sm text-slate-500 dark:text-slate-400">No new contact requests.</p>
                               )}
                           </div>
                        </div>
                    </div>
                )}

                {view === 'live' && (
                    <div className="space-y-6 animate-fade-in" key="live">
                         <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                            <div className="lg:col-span-1 space-y-6">
                                <div className="bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700">
                                    <header className="p-4 border-b border-slate-200 dark:border-slate-700">
                                        <div className="flex items-center gap-2">
                                            <UsersIcon className="w-5 h-5 text-slate-500"/>
                                            <h3 className="text-lg font-bold">Live Users ({liveUsers.length})</h3>
                                        </div>
                                    </header>
                                    <div className="p-4 max-h-96 overflow-y-auto">
                                        {liveUsers.length > 0 ? (
                                             <div className="space-y-3">
                                                {liveUsers.map(liveUser => (
                                                    <div key={liveUser.email} className="flex items-center gap-3">
                                                        <div className="relative">
                                                            <img src={getCloudinaryUrl(liveUser.avatar, { width: 36, height: 36, radius: 'max' })} alt={liveUser.name} className="w-9 h-9 rounded-full" />
                                                            <span className="absolute bottom-0 right-0 block h-2.5 w-2.5 rounded-full bg-green-400 ring-2 ring-white dark:ring-slate-800" />
                                                        </div>
                                                        <div>
                                                           <p className="font-semibold text-sm">{liveUser.name}</p>
                                                           <p className="text-xs text-slate-400">Active now</p>
                                                        </div>
                                                    </div>
                                                ))}
                                             </div>
                                        ) : (
                                            <p className="text-sm text-slate-500 dark:text-slate-400">No users are currently active.</p>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <div className="lg:col-span-2 bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700">
                                <header className="p-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <ActivityLogIcon className="w-5 h-5 text-slate-500"/>
                                        <h3 className="text-lg font-bold">Activity Log</h3>
                                    </div>
                                    <button onClick={() => setIsClearLogModalOpen(true)} className="text-xs font-semibold text-red-500 dark:text-red-400 hover:underline">Clear Log</button>
                                </header>
                                <div className="p-4 max-h-[40rem] overflow-y-auto">
                                    <ul className="space-y-4">
                                        {activityLog.map(log => (
                                            <li key={log.id} className="group flex items-start justify-between gap-3">
                                                <div className="flex items-start gap-3">
                                                    <img src={getCloudinaryUrl(log.user.avatar, { width: 32, height: 32, radius: 'max' })} alt={log.user.name} className="w-8 h-8 rounded-full mt-0.5" />
                                                    <div>
                                                        <p className="text-sm">
                                                            <span className="font-semibold text-slate-800 dark:text-slate-100">{log.user.name}</span>
                                                            <span className="text-slate-500"> {log.action}</span>
                                                            {log.target && <span className="font-semibold text-slate-600 dark:text-slate-300"> {log.target}</span>}
                                                        </p>
                                                        <p className="text-xs text-slate-400 mt-0.5">{timeAgo(new Date(log.timestamp))}</p>
                                                    </div>
                                                </div>
                                                <button 
                                                    onClick={() => handleDeleteLog(log.id)} 
                                                    className="p-1 rounded-full text-slate-400 hover:text-red-500 hover:bg-red-100 dark:hover:bg-red-900/40 opacity-0 group-hover:opacity-100 transition-all"
                                                    title="Delete log entry"
                                                >
                                                    <TrashIcon className="w-4 h-4" />
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                         </div>
                    </div>
                )}
                 {view === 'broadcast' && (
                    <BroadcastChannel adminUser={user} allUsers={allUsers} />
                )}
            </div>
        </div>
    );
};
