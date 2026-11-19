import { Alert, Platform } from 'react-native';
import * as Notifications from './safeNotifications';
import { ContactWithDetails, PendingNotification } from '../types/index';
import { daysUntilNextBirthday } from '../utils/birthday';
import { haptic } from '../ui/haptics';
import { buildNotificationContent, GIFT_STATUS_LABEL } from '../ui/labels';

// Uygulama açıkken (foreground) bildirimlerin sesli ve banner olarak görünmesini sağlar
try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
} catch (e) {
  // Expo Go (SDK 53+) üzerinde bu çağrı desteklenmeyebilir
}

/**
 * Headless Bildirim Servisi
 * Bildirim planlama, sorgulama ve test tetikleme mantığını yönetir.
 * Expo Go SDK 53+ bildirim kısıtlamalarına karşı %100 korumalı ve simülasyon fallback'lidir.
 */
class NotificationService {
  private pendingList: PendingNotification[] = [];
  private activeTimers: Map<string, any> = new Map();
  private isConfigured = false;
  private isNativeAvailable: boolean | null = null;

  /**
   * Cihazda native bildirimlerin desteklenip desteklenmediğini döner
   */
  getNativeStatus(): { supported: boolean | null; isExpoGo: boolean } {
    return {
      supported: this.isNativeAvailable,
      isExpoGo: this.isNativeAvailable === false,
    };
  }

  /**
   * Bildirim izinlerini kontrol eder/ister ve Android için bildirim kanalı oluşturur
   */
  async ensurePermissionsAndChannel(): Promise<boolean> {
    if (this.isNativeAvailable === false) return false;
    if (this.isConfigured) return true;
    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('osif-birthday-alerts', {
          name: 'Doğum Günü Hatırlatmaları',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#D97706',
          enableVibrate: true,
        });
      }
      this.isConfigured = true;
      this.isNativeAvailable = true;
      return finalStatus === 'granted';
    } catch (e) {
      // Expo Go'da SDK 53+ ile notifications desteği kaldırıldığında buraya düşer
      this.isNativeAvailable = false;
      return false;
    }
  }

  private extractScheduledIsoTime(s: Notifications.SafeNotificationRequest): string {
    const data = (s.content?.data || {}) as Record<string, any>;
    if (typeof data.triggerDate === 'string' && !isNaN(new Date(data.triggerDate).getTime())) {
      return new Date(data.triggerDate).toISOString();
    }
    if (
      typeof data.triggeredAtTarget === 'string' &&
      !isNaN(new Date(data.triggeredAtTarget).getTime())
    ) {
      return new Date(data.triggeredAtTarget).toISOString();
    }
    const trigger = s.trigger as any;
    if (trigger) {
      if (trigger.date) {
        const d = new Date(trigger.date);
        if (!isNaN(d.getTime())) return d.toISOString();
      }
      if (typeof trigger.value === 'number') {
        const d = new Date(trigger.value);
        if (!isNaN(d.getTime())) return d.toISOString();
      }
      if (trigger instanceof Date && !isNaN(trigger.getTime())) {
        return trigger.toISOString();
      }
      if (typeof trigger.seconds === 'number') {
        return new Date(Date.now() + trigger.seconds * 1000).toISOString();
      }
    }
    const existing = this.pendingList.find((p) => p.id === s.identifier);
    if (existing?.scheduledTime) {
      return existing.scheduledTime;
    }
    return new Date().toISOString();
  }

  /**
   * Sistemdeki tüm bekleyen bildirimleri getirir
   */
  async getAllPendingNotifications(): Promise<PendingNotification[]> {
    const engine = Notifications.getNotificationEngineName();
    try {
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      if (scheduled && scheduled.length > 0) {
        const mapped: PendingNotification[] = scheduled.map((s) => {
          const data = (s.content.data as any) || {};
          return {
            id: s.identifier,
            contactId: (data.contactId as string) || '',
            contactName:
              (data.contactName as string) ||
              (data.name as string) ||
              s.content.title ||
              'Bildirim',
            scheduledTime: this.extractScheduledIsoTime(s),
            title: s.content.title || '',
            body: s.content.body || '',
            payload: data,
            status: 'pending' as const,
          };
        });
        const scheduledIds = new Set(mapped.map((m) => m.id));
        const extraPending = this.pendingList.filter(
          (p) => p.status === 'pending' && !scheduledIds.has(p.id)
        );
        return [...mapped, ...extraPending].sort(
          (a, b) =>
            new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime()
        );
      }
      if (engine !== 'fallback-mock') {
        return this.pendingList
          .filter((p) => p.status === 'triggered')
          .sort(
            (a, b) =>
              new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime()
          );
      }
    } catch {}
    return [...this.pendingList].sort(
      (a, b) =>
        new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime()
    );
  }

  private dispatchTrackedNotification(params: {
    notifId: string;
    contact: ContactWithDetails;
    scheduledIso: string;
    daysUntilNextBirthday: number;
    nativeDelaySeconds: number;
    timerDelayMs: number;
    extraPayload?: Record<string, any>;
    onTriggerCallback?: (notification: PendingNotification) => void;
  }): PendingNotification {
    const {
      notifId,
      contact,
      scheduledIso,
      daysUntilNextBirthday: daysUntil,
      nativeDelaySeconds,
      timerDelayMs,
      extraPayload,
      onTriggerCallback,
    } = params;

    const likes = contact.gift_tags.filter((t) => t.type === 'like').map((t) => t.title);
    const dislikes = contact.gift_tags.filter((t) => t.type === 'dislike').map((t) => t.title);
    const wishlist = contact.gift_tags
      .filter((t) => t.type === 'wishlist_item')
      .map((t) => t.title);

    const { title, body } = buildNotificationContent({
      name: contact.name,
      giftStatus: contact.gift_status,
      daysUntilNextBirthday: daysUntil,
      clothingSize: contact.clothing_size,
      shoeSize: contact.shoe_size,
      likes,
      wishlist,
      eventType: contact.event_type || 'birthday',
      buyGift: contact.buy_gift ?? 1,
    });

    const notification: PendingNotification = {
      id: notifId,
      contactId: contact.id,
      contactName: contact.name,
      scheduledTime: scheduledIso,
      title,
      body,
      payload: {
        contactId: contact.id,
        contactName: contact.name,
        name: contact.name,
        priorityTier: contact.priority_tier,
        giftStatus: contact.gift_status,
        giftStatusLabel: GIFT_STATUS_LABEL[contact.gift_status] || contact.gift_status,
        daysUntilNextBirthday: daysUntil,
        upcomingAge: contact.upcoming_age,
        clothingSize: contact.clothing_size,
        shoeSize: contact.shoe_size,
        likes,
        dislikes,
        wishlist,
        triggeredAtTarget: scheduledIso,
        ...extraPayload,
      },
      status: 'pending',
    };

    this.pendingList.push(notification);

    if (this.isNativeAvailable !== false) {
      try {
        Notifications.scheduleNotificationAsync({
          identifier: notifId,
          content: {
            title: notification.title,
            body: notification.body,
            sound: true,
            priority: Notifications.AndroidNotificationPriority.HIGH,
            ...(Platform.OS === 'android' ? { channelId: 'osif-birthday-alerts' } : {}),
            data: notification.payload,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: Math.max(1, nativeDelaySeconds),
            ...(Platform.OS === 'android' ? { channelId: 'osif-birthday-alerts' } : {}),
          },
        }).catch(() => {
          this.isNativeAvailable = false;
        });
      } catch {
        this.isNativeAvailable = false;
      }
    }

    const timer = setTimeout(() => {
      const found = this.pendingList.find((n) => n.id === notifId);
      if (found) {
        found.status = 'triggered';
        haptic('success');
        if (onTriggerCallback) {
          onTriggerCallback({ ...found });
        }
      }
      this.activeTimers.delete(notifId);
    }, Math.max(10, timerDelayMs));
    if (timer && typeof (timer as any).unref === 'function') {
      (timer as any).unref();
    }

    this.activeTimers.set(notifId, timer);
    return notification;
  }

  /**
   * Tüm kontaklar için belirtilen saniye sonraya bildirim kurar ve tetikler
   */
  scheduleAllForTest(
    contacts: ContactWithDetails[],
    delaySeconds: number,
    onTriggerCallback?: (notification: PendingNotification) => void
  ): PendingNotification[] {
    const now = new Date();
    const scheduledDate = new Date(now.getTime() + delaySeconds * 1000);
    const newNotifications: PendingNotification[] = [];

    this.ensurePermissionsAndChannel().catch(() => {});

    contacts.forEach((contact, index) => {
      const notifId = `notif_test_${Date.now()}_${contact.id}_${index}`;
      const notification = this.dispatchTrackedNotification({
        notifId,
        contact,
        scheduledIso: scheduledDate.toISOString(),
        daysUntilNextBirthday: contact.days_until_next_birthday,
        nativeDelaySeconds: Math.max(1, delaySeconds + index),
        timerDelayMs: delaySeconds * 1000,
        extraPayload: { testRun: true },
        onTriggerCallback,
      });
      newNotifications.push(notification);
    });

    return newNotifications;
  }

  /**
   * Belirli bir tarih (mock date / time-travel) için eşleşen bildirimleri değerlendirip tetikler
   */
  triggerNotificationsForDate(
    contacts: ContactWithDetails[],
    dateStr: string,
    onTriggerCallback?: (notification: PendingNotification) => void
  ): PendingNotification[] {
    const [y, m, d] = dateStr.split('-').map(Number);
    const targetDate = new Date(y, (m || 1) - 1, d || 1);
    const triggeredList: PendingNotification[] = [];

    this.ensurePermissionsAndChannel().catch(() => {});

    let matchIndex = 0;
    for (const contact of contacts) {
      let daysUntil = contact.days_until_next_birthday;
      try {
        daysUntil = daysUntilNextBirthday(
          contact.birth_month,
          contact.birth_day,
          targetDate
        );
      } catch {}

      let matchingOffsets: number[] = [];
      if (contact.custom_notification_days) {
        try {
          const parsed = JSON.parse(contact.custom_notification_days);
          if (Array.isArray(parsed) && parsed.length > 0) {
            matchingOffsets = parsed
              .map((n) => Number(n))
              .filter((n) => Number.isFinite(n) && n >= 0);
          }
        } catch {}
      }

      if (matchingOffsets.length === 0) {
        const skipGift = contact.buy_gift === 0 || contact.gift_status === 'ready';
        if (contact.priority_tier === 1) {
          matchingOffsets = skipGift ? [0] : [10, 3, 0];
        } else if (contact.priority_tier === 2) {
          matchingOffsets = skipGift ? [0] : [7, 0];
        } else {
          matchingOffsets = [0];
        }
      }

      if (!matchingOffsets.includes(daysUntil)) {
        continue;
      }

      const notifId = `notif_mock_${dateStr}_${contact.id}_T${daysUntil}`;
      const notification = this.dispatchTrackedNotification({
        notifId,
        contact,
        scheduledIso: targetDate.toISOString(),
        daysUntilNextBirthday: daysUntil,
        nativeDelaySeconds: 1 + matchIndex,
        timerDelayMs: 50 + matchIndex * 150,
        extraPayload: {
          mockDate: dateStr,
          daysBefore: daysUntil,
          type: `T${daysUntil}`,
        },
        onTriggerCallback,
      });
      triggeredList.push(notification);
      matchIndex += 1;
    }

    return triggeredList;
  }

  /**
   * Tekil bildirim iptal etme
   */
  async cancelNotification(id: string): Promise<void> {
    if (this.activeTimers.has(id)) {
      clearTimeout(this.activeTimers.get(id));
      this.activeTimers.delete(id);
    }
    this.pendingList = this.pendingList.filter(n => n.id !== id);
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {}
  }

  /**
   * Tüm bildirim kuyruğunu temizleme
   */
  async clearAllNotifications(): Promise<void> {
    this.activeTimers.forEach(timer => clearTimeout(timer));
    this.activeTimers.clear();
    this.pendingList = [];
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
    } catch {}
  }
}

export const notificationService = new NotificationService();
