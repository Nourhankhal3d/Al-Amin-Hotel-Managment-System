import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Clock,
  Search,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  CheckCheck,
  User,
  Settings,
  LogOut,
  Bed,
  Users,
  FileText,
} from 'lucide-react';
import { getAuthSession, clearAuthSession } from '../../core/auth/authManager';
import { logoutRequest } from '../../features/auth/services/auth.api';
import { ROUTES } from '../../core/constants/routes';
import { useLanguage } from '../../core/i18n/useLanguage';
import { useTheme } from '../../core/theme/useTheme';
import { formatClock } from '../../utils/format';
import { Avatar } from '../../components/ui/Avatar';
import { request } from '../../core/api/apiClient';
import './ManagerTopbar.css';

export interface ManagerTopbarProps {
  onLanguageChange?: (language: 'ar' | 'en') => void;
}

interface SearchResultItem {
  id: string;
  type: 'room' | 'staff' | 'shift';
  title: string;
  subtitle: string;
  link: string;
}

interface ApiNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  ref_type: string | null;
  ref_id: string | null;
  is_read: boolean;
  created_at: string;
}

export function ManagerTopbar({ onLanguageChange }: ManagerTopbarProps): React.ReactElement {
  const navigate = useNavigate();
  const [now, setNow] = useState(() => new Date());
  const { language, setLanguage, t } = useLanguage();
  const { effectiveTheme, toggleTheme } = useTheme();
  const session = getAuthSession();

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  // Notification state
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const notificationsWrapRef = useRef<HTMLDivElement>(null);

  // User menu state
  const [showUserMenu, setShowUserMenu] = useState(false);
  const userMenuWrapRef = useRef<HTMLDivElement>(null);

  const staffName =
    session?.staffName && session.staffName !== 'مدير الفندق'
      ? session.staffName
      : t('manager.shell.topbar.userName');
  const roleSubtitle = t('manager.shell.topbar.userRole');
  const avatarLetter = t('manager.shell.topbar.userAvatar');

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Fetch real notifications from database
  const loadNotifications = async () => {
    try {
      const res = await request<{ data: ApiNotification[]; meta: { unread_count: number } }>(
        '/manager/notifications',
        { params: { limit: 10 } }
      );
      if (res && res.data) {
        setNotifications(res.data);
        setUnreadCount(res.meta?.unread_count ?? res.data.filter((n) => !n.is_read).length);
      }
    } catch {
      // Non-blocking
    }
  };

  useEffect(() => {
    loadNotifications();
    const interval = window.setInterval(loadNotifications, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  // Debounced search query across rooms, staff, shift reports
  useEffect(() => {
    const cleanQ = searchQuery.trim();
    if (cleanQ.length < 2) {
      setSearchResults([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      try {
        const res = await request<{
          data: {
            rooms?: Array<{ id: string; room_number: string; floor: number; room_type_name: string }>;
            staff?: Array<{ id: string; full_name: string; staff_type: string; department?: string }>;
            shift_reports?: Array<{ report_id: string; shift_type: string; business_date: string; staff_name: string }>;
          };
        }>('/manager/search', {
          params: { q: cleanQ },
        });

        const items: SearchResultItem[] = [];
        const raw = res?.data || {};

        (raw.rooms || []).forEach((r) => {
          items.push({
            id: `room-${r.id}`,
            type: 'room',
            title: `غرفة ${r.room_number}`,
            subtitle: `${r.room_type_name} • الطابق ${r.floor}`,
            link: `${ROUTES.managerRooms}?id=${r.id}&floor=${r.floor}`,
          });
        });

        (raw.staff || []).forEach((s) => {
          items.push({
            id: `staff-${s.id}`,
            type: 'staff',
            title: s.full_name,
            subtitle: `${s.staff_type}${s.department ? ` • ${s.department}` : ''}`,
            link: `${ROUTES.managerEmployees}?q=${encodeURIComponent(s.full_name)}`,
          });
        });

        (raw.shift_reports || []).forEach((sh) => {
          items.push({
            id: `shift-${sh.report_id}`,
            type: 'shift',
            title: `تقرير وردية ${sh.shift_type}`,
            subtitle: `${sh.business_date} • ${sh.staff_name}`,
            link: `${ROUTES.managerShifts}?review=${sh.report_id}`,
          });
        });

        setSearchResults(items);
      } catch {
        setSearchResults([]);
      }
    }, 200);

    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Click outside listener for all dropdowns
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (searchWrapRef.current && !searchWrapRef.current.contains(target)) {
        setShowDropdown(false);
      }
      if (notificationsWrapRef.current && !notificationsWrapRef.current.contains(target)) {
        setShowNotifications(false);
      }
      if (userMenuWrapRef.current && !userMenuWrapRef.current.contains(target)) {
        setShowUserMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  function handleToggleLanguage() {
    const nextLang = language === 'ar' ? 'en' : 'ar';
    if (onLanguageChange) {
      onLanguageChange(nextLang);
    } else {
      setLanguage(nextLang);
    }
  }

  async function handleLogout() {
    try {
      await logoutRequest();
    } catch {
      // Proceed with local cleanup regardless
    }
    clearAuthSession();
    navigate(ROUTES.login, { replace: true });
  }

  async function handleMarkAllRead() {
    try {
      await request('/manager/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // Non-blocking
    }
  }

  async function handleNotificationClick(item: ApiNotification) {
    if (!item.is_read) {
      try {
        await request(`/manager/notifications/${item.id}/read`, { method: 'PATCH' });
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch {
        // Non-blocking
      }
    }
    setShowNotifications(false);

    // Route to appropriate page based on notification type / ref
    const refType = (item.ref_type || item.type || '').toLowerCase();
    if (refType.includes('approval') || refType.includes('refund')) {
      navigate(ROUTES.managerRefunds);
    } else if (refType.includes('maintenance')) {
      navigate(ROUTES.managerMaintenance);
    } else if (refType.includes('leave')) {
      navigate(ROUTES.managerEmployees);
    } else if (refType.includes('shift')) {
      navigate(ROUTES.managerShifts);
    } else if (refType.includes('password')) {
      navigate(ROUTES.managerPasswordRequests);
    } else {
      navigate(ROUTES.managerDashboard);
    }
  }

  return (
    <header className="manager-topbar">
      <div className="manager-topbar__search-wrap" ref={searchWrapRef}>
        <Search className="manager-topbar__search-icon" aria-hidden="true" />
        <input
          type="search"
          className="manager-topbar__search-input"
          placeholder={t('manager.shell.topbar.searchPlaceholder')}
          aria-label={t('manager.shell.topbar.searchPlaceholder')}
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setShowDropdown(true);
          }}
          onFocus={() => setShowDropdown(true)}
        />
        <kbd className="manager-topbar__shortcut">{t('manager.shell.topbar.searchShortcut')}</kbd>

        {showDropdown && searchResults.length > 0 && (
          <ul className="manager-topbar__search-results" role="listbox">
            {searchResults.map((item) => (
              <li
                key={item.id}
                className="manager-topbar__search-item"
                role="option"
                aria-selected={false}
                onClick={() => {
                  setShowDropdown(false);
                  setSearchQuery('');
                  navigate(item.link);
                }}
              >
                <div className="manager-topbar__search-item-header">
                  {item.type === 'room' && <Bed size={13} className="manager-topbar__search-item-icon" />}
                  {item.type === 'staff' && <Users size={13} className="manager-topbar__search-item-icon" />}
                  {item.type === 'shift' && <FileText size={13} className="manager-topbar__search-item-icon" />}
                  <strong className="manager-topbar__search-item-title">{item.title}</strong>
                </div>
                <span className="manager-topbar__search-item-sub">{item.subtitle}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="manager-topbar__actions">
        <div className="manager-topbar__time" aria-label={formatClock(now, language)}>
          <Clock className="manager-topbar__time-icon" aria-hidden="true" />
          <span className="manager-topbar__time-text">{formatClock(now, language)}</span>
        </div>

        <button
          type="button"
          className="manager-topbar__btn manager-topbar__theme-btn"
          onClick={toggleTheme}
          aria-label={
            effectiveTheme === 'dark'
              ? t('manager.shell.topbar.themeLight') || 'Switch to light mode'
              : t('manager.shell.topbar.themeDark') || 'Switch to dark mode'
          }
          title={
            effectiveTheme === 'dark'
              ? t('manager.shell.topbar.themeLight') || 'الوضع الفاتح'
              : t('manager.shell.topbar.themeDark') || 'الوضع الداكن'
          }
        >
          {effectiveTheme === 'dark' ? (
            <Sun className="manager-topbar__theme-icon" aria-hidden="true" />
          ) : (
            <Moon className="manager-topbar__theme-icon" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          className="manager-topbar__btn manager-topbar__lang-btn"
          onClick={handleToggleLanguage}
          aria-label={t('manager.shell.topbar.languageToggle') || 'Toggle language'}
        >
          {language === 'ar' ? 'EN' : 'العربية'}
        </button>

        {/* Notifications Popover */}
        <div className="manager-topbar__notifications-wrap" ref={notificationsWrapRef}>
          <button
            type="button"
            className="manager-topbar__btn manager-topbar__bell-btn"
            aria-label={t('manager.shell.topbar.notifications') || 'Notifications'}
            onClick={() => {
              setShowNotifications((prev) => !prev);
              setShowUserMenu(false);
            }}
          >
            <Bell className="manager-topbar__bell-icon" aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="manager-topbar__bell-badge">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="manager-topbar__notifications-dropdown">
              <div className="manager-topbar__notifications-header">
                <div className="manager-topbar__notifications-title-row">
                  <h4 className="manager-topbar__notifications-title">
                    {language === 'ar' ? 'الإشعارات' : 'Notifications'}
                  </h4>
                  {unreadCount > 0 && (
                    <span className="manager-topbar__notifications-count-pill">
                      {unreadCount} {language === 'ar' ? 'جديد' : 'new'}
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    className="manager-topbar__notifications-mark-all"
                    onClick={handleMarkAllRead}
                  >
                    <CheckCheck size={14} />
                    <span>{language === 'ar' ? 'تحديد الكل كمقروء' : 'Mark all read'}</span>
                  </button>
                )}
              </div>

              <div className="manager-topbar__notifications-list">
                {notifications.length === 0 ? (
                  <div className="manager-topbar__notifications-empty">
                    <Bell size={24} className="manager-topbar__notifications-empty-icon" />
                    <p>{language === 'ar' ? 'لا توجد إشعارات حالياً' : 'No notifications yet'}</p>
                  </div>
                ) : (
                  notifications.map((item) => (
                    <div
                      key={item.id}
                      className={`manager-topbar__notification-item ${
                        !item.is_read ? 'manager-topbar__notification-item--unread' : ''
                      }`}
                      onClick={() => handleNotificationClick(item)}
                    >
                      <div className="manager-topbar__notification-content">
                        <strong className="manager-topbar__notification-title">
                          {item.title}
                        </strong>
                        <p className="manager-topbar__notification-desc">{item.message}</p>
                        <span className="manager-topbar__notification-time">
                          {new Date(item.created_at).toLocaleTimeString(
                            language === 'ar' ? 'ar-EG' : 'en-US',
                            { hour: '2-digit', minute: '2-digit' }
                          )}
                        </span>
                      </div>
                      {!item.is_read && <span className="manager-topbar__notification-dot" />}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Chip & Dropdown Menu */}
        <div className="manager-topbar__user-menu-wrap" ref={userMenuWrapRef}>
          <div
            className="manager-topbar__user-chip"
            onClick={() => {
              setShowUserMenu((prev) => !prev);
              setShowNotifications(false);
            }}
          >
            <Avatar
              letter={avatarLetter}
              size="md"
              variant="primary"
              className="manager-topbar__avatar"
            />
            <div className="manager-topbar__user-info">
              <strong className="manager-topbar__user-name">{staffName}</strong>
              <span className="manager-topbar__user-role">{roleSubtitle}</span>
            </div>
            {language === 'ar' ? (
              <ChevronLeft className="manager-topbar__chevron" aria-hidden="true" />
            ) : (
              <ChevronRight className="manager-topbar__chevron" aria-hidden="true" />
            )}
          </div>

          {showUserMenu && (
            <div className="manager-topbar__user-dropdown">
              <button
                type="button"
                className="manager-topbar__user-dropdown-item"
                onClick={() => {
                  setShowUserMenu(false);
                  navigate(ROUTES.managerProfile);
                }}
              >
                <User size={15} />
                <span>{language === 'ar' ? 'الملف الشخصي' : 'Profile'}</span>
              </button>
              <button
                type="button"
                className="manager-topbar__user-dropdown-item"
                onClick={() => {
                  setShowUserMenu(false);
                  navigate(ROUTES.managerSettings);
                }}
              >
                <Settings size={15} />
                <span>{language === 'ar' ? 'إعدادات الفندق' : 'Hotel Settings'}</span>
              </button>
              <div className="manager-topbar__user-dropdown-divider" />
              <button
                type="button"
                className="manager-topbar__user-dropdown-item manager-topbar__user-dropdown-item--danger"
                onClick={() => {
                  setShowUserMenu(false);
                  handleLogout();
                }}
              >
                <LogOut size={15} />
                <span>{t('manager.shell.logout')}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
