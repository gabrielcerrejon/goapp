import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import * as devAdapter from "../../lib/dev/adapter";
import {
  saveUserGoogleCalendarTokens,
  getUserGoogleCalendarAccessToken,
  getUserGoogleCalendarStatus,
  clearUserGoogleCalendarTokens,
} from "../../lib/calendar/googleOAuthStore";
import {
  selectDailyAgendaTasksForNotification,
  buildDailyAgendaNotificationPayload,
  getDateStrInMadrid,
} from "../../lib/notifications/webPush";
import {
  saveUserPushSubscription,
  dispatchImportantTasksPushForUser,
} from "../../lib/notifications/pushServerStore";

const ROOT = path.resolve(__dirname, "../..");

describe("Per-user Google Calendar automatic OAuth store", () => {
  const uidA = "test-user-a-cal";
  const uidB = "test-user-b-cal";

  beforeEach(async () => {
    await clearUserGoogleCalendarTokens(uidA);
    await clearUserGoogleCalendarTokens(uidB);
  });

  it("isolates saved Google Calendar access tokens strictly per user UID", async () => {
    await saveUserGoogleCalendarTokens(uidA, {
      accessToken: "token-for-user-a",
      expiresInSec: 3600,
      email: "usera@gmail.com",
    });

    const tokenA = await getUserGoogleCalendarAccessToken(uidA);
    const tokenB = await getUserGoogleCalendarAccessToken(uidB);
    const statusA = await getUserGoogleCalendarStatus(uidA);
    const statusB = await getUserGoogleCalendarStatus(uidB);

    expect(tokenA).toBe("token-for-user-a");
    expect(tokenB).toBe("");
    expect(statusA.connected).toBe(true);
    expect(statusA.providerEmail).toBe("usera@gmail.com");
    expect(statusB.connected).toBe(false);
  });

  it("silently exchanges a stored per-user refresh_token when the short-lived accessToken expires", async () => {
    const prevId = process.env.GOOGLE_CLIENT_ID;
    const prevSecret = process.env.GOOGLE_CLIENT_SECRET;
    process.env.GOOGLE_CLIENT_ID = "client-id-123";
    process.env.GOOGLE_CLIENT_SECRET = "client-secret-456";

    try {
      await saveUserGoogleCalendarTokens(uidA, {
        accessToken: "stale-token",
        refreshToken: "refresh-token-user-a",
        expiresInSec: 3600,
      });

      // Force token expiry by setting expiresAtMs in the past inside devAdapter
      const cur = devAdapter.getDoc(`integrations_${uidA}`, "googleCalendar");
      devAdapter.setDoc(`integrations_${uidA}`, "googleCalendar", {
        ...cur,
        expiresAtMs: Date.now() - 10_000,
      });

      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          access_token: "fresh-silent-token-a",
          expires_in: 3600,
        }),
      });

      const resolved = await getUserGoogleCalendarAccessToken(uidA, {
        fetchImpl: fetchMock as any,
      });

      expect(resolved).toBe("fresh-silent-token-a");
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe("https://oauth2.googleapis.com/token");
    } finally {
      if (prevId === undefined) delete process.env.GOOGLE_CLIENT_ID;
      else process.env.GOOGLE_CLIENT_ID = prevId;
      if (prevSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
      else process.env.GOOGLE_CLIENT_SECRET = prevSecret;
    }
  });
});

describe("Daily today-agenda mobile notifications & per-user scoping", () => {
  const uidA = "test-push-user-a";
  const uidB = "test-push-user-b";

  beforeEach(() => {
    devAdapter.deleteDoc(`pushSettings_${uidA}`, "config");
    devAdapter.deleteDoc(`pushSettings_${uidB}`, "config");
    const subsA = devAdapter.getCollectionArray(`pushSubscriptions_${uidA}`);
    for (const s of subsA) devAdapter.deleteDoc(`pushSubscriptions_${uidA}`, s.id);
    const subsB = devAdapter.getCollectionArray(`pushSubscriptions_${uidB}`);
    for (const s of subsB) devAdapter.deleteDoc(`pushSubscriptions_${uidB}`, s.id);
  });

  it("includes ALL active tasks/events scheduled for today (not just starred ones) and formats daily digest", () => {
    const now = new Date("2026-11-20T09:00:00Z");
    const todayMadrid = getDateStrInMadrid(now);
    const tasks = [
      { id: "t-regular-today", title: "Clase Redes", elementName: "Redes", status: "pending", isImportant: false, dueDate: todayMadrid, startIso: `${todayMadrid}T10:30:00+01:00` },
      { id: "t-imp-today", title: "Entrega TFG", elementName: "Aerodinámica", status: "pending", isImportant: true, dueDate: todayMadrid },
      { id: "t-done-today", title: "Completada", status: "completed", isImportant: true, dueDate: todayMadrid },
      { id: "t-future-regular", title: "Próxima semana", status: "pending", isImportant: false, dueDate: "2026-11-29" },
      { id: "t-faculty-hidden", title: "Interna", status: "pending", isImportant: true, isFacultyInternal: true, dueDate: todayMadrid },
    ];

    const selected = selectDailyAgendaTasksForNotification(tasks, now);
    expect(selected.map((t) => t.id)).toEqual(["t-imp-today", "t-regular-today"]);

    const payload = buildDailyAgendaNotificationPayload(selected, "es-ES");
    expect(payload.title).toBe("Entrega TFG (Aerodinámica)");
    expect(payload.body).toBe("Entrega TFG (Aerodinámica)\nClase Redes (Redes)");
    expect(payload.url).toBe("/es-ES/account/calendar?view=agenda");
  });

  it("deduplicates automatic daily_today_check per user and does not leak between users", async () => {
    const clientEcdh = crypto.createECDH("prime256v1");
    clientEcdh.generateKeys();
    const fakeSub = {
      endpoint: "https://fcm.googleapis.com/fcm/send/user-a-device",
      keys: {
        p256dh: clientEcdh.getPublicKey().toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
        auth: crypto.randomBytes(16).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
      },
    };

    const todayMadrid = getDateStrInMadrid(new Date());
    devAdapter.setDoc(`tasks_${uidA}`, "t1", {
      id: "t1",
      title: "Reunión de hoy",
      status: "pending",
      dueDate: todayMadrid,
    });
    await saveUserPushSubscription(uidA, fakeSub, { deviceLabel: "Android", platform: "web" });

    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201, text: async () => "" });

    const first = await dispatchImportantTasksPushForUser(uidA, {
      respectDailyDedupe: true,
      fetchImpl: fetchMock as any,
    });
    expect(first.ok).toBe(true);
    expect(first.sentCount).toBe(1);

    const secondSameDay = await dispatchImportantTasksPushForUser(uidA, {
      respectDailyDedupe: true,
      fetchImpl: fetchMock as any,
    });
    expect(secondSameDay.skipped).toBe("already_sent_today");
    expect(secondSameDay.sentCount).toBe(0);

    // User B has no subscriptions and no tasks leaked from User A
    const userBResult = await dispatchImportantTasksPushForUser(uidB, {
      respectDailyDedupe: true,
      fetchImpl: fetchMock as any,
    });
    expect(userBResult.reason).toBe("no_subscriptions");
  });
});

describe("Calendar UI simplifications, popup-free auto connect, and strict per-user isolation", () => {
  it("removes 'Auto-sync activo', 'Conectar Google Calendar', and .ics controls from CalendarWorkspace", () => {
    const calSrc = fs.readFileSync(path.join(ROOT, "components/account/CalendarWorkspace.jsx"), "utf8");

    expect(calSrc).not.toContain("Auto-sync activo");
    expect(calSrc).not.toContain("Conectar Google Calendar");
    expect(calSrc).not.toContain("Suscripción .ics");
    expect(calSrc).not.toContain("icalPanelOpen");
    expect(calSrc).not.toContain("handleSaveIcalUrl");
    expect(calSrc).toContain("runSilentTwoWaySync(true)");
  });

  it("removes 'Añadir bloque detallado' form from DayAgendaDetailedView", () => {
    const agendaSrc = fs.readFileSync(path.join(ROOT, "components/account/DayAgendaDetailedView.jsx"), "utf8");
    expect(agendaSrc).not.toContain("Añadir bloque detallado");
    expect(agendaSrc).not.toContain("onCreateAgendaTask");
  });

  it("never uses popup flow automatically on calendar open and enforces strict UID scoping across client & server", () => {
    const useTasksSrc = fs.readFileSync(path.join(ROOT, "hooks/useTasks.js"), "utf8");
    const loginSrc = fs.readFileSync(path.join(ROOT, "app/[locale]/(auth)/login/page.jsx"), "utf8");
    const authCtxSrc = fs.readFileSync(path.join(ROOT, "contexts/AuthContext.jsx"), "utf8");
    const chatSrc = fs.readFileSync(path.join(ROOT, "components/account/DashboardAssistantChat.jsx"), "utf8");
    const eventsApiSrc = fs.readFileSync(path.join(ROOT, "app/api/calendar/events/route.js"), "utf8");

    // Default silent=true in syncCalendarEvents
    expect(useTasksSrc).toContain("const silent = options?.silent !== false;");

    // No un-scoped reads or writes of ygt_google_calendar_token
    expect(useTasksSrc).not.toContain("localStorage.getItem('ygt_google_calendar_token')");
    expect(useTasksSrc).not.toContain("localStorage.setItem('ygt_google_calendar_token'");
    expect(loginSrc).not.toContain("localStorage.setItem('ygt_google_calendar_token'");
    expect(authCtxSrc).not.toContain("localStorage.setItem('ygt_google_calendar_token'");
    expect(chatSrc).not.toContain('window.localStorage.getItem("ygt_google_calendar_token")');

    // API enforces Bearer token when Firebase Admin is configured
    expect(eventsApiSrc).toContain("getUserGoogleCalendarAccessToken");
    expect(eventsApiSrc).not.toContain("if (body?.uid && isFirebaseAdminConfigured())");
  });

  it("mounts AutoMobilePushInitializer in AccountLayout to prompt notification permission once per UID", () => {
    const layoutSrc = fs.readFileSync(path.join(ROOT, "app/[locale]/account/layout.jsx"), "utf8");
    const initSrc = fs.readFileSync(path.join(ROOT, "components/account/AutoMobilePushInitializer.jsx"), "utf8");

    expect(layoutSrc).toContain("AutoMobilePushInitializer");
    expect(initSrc).toContain("Notification.requestPermission()");
    expect(initSrc).toContain("`ygt_push_prompted_${uid}`");
    expect(initSrc).toContain("daily_today_check");
  });
});
