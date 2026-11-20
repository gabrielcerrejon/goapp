import { describe, it, expect, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  FACET_COLOR_PALETTE,
  getFacetColorById,
  sanitizeFacetColorInput,
  resolveFacetColor,
  resolveTaskColor,
} from "../../lib/facets/colors";
import {
  computeBidirectionalCalendarPlan,
  upsertSingleTaskInGoogleCalendar,
} from "../../lib/calendar/twoWaySync";
import {
  generateVapidKeyPair,
  signVapidJwt,
  encryptWebPushPayload,
  selectImportantTasksForNotification,
  buildImportantTasksNotificationPayload,
} from "../../lib/notifications/webPush";

const ROOT = path.resolve(__dirname, "../..");

describe("Facet colors and Google Calendar colorId mapping", () => {
  it("exposes all 11 official Google Calendar colorIds", () => {
    expect(FACET_COLOR_PALETTE).toHaveLength(11);
    const ids = new Set(FACET_COLOR_PALETTE.map((c) => c.colorId));
    for (let i = 1; i <= 11; i += 1) {
      expect(ids.has(String(i))).toBe(true);
    }
    expect(getFacetColorById("9")?.name).toBe("Arándano");
  });

  it("sanitizes facet colors by colorId or hex", () => {
    expect(sanitizeFacetColorInput({ colorId: "3" })).toEqual({
      colorId: "3",
      colorHex: "#8e24aa",
    });
    expect(sanitizeFacetColorInput({ colorHex: "#0b8043" })).toEqual({
      colorId: "10",
      colorHex: "#0b8043",
    });
    expect(sanitizeFacetColorInput({ colorId: "999" })).toEqual({
      colorId: "",
      colorHex: "",
    });
  });

  it("resolves task colors prioritizing current Facet color over task fallback", () => {
    const facets = [
      { id: "fac-1", name: "Universidad", colorId: "9", colorHex: "#3f51b5" },
      { id: "fac-2", name: "Salud", colorId: "2", colorHex: "#33b679" },
    ];

    // Takes updated facet color even if task had legacy colorId
    const c1 = resolveTaskColor({ id: "t1", facetId: "fac-1", colorId: "7" }, facets);
    expect(c1?.colorId).toBe("9");
    expect(c1?.hex).toBe("#3f51b5");

    // Falls back to Google Calendar imported colorId if task has no facet color
    const c2 = resolveTaskColor({ id: "t2", googleColorId: "11" }, facets);
    expect(c2?.colorId).toBe("11");
    expect(c2?.hex).toBe("#d50000");

    expect(resolveFacetColor(facets[1])?.name).toBe("Salvia");
  });

  it("attaches Facet colorId in twoWaySync outbound create/patch plans", async () => {
    const facets = [{ id: "fac-uni", name: "Universidad", colorId: "6", colorHex: "#f4511e" }];
    const localTasks = [
      {
        id: "task-new",
        title: "Estudiar Física",
        status: "pending",
        source: "manual",
        dueDate: "2026-11-25",
        date: "2026-11-25T10:00:00+01:00",
        facetId: "fac-uni",
        facetName: "Universidad",
      },
      {
        id: "task-color-changed",
        title: "Entrega Álgebra",
        status: "pending",
        source: "manual",
        dueDate: "2026-11-26",
        date: "2026-11-26T12:00:00+01:00",
        facetId: "fac-uni",
        facetName: "Universidad",
        googleEventId: "gcal-existing-1",
      },
    ];

    const remoteEvents = [
      {
        id: "gcal-existing-1",
        summary: "Entrega Álgebra",
        colorId: "1", // Different color from facet colorId '6'
        start: { dateTime: "2026-11-26T11:00:00+01:00" },
        end: { dateTime: "2026-11-26T12:00:00+01:00" },
      },
      {
        id: "gcal-inbound-1",
        summary: "Reunión externa",
        colorId: "3",
        start: { dateTime: "2026-11-27T16:00:00+01:00" },
        end: { dateTime: "2026-11-27T17:00:00+01:00" },
      },
    ];

    const plan = computeBidirectionalCalendarPlan(remoteEvents, localTasks, facets);
    expect(plan.toExportCreate).toHaveLength(1);
    expect(plan.toExportCreate[0].payload.colorId).toBe("6");

    expect(plan.toExportPatch).toHaveLength(1);
    expect(plan.toExportPatch[0].needsRemotePatch).toBe(true);
    expect(plan.toExportPatch[0].payload.colorId).toBe("6");

    expect(plan.toImportCreate).toHaveLength(1);
    expect(plan.toImportCreate[0].googleColorId).toBe("3");

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: "gcal-999", colorId: "6", htmlLink: "https://calendar.google.com/ev" }),
    });

    const upsertRes = await upsertSingleTaskInGoogleCalendar({
      accessToken: "fake-oauth-token",
      task: localTasks[0],
      facets,
      fetchImpl: fetchMock,
    });
    expect(upsertRes.ok).toBe(true);
    expect(upsertRes.colorId).toBe("6");
    const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sentBody.colorId).toBe("6");
  });
});

describe("Mobile Web Push crypto (RFC 8291 + VAPID ES256) and important task selection", () => {
  it("generates P-256 VAPID keys, signs JWT ES256, and encrypts RFC 8291 aes128gcm payload", () => {
    const vapid = generateVapidKeyPair();
    expect(vapid.publicKey.length).toBeGreaterThan(80);
    expect(vapid.privateKey.length).toBeGreaterThan(40);

    const jwt = signVapidJwt({
      endpoint: "https://fcm.googleapis.com/fcm/send/sample-device",
      publicKey: vapid.publicKey,
      privateKey: vapid.privateKey,
    });
    const parts = jwt.split(".");
    expect(parts).toHaveLength(3);
    const sigRaw = Buffer.from(
      parts[2].replace(/-/g, "+").replace(/_/g, "/"),
      "base64"
    );
    expect(sigRaw.length).toBe(64); // IEEE P1363 ES256 r||s

    // Mock browser subscription ECDH keys
    const clientEcdh = crypto.createECDH("prime256v1");
    clientEcdh.generateKeys();
    const fakeSubscription = {
      endpoint: "https://fcm.googleapis.com/fcm/send/sample-device",
      keys: {
        p256dh: clientEcdh
          .getPublicKey()
          .toString("base64")
          .replace(/\+/g, "-")
          .replace(/\//g, "_")
          .replace(/=+$/, ""),
        auth: crypto
          .randomBytes(16)
          .toString("base64")
          .replace(/\+/g, "-")
          .replace(/\//g, "_")
          .replace(/=+$/, ""),
      },
    };

    const encrypted = encryptWebPushPayload(
      fakeSubscription,
      JSON.stringify({ title: "Test", body: "Important task" })
    );
    // aes128gcm header = 16 salt + 4 rs + 1 idlen(65) + 65 pubkey = 86 bytes + ciphertext + 16 tag
    expect(encrypted.length).toBeGreaterThan(86 + 16);
    expect(encrypted.readUInt32BE(16)).toBe(4096);
    expect(encrypted.readUInt8(20)).toBe(65);
  });

  it("selects only active important tasks and builds agenda-linked notification payload", () => {
    const now = new Date("2026-11-20T09:00:00Z");
    const tasks = [
      { id: "1", title: "Examen Redes", status: "pending", isImportant: true, dueDate: "2026-11-20", facetName: "Universidad" },
      { id: "2", title: "Comprar pan", status: "pending", isImportant: false, dueDate: "2026-11-20" },
      { id: "3", title: "Ya hecha", status: "completed", isImportant: true, dueDate: "2026-11-20" },
      { id: "4", title: "Muy lejana", status: "pending", isImportant: true, dueDate: "2026-12-25" },
      { id: "5", title: "Oculta facultad", status: "pending", isImportant: true, isFacultyInternal: true, dueDate: "2026-11-20" },
    ];

    const selected = selectImportantTasksForNotification(tasks, now);
    expect(selected.map((t) => t.id)).toEqual(["1"]);

    const payload = buildImportantTasksNotificationPayload(selected, "es-ES");
    expect(payload.title).toContain("Examen Redes");
    expect(payload.url).toBe("/es-ES/account/calendar?view=agenda&filter=important");
  });
});

describe("Agenda UI, Facet Color Picker, and Mobile Push PWA integration", () => {
  it("exposes color picker inside FacetsWorkspace modal", () => {
    const src = fs.readFileSync(path.join(ROOT, "components/facets/FacetsWorkspace.jsx"), "utf8");
    expect(src).toContain("FACET_COLOR_PALETTE");
    expect(src).toContain('data-testid="facet-color-picker"');
    expect(src).toContain("Color en Agenda y Google Calendar");
  });

  it("wires Ver Agenda, facet colors, and MobilePushSettingsModal in CalendarWorkspace", () => {
    const calSrc = fs.readFileSync(path.join(ROOT, "components/account/CalendarWorkspace.jsx"), "utf8");
    const agendaSrc = fs.readFileSync(path.join(ROOT, "components/account/DayAgendaDetailedView.jsx"), "utf8");
    const pushModalSrc = fs.readFileSync(path.join(ROOT, "components/account/MobilePushSettingsModal.jsx"), "utf8");

    expect(calSrc).toContain('data-testid="toggle-agenda-view-btn"');
    expect(calSrc).toContain('data-testid="open-mobile-push-btn"');
    expect(calSrc).toContain("DayAgendaDetailedView");
    expect(calSrc).toContain("MobilePushSettingsModal");

    expect(agendaSrc).toContain('data-testid="detailed-agenda-view"');
    expect(agendaSrc).toContain("Cronología horaria del día");
    expect(agendaSrc).toContain("onToggleImportant");

    expect(pushModalSrc).toContain("/sw.js");
    expect(pushModalSrc).toContain("pushManager.subscribe");
    expect(pushModalSrc).toContain("/api/notifications/push");
  });

  it("configures /sw.js, manifest start_url, middleware bypass, and daily cron", () => {
    const sw = fs.readFileSync(path.join(ROOT, "public/sw.js"), "utf8");
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "public/site.webmanifest"), "utf8"));
    const middleware = fs.readFileSync(path.join(ROOT, "middleware.js"), "utf8");
    const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));

    expect(sw).toContain("showNotification");
    expect(sw).toContain("notificationclick");
    expect(manifest.start_url).toContain("view=agenda");
    expect(middleware).toContain("/sw.js");
    expect(vercel.crons.some((c: any) => c.path === "/api/cron/important-tasks-push")).toBe(true);
  });
});
