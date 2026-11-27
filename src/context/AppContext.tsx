import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react';
import { AppState } from 'react-native';
import {
  ContactWithDetails,
  CreateContactInput,
  GiftStatus,
  GiftTagType,
  PendingNotification,
  ScreenType,
  ThemeMode,
  UpdateContactInput,
} from '../types/index';
import {
  initDatabase,
  getAllContactsSortedByUpcoming,
  getContactById,
  createContact,
  updateContact,
  deleteContact as dbDeleteContact,
  updateGiftStatus,
  addGiftTag,
  removeGiftTag,
  addGiftHistory,
  deleteGiftHistory,
  exportFullDatabaseJSON,
  importFullDatabaseJSON,
  batchImportCalendarCandidates,
  seedDummyData,
  clearAllData,
  getAppSetting,
  setAppSetting,
} from '../database';
import { getRealTodayDate, shiftDateByDays } from '../services/dateService';
import { notificationService } from '../services/notificationService';
import {
  scheduleContactNotifications,
  syncAllContactsNotifications,
  cancelContactNotifications,
  onGiftStatusChanged,
  setOnNotificationTriggeredListener,
  requestNotificationPermissions,
  scheduleRealAlarmTest,
  RealAlarmTestResult,
} from '../services/notificationScheduler';
import {
  getLastNativeError,
  getNotificationEngineName,
  getPermissionsAsync,
  getSystemDiagnosticsAsync,
  NotificationEngineName,
  OSIFSystemDiagnostics,
} from '../services/safeNotifications';
import { getThemeColors, ThemeColors } from '../ui/theme';
import { isGiftTracked } from '../utils/giftHelpers';
import { Language, TranslationKey, t as translate } from '../utils/i18n';
import { refreshAppWidget } from '../widgets/widgetTaskHandler';

export interface NotificationDiagnostics {
  engineName: NotificationEngineName;
  permissionStatus: string;
  lastError: string | null;
  native: OSIFSystemDiagnostics | null;
}

const GIFT_ORDER: GiftStatus[] = ['not_started', 'searching', 'ready'];

/** 'YYYY-MM-DD' -> yerel gece yarısı Date */
const parseLocalDate = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

const areNativeDiagnosticsEqual = (
  a: OSIFSystemDiagnostics | null,
  b: OSIFSystemDiagnostics | null
): boolean => {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.manufacturer === b.manufacturer &&
    a.brand === b.brand &&
    a.model === b.model &&
    a.sdkInt === b.sdkInt &&
    a.isXiaomiFamily === b.isXiaomiFamily &&
    a.notificationsEnabled === b.notificationsEnabled &&
    a.canScheduleExactAlarms === b.canScheduleExactAlarms &&
    a.isIgnoringBatteryOptimizations === b.isIgnoringBatteryOptimizations &&
    a.channelId === b.channelId &&
    a.channelImportance === b.channelImportance &&
    a.nativeAlarmCount === b.nativeAlarmCount
  );
};

export interface PreferencesContextType {
  themeMode: ThemeMode;
  colors: ThemeColors;
  language: Language;
  isDevMode: boolean;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  setThemeMode: (mode: ThemeMode) => void;
  setLanguage: (lang: Language) => Promise<void>;
  toggleDevMode: () => Promise<boolean>;
}

export interface NavigationActionsContextType {
  navigateTo: (screen: ScreenType, contactId?: string) => void;
  selectContact: (contactId: string | null) => void;
}

export interface ScreenNavigationContextType extends NavigationActionsContextType {
  activeScreen: ScreenType;
  selectedContactId: string | null;
}

export interface ContactsContextType {
  contacts: ContactWithDetails[];
  sortedContacts: ContactWithDetails[];
  currentSystemDate: string;
  isMockActive: boolean;
  isReady: boolean;
  dbError: string | null;
  retryLoad: () => Promise<void>;
  setGiftStatus: (contactId: string, status: GiftStatus) => Promise<void>;
  cycleGiftStatus: (contactId: string) => Promise<void>;
  addContact: (input: CreateContactInput) => Promise<void>;
  updateContactFull: (contactId: string, data: UpdateContactInput) => Promise<void>;
  deleteContact: (contactId: string) => Promise<void>;
  updateContactSizes: (contactId: string, clothing: string, shoes: string) => Promise<void>;
  addTag: (contactId: string, type: GiftTagType, title: string, url?: string | null) => Promise<void>;
  removeTag: (tagId: string) => Promise<void>;
  addGiftHistoryItem: (contactId: string, year: number, title: string, price?: number | null, notes?: string | null) => Promise<void>;
  deleteGiftHistoryItem: (id: string) => Promise<void>;
  exportDataJSON: () => Promise<string>;
  importDataJSON: (json: string) => Promise<{ contactsCount: number }>;
  importCalendarContacts: (
    candidates: {
      id: string;
      name: string;
      birthMonth: number;
      birthDay: number;
      birthYear: number | null;
      isAlreadyInDb: boolean;
      existingContactId?: string;
      selectedPriorityTier: import('../types/index').PriorityTier;
    }[]
  ) => Promise<{ insertedCount: number; updatedCount: number; affectedIds: string[] }>;
  setMockDate: (newDate: string) => void;
  resetMockDate: () => void;
  shiftDate: (days: number) => void;
  resetDatabase: () => Promise<void>;
  seedDatabase: () => Promise<void>;
}

export interface NotificationsContextType {
  pendingNotifications: PendingNotification[];
  lastTriggeredAlert: string | null;
  notificationDiagnostics: NotificationDiagnostics;
  triggerTestNotifications: (delaySeconds?: number) => void;
  refreshPendingNotifications: () => Promise<void>;
  refreshNotificationDiagnostics: () => Promise<void>;
  requestNotificationPermission: () => Promise<boolean>;
  runRealAlarmTest: (delaySeconds?: number) => Promise<RealAlarmTestResult>;
  resyncAllNotifications: () => Promise<void>;
  cancelNotification: (id: string) => Promise<void>;
  clearAllNotifications: () => Promise<void>;
}

interface AppContextType {
  contacts: ContactWithDetails[];
  sortedContacts: ContactWithDetails[];
  selectedContact: ContactWithDetails | null;
  selectedContactId: string | null;
  activeScreen: ScreenType;
  currentSystemDate: string;
  isMockActive: boolean;
  themeMode: ThemeMode;
  language: Language;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  isDevMode: boolean;
  isReady: boolean;
  dbError: string | null;
  retryLoad: () => Promise<void>;
  pendingNotifications: PendingNotification[];
  lastTriggeredAlert: string | null;

  navigateTo: (screen: ScreenType, contactId?: string) => void;
  selectContact: (contactId: string | null) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setLanguage: (lang: Language) => Promise<void>;
  toggleDevMode: () => Promise<boolean>;

  // Kişi & Hediye işlemleri (SQLite)
  setGiftStatus: (contactId: string, status: GiftStatus) => Promise<void>;
  cycleGiftStatus: (contactId: string) => Promise<void>;
  addContact: (input: CreateContactInput) => Promise<void>;
  updateContactFull: (contactId: string, data: UpdateContactInput) => Promise<void>;
  deleteContact: (contactId: string) => Promise<void>;
  updateContactSizes: (contactId: string, clothing: string, shoes: string) => Promise<void>;
  addTag: (contactId: string, type: GiftTagType, title: string, url?: string | null) => Promise<void>;
  removeTag: (tagId: string) => Promise<void>;

  // Geçmiş Hediyeler
  addGiftHistoryItem: (contactId: string, year: number, title: string, price?: number | null, notes?: string | null) => Promise<void>;
  deleteGiftHistoryItem: (id: string) => Promise<void>;

  // Yedekleme (Backup & Restore)
  exportDataJSON: () => Promise<string>;
  importDataJSON: (json: string) => Promise<{ contactsCount: number }>;
  importCalendarContacts: (
    candidates: {
      id: string;
      name: string;
      birthMonth: number;
      birthDay: number;
      birthYear: number | null;
      isAlreadyInDb: boolean;
      existingContactId?: string;
      selectedPriorityTier: import('../types/index').PriorityTier;
    }[]
  ) => Promise<{ insertedCount: number; updatedCount: number; affectedIds: string[] }>;

  // Mock Date (Zaman Yolculuğu)
  setMockDate: (newDate: string) => void;
  resetMockDate: () => void;
  shiftDate: (days: number) => void;

  // Veritabanı müdahalesi
  resetDatabase: () => Promise<void>;
  seedDatabase: () => Promise<void>;

  // Bildirimler
  notificationDiagnostics: NotificationDiagnostics;
  triggerTestNotifications: (delaySeconds?: number) => void;
  refreshPendingNotifications: () => Promise<void>;
  refreshNotificationDiagnostics: () => Promise<void>;
  requestNotificationPermission: () => Promise<boolean>;
  runRealAlarmTest: (delaySeconds?: number) => Promise<RealAlarmTestResult>;
  resyncAllNotifications: () => Promise<void>;
  cancelNotification: (id: string) => Promise<void>;
  clearAllNotifications: () => Promise<void>;
}

const PreferencesContext = createContext<PreferencesContextType | undefined>(undefined);
const NavigationActionsContext = createContext<NavigationActionsContextType | undefined>(undefined);
const ScreenNavigationContext = createContext<ScreenNavigationContextType | undefined>(undefined);
const SelectedContactIdContext = createContext<string | null | undefined>(undefined);
const ContactsContext = createContext<ContactsContextType | undefined>(undefined);
const NotificationsContext = createContext<NotificationsContextType | undefined>(undefined);
const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [contacts, setContacts] = useState<ContactWithDetails[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [activeScreen, setActiveScreen] = useState<ScreenType>('dashboard');
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');
  const [language, setLanguageState] = useState<Language>('tr');
  const [isDevMode, setIsDevMode] = useState<boolean>(false);

  const [systemDate, setSystemDateState] = useState<string>(getRealTodayDate());
  const [isMockActive, setIsMockActive] = useState<boolean>(false);

  const [pendingNotifications, setPendingNotifications] = useState<PendingNotification[]>([]);
  const [lastTriggeredAlert, setLastTriggeredAlert] = useState<string | null>(null);
  const [notificationDiagnostics, setNotificationDiagnostics] = useState<NotificationDiagnostics>({
    engineName: getNotificationEngineName(),
    permissionStatus: 'undetermined',
    lastError: null,
    native: null,
  });

  const requestId = useRef(0);
  const systemDateRef = useRef(systemDate);
  systemDateRef.current = systemDate;
  const isMockActiveRef = useRef(isMockActive);
  isMockActiveRef.current = isMockActive;
  const contactsRef = useRef(contacts);
  contactsRef.current = contacts;
  const selectedContactIdRef = useRef(selectedContactId);
  selectedContactIdRef.current = selectedContactId;
  const languageRef = useRef(language);
  languageRef.current = language;
  const isDevModeRef = useRef(isDevMode);
  isDevModeRef.current = isDevMode;
  const lastLoadedDateRef = useRef<string | null>(null);
  const dbErrorRef = useRef<string | null>(dbError);
  dbErrorRef.current = dbError;
  const isReadyRef = useRef<boolean>(isReady);
  isReadyRef.current = isReady;
  const isBootstrappingRef = useRef<boolean>(false);

  const fetchAndSetContacts = useCallback(async (): Promise<ContactWithDetails[] | null> => {
    const id = ++requestId.current;
    try {
      const targetDate = systemDateRef.current;
      const list = await getAllContactsSortedByUpcoming(parseLocalDate(targetDate));
      if (id === requestId.current) {
        contactsRef.current = list;
        setContacts(list);
        dbErrorRef.current = null;
        setDbError(null);
        lastLoadedDateRef.current = targetDate;
        refreshAppWidget(list).catch(() => {});
      }
      return list;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      dbErrorRef.current = message;
      setDbError(message);
      return null;
    }
  }, []);

  const reload = useCallback(async () => {
    await fetchAndSetContacts();
  }, [fetchAndSetContacts]);

  const refreshPendingNotifications = useCallback(async () => {
    const list = await notificationService.getAllPendingNotifications();
    setPendingNotifications((prev) => {
      if (prev.length === 0 && list.length === 0) return prev;
      return [...list];
    });
  }, []);

  const refreshNotificationDiagnostics = useCallback(async () => {
    try {
      const [perm, nativeDiag] = await Promise.all([
        getPermissionsAsync().catch(() => ({ status: 'denied', granted: false })),
        getSystemDiagnosticsAsync().catch(() => null),
      ]);
      const next: NotificationDiagnostics = {
        engineName: getNotificationEngineName(),
        permissionStatus: nativeDiag
          ? (nativeDiag.notificationsEnabled ? 'granted' : 'denied')
          : (perm?.status || 'denied'),
        lastError: getLastNativeError(),
        native: nativeDiag,
      };
      setNotificationDiagnostics((prev) => {
        if (
          prev.engineName === next.engineName &&
          prev.permissionStatus === next.permissionStatus &&
          prev.lastError === next.lastError &&
          areNativeDiagnosticsEqual(prev.native, next.native)
        ) {
          return prev;
        }
        return next;
      });
    } catch {}
  }, []);

  const reloadAndSyncNotifications = useCallback(async () => {
    const freshContacts = await fetchAndSetContacts();
    if (freshContacts === null) {
      return;
    }
    try {
      await syncAllContactsNotifications(freshContacts);
      await refreshPendingNotifications();
      await refreshNotificationDiagnostics();
    } catch (err) {
      console.warn('Bildirim senkronizasyon uyarısı:', err);
      await refreshNotificationDiagnostics();
    }
  }, [fetchAndSetContacts, refreshPendingNotifications, refreshNotificationDiagnostics]);

  // Ön planda tetiklenen planlı bildirimleri dinle
  useEffect(() => {
    setOnNotificationTriggeredListener((event) => {
      setLastTriggeredAlert(`İletildi: "${event.title}" — ${event.body}`);
      refreshPendingNotifications().catch(() => {});
      refreshNotificationDiagnostics().catch(() => {});
    });
    return () => {
      setOnNotificationTriggeredListener(null);
    };
  }, [refreshPendingNotifications, refreshNotificationDiagnostics]);

  // Açılış: şemayı hazırla, ayarları yükle, izin iste ve bildirimleri senkronize et
  const bootstrapApp = useCallback(async () => {
    if (isBootstrappingRef.current) return;
    isBootstrappingRef.current = true;
    try {
      await initDatabase();
      const savedTheme = await getAppSetting('themeMode');
      if (savedTheme === 'light' || savedTheme === 'dark') {
        setThemeMode(savedTheme);
      }
      const savedLang = await getAppSetting('language');
      if (savedLang === 'tr' || savedLang === 'en') {
        languageRef.current = savedLang;
        setLanguageState(savedLang);
      }
      const savedDevMode = await getAppSetting('dev_mode_easter_egg');
      if (savedDevMode === '1') {
        isDevModeRef.current = true;
        setIsDevMode(true);
      }
      const initialContacts = await fetchAndSetContacts();
      if (initialContacts !== null) {
        isReadyRef.current = true;
        setIsReady(true);

        // Kişi sayısı 0 olsa bile açılışta bildirim izni ve kanalı hazırla
        await requestNotificationPermissions().catch(() => false);
        await syncAllContactsNotifications(initialContacts).catch((err) =>
          console.warn('Başlangıç bildirim senkronizasyon uyarısı:', err)
        );
        await refreshPendingNotifications();
        await refreshNotificationDiagnostics();
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      dbErrorRef.current = message;
      setDbError(message);
    } finally {
      isBootstrappingRef.current = false;
    }
  }, [fetchAndSetContacts, refreshPendingNotifications, refreshNotificationDiagnostics]);

  useEffect(() => {
    bootstrapApp();
  }, [bootstrapApp]);

  const retryLoad = useCallback(async () => {
    if (!isReadyRef.current) {
      await bootstrapApp();
    } else {
      await fetchAndSetContacts();
    }
  }, [bootstrapApp, fetchAndSetContacts]);

  // Uygulama öne geldiğinde hata varsa yeniden dene, gün değiştiyse güncelle
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      if (dbErrorRef.current !== null || !isReadyRef.current) {
        retryLoad().catch(() => {});
      }
      if (!isMockActiveRef.current) {
        const realToday = getRealTodayDate();
        if (realToday !== systemDateRef.current) {
          systemDateRef.current = realToday;
          setSystemDateState(realToday);
          fetchAndSetContacts()
            .then((fresh) => {
              if (fresh !== null) {
                return syncAllContactsNotifications(fresh);
              }
              return undefined;
            })
            .then(() => refreshPendingNotifications())
            .then(() => refreshNotificationDiagnostics())
            .catch(() => {});
          return;
        }
      }
      refreshPendingNotifications().catch(() => {});
      refreshNotificationDiagnostics().catch(() => {});
    });
    return () => subscription.remove();
  }, [fetchAndSetContacts, refreshPendingNotifications, refreshNotificationDiagnostics, retryLoad]);

  const handleSetThemeMode = useCallback((mode: ThemeMode) => {
    setThemeMode(mode);
    setAppSetting('themeMode', mode).catch(() => {});
  }, []);

  const handleSetLanguage = useCallback(async (lang: Language) => {
    languageRef.current = lang;
    setLanguageState(lang);
    await setAppSetting('language', lang);
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) => {
      return translate(key, language, params);
    },
    [language]
  );

  const toggleDevMode = useCallback(async (): Promise<boolean> => {
    const next = !isDevModeRef.current;
    isDevModeRef.current = next;
    setIsDevMode(next);
    await setAppSetting('dev_mode_easter_egg', next ? '1' : '0');
    return next;
  }, []);

  useEffect(() => {
    if (isReady && lastLoadedDateRef.current !== systemDate) {
      reload();
    }
  }, [systemDate, isReady, reload]);

  useEffect(() => {
    refreshPendingNotifications();
  }, [refreshPendingNotifications]);

  const selectContact = useCallback((contactId: string | null) => {
    selectedContactIdRef.current = contactId;
    setSelectedContactId(contactId);
  }, []);

  const navigateTo = useCallback((screen: ScreenType, contactId?: string) => {
    if (contactId !== undefined) {
      selectedContactIdRef.current = contactId;
      setSelectedContactId(contactId);
    }
    setActiveScreen(screen);
  }, []);

  const setGiftStatus = useCallback(
    async (contactId: string, status: GiftStatus) => {
      setContacts((prev) => {
        const next = prev.map((c) => (c.id === contactId ? { ...c, gift_status: status } : c));
        contactsRef.current = next;
        return next;
      });
      try {
        await updateGiftStatus(contactId, status);
        try {
          const freshContact =
            (await getContactById(contactId, parseLocalDate(systemDateRef.current))) ||
            contactsRef.current.find((c) => c.id === contactId);
          const updatedContact = freshContact
            ? { ...freshContact, gift_status: status }
            : undefined;
          await onGiftStatusChanged(contactId, status, updatedContact);
          await refreshPendingNotifications();
          await refreshNotificationDiagnostics();
        } catch (notifErr) {
          console.warn('Hediye durumu sonrası bildirim güncellenirken uyarı:', notifErr);
          await refreshNotificationDiagnostics();
        }
      } catch (e) {
        setDbError(e instanceof Error ? e.message : String(e));
        await reload();
      }
    },
    [refreshPendingNotifications, refreshNotificationDiagnostics, reload]
  );

  const cycleGiftStatus = useCallback(
    async (contactId: string) => {
      const current = contactsRef.current.find((c) => c.id === contactId);
      if (!current || !isGiftTracked(current)) return;
      const next = GIFT_ORDER[(GIFT_ORDER.indexOf(current.gift_status) + 1) % GIFT_ORDER.length];
      await setGiftStatus(contactId, next);
    },
    [setGiftStatus]
  );

  const addContact = useCallback(
    async (input: CreateContactInput) => {
      const created = await createContact(input);
      try {
        await scheduleContactNotifications(created, {
          triggerImmediateIfTodayPassed: true,
        });
        await refreshPendingNotifications();
        await refreshNotificationDiagnostics();
      } catch (err) {
        console.warn('Bildirim planlanırken uyarı:', err);
        await refreshNotificationDiagnostics();
      }
      await reload();
    },
    [refreshPendingNotifications, refreshNotificationDiagnostics, reload]
  );

  const updateContactFull = useCallback(
    async (contactId: string, data: UpdateContactInput) => {
      const updated = await updateContact(contactId, data);
      try {
        await scheduleContactNotifications(updated, {
          triggerImmediateIfTodayPassed: true,
        });
        await refreshPendingNotifications();
        await refreshNotificationDiagnostics();
      } catch (err) {
        console.warn('Bildirim güncellenirken uyarı:', err);
        await refreshNotificationDiagnostics();
      }
      await reload();
    },
    [refreshPendingNotifications, refreshNotificationDiagnostics, reload]
  );

  const deleteContact = useCallback(
    async (contactId: string) => {
      await dbDeleteContact(contactId);
      try {
        await cancelContactNotifications(contactId);
        await refreshPendingNotifications();
        await refreshNotificationDiagnostics();
      } catch (err) {
        console.warn('Bildirim iptal edilirken uyarı:', err);
      }
      if (selectedContactIdRef.current === contactId) {
        selectedContactIdRef.current = null;
        setSelectedContactId(null);
        setActiveScreen('dashboard');
      }
      await reload();
    },
    [refreshPendingNotifications, refreshNotificationDiagnostics, reload]
  );

  const updateContactSizes = useCallback(
    async (contactId: string, clothing: string, shoes: string) => {
      await updateContact(contactId, {
        clothing_size: clothing.trim() || null,
        shoe_size: shoes.trim() || null,
      });
      await reload();
    },
    [reload]
  );

  const addTag = useCallback(
    async (contactId: string, type: GiftTagType, title: string, url?: string | null) => {
      const clean = title.trim();
      if (!clean) return;
      const contact = contactsRef.current.find((c) => c.id === contactId);
      if (contact?.gift_tags.some((tag) => tag.type === type && tag.title.toLowerCase() === clean.toLowerCase())) return;
      await addGiftTag(contactId, { type, title: clean, url: url || null });
      await reload();
    },
    [reload]
  );

  const removeTag = useCallback(
    async (tagId: string) => {
      setContacts((prev) => {
        const next = prev.map((c) => ({ ...c, gift_tags: c.gift_tags.filter((tag) => tag.id !== tagId) }));
        contactsRef.current = next;
        return next;
      });
      try {
        await removeGiftTag(tagId);
      } catch (e) {
        setDbError(e instanceof Error ? e.message : String(e));
        await reload();
      }
    },
    [reload]
  );

  const addGiftHistoryItem = useCallback(
    async (
      contactId: string,
      year: number,
      title: string,
      price?: number | null,
      notes?: string | null
    ) => {
      await addGiftHistory(contactId, { year, title, price, notes });
      await reload();
    },
    [reload]
  );

  const deleteGiftHistoryItem = useCallback(
    async (id: string) => {
      await deleteGiftHistory(id);
      await reload();
    },
    [reload]
  );

  const exportDataJSON = useCallback(async () => {
    return await exportFullDatabaseJSON();
  }, []);

  const importDataJSON = useCallback(
    async (json: string) => {
      const result = await importFullDatabaseJSON(json);
      await reloadAndSyncNotifications();
      return result;
    },
    [reloadAndSyncNotifications]
  );

  const importCalendarContacts = useCallback(
    async (candidates: Parameters<typeof batchImportCalendarCandidates>[0]) => {
      const result = await batchImportCalendarCandidates(candidates);
      await reloadAndSyncNotifications();
      return result;
    },
    [reloadAndSyncNotifications]
  );

  // --- Mock date ---
  const triggerMockDateAlerts = useCallback(
    (targetDateStr: string) => {
      notificationService.triggerNotificationsForDate(
        contactsRef.current,
        targetDateStr,
        (triggered) => {
          setLastTriggeredAlert(`İletildi: "${triggered.title}" — ${triggered.body}`);
          refreshPendingNotifications().catch(() => {});
        }
      );
      refreshPendingNotifications().catch(() => {});
    },
    [refreshPendingNotifications]
  );

  const setMockDate = useCallback(
    (newDate: string) => {
      systemDateRef.current = newDate;
      setSystemDateState(newDate);
      isMockActiveRef.current = true;
      setIsMockActive(true);
      triggerMockDateAlerts(newDate);
    },
    [triggerMockDateAlerts]
  );

  const resetMockDate = useCallback(() => {
    const today = getRealTodayDate();
    systemDateRef.current = today;
    setSystemDateState(today);
    isMockActiveRef.current = false;
    setIsMockActive(false);
  }, []);

  const shiftDate = useCallback(
    (days: number) => {
      const nextDate = shiftDateByDays(systemDateRef.current, days);
      systemDateRef.current = nextDate;
      setSystemDateState(nextDate);
      isMockActiveRef.current = true;
      setIsMockActive(true);
      triggerMockDateAlerts(nextDate);
    },
    [triggerMockDateAlerts]
  );

  // --- Veritabanı müdahalesi ---
  const resetDatabase = useCallback(async () => {
    await clearAllData();
    await notificationService.clearAllNotifications();
    selectedContactIdRef.current = null;
    setSelectedContactId(null);
    setPendingNotifications([]);
    setLastTriggeredAlert('Veritabanı sıfırlandı. Tüm kayıtlar silindi.');
    await reload();
    await refreshNotificationDiagnostics();
  }, [reload, refreshNotificationDiagnostics]);

  const seedDatabase = useCallback(async () => {
    await seedDummyData();
    setLastTriggeredAlert('Dummy veri (Seed Data) SQLite\'a yüklendi.');
    await reloadAndSyncNotifications();
  }, [reloadAndSyncNotifications]);

  // --- Bildirimler ---
  const requestNotificationPermission = useCallback(async (): Promise<boolean> => {
    const granted = await requestNotificationPermissions();
    if (granted) {
      await syncAllContactsNotifications(contactsRef.current).catch(() => {});
      await refreshPendingNotifications();
    }
    await refreshNotificationDiagnostics();
    return granted;
  }, [refreshPendingNotifications, refreshNotificationDiagnostics]);

  const runRealAlarmTest = useCallback(
    async (delaySeconds: number = 15): Promise<RealAlarmTestResult> => {
      const lang = languageRef.current;
      const res = await scheduleRealAlarmTest(delaySeconds, lang);
      if (res.ok && res.triggerDate) {
        const timeStr = res.triggerDate.toLocaleTimeString(
          lang === 'en' ? 'en-US' : 'tr-TR',
          { hour: '2-digit', minute: '2-digit', second: '2-digit' }
        );
        setLastTriggeredAlert(
          lang === 'en'
            ? `Real OS alarm set for ${timeStr} (${delaySeconds}s). You can swipe away the app now.`
            : `Gerçek sistem alarmı ${timeStr} (${delaySeconds} sn sonrası) için kuruldu. Uygulamayı kapatıp bekleyebilirsiniz.`
        );
      } else if (res.error) {
        setLastTriggeredAlert(`Hata: ${res.error}`);
      }
      await refreshPendingNotifications();
      await refreshNotificationDiagnostics();
      return res;
    },
    [refreshPendingNotifications, refreshNotificationDiagnostics]
  );

  const resyncAllNotifications = useCallback(async (): Promise<void> => {
    await reloadAndSyncNotifications();
  }, [reloadAndSyncNotifications]);

  const triggerTestNotifications = useCallback(
    (delaySeconds: number = 5) => {
      setLastTriggeredAlert(`Bildirimler ${delaySeconds} saniye sonraya kuruldu. Sayaç başladı.`);
      notificationService.scheduleAllForTest(contactsRef.current, delaySeconds, (triggered) => {
        setLastTriggeredAlert(`İletildi: "${triggered.title}" — ${triggered.body}`);
        refreshPendingNotifications();
      });
      refreshPendingNotifications();
    },
    [refreshPendingNotifications]
  );

  const cancelNotification = useCallback(
    async (id: string) => {
      await notificationService.cancelNotification(id);
      await refreshPendingNotifications();
      await refreshNotificationDiagnostics();
    },
    [refreshPendingNotifications, refreshNotificationDiagnostics]
  );

  const clearAllNotifications = useCallback(async () => {
    await notificationService.clearAllNotifications();
    await refreshPendingNotifications();
    await refreshNotificationDiagnostics();
    setLastTriggeredAlert('Tüm bildirimler iptal edildi ve liste temizlendi.');
  }, [refreshPendingNotifications, refreshNotificationDiagnostics]);

  const preferencesValue = useMemo<PreferencesContextType>(
    () => ({
      themeMode,
      colors: getThemeColors(themeMode),
      language,
      isDevMode,
      t,
      setThemeMode: handleSetThemeMode,
      setLanguage: handleSetLanguage,
      toggleDevMode,
    }),
    [themeMode, language, isDevMode, t, handleSetThemeMode, handleSetLanguage, toggleDevMode]
  );

  const navigationActionsValue = useMemo<NavigationActionsContextType>(
    () => ({
      navigateTo,
      selectContact,
    }),
    [navigateTo, selectContact]
  );

  const screenNavigationValue = useMemo<ScreenNavigationContextType>(
    () => ({
      activeScreen,
      selectedContactId,
      navigateTo,
      selectContact,
    }),
    [activeScreen, selectedContactId, navigateTo, selectContact]
  );

  const contactsValue = useMemo<ContactsContextType>(
    () => ({
      contacts,
      sortedContacts: contacts,
      currentSystemDate: systemDate,
      isMockActive,
      isReady,
      dbError,
      retryLoad,
      setGiftStatus,
      cycleGiftStatus,
      addContact,
      updateContactFull,
      deleteContact,
      updateContactSizes,
      addTag,
      removeTag,
      addGiftHistoryItem,
      deleteGiftHistoryItem,
      exportDataJSON,
      importDataJSON,
      importCalendarContacts,
      setMockDate,
      resetMockDate,
      shiftDate,
      resetDatabase,
      seedDatabase,
    }),
    [
      contacts,
      systemDate,
      isMockActive,
      isReady,
      dbError,
      retryLoad,
      setGiftStatus,
      cycleGiftStatus,
      addContact,
      updateContactFull,
      deleteContact,
      updateContactSizes,
      addTag,
      removeTag,
      addGiftHistoryItem,
      deleteGiftHistoryItem,
      exportDataJSON,
      importDataJSON,
      importCalendarContacts,
      setMockDate,
      resetMockDate,
      shiftDate,
      resetDatabase,
      seedDatabase,
    ]
  );

  const notificationsValue = useMemo<NotificationsContextType>(
    () => ({
      pendingNotifications,
      lastTriggeredAlert,
      notificationDiagnostics,
      triggerTestNotifications,
      refreshPendingNotifications,
      refreshNotificationDiagnostics,
      requestNotificationPermission,
      runRealAlarmTest,
      resyncAllNotifications,
      cancelNotification,
      clearAllNotifications,
    }),
    [
      pendingNotifications,
      lastTriggeredAlert,
      notificationDiagnostics,
      triggerTestNotifications,
      refreshPendingNotifications,
      refreshNotificationDiagnostics,
      requestNotificationPermission,
      runRealAlarmTest,
      resyncAllNotifications,
      cancelNotification,
      clearAllNotifications,
    ]
  );

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedContactId) || null,
    [contacts, selectedContactId]
  );

  const legacyAppValue = useMemo<AppContextType>(
    () => ({
      ...contactsValue,
      ...notificationsValue,
      ...preferencesValue,
      ...screenNavigationValue,
      selectedContact,
    }),
    [contactsValue, notificationsValue, preferencesValue, screenNavigationValue, selectedContact]
  );

  return (
    <PreferencesContext.Provider value={preferencesValue}>
      <NavigationActionsContext.Provider value={navigationActionsValue}>
        <SelectedContactIdContext.Provider value={selectedContactId}>
          <ScreenNavigationContext.Provider value={screenNavigationValue}>
            <ContactsContext.Provider value={contactsValue}>
              <NotificationsContext.Provider value={notificationsValue}>
                <AppContext.Provider value={legacyAppValue}>
                  {children}
                </AppContext.Provider>
              </NotificationsContext.Provider>
            </ContactsContext.Provider>
          </ScreenNavigationContext.Provider>
        </SelectedContactIdContext.Provider>
      </NavigationActionsContext.Provider>
    </PreferencesContext.Provider>
  );
};

export const usePreferences = (): PreferencesContextType => {
  const context = useContext(PreferencesContext);
  if (!context) {
    throw new Error('usePreferences must be used within an AppProvider');
  }
  return context;
};

export const useNavigationActions = (): NavigationActionsContextType => {
  const context = useContext(NavigationActionsContext);
  if (!context) {
    throw new Error('useNavigationActions must be used within an AppProvider');
  }
  return context;
};

export const useScreenNavigation = (): ScreenNavigationContextType => {
  const context = useContext(ScreenNavigationContext);
  if (!context) {
    throw new Error('useScreenNavigation must be used within an AppProvider');
  }
  return context;
};

export const useSelectedContactId = (): string | null => {
  const context = useContext(SelectedContactIdContext);
  if (context === undefined) {
    throw new Error('useSelectedContactId must be used within an AppProvider');
  }
  return context;
};

export const useContacts = (): ContactsContextType => {
  const context = useContext(ContactsContext);
  if (!context) {
    throw new Error('useContacts must be used within an AppProvider');
  }
  return context;
};

export const useNotifications = (): NotificationsContextType => {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error('useNotifications must be used within an AppProvider');
  }
  return context;
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
