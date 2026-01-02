
import React, { useState } from 'react';
import { useTheme } from '../contexts/ThemeContext';
import AdminNameButton from '../components/AdminNameButton';
import RotatingTextButton from '../components/RotatingTextButton';
import AboutMeButton from '../components/AboutMeButton';
import TwitterIcon from '../components/icons/TwitterIcon';
import GithubIcon from '../components/icons/GithubIcon';
import LinkedInIcon from '../components/icons/LinkedInIcon';
import InstagramIcon from '../components/icons/InstagramIcon';
import PaperAirplaneIcon from '../components/icons/PaperAirplaneIcon';
import MailIcon from '../components/icons/MailIcon';
import WhatsAppIcon from '../components/icons/WhatsAppIcon';
import SpinnerIcon from '../components/icons/SpinnerIcon';
import CheckIcon from '../components/icons/CheckIcon';
import SupportBot from '../components/SupportBot';
import { getSupabase } from '../services/database';
import { GlobalNotification, User } from '../types';
import SignInButton from '../components/SignInButton';
import CookieCard from '../components/CookieCard';
import { MOCK_USERS } from '../data/users';
import ImageLightbox from '../components/ImageLightbox';
import { getCloudinaryUrl } from '../utils/imageService';
import MyWorkPage from './MyWorkPage';
import ArrowLeftIcon from '../components/icons/ArrowLeftIcon';
import LockIcon from '../components/icons/LockIcon';
import KaliIcon from '../components/icons/KaliIcon';
import ResourcesIcon from '../components/icons/ResourcesIcon';
import CopyrightPage from './CopyrightPage';
import XCircleIcon from '../components/icons/XCircleIcon';
import ParticlesBackground from '../components/ParticlesBackground';

interface LandingPageProps {
  onGetStarted: () => void;
  onSignIn: () => void;
  onContactAdmin: (from: GlobalNotification['from'], message: string) => void;
  allUsers?: User[];
}

const LOGO_SRC = "https://gowthamsportfolio.netlify.app/assets/img/logok.PNG";

const GUEST_VIEWER: User = {
    id: 'guest-viewer',
    name: 'Guest',
    email: 'guest@example.com',
    role: 'user',
    avatar: '',
    writeup_access: 'none',
    status: 'unverified',
    created_at: new Date().toISOString(),
    admin_verified: false
};

const StatsCard: React.FC<{ value: string; label: string }> = ({ value, label }) => {
  return (
    <div className="lp-outer w-[280px] h-[230px] sm:w-[300px] sm:h-[250px] rounded-[10px] p-[1px] relative shrink-0 transition-transform hover:scale-105 duration-300">
      <div className="lp-dot absolute w-[5px] aspect-square bg-white rounded-full z-[2] shadow-[0_0_10px_#ffffff]"></div>
      <div className="lp-card z-[1] w-full h-full rounded-[9px] border border-[#202222] bg-[#0c0d0d] flex flex-col items-center justify-center relative text-white overflow-hidden">
        <div className="lp-ray w-[220px] h-[45px] rounded-[100px] absolute bg-[#c7c7c7] opacity-40 blur-[10px] shadow-[0_0_50px_#fff] origin-[10%] top-0 left-0 -rotate-40"></div>
        <div className="lp-text font-black text-5xl sm:text-6xl bg-clip-text text-transparent bg-gradient-to-r from-[#444] via-[#fff] to-[#444] bg-[length:200%_auto] animate-shine">{value}</div>
        <div className="text-slate-400 font-mono mt-2 tracking-widest uppercase text-sm">{label}</div>
        <div className="lp-line lp-topl h-[1px] w-full absolute top-[10%] bg-gradient-to-r from-transparent via-[#888888] to-[#1d1f1f] opacity-50"></div>
        <div className="lp-line lp-leftl w-[1px] h-full absolute left-[10%] bg-gradient-to-b from-transparent via-[#747474] to-[#222424] opacity-50"></div>
        <div className="lp-line lp-bottoml h-[1px] w-full absolute bottom-[10%] bg-[#2c2c2c]"></div>
        <div className="lp-line lp-rightl w-[1px] h-full absolute right-[10%] bg-[#2c2c2c]"></div>
      </div>
    </div>
  );
};

const Footer: React.FC<{ onAction: () => void; onShowCopyright: () => void }> = ({ onAction, onShowCopyright }) => {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subscribed, setSubscribed] = useState(false);

  const socialLinks = [
    { icon: <TwitterIcon className="w-4 h-4" />, url: "https://x.com/hackers_00?t=7NOXZfGHFA37-FPR-iaraA&s=09" },
    { icon: <GithubIcon className="w-4 h-4" />, url: "https://github.com/sGowthamhacker/" },
    { icon: <LinkedInIcon className="w-4 h-4" />, url: "https://in.linkedin.com/in/gowtham-s-528631249" },
    { icon: <InstagramIcon className="w-4 h-4" />, url: "https://www.instagram.com/gow.tham__rk?utm_source=qr&igsh=NWpveGJ6eXZ0bWM3" },
    { icon: <WhatsAppIcon className="w-4 h-4" />, url: "https://wa.me/919346082957" },
  ];

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !email.includes('@')) return;
    
    setSubmitting(true);
    // Simulate network request
    setTimeout(() => {
      setSubmitting(false);
      setSubscribed(true);
      setEmail('');
      setTimeout(() => setSubscribed(false), 3000);
    }, 1500);
  };

  return (
    <footer className="bg-[#151515] text-[#808080] font-sans pt-24 pb-12 border-t border-white/5 relative overflow-hidden z-10" id="footer">
      <div className="max-w-7xl mx-auto px-6 sm:px-8 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12 mb-16">
          {/* Column 1: About */}
          <div className="space-y-6">
            <div className="flex items-center gap-2 mb-4">
               <img src={LOGO_SRC} alt="Logo" className="w-8 h-8 rounded-full object-cover" />
               <h3 className="text-white text-lg font-bold uppercase tracking-wider">HTWTH</h3>
            </div>
            <p className="leading-relaxed text-sm">
              The ultimate ecosystem for ethical hackers. From documenting findings to remote pentesting with Kali Linux integration, we provide the tools you need to succeed in cybersecurity.
            </p>
            <div className="flex flex-wrap gap-3 mt-6">
              {socialLinks.map((social, idx) => (
                <a 
                  key={idx} 
                  href={social.url} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="w-10 h-10 rounded-full bg-[#222] flex items-center justify-center text-white hover:bg-indigo-600 hover:scale-110 transition-all duration-300"
                >
                  {social.icon}
                </a>
              ))}
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div className="space-y-6">
            <h3 className="text-white text-lg font-bold uppercase tracking-wider mb-6">Platform</h3>
            <ul className="space-y-3 text-sm">
              <li><button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="hover:text-indigo-500 transition-colors text-left">Overview</button></li>
              <li><button onClick={onAction} className="hover:text-indigo-500 transition-colors text-left">Features</button></li>
              <li><button onClick={onAction} className="hover:text-indigo-500 transition-colors text-left">Community</button></li>
              <li><button onClick={onAction} className="hover:text-indigo-500 transition-colors text-left">Resources</button></li>
              <li><button onClick={onShowCopyright} className="hover:text-indigo-500 transition-colors text-left">Legal & Copyright</button></li>
            </ul>
          </div>

          {/* Column 3: Contact Info */}
          <div className="space-y-6">
            <h3 className="text-white text-lg font-bold uppercase tracking-wider mb-6">Connect</h3>
            <ul className="space-y-4 text-sm">
              <li className="flex items-start gap-4">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-white flex-shrink-0 mt-1" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
                <span>Research Lab, Tamil Nadu, India</span>
              </li>
              <li className="flex items-center gap-4">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-white flex-shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>
                <span>+91 93460 82957</span>
              </li>
              <li className="flex items-center gap-4">
                <MailIcon className="w-5 h-5 text-white flex-shrink-0" />
                <a href="mailto:ragow49@gmail.com" className="hover:text-indigo-400 transition-colors">ragow49@gmail.com</a>
              </li>
            </ul>
          </div>

          {/* Column 4: Newsletter */}
          <div className="space-y-6">
            <h3 className="text-white text-lg font-bold uppercase tracking-wider mb-6">Stay Updated</h3>
            <p className="text-sm mb-4">Join our newsletter for the latest vulnerability trends, tool updates, and platform news.</p>
            <form onSubmit={handleSubscribe} className="relative group">
              <input 
                type="email" 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={subscribed ? "Thanks for subscribing!" : "Enter Email Address"}
                disabled={submitting || subscribed}
                className={`w-full bg-[#222] text-white text-sm py-4 pl-4 pr-14 rounded-md focus:outline-none focus:ring-1 transition-all border ${subscribed ? 'border-green-500 focus:ring-green-500' : 'border-transparent focus:ring-indigo-600'} focus:bg-[#2a2a2a] disabled:opacity-70`}
              />
              <button 
                type="submit" 
                disabled={submitting || subscribed || !email}
                className={`absolute right-0 top-0 h-full px-5 rounded-r-md transition-colors flex items-center justify-center ${subscribed ? 'bg-green-600 hover:bg-green-700' : 'bg-indigo-600 hover:bg-indigo-700'} disabled:bg-[#333] disabled:cursor-not-allowed`}
              >
                {submitting ? <SpinnerIcon className="w-5 h-5 text-white" /> : subscribed ? <CheckIcon className="w-5 h-5 text-white" /> : <PaperAirplaneIcon className="w-5 h-5 transform -rotate-45 text-white" />}
              </button>
            </form>
          </div>
        </div>

        {/* Copyright Footer */}
        <div className="border-t border-[#222] pt-8 mt-12 md:mt-16 flex flex-col md:flex-row justify-between items-center gap-4 text-center md:text-left">
          <p className="text-sm text-[#666]">
            Copyright &copy; {new Date().getFullYear()} <span className="text-slate-200">HackToWriteToHack</span>. All rights reserved.
          </p>
          <div className="flex flex-col sm:flex-row items-center gap-2 text-sm text-[#666]">
             <span>Designed & Developed by</span>
             <div className="scale-90 origin-center sm:origin-left">
                <AdminNameButton />
             </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

const LandingPage: React.FC<LandingPageProps> = ({ onGetStarted, onSignIn, onContactAdmin, allUsers = MOCK_USERS }) => {
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [showAdminProfile, setShowAdminProfile] = useState(false);
  const [showCopyright, setShowCopyright] = useState(false);

  const handleSendAdminMessage = async (name: string, email: string, message: string): Promise<{success: boolean}> => {
      const supabase = getSupabase();
      if (!supabase) {
          console.error("Supabase client not available. Cannot send contact request.");
          return { success: false };
      }

      try {
          const { error } = await supabase.from('contact_requests').insert({ name, email, message });
          if (error) throw error;

          onContactAdmin(
              { name, email, avatar: `https://i.pravatar.cc/150?u=${email}`, role: 'user' },
              message
          );

          return { success: true };
      } catch (error) {
          console.error("Failed to send contact request to Supabase", error);
          return { success: false };
      }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-sans selection:bg-indigo-500 selection:text-white overflow-x-hidden relative">
      <style>{`
        .lp-outer {
          background: radial-gradient(circle 230px at 0% 0%, #ffffff, #0c0d0d);
        }
        .lp-card {
          background: radial-gradient(circle 280px at 0% 0%, #444444, #0c0d0d);
        }
        .lp-dot {
          right: 10%;
          top: 10%;
          animation: moveDot 6s linear infinite;
        }
        @keyframes moveDot {
          0%, 100% { top: 10%; right: 10%; }
          25% { top: 10%; right: calc(100% - 35px); }
          50% { top: calc(100% - 30px); right: calc(100% - 35px); }
          75% { top: calc(100% - 30px); right: 10%; }
        }
        @keyframes shine {
            0% { background-position: 200% center; }
            100% { background-position: -200% center; }
        }
        .animate-shine {
            animation: shine 5s linear infinite;
        }
        /* Epic Logo Styles */
        .epic-logo-container {
          font-family: 'Inter', sans-serif;
          font-weight: 900;
          font-size: 1.5rem;
          letter-spacing: 0.15em;
          text-transform: uppercase;
          position: relative;
          display: inline-block;
          cursor: pointer;
          transition: all 0.3s ease;
        }
        
        .epic-logo-text {
          position: relative;
          z-index: 10;
          color: #333;
          transition: color 0.3s ease, text-shadow 0.3s ease;
        }
        .dark .epic-logo-text {
           color: #fff;
           text-shadow: 0 0 10px rgba(99, 102, 241, 0.3); 
        }
        
        /* Stable Premium Glow on Hover (No Glitch/Shift) */
        .epic-logo-container:hover .epic-logo-text {
           color: #6366f1; /* Indigo-500 */
           text-shadow: 0 0 20px rgba(99, 102, 241, 0.6);
        }
        .dark .epic-logo-container:hover .epic-logo-text {
           color: #fff;
           text-shadow: 0 0 25px rgba(99, 102, 241, 0.8), 0 0 10px rgba(236, 72, 153, 0.5);
        }
        
        .epic-logo-container::before {
          content: '';
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          width: 140%;
          height: 140%;
          background: radial-gradient(circle, rgba(79,70,229,0.2) 0%, rgba(0,0,0,0) 70%);
          z-index: 0;
          opacity: 0;
          transition: opacity 0.3s ease;
        }
        
        .epic-logo-container:hover::before {
          opacity: 1;
        }

        /* PREMIUM FLAME TEXT ANIMATION */
        .premium-flame-text {
          background: linear-gradient(
            to right, 
            #ef4444, /* Red */
            #f97316, /* Orange */
            #eab308, /* Yellow */
            #22c55e, /* Green */
            #3b82f6, /* Blue */
            #a855f7, /* Purple */
            #ec4899, /* Pink */
            #ef4444  /* Loop Red */
          );
          background-size: 200% auto;
          color: #000;
          background-clip: text;
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          animation: premium-shine 4s linear infinite;
          filter: drop-shadow(0 0 2px rgba(255, 255, 255, 0.1));
        }
        
        @keyframes premium-shine {
          to {
            background-position: 200% center;
          }
        }
        
        /* PREMIUM LOGO RING ROTATION */
        @keyframes ring-spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
        }
        .animate-ring-spin {
            animation: ring-spin 4s linear infinite;
        }
        
        /* LOGO ONE TIME ROTATION ON HOVER */
        @keyframes spin-once {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
        }
        /* Applied via group hover to the image */
        .group:hover .animate-spin-once-on-hover {
            animation: spin-once 0.8s cubic-bezier(0.4, 0, 0.2, 1) forwards;
        }

        /* RACING TEXT ANIMATION */
        @keyframes race-slide {
            0% { transform: translateY(-50%) translateX(150%) skewX(-20deg); opacity: 0; }
            10% { transform: translateY(-50%) translateX(0) skewX(-20deg); opacity: 1; }
            40% { transform: translateY(-50%) translateX(0) skewX(-20deg); opacity: 1; }
            50% { transform: translateY(-50%) translateX(-150%) skewX(20deg); opacity: 0; }
            100% { transform: translateY(-50%) translateX(-150%) skewX(20deg); opacity: 0; }
        }

        .racing-word {
            position: absolute;
            left: 0;
            top: 50%;
            width: 100%;
            transform: translateY(-50%) translateX(150%);
            opacity: 0;
            white-space: nowrap;
            font-weight: 900;
            font-style: italic;
            text-transform: uppercase;
            text-align: center;
        }
        
        .racing-sequence-1 { animation: race-slide 2s linear infinite; animation-delay: 0s; }
        .racing-sequence-2 { animation: race-slide 2s linear infinite; animation-delay: 0.5s; }
        .racing-sequence-3 { animation: race-slide 2s linear infinite; animation-delay: 1.0s; }
        .racing-sequence-4 { animation: race-slide 2s linear infinite; animation-delay: 1.5s; }
        
        .group:hover .racing-sequence-1,
        .group:hover .racing-sequence-2,
        .group:hover .racing-sequence-3,
        .group:hover .racing-sequence-4 {
            animation-play-state: running;
        }
      `}</style>

      <ParticlesBackground />

      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 transition-all duration-300 bg-white/70 dark:bg-slate-950/70 backdrop-blur-xl border-b border-slate-200/60 dark:border-white/5 supports-[backdrop-filter]:bg-white/50">
        <div className="max-w-7xl mx-auto px-6 sm:px-8">
          <div className="flex justify-between items-center h-20">
            {/* Logo Area */}
            <div className="flex items-center gap-4 cursor-pointer group select-none" onClick={onGetStarted}>
              
              <div className="relative w-14 h-14 flex items-center justify-center">
                 {/* The Rotating Rings (Visible on Hover) */}
                 <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500">
                    <svg className="w-full h-full animate-ring-spin" viewBox="0 0 100 100">
                       <defs>
                          <linearGradient id="premiumGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                             <stop offset="0%" stopColor="#6366f1" /> {/* Indigo */}
                             <stop offset="50%" stopColor="#ec4899" /> {/* Pink */}
                             <stop offset="100%" stopColor="#f59e0b" /> {/* Amber/Gold */}
                          </linearGradient>
                       </defs>
                       {/* Outer Ring with clear stroke caps */}
                       <circle cx="50" cy="50" r="48" fill="none" stroke="url(#premiumGradient)" strokeWidth="2" strokeLinecap="round" strokeDasharray="40 10 40 10" />
                    </svg>
                 </div>
                 
                 {/* Static Glow Background */}
                 <div className="absolute inset-0 bg-indigo-500 rounded-full opacity-0 group-hover:opacity-20 blur-md transition-opacity duration-500"></div>

                 {/* The Logo Image - Circular & Rotating Once on Hover */}
                 <div className="relative z-10 w-10 h-10 rounded-full overflow-hidden shadow-lg group-hover:scale-90 transition-transform duration-500">
                     <img 
                       src={LOGO_SRC} 
                       alt="Logo" 
                       className="w-full h-full object-cover animate-spin-once-on-hover" 
                     />
                 </div>
              </div>
              
              <div className="epic-logo-container relative h-10 w-32 overflow-hidden flex items-center justify-center">
                {/* Default Text - Moves up on hover */}
                <span className="epic-logo-text absolute transition-all duration-300 group-hover:-translate-y-[150%] group-hover:opacity-0 w-full text-center">HTWTH</span>
                
                {/* Racing Texts - Visible on hover */}
                <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 w-full h-full">
                     <span className="racing-word racing-sequence-1 text-red-500">EAT</span>
                     <span className="racing-word racing-sequence-2 text-green-500">HACK</span>
                     <span className="racing-word racing-sequence-3 text-blue-500">SLEEP</span>
                     <span className="racing-word racing-sequence-4 text-purple-500">REPEAT</span>
                </div>
              </div>
            </div>

            {/* Actions Area */}
            <div className="flex items-center gap-8">
              <SignInButton onClick={onSignIn} />
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <main className="pt-36 pb-16 sm:pt-44 sm:pb-24 lg:pb-32 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto relative z-10">
        <div className="text-center">
          <h1 className="text-4xl sm:text-5xl lg:text-7xl font-extrabold tracking-tight text-slate-900 dark:text-white mb-6">
            <span className="block premium-flame-text pb-2">
              Ethical Hackers
            </span>
          </h1>
          <p className="mt-6 max-w-3xl mx-auto text-lg sm:text-xl text-slate-600 dark:text-slate-300 leading-relaxed">
            Streamline your bug bounty workflow. Write professional reports with AI assistance, collaborate in real-time with a global community, and showcase your achievements in a stunning portfolio—all from a powerful, browser-based OS environment.
          </p>
          
          <div className="mt-12 flex flex-col sm:flex-row items-center justify-center gap-8">
            <RotatingTextButton onClick={onGetStarted} text="JOIN THE MISSION • " />
            <AboutMeButton onClick={() => setShowAdminProfile(true)} />
          </div>
        </div>

        {/* Hero Image */}
        <div className="mt-20 sm:mt-28 relative group">
          <div className="absolute -inset-1 bg-gradient-to-r from-indigo-500 to-pink-600 rounded-2xl blur opacity-20 group-hover:opacity-40 transition duration-1000 group-hover:duration-200"></div>
          <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl bg-slate-900 aspect-[16/9]">
            <img 
              src="https://images.unsplash.com/photo-1555949963-aa79dcee981c?q=80&w=2070&auto=format&fit=crop" 
              alt="App Dashboard Preview" 
              className="w-full h-full object-cover opacity-90 hover:opacity-100 transition-opacity duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent pointer-events-none"></div>
            <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-10 text-left">
              <p className="text-indigo-400 font-mono text-sm mb-2 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                System Status: Online
              </p>
              <h3 className="text-2xl sm:text-3xl font-bold text-white">Your Command Center Awaits</h3>
            </div>
          </div>
        </div>

        {/* Stats Section */}
        <div className="mt-32 mb-24">
            <h2 className="text-3xl font-bold text-center mb-16 text-slate-900 dark:text-white">Platform Growth</h2>
            <div className="flex flex-wrap justify-center gap-8 sm:gap-12">
                <StatsCard value="100+" label="Writeups" />
                <StatsCard value="500+" label="Hackers" />
                <StatsCard value="24/7" label="Live Chat" />
            </div>
        </div>

        {/* Extended Feature Grid */}
        <div className="mt-24 mb-16">
            <h2 className="text-3xl font-bold text-center mb-12 text-slate-900 dark:text-white">Platform Features</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {/* 1. Writeups */}
                <div className="p-8 rounded-3xl bg-white dark:bg-slate-900/50 border border-slate-100 dark:border-white/5 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col h-full">
                    <div className="w-14 h-14 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-2xl flex items-center justify-center mb-6">
                        <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                    </div>
                    <h3 className="text-xl font-bold mb-3 text-slate-900 dark:text-white">Smart Writeups</h3>
                    <p className="text-slate-500 dark:text-slate-400 leading-relaxed mb-4 flex-1">
                        Document vulnerabilities with precision using our powerful markdown editor. Leverage integrated AI to analyze your content, suggest severity ratings, and auto-tag your reports for better organization.
                    </p>
                    <div className="mt-auto">
                        <button 
                            onClick={onGetStarted}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 text-sm font-bold transition-all hover:scale-105 active:scale-95 cursor-pointer hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
                        >
                            AI Analysis Included <span className="text-lg leading-none">&rarr;</span>
                        </button>
                    </div>
                </div>

                {/* 2. Community */}
                <div className="p-8 rounded-3xl bg-white dark:bg-slate-900/50 border border-slate-100 dark:border-white/5 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col h-full">
                    <div className="w-14 h-14 bg-pink-50 dark:bg-pink-900/30 text-pink-600 dark:text-pink-400 rounded-2xl flex items-center justify-center mb-6">
                        <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                    </div>
                    <h3 className="text-xl font-bold mb-3 text-slate-900 dark:text-white">Live Community</h3>
                    <p className="text-slate-500 dark:text-slate-400 leading-relaxed mb-4 flex-1">
                        Connect with fellow researchers in real-time. Share insights, debug findings together, and build your network. See who's online and collaborate instantly.
                    </p>
                    <div className="mt-auto">
                        <button 
                            onClick={onGetStarted}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-pink-50 dark:bg-pink-900/30 text-pink-700 dark:text-pink-300 text-sm font-bold transition-all hover:scale-105 active:scale-95 cursor-pointer hover:bg-pink-100 dark:hover:bg-pink-900/50"
                        >
                            Real-time Chat <span className="text-lg leading-none">&rarr;</span>
                        </button>
                    </div>
                </div>

                {/* 3. Portfolio */}
                <div className="p-8 rounded-3xl bg-white dark:bg-slate-900/50 border border-slate-100 dark:border-white/5 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col h-full">
                    <div className="w-14 h-14 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center mb-6">
                        <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    </div>
                    <h3 className="text-xl font-bold mb-3 text-slate-900 dark:text-white">Pro Portfolio</h3>
                    <p className="text-slate-500 dark:text-slate-400 leading-relaxed mb-4 flex-1">
                        Your work speaks for itself. Create a stunning portfolio showcasing your experience, certifications, and best finds. Auto-generate a professional PDF CV with a single click.
                    </p>
                    <div className="mt-auto">
                        <button 
                            onClick={onGetStarted}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-sm font-bold transition-all hover:scale-105 active:scale-95 cursor-pointer hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                        >
                            Auto-CV Generator <span className="text-lg leading-none">&rarr;</span>
                        </button>
                    </div>
                </div>

                 {/* 4. Kali Linux */}
                 <div className="p-8 rounded-3xl bg-white dark:bg-slate-900/50 border border-slate-100 dark:border-white/5 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col h-full">
                    <div className="w-14 h-14 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-2xl flex items-center justify-center mb-6">
                        <KaliIcon className="w-7 h-7" />
                    </div>
                    <h3 className="text-xl font-bold mb-3 text-slate-900 dark:text-white">Kali Integration</h3>
                    <p className="text-slate-500 dark:text-slate-400 leading-relaxed mb-4 flex-1">
                        Seamlessly connect to your remote Kali Linux instance. Perform penetration testing, run scans, and execute scripts directly from your browser without leaving the ecosystem.
                    </p>
                     <div className="mt-auto">
                        <button 
                            onClick={onGetStarted}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-bold transition-all hover:scale-105 active:scale-95 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700"
                        >
                            VNC Support <span className="text-lg leading-none">&rarr;</span>
                        </button>
                    </div>
                </div>

                {/* 5. Security */}
                <div className="p-8 rounded-3xl bg-white dark:bg-slate-900/50 border border-slate-100 dark:border-white/5 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col h-full">
                    <div className="w-14 h-14 bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 rounded-2xl flex items-center justify-center mb-6">
                        <LockIcon className="w-7 h-7" />
                    </div>
                    <h3 className="text-xl font-bold mb-3 text-slate-900 dark:text-white">Bank-Grade Security</h3>
                    <p className="text-slate-500 dark:text-slate-400 leading-relaxed mb-4 flex-1">
                        Protect your research with advanced security features including Two-Factor Authentication (2FA), backup codes, and privacy modes to control who sees your data.
                    </p>
                    <div className="mt-auto">
                        <button 
                            onClick={onGetStarted}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300 text-sm font-bold transition-all hover:scale-105 active:scale-95 cursor-pointer hover:bg-orange-100 dark:hover:bg-orange-900/50"
                        >
                            2FA & Backups <span className="text-lg leading-none">&rarr;</span>
                        </button>
                    </div>
                </div>

                {/* 6. Resources */}
                <div className="p-8 rounded-3xl bg-white dark:bg-slate-900/50 border border-slate-100 dark:border-white/5 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col h-full">
                    <div className="w-14 h-14 bg-cyan-50 dark:bg-cyan-900/30 text-cyan-600 dark:text-cyan-400 rounded-2xl flex items-center justify-center mb-6">
                        <ResourcesIcon className="w-7 h-7" />
                    </div>
                    <h3 className="text-xl font-bold mb-3 text-slate-900 dark:text-white">Resource Hub</h3>
                    <p className="text-slate-500 dark:text-slate-400 leading-relaxed mb-4 flex-1">
                        Access a curated library of payloads, cheatsheets, and learning materials. Stay ahead of the curve with exclusive premium content and open-source tools.
                    </p>
                     <div className="mt-auto">
                        <button 
                            onClick={onGetStarted}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-50 dark:bg-cyan-900/30 text-cyan-700 dark:text-cyan-300 text-sm font-bold transition-all hover:scale-105 active:scale-95 cursor-pointer hover:bg-cyan-100 dark:hover:bg-cyan-900/50"
                        >
                            Premium Payloads <span className="text-lg leading-none">&rarr;</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
      </main>

      <Footer onAction={onSignIn} onShowCopyright={() => setShowCopyright(true)} />
      <SupportBot onSendAdminMessage={handleSendAdminMessage} />
      <CookieCard />
      
      {lightboxImage && <ImageLightbox imageUrl={lightboxImage} onClose={() => setLightboxImage(null)} />}

      {showAdminProfile && (
        <div className="fixed inset-0 z-[100] bg-white dark:bg-slate-950 animate-fade-in flex flex-col">
            <button 
                onClick={() => setShowAdminProfile(false)}
                className="absolute top-4 right-4 z-50 p-3 bg-black/10 dark:bg-white/10 rounded-full hover:bg-black/20 dark:hover:bg-white/20 transition-colors backdrop-blur-md group"
                title="Close Profile"
            >
               <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6 text-slate-800 dark:text-white group-hover:scale-110 transition-transform">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
               </svg>
            </button>

            <MyWorkPage 
                user={GUEST_VIEWER}
                allUsers={allUsers || []}
                writeups={[]}
                blogPosts={[]}
            />
        </div>
      )}

      {showCopyright && (
        <div className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-md flex items-center justify-center sm:p-4 animate-fade-in">
            <div className="bg-white dark:bg-slate-900 w-full h-full sm:h-[90vh] sm:max-w-4xl sm:rounded-2xl shadow-2xl relative flex flex-col overflow-hidden animate-slide-up border-0 sm:border border-slate-200 dark:border-slate-800">
                <div className="flex-1 overflow-hidden">
                    <CopyrightPage onClose={() => setShowCopyright(false)} />
                </div>
            </div>
        </div>
      )}
    </div>
  );
};

export default LandingPage;
