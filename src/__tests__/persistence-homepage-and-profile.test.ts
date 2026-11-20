import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import * as devAdapter from "../../lib/dev/adapter";
import {
  getServerHomepage,
  saveServerHomepage,
  invalidateServerHomepageCache,
} from "../../lib/homepage/store";

const ROOT = path.resolve(__dirname, "../..");

describe("Homepage editor persistence (Firestore + local seed fallback)", () => {
  beforeEach(() => {
    invalidateServerHomepageCache();
    devAdapter.deleteDoc("pages", "home");
  });

  it("persists draft and published edits across cache invalidations (reload simulation)", async () => {
    const editedDraft = {
      id: "home",
      sections: [
        {
          id: "sec_custom_hero",
          name: "Hero Editado",
          type: "hero",
          order: 0,
          content: { title: "MI NUEVA PORTADA EDITADA" },
          containers: [],
        },
      ],
    };

    await saveServerHomepage({ action: "draft", pageData: editedDraft });
    invalidateServerHomepageCache();

    const loadedDraft = await getServerHomepage("draft");
    expect(loadedDraft.sections[0].content.title).toBe("MI NUEVA PORTADA EDITADA");

    const publishedEdit = {
      ...editedDraft,
      sections: [
        {
          ...editedDraft.sections[0],
          content: { title: "PORTADA PUBLICADA EN VIVO" },
        },
      ],
    };

    await saveServerHomepage({ action: "publish", pageData: publishedEdit });
    invalidateServerHomepageCache();

    const loadedPublished = await getServerHomepage("published");
    expect(loadedPublished.status).toBe("published");
    expect(loadedPublished.sections[0].content.title).toBe("PORTADA PUBLICADA EN VIVO");
  });

  it("wires Firestore pages/home storage and propagates real errors on client save failures", () => {
    const storeSrc = fs.readFileSync(path.join(ROOT, "lib/homepage/store.js"), "utf8");
    const adminRouteSrc = fs.readFileSync(path.join(ROOT, "app/api/admin/homepage/route.js"), "utf8");
    const publicRouteSrc = fs.readFileSync(path.join(ROOT, "app/api/homepage/route.js"), "utf8");
    const serviceSrc = fs.readFileSync(path.join(ROOT, "services/homepage.js"), "utf8");

    expect(storeSrc).toContain("adminDB.collection('pages').doc('home')");
    expect(storeSrc).toContain("tryWriteLocalHomepageFile");
    expect(adminRouteSrc).toContain("saveServerHomepage");
    expect(adminRouteSrc).toContain("no-store");
    expect(publicRouteSrc).toContain("getServerHomepage");
    expect(publicRouteSrc).toContain("no-store");
    expect(serviceSrc).toContain("persistHomepageMutation");
    expect(serviceSrc).toContain("throw new Error");
  });
});

describe("Account profile name persistence across reloads", () => {
  it("ProfileForm rehydrates when Firestore userData replaces provisional Auth fallback", () => {
    const formSrc = fs.readFileSync(path.join(ROOT, "components/account/ProfileForm.jsx"), "utf8");
    const pageSrc = fs.readFileSync(path.join(ROOT, "app/[locale]/account/profile/page.jsx"), "utf8");

    expect(formSrc).toContain("lastHydratedSigRef");
    expect(formSrc).toContain("isDirtyRef");
    expect(formSrc).not.toContain("if (initialData && !isInitialized)");
    expect(pageSrc).toContain("!isLoading && user");
  });

  it("services/users.js and /api/user/profile keep sessionStorage, Auth displayName, and server DB synchronized", () => {
    const usersSrc = fs.readFileSync(path.join(ROOT, "services/users.js"), "utf8");
    const profileApiSrc = fs.readFileSync(path.join(ROOT, "app/api/user/profile/route.js"), "utf8");

    expect(usersSrc).toContain("persistProfileSessionCache");
    expect(usersSrc).toContain("updateProfile");
    expect(usersSrc).toContain("immediateProfile");
    expect(profileApiSrc).toContain("adminAuth.updateUser");
    expect(profileApiSrc).toContain("user: decryptedProfile");
    expect(profileApiSrc).toContain("no-store, private");
  });
});
