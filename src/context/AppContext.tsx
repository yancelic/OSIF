import React, { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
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
    setPendingNotifications([...list]);
  }, []);

  const refreshNotificationDiagnostics = useCallback(async () => {
    try {
      const [perm, nativeDiag] = await Promise.all([
        getPermissionsAsync().catch(() => ({ status: 'denied', granted: false })),
        getSystemDiagnosticsAsync().catch(() => null),
      ]);
      setNotificationDiagnostics({
        engineName: getNotificationEngineName(),
        permissionStatus: nativeDiag
          ? (nativeDiag.notificationsEnabled ? 'granted' : 'denied')
          : (perm?.status || 'denied'),
        lastError: getLastNativeError(),
        native: nativeDiag,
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
        setLanguageState(savedLang);
      }
      const savedDevMode = await getAppSetting('dev_mode_enabled');
      if (savedDevMode === '1') {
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

  const handleSetThemeMode = (mode: ThemeMode) => {
    setThemeMode(mode);
    setAppSetting('themeMode', mode).catch(() => {});
  };

  const handleSetLanguage = async (lang: Language) => {
    setLanguageState(lang);
    await setAppSetting('language', lang);
  };

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) => {
      return translate(key, language, params);
    },
    [language]
  );

  const toggleDevMode = async (): Promise<boolean> => {
    const next = !isDevMode;
    setIsDevMode(next);
    await setAppSetting('dev_mode_enabled', next ? '1' : '0');
    return next;
  };

  useEffect(() => {
    if (isReady && lastLoadedDateRef.current !== systemDate) {
      reload();
    }
  }, [systemDate, isReady, reload]);

  useEffect(() => {
    refreshPendingNotifications();
  }, [refreshPendingNotifications]);

  const selectedContact = contacts.find((c) => c.id === selectedContactId) || null;

  const selectContact = (contactId: string | null) => {
    setSelectedContactId(contactId);
  };

  const navigateTo = (screen: ScreenType, contactId?: string) => {
    if (contactId !== undefined) setSelectedContactId(contactId);
    setActiveScreen(screen);
  };

  const setGiftStatus = async (contactId: string, status: GiftStatus) => {
    setContacts((prev) => prev.map((c) => (c.id === contactId ? { ...c, gift_status: status } : c)));
    try {
      await updateGiftStatus(contactId, status);
      try {
        const freshContact =
          (await getContactById(contactId, parseLocalDate(systemDateRef.current))) ||
          contacts.find((c) => c.id === contactId);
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
  };

  const cycleGiftStatus = async (contactId: string) => {
    const current = contacts.find((c) => c.id === contactId);
    if (!current) return;
    const next = GIFT_ORDER[(GIFT_ORDER.indexOf(current.gift_status) + 1) % GIFT_ORDER.length];
    await setGiftStatus(contactId, next);
  };

  const addContact = async (input: CreateContactInput) => {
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
  };

  const updateContactFull = async (contactId: string, data: UpdateContactInput) => {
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
  };

  const deleteContact = async (contactId: string) => {
    await dbDeleteContact(contactId);
    try {
      await cancelContactNotifications(contactId);
      await refreshPendingNotifications();
      await refreshNotificationDiagnostics();
    } catch (err) {
      console.warn('Bildirim iptal edilirken uyarı:', err);
    }
    if (selectedContactId === contactId) {
      setSelectedContactId(null);
      setActiveScreen('dashboard');
    }
    await reload();
  };

  const updateContactSizes = async (contactId: string, clothing: string, shoes: string) => {
    await updateContact(contactId, {
      clothing_size: clothing.trim() || null,
      shoe_size: shoes.trim() || null,
    });
    await reload();
  };

  const addTag = async (contactId: string, type: GiftTagType, title: string, url?: string | null) => {
    const clean = title.trim();
    if (!clean) return;
    const contact = contacts.find((c) => c.id === contactId);
    if (contact?.gift_tags.some((t) => t.type === type && t.title.toLowerCase() === clean.toLowerCase())) return;
    await addGiftTag(contactId, { type, title: clean, url: url || null });
    await reload();
  };

  const removeTag = async (tagId: string) => {
    setContacts((prev) =>
      prev.map((c) => ({ ...c, gift_tags: c.gift_tags.filter((t) => t.id !== tagId) }))
    );
    try {
      await removeGiftTag(tagId);
    } catch (e) {
      setDbError(e instanceof Error ? e.message : String(e));
      await reload();
    }
  };

  const addGiftHistoryItem = async (
    contactId: string,
    year: number,
    title: string,
    price?: number | null,
    notes?: string | null
  ) => {
    await addGiftHistory(contactId, { year, title, price, notes });
    await reload();
  };

  const deleteGiftHistoryItem = async (id: string) => {
    await deleteGiftHistory(id);
    await reload();
  };

  const exportDataJSON = async () => {
    return await exportFullDatabaseJSON();
  };

  const importDataJSON = async (json: string) => {
    const result = await importFullDatabaseJSON(json);
    await reloadAndSyncNotifications();
    return result;
  };

  const importCalendarContacts = async (
    candidates: Parameters<typeof batchImportCalendarCandidates>[0]
  ) => {
    const result = await batchImportCalendarCandidates(candidates);
    await reloadAndSyncNotifications();
    return result;
  };

  // --- Mock date ---
  const triggerMockDateAlerts = (targetDateStr: string) => {
    notificationService.triggerNotificationsForDate(
      contacts,
      targetDateStr,
      (triggered) => {
        setLastTriggeredAlert(`İletildi: "${triggered.title}" — ${triggered.body}`);
        refreshPendingNotifications().catch(() => {});
      }
    );
    refreshPendingNotifications().catch(() => {});
  };

  const setMockDate = (newDate: string) => {
    setSystemDateState(newDate);
    setIsMockActive(true);
    triggerMockDateAlerts(newDate);
  };
  const resetMockDate = () => {
    setSystemDateState(getRealTodayDate());
    setIsMockActive(false);
  };
  const shiftDate = (days: number) => {
    const nextDate = shiftDateByDays(systemDate, days);
    setSystemDateState(nextDate);
    setIsMockActive(true);
    triggerMockDateAlerts(nextDate);
  };

  // --- Veritabanı müdahalesi ---
  const resetDatabase = async () => {
    await clearAllData();
    await notificationService.clearAllNotifications();
    setSelectedContactId(null);
    setPendingNotifications([]);
    setLastTriggeredAlert('Veritabanı sıfırlandı. Tüm kayıtlar silindi.');
    await reload();
    await refreshNotificationDiagnostics();
  };

  const seedDatabase = async () => {
    await seedDummyData();
    setLastTriggeredAlert('Dummy veri (Seed Data) SQLite\'a yüklendi.');
    await reloadAndSyncNotifications();
  };

  // --- Bildirimler ---
  const requestNotificationPermission = async (): Promise<boolean> => {
    const granted = await requestNotificationPermissions();
    if (granted) {
      await syncAllContactsNotifications(contactsRef.current).catch(() => {});
      await refreshPendingNotifications();
    }
    await refreshNotificationDiagnostics();
    return granted;
  };

  const runRealAlarmTest = async (delaySeconds: number = 15): Promise<RealAlarmTestResult> => {
    const res = await scheduleRealAlarmTest(delaySeconds, language);
    if (res.ok && res.triggerDate) {
      const timeStr = res.triggerDate.toLocaleTimeString(
        language === 'en' ? 'en-US' : 'tr-TR',
        { hour: '2-digit', minute: '2-digit', second: '2-digit' }
      );
      setLastTriggeredAlert(
        language === 'en'
          ? `Real OS alarm set for ${timeStr} (${delaySeconds}s). You can swipe away the app now.`
          : `Gerçek sistem alarmı ${timeStr} (${delaySeconds} sn sonrası) için kuruldu. Uygulamayı kapatıp bekleyebilirsiniz.`
      );
    } else if (res.error) {
      setLastTriggeredAlert(`Hata: ${res.error}`);
    }
    await refreshPendingNotifications();
    await refreshNotificationDiagnostics();
    return res;
  };

  const resyncAllNotifications = async (): Promise<void> => {
    await reloadAndSyncNotifications();
  };

  const triggerTestNotifications = (delaySeconds: number = 5) => {
    setLastTriggeredAlert(`Bildirimler ${delaySeconds} saniye sonraya kuruldu. Sayaç başladı.`);
    notificationService.scheduleAllForTest(contacts, delaySeconds, (triggered) => {
      setLastTriggeredAlert(`İletildi: "${triggered.title}" — ${triggered.body}`);
      refreshPendingNotifications();
    });
    refreshPendingNotifications();
  };

  const cancelNotification = async (id: string) => {
    await notificationService.cancelNotification(id);
    await refreshPendingNotifications();
    await refreshNotificationDiagnostics();
  };

  const clearAllNotifications = async () => {
    await notificationService.clearAllNotifications();
    await refreshPendingNotifications();
    await refreshNotificationDiagnostics();
    setLastTriggeredAlert('Tüm bildirimler iptal edildi ve liste temizlendi.');
  };

  return (
    <AppContext.Provider
      value={{
        contacts,
        sortedContacts: contacts,
        selectedContact,
        selectedContactId,
        activeScreen,
        currentSystemDate: systemDate,
        isMockActive,
        themeMode,
        language,
        t,
        isDevMode,
        isReady,
        dbError,
        retryLoad,
        pendingNotifications,
        lastTriggeredAlert,
        notificationDiagnostics,
        navigateTo,
        selectContact,
        setThemeMode: handleSetThemeMode,
        setLanguage: handleSetLanguage,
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
        triggerTestNotifications,
        refreshPendingNotifications,
        refreshNotificationDiagnostics,
        requestNotificationPermission,
        runRealAlarmTest,
        resyncAllNotifications,
        cancelNotification,
        clearAllNotifications,
        toggleDevMode,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
