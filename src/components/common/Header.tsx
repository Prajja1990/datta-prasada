import { orderServiceTimingLines } from '../../services/serviceSchedule';
import { usePublicRestaurantProfile } from '../../services/publicRestaurantProfile';
import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { ChangePasswordModal } from '../auth/ChangePasswordModal';
import { 
  ShoppingBag, 
  Menu as MenuIcon, 
  X, 
  Languages, 
  Search, 
  Clock, 
  ChefHat, 
  ShieldCheck, 
  User, 
  LogOut,
  Flame,
  Key, MapPin, Phone, Leaf
} from 'lucide-react';

export const Header: React.FC = () => {
  const { language, toggleLanguage, t } = useLanguage();
  const { profile } = usePublicRestaurantProfile();
  const { itemCount } = useCart();
  const { user, isAuthenticated, logout } = useAuth();
  const location = useLocation();
  const headerRef = useRef<HTMLElement>(null);
  const [homeLogoScrolledPast, setHomeLogoScrolledPast] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const isActive = (path: string) => location.pathname === path;
  const staffPortal = user?.roles.some(role => role === 'SUPER_ADMIN' || role === 'ADMIN')
    ? '/admin'
    : user?.roles.includes('KITCHEN_STAFF') ? '/kitchen' : '/staff/orders';

  useEffect(() => {
    if (location.pathname !== '/') return;
    const welcome = document.getElementById('home-welcome-brand');
    const header = headerRef.current;
    if (!welcome || !header) return;
    let observer: IntersectionObserver | undefined;
    const update = () => {
      setHomeLogoScrolledPast(welcome.getBoundingClientRect().bottom <= 0);
    };
    const observe = () => {
      observer?.disconnect();
      update();
      observer = new IntersectionObserver(update, {
        rootMargin: '0px',
        threshold: 0,
      });
      observer.observe(welcome);
    };
    observe();
    const resize = new ResizeObserver(observe);
    resize.observe(header);
    resize.observe(welcome);
    return () => { observer?.disconnect(); resize.disconnect(); };
  }, [location.pathname]);

  const showHeaderLogo = location.pathname !== '/' || homeLogoScrolledPast;

  return (
    <header ref={headerRef} className={`${location.pathname === '/' ? `fixed inset-x-0 top-0 ${showHeaderLogo ? 'visible translate-y-0' : 'invisible -translate-y-full pointer-events-none'}` : 'sticky top-0'} z-40 bg-white/95 backdrop-blur-md border-b border-gold-200/60 shadow-sm transition-transform duration-200 motion-reduce:transition-none`}>
      {/* Top sacred banner */}
      <div className="bg-gradient-to-r from-temple-900 via-temple-800 to-temple-900 text-gold-300 text-[11px] font-medium py-1 px-4 text-center tracking-wide flex items-center justify-center gap-2 border-b border-gold-700/30">
        <span className="text-gold-400">॥ ಶ್ರೀ ಗುರುದೇವ ದತ್ತ ॥</span>
        <span className="hidden md:inline text-gold-500">•</span>
        <span className="hidden md:inline">{profile?.address}</span>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          {/* Brand Logo & Title */}
          <Link to="/" className="flex items-center gap-3 group">
            {/* Logo Emblem */}
            <div className="relative w-20 h-14 rounded-2xl bg-white overflow-hidden p-0.5 border-2 border-gold-400 shadow-traditional shrink-0 flex items-center justify-center">
              <img
                src={profile?.home_content.logo_url || undefined}
                alt={profile?.restaurant_name || 'Restaurant logo'}
                className="w-full h-full restaurant-logo"
              />
            </div>

            <div className="hidden [@media(min-width:400px)]:flex flex-col">
              <span className="font-serif font-black text-2xl tracking-tight text-temple-900 leading-none group-hover:text-gold-700 transition">
                {profile?.restaurant_name}
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1 lg:gap-2">
            <Link
              to="/"
              className={`px-3 py-2 rounded-lg text-sm font-semibold transition ${
                isActive('/') ? 'text-temple-700 bg-cream-100 font-bold' : 'text-stone-700 hover:text-temple-700 hover:bg-stone-50'
              }`}
            >
              {t.nav.home}
            </Link>

            <Link
              to="/menu"
              className={`px-3 py-2 rounded-lg text-sm font-semibold transition ${
                isActive('/menu') ? 'text-temple-700 bg-cream-100 font-bold' : 'text-stone-700 hover:text-temple-700 hover:bg-stone-50'
              }`}
            >
              {t.nav.menu}
            </Link>

            <Link
              to="/track"
              className={`px-3 py-2 rounded-lg text-sm font-semibold transition ${
                isActive('/track') ? 'text-temple-700 bg-cream-100 font-bold' : 'text-stone-700 hover:text-temple-700 hover:bg-stone-50'
              }`}
            >
              {t.nav.track}
            </Link>

            {/* Language Toggle Pill */}
            <button
              onClick={toggleLanguage}
              className="ml-2 flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-gold-300 bg-gold-50/80 hover:bg-gold-100 text-stone-800 text-xs font-bold transition shadow-xs"
              title="Switch language / ಭಾಷೆ ಬದಲಾಯಿಸಿ"
            >
              <Languages className="w-3.5 h-3.5 text-gold-700" />
              <span>{t.nav.language}</span>
            </button>

            {/* Shopping Cart Button */}
            <Link
              to="/cart"
              className="relative ml-2 flex items-center gap-2 px-4 py-2 rounded-full bg-temple-700 hover:bg-temple-800 text-white text-sm font-bold shadow-sm transition active:scale-95"
            >
              <ShoppingBag className="w-4 h-4 text-gold-300" />
              <span>{t.nav.cart}</span>
              {itemCount > 0 && (
                <span className="flex items-center justify-center w-5 h-5 text-xs font-extrabold bg-gold-500 text-temple-950 rounded-full">
                  {itemCount}
                </span>
              )}
            </Link>

            {/* Staff / Kitchen / Admin Link */}
            {isAuthenticated ? (
              <div className="flex items-center gap-2 ml-3 pl-3 border-l border-stone-200">
                <Link
                  to={staffPortal}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold"
                >
                  <ChefHat className="w-3.5 h-3.5 text-temple-700" />
                  <span>{user?.roles[0].replace('_', ' ')}</span>
                </Link>
                <button
                  onClick={() => setIsPasswordModalOpen(true)}
                  className="p-1.5 text-stone-500 hover:text-temple-700 rounded-lg hover:bg-stone-100 transition"
                  title="Change Password"
                >
                  <Key className="w-4 h-4 text-gold-600" />
                </button>
                <button
                  onClick={logout}
                  className="p-1.5 text-stone-500 hover:text-red-600 rounded-lg hover:bg-red-50 transition"
                  title="Logout"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/staff/login"
                className="ml-2 p-2 rounded-full text-stone-500 hover:text-temple-700 hover:bg-stone-100 transition"
                title="Restaurant Staff & Kitchen Login"
              >
                <ShieldCheck className="w-5 h-5" />
              </Link>
            )}
          </nav>

          {/* Mobile Right Icons */}
          <div className="flex md:hidden items-center gap-2">
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-gold-300 bg-gold-50 text-stone-800 text-xs font-bold"
            >
              <Languages className="w-3 h-3 text-gold-700" />
              <span>{language === 'en' ? 'ಕನ್ನಡ' : 'EN'}</span>
            </button>

            <Link
              to="/cart"
              className="relative p-2 rounded-full bg-temple-700 text-white shadow-sm"
            >
              <ShoppingBag className="w-5 h-5 text-gold-300" />
              {itemCount > 0 && (
                <span className="absolute -top-1 -right-1 flex items-center justify-center w-5 h-5 text-[10px] font-extrabold bg-gold-500 text-temple-950 rounded-full">
                  {itemCount}
                </span>
              )}
            </Link>

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg text-stone-700 hover:bg-stone-100"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <MenuIcon className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-stone-200 bg-white/98 backdrop-blur-lg px-4 pt-3 pb-6 space-y-2 shadow-xl animate-fadeIn">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center justify-between p-3 rounded-xl font-medium text-stone-800 hover:bg-cream-100"
          >
            <span>{t.nav.home}</span>
          </Link>
          <Link
            to="/menu"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center justify-between p-3 rounded-xl font-medium text-stone-800 hover:bg-cream-100"
          >
            <span>{t.nav.menu}</span>
          </Link>
          <Link
            to="/track"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center justify-between p-3 rounded-xl font-medium text-stone-800 hover:bg-cream-100"
          >
            <span>{t.nav.track}</span>
          </Link>

          <div className="border-t border-stone-200 pt-3 mt-2 space-y-2">
            {isAuthenticated ? (
              <>
                <Link
                  to={staffPortal}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 p-3 rounded-xl text-temple-900 font-semibold bg-stone-50 hover:bg-stone-100"
                >
                  <ChefHat className="w-4 h-4" />
                  <span>{user?.roles[0].replace('_', ' ')}</span>
                </Link>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setIsPasswordModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2 p-3 rounded-xl text-stone-800 font-semibold bg-gold-50 hover:bg-gold-100 text-xs border border-gold-200"
                >
                  <Key className="w-4 h-4 text-gold-700" />
                  <span>Change Password ({user?.roles[0].replace('_', ' ')})</span>
                </button>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2 p-3 rounded-xl text-red-600 font-semibold bg-red-50 hover:bg-red-100 text-xs"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <Link
                to="/staff/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 p-3 rounded-xl text-temple-700 font-semibold bg-stone-50 hover:bg-stone-100"
              >
                <ShieldCheck className="w-5 h-5" />
                <span>Staff & Kitchen Portal</span>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Password Change Modal for Authenticated User */}
      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />
    </header>
  );
};

export const Footer: React.FC = () => {
  const { profile } = usePublicRestaurantProfile();
  const { t, language } = useLanguage();

  return (
    <footer className="bg-gradient-to-b from-temple-900 to-[#05110d] text-cream-100 pt-7 sm:pt-9 pb-5 border-t-2 border-gold-600">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr] gap-6 lg:gap-10 pb-6 border-b border-temple-800/80">
          {/* Brand Info */}
          <div className="space-y-3 sm:col-span-2 lg:col-span-1">
            <div className="flex items-center gap-3">
              <div className="w-[78px] h-[52px] rounded-xl bg-white overflow-hidden p-0.5 border border-gold-400 shrink-0">
                <img
                  src={profile?.home_content.logo_url || undefined}
                  alt={profile?.restaurant_name || 'Restaurant logo'}
                  className="w-full h-full restaurant-logo"
                />
              </div>
              <span className="font-serif font-black text-2xl text-gold-400 tracking-wide">
                {profile?.restaurant_name}
              </span>
            </div>
            <p className="text-stone-300 text-sm leading-relaxed max-w-md">
              {profile?.home_content[language === 'kn' ? 'home_ourStoryP1_kn' : 'home_ourStoryP1']}
            </p>
            <div className="flex items-center gap-2 text-gold-300 text-xs font-semibold">
              <Leaf aria-hidden="true" className="size-4 shrink-0 text-green-400" />
              <span>100% Pure Vegetarian Traditional Tumkur Delicacies</span>
            </div>
          </div>

          <div id="service-hours" className="space-y-2 scroll-mt-32">
            <h4 className="flex items-center gap-2 font-serif font-bold text-lg text-gold-400">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gold-400 text-temple-900"><Clock aria-hidden="true" size={21} strokeWidth={2.25} /></span>
              {language === 'kn' ? 'ಸೇವಾ ಸಮಯ' : 'Service Timings'}
            </h4>
            <p className="pl-11 whitespace-pre-line text-sm leading-6 text-stone-200">{orderServiceTimingLines(profile?.opening_hours)}</p>
          </div>

          <div className="space-y-2">
            <h4 className="flex items-center gap-2 font-serif font-bold text-lg text-gold-400">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gold-400 text-temple-900"><MapPin aria-hidden="true" size={21} strokeWidth={2.25} /></span>
              {language === 'kn' ? 'ನಮ್ಮ ವಿಳಾಸ' : 'Visit Us'}
            </h4>
            <p className="pl-11 text-sm leading-6 text-stone-200">{profile?.address}</p>
            {profile?.phone && (
              <a href={`tel:${profile.phone.replace(/[^+0-9]/g, '')}`} className="ml-11 inline-flex items-center gap-2 py-1 text-sm font-semibold text-gold-300 hover:underline">
                <Phone aria-hidden="true" className="size-5" />{profile.phone}
              </a>
            )}
          </div>
        </div>
        {/* Bottom Credits */}
        <div className="pt-4 text-center text-xs leading-5 text-stone-300">
          <p>© {new Date().getFullYear()} {profile?.restaurant_name}. All Rights Reserved. ॥ ಶ್ರೀ ಗುರುದೇವ ದತ್ತ ॥</p>
        </div>
      </div>
    </footer>
  );
};
