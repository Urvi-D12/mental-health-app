(() => {
  const APP_KEYS = [
    "haven-checkins",
    "haven-profile",
    "haven-preferences",
    "haven-saved-resources",
    "mindful-activities",
    "mindful-routines",
    "mindful-goals",
    "mindful-goal-list",
    "mindful-voice",
    "mindful-journal",
    "mindful-theme",
  ];
  const CONFIG = window.MINDFUL_SUPABASE_CONFIG;
  const LOCAL_BACKUP_KEY = "mindful-browser-data";
  const readJson = (value, fallback = {}) => {
    try {
      return JSON.parse(value) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const readLocalData = () =>
    Object.fromEntries(
      APP_KEYS.flatMap((key) => {
        const value = localStorage.getItem(key);
        return value === null ? [] : [[key, readJson(value, value)]];
      }),
    );
  const hasData = (data) =>
    Object.entries(data || {}).some(([key, value]) => {
      if (key === "mindful-theme") return false;
      if (Array.isArray(value)) return value.length > 0;
      if (value && typeof value === "object")
        return Object.keys(value).length > 0;
      return !!value;
    });
  const writeLocalData = (data) =>
    APP_KEYS.forEach((key) => {
      if (Object.hasOwn(data || {}, key))
        localStorage.setItem(key, JSON.stringify(data[key]));
      else localStorage.removeItem(key);
    });
  let client = null,
    currentUser = null,
    cloudData = {},
    ready = false,
    loadedUserId = "";
  let authVersion = 0,
    flushTimer = 0,
    isFlushing = false,
    flushPromise = null,
    recoveryMode = false;
  let notice = null,
    toolbar = null;

  const pageIsAccount = () => document.body?.dataset.page === "account";
  const accountKey = (userId) => `mindful-pending-import-${userId}`;
  const importedKey = (userId) => `mindful-imported-local-${userId}`;
  const noticeMessage = (message, type = "info") => {
    if (!message) {
      if (notice) notice.hidden = true;
      return;
    }
    if (!notice) {
      const topbar = document.querySelector(".topbar");
      if (!topbar) return;
      notice = document.createElement("div");
      notice.id = "cloud-notice";
      notice.className = "cloud-notice";
      topbar.insertAdjacentElement("afterend", notice);
    }
    notice.className = `cloud-notice cloud-notice-${type}`;
    notice.textContent = message;
    notice.hidden = false;
  };
  const setupToolbar = () => {
    const topbar = document.querySelector(".topbar");
    if (!topbar || toolbar) return;
    toolbar = document.createElement("div");
    toolbar.className = "cloud-topbar-actions";
    const profileLink = topbar.querySelector(".top-profile");
    if (profileLink) toolbar.append(profileLink);
    const pill = document.createElement("a");
    pill.className = "cloud-state-pill";
    pill.id = "cloud-state-pill";
    pill.href = "account.html";
    const signout = document.createElement("button");
    signout.className = "cloud-signout";
    signout.id = "cloud-signout";
    signout.type = "button";
    signout.textContent = "Sign out";
    signout.hidden = true;
    signout.addEventListener("click", async () => {
      signout.disabled = true;
      signout.textContent = "Saving…";
      const result = await window.mindfulCloud.signOut();
      if (result?.error) {
        noticeMessage(result.error.message, "error");
        signout.disabled = false;
        signout.textContent = "Sign out";
      }
    });
    toolbar.append(pill, signout);
    topbar.append(toolbar);
  };
  const profileFromLocal = () =>
    readJson(localStorage.getItem("haven-profile"), {});
  const refreshHeader = () => {
    setupToolbar();
    if (!toolbar) return;
    const link = toolbar.querySelector(".top-profile"),
      avatar = link?.querySelector(".avatar"),
      label = link?.querySelector("span:nth-child(2)");
    const pill = toolbar.querySelector(".cloud-state-pill"),
      signout = toolbar.querySelector(".cloud-signout");
    if (currentUser) {
      const profile = profileFromLocal();
      const displayName =
        profile.name ||
        currentUser.user_metadata?.full_name ||
        currentUser.email?.split("@")[0] ||
        "Your account";
      if (link) {
        link.href = "profile.html";
        link.setAttribute("aria-label", `Profile for ${displayName}`);
      }
      if (label) label.textContent = displayName.split(" ")[0];
      if (avatar)
        avatar.textContent = profile.avatar || displayName[0].toUpperCase();
      pill.textContent = ready ? "Synced account" : "Database setup needed";
      pill.classList.toggle("is-ready", ready);
      pill.hidden = pageIsAccount();
      signout.hidden = false;
    } else {
      if (link) {
        link.href = "account.html";
        link.setAttribute("aria-label", "Sign in to sync your data");
      }
      if (label) label.textContent = "Sign in";
      if (avatar) avatar.textContent = "↗";
      pill.textContent = "Local only";
      pill.classList.remove("is-ready");
      pill.hidden = pageIsAccount();
      signout.hidden = true;
    }
  };
  const renderAccountState = () => {
    if (!pageIsAccount()) return;
    const forms = document.querySelector("#auth-forms"),
      connected = document.querySelector("#auth-connected");
    if (forms) forms.hidden = !!currentUser && !recoveryMode;
    if (connected) connected.hidden = !currentUser || recoveryMode;
    if (currentUser) {
      const email = document.querySelector("#auth-email-display");
      if (email) email.textContent = currentUser.email || "Signed-in account";
      const heading = document.querySelector("#auth-connected h2");
      if (heading)
        heading.textContent = ready
          ? "Your private space is ready."
          : "Signed in; finish database setup.";
      const panel = document.querySelector("#import-local-panel");
      const pending = readJson(
        localStorage.getItem(accountKey(currentUser.id)),
        null,
      );
      if (panel) panel.hidden = !pending || !hasData(pending);
      if (panel && pending) {
        const counts = document.querySelector("#import-local-summary");
        const checkins = pending["haven-checkins"]?.length || 0;
        const notes = pending["mindful-journal"]?.length || 0;
        const routines = Object.keys(pending["mindful-routines"] || {}).length;
        const items = [
          checkins && `${checkins} check-in${checkins === 1 ? "" : "s"}`,
          notes && `${notes} journal note${notes === 1 ? "" : "s"}`,
          routines && `${routines} routine day${routines === 1 ? "" : "s"}`,
        ].filter(Boolean);
        if (counts)
          counts.textContent = items.length
            ? `Found ${items.join(", ")} in this browser.`
            : "Found saved activities, profile details, or preferences in this browser.";
      }
    }
  };
  const syncStatus = (message, type = "info") => {
    if (pageIsAccount()) {
      const target = document.querySelector("#auth-message");
      if (target) {
        target.textContent = message || "";
        target.dataset.kind = type;
      } else noticeMessage(message, type);
    } else noticeMessage(message, type);
  };
  const saveGuestSnapshot = () => {
    if (currentUser) return;
    const data = readLocalData();
    try {
      if (hasData(data))
        localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(data));
    } catch {}
  };
  const restoreGuestSnapshot = () => {
    const backup = readJson(localStorage.getItem(LOCAL_BACKUP_KEY), {});
    writeLocalData(backup);
  };
  const makePendingImport = (userId, guestData) => {
    if (!hasData(guestData)) return;
    try {
      const snapshot = JSON.stringify(guestData);
      if (localStorage.getItem(importedKey(userId)) === snapshot) return;
      if (!localStorage.getItem(accountKey(userId)))
        localStorage.setItem(accountKey(userId), snapshot);
    } catch {}
  };
  const sameLocal = (data) =>
    APP_KEYS.every(
      (key) =>
        localStorage.getItem(key) ===
        (Object.hasOwn(data || {}, key) ? JSON.stringify(data[key]) : null),
    );

  const flush = async () => {
    if (!currentUser || !ready || !client) return;
    if (flushPromise) return flushPromise;
    isFlushing = true;
    const snapshot = { ...cloudData };
    flushPromise = (async () => {
      try {
        const { error } = await client.from("mindful_user_data").upsert(
          {
            user_id: currentUser.id,
            data: snapshot,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );
        if (error) throw error;
        syncStatus(
          "Your Mindful entries are synced to your account.",
          "success",
        );
      } catch (error) {
        syncStatus(`Could not sync yet. ${error.message}`, "error");
      } finally {
        isFlushing = false;
        const repeat = flushTimer === -1;
        flushTimer = 0;
        flushPromise = null;
        if (repeat) await flush();
      }
    })();
    return flushPromise;
  };
  const loadUserData = async (user, version) => {
    const guestData = readJson(
      localStorage.getItem(LOCAL_BACKUP_KEY),
      readLocalData(),
    );
    makePendingImport(user.id, guestData);
    syncStatus("Connecting your private account…");
    try {
      const { data, error } = await client
        .from("mindful_user_data")
        .select("data")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (version !== authVersion || currentUser?.id !== user.id) return;
      cloudData = data?.data && typeof data.data === "object" ? data.data : {};
      if (!cloudData["haven-profile"]) {
        const fullName =
          user.user_metadata?.full_name || user.email?.split("@")[0] || "";
        if (fullName)
          cloudData["haven-profile"] = {
            name: fullName,
            email: user.email || "",
            bio: "",
            avatar: fullName[0].toUpperCase(),
          };
      }
      const changed = !sameLocal(cloudData);
      writeLocalData(cloudData);
      loadedUserId = user.id;
      ready = true;
      syncStatus("Your private account is connected.", "success");
      refreshHeader();
      renderAccountState();
      if (changed && !pageIsAccount()) window.location.reload();
    } catch (error) {
      if (version !== authVersion || currentUser?.id !== user.id) return;
      ready = false;
      loadedUserId = "";
      const detail =
        error.code === "42P01" || /mindful_user_data/i.test(error.message)
          ? "Run supabase/schema.sql in your Supabase SQL Editor, then reload this page."
          : error.message;
      syncStatus(
        `Supabase sign-in is active, but the database is not ready. ${detail}`,
        "error",
      );
      refreshHeader();
      renderAccountState();
    }
  };

  const handleSession = async (user, eventName = "") => {
    const version = ++authVersion;
    currentUser = user || null;
    if (!currentUser) {
      const hadCloudUser = !!loadedUserId;
      ready = true;
      loadedUserId = "";
      cloudData = {};
      if (hadCloudUser) {
        restoreGuestSnapshot();
        if (!pageIsAccount()) window.location.reload();
      } else saveGuestSnapshot();
      refreshHeader();
      renderAccountState();
      document.body.classList.remove("cloud-checking");
      if (!pageIsAccount())
        syncStatus(
          "You’re using this browser’s local copy. Sign in to sync across devices.",
        );
      return;
    }
    refreshHeader();
    if (eventName === "PASSWORD_RECOVERY") {
      recoveryMode = true;
      showAuthMode("update-password");
    }
    if (loadedUserId === currentUser.id && ready) {
      renderAccountState();
      return;
    }
    await loadUserData(currentUser, version);
    document.body.classList.remove("cloud-checking");
    if (pageIsAccount()) renderAccountState();
  };

  const friendlyAuthError = (error) => {
    const message = error?.message || "Something went wrong. Please try again.";
    if (/invalid login credentials/i.test(message))
      return "That email and password combination was not recognized. If you already created this account, try Forgot password or check whether the email still needs verification.";
    if (/password should be at least/i.test(message))
      return "Choose a password with at least 8 characters.";
    if (/user already registered|already been registered/i.test(message))
      return "This email already has an account. Use Sign in, or choose Forgot password to set a password for it.";
    if (/redirect_to.*not allowed|redirect url.*not allowed/i.test(message))
      return "Supabase rejected the verification redirect. Add this local site URL to Authentication → URL Configuration → Redirect URLs.";
    if (/email not confirmed/i.test(message))
      return "This account still needs email verification. Open the latest confirmation email, or resend the verification link from Create account.";
    if (/failed to fetch|networkerror|load failed/i.test(message))
      return "Could not reach Supabase. Open Mindful through its local HTTP address (http://localhost:8000), not as a file, and check your connection.";
    return message;
  };
  const showAuthMode = (mode) => {
    if (!pageIsAccount()) return;
    ["login", "signup", "reset", "update-password"].forEach((name) => {
      const form = document.querySelector(`#${name}-form`);
      if (form) form.hidden = name !== mode;
    });
    const tabs = document.querySelectorAll("[data-auth-mode]");
    tabs.forEach((tab) =>
      tab.classList.toggle("active", tab.dataset.authMode === mode),
    );
    const title = document.querySelector("#auth-form-title");
    const descriptions = {
      login: [
        "Welcome back.",
        "Sign in to sync your Mindful entries and continue your personal routine.",
      ],
      signup: [
        "Create your private space.",
        "Your email and password are managed securely by Supabase Auth.",
      ],
      reset: [
        "Reset your password.",
        "We’ll send a password reset link to your email address.",
      ],
      "update-password": [
        "Choose a new password.",
        "Use at least 8 characters for your new password.",
      ],
    };
    if (title) title.textContent = descriptions[mode]?.[0] || "Your account";
    const description = document.querySelector("#auth-form-description");
    if (description) description.textContent = descriptions[mode]?.[1] || "";
    syncStatus("", "info");
  };

  const mergeImportData = (localData, existingData) => {
    const merged = { ...localData, ...existingData };
    const mergeArray = (
      localItems = [],
      cloudItems = [],
      getId = (item) => JSON.stringify(item),
    ) => {
      const map = new Map();
      [...localItems, ...cloudItems].forEach((item) =>
        map.set(getId(item), item),
      );
      return [...map.values()];
    };
    merged["haven-checkins"] = mergeArray(
      localData["haven-checkins"],
      existingData["haven-checkins"],
      (item) => JSON.stringify(item),
    ).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    merged["mindful-journal"] = mergeArray(
      localData["mindful-journal"],
      existingData["mindful-journal"],
      (item) => `${item.date || ""}:${item.text || ""}`,
    ).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    merged["haven-saved-resources"] = mergeArray(
      localData["haven-saved-resources"],
      existingData["haven-saved-resources"],
      (item) => item.id || JSON.stringify(item),
    );
    merged["mindful-goal-list"] = mergeArray(
      localData["mindful-goal-list"],
      existingData["mindful-goal-list"],
      (item) => item.id || JSON.stringify(item),
    );
    for (const key of ["mindful-routines", "mindful-goals"])
      merged[key] = { ...(localData[key] || {}), ...(existingData[key] || {}) };
    const localActivities = localData["mindful-activities"] || {},
      cloudActivities = existingData["mindful-activities"] || {};
    merged["mindful-activities"] = { ...localActivities, ...cloudActivities };
    Object.keys(localActivities).forEach((key) => {
      if (!cloudActivities[key]) return;
      merged["mindful-activities"][key] = {
        ...localActivities[key],
        ...cloudActivities[key],
        completed: !!(
          localActivities[key].completed || cloudActivities[key].completed
        ),
        completedCount: Math.max(
          localActivities[key].completedCount || 0,
          cloudActivities[key].completedCount || 0,
        ),
      };
    });
    for (const key of ["haven-profile", "haven-preferences", "mindful-theme"]) {
      if (existingData[key] === undefined) merged[key] = localData[key];
    }
    return Object.fromEntries(
      Object.entries(merged).filter(([, value]) => value !== undefined),
    );
  };

  const initializeAuthPage = () => {
    if (!pageIsAccount()) return;
    if (window.location.protocol === "file:") {
      const message = document.querySelector("#auth-message");
      if (message) {
        message.replaceChildren(
          document.createTextNode(
            "This page was opened as a file, so sign-in is unavailable here. With the local server running, open "
          ),
          Object.assign(document.createElement("a"), {
            href: "http://localhost:8000/account.html",
            textContent: "Mindful on localhost:8000",
          }),
          document.createTextNode(
            ". The Supabase redirect is already configured for this address."
          )
        );
        message.dataset.kind = "error";
      }
      document
        .querySelectorAll("#auth-forms input, #auth-forms button")
        .forEach((button) => (button.disabled = true));
      return;
    }
    if (!client) {
      document
        .querySelectorAll("#auth-forms input, #auth-forms button")
        .forEach((item) => {
          item.disabled = true;
        });
      renderAccountState();
      return;
    }
    document
      .querySelectorAll("[data-auth-mode]")
      .forEach((button) =>
        button.addEventListener("click", () =>
          showAuthMode(button.dataset.authMode),
        ),
      );
    document
      .querySelector("#login-form")
      ?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const button = event.currentTarget.querySelector('[type="submit"]');
        button.disabled = true;
        syncStatus("Signing in…");
        const form = new FormData(event.currentTarget);
        const { data, error } = await client.auth.signInWithPassword({
          email: form.get("email"),
          password: form.get("password"),
        });
        button.disabled = false;
        if (error) syncStatus(friendlyAuthError(error), "error");
        else if (data.session) {
          syncStatus("Signed in. Loading your entries…", "success");
          window.location.href = "index.html";
        }
      });
    document
      .querySelector("#signup-form")
      ?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const button = event.currentTarget.querySelector('[type="submit"]');
        button.disabled = true;
        const form = new FormData(event.currentTarget),
          name = String(form.get("name") || "").trim();
        if (
          String(form.get("password")) !== String(form.get("confirm-password"))
        ) {
          syncStatus("Those passwords do not match.", "error");
          button.disabled = false;
          return;
        }
        syncStatus("Creating your account…");
        const origin =
          window.location.origin === "null"
            ? undefined
            : `${window.location.origin}/account.html`;
        const { data, error } = await client.auth.signUp({
          email: form.get("email"),
          password: form.get("password"),
          options: {
            data: { full_name: name },
            ...(origin ? { emailRedirectTo: origin } : {}),
          },
        });
        button.disabled = false;
        const resendButton = document.querySelector("#resend-confirmation");
        if (error) {
          if (resendButton && /already registered/i.test(error.message || "")) {
            resendButton.hidden = false;
            resendButton.dataset.email = String(form.get("email") || "");
          }
          syncStatus(friendlyAuthError(error), "error");
        } else if (data.session) {
          syncStatus("Your account is ready. Opening Mindful…", "success");
          window.location.href = "index.html";
        } else if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        )
          syncStatus(
            "This email already has an account. Sign in, or choose Forgot password if you need to set or reset its password.",
            "error",
          );
        else {
          if (resendButton && !data.user?.email_confirmed_at) {
            resendButton.hidden = false;
            resendButton.dataset.email = String(form.get("email") || "");
            button.disabled = true;
            button.textContent = "Waiting for email confirmation";
          }
          syncStatus(
            "Check your inbox and spam folder for the confirmation link. The link returns to this local site, so keep the local server running while you confirm.",
            "success",
          );
        }
      });
    document
      .querySelector("#resend-confirmation")
      ?.addEventListener("click", async (event) => {
        const button = event.currentTarget,
          signup = document.querySelector("#signup-form"),
          email = button.dataset.email || new FormData(signup).get("email");
        if (!email) {
          syncStatus("Enter the account email address first.", "error");
          return;
        }
        button.disabled = true;
        syncStatus("Sending a new verification link…");
        const origin = `${window.location.origin}/account.html`;
        const { error } = await client.auth.resend({
          type: "signup",
          email,
          options: { emailRedirectTo: origin },
        });
        button.disabled = false;
        syncStatus(
          error
            ? friendlyAuthError(error)
            : "If this account is awaiting confirmation, a new link is on its way. Check your inbox and spam folder.",
          error ? "error" : "success",
        );
      });
    document
      .querySelector("#reset-form")
      ?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const button = event.currentTarget.querySelector('[type="submit"]');
        button.disabled = true;
        const origin =
          window.location.origin === "null"
            ? undefined
            : `${window.location.origin}/account.html`;
        const { error } = await client.auth.resetPasswordForEmail(
          form.get("email"),
          origin ? { redirectTo: origin } : {},
        );
        button.disabled = false;
        syncStatus(
          error
            ? friendlyAuthError(error)
            : "If an account exists for that email, a password reset link is on its way.",
          error ? "error" : "success",
        );
      });
    document
      .querySelector("#update-password-form")
      ?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const button = event.currentTarget.querySelector('[type="submit"]');
        button.disabled = true;
        const { error } = await client.auth.updateUser({
          password: form.get("password"),
        });
        button.disabled = false;
        if (!error) {
          recoveryMode = false;
          renderAccountState();
          const message = document.querySelector("#connected-message");
          if (message) {
            message.textContent = "Your password was updated.";
            message.dataset.kind = "success";
          }
        }
        syncStatus(
          error
            ? friendlyAuthError(error)
            : "Password updated. You can keep using Mindful.",
          error ? "error" : "success",
        );
      });
    document
      .querySelector("#import-local-button")
      ?.addEventListener("click", async () => {
        const pending = readJson(
          localStorage.getItem(accountKey(currentUser?.id)),
          null,
        );
        if (!currentUser || !pending || !hasData(pending)) return;
        const accepted = window.confirm(
          "Import the browser’s saved check-ins, journal notes, routine logs, activity progress, profile, and preferences to your signed-in Mindful account in this Supabase project? This sends those entries to your Supabase database. Existing cloud entries will be merged; the account’s existing values are kept where a day or setting conflicts.",
        );
        if (!accepted) return;
        const button = document.querySelector("#import-local-button");
        button.disabled = true;
        syncStatus("Importing your local entries…");
        try {
          const { data: record, error: loadError } = await client
            .from("mindful_user_data")
            .select("data")
            .eq("user_id", currentUser.id)
            .maybeSingle();
          if (loadError) throw loadError;
          cloudData = mergeImportData(pending, record?.data || cloudData);
          const { error } = await client.from("mindful_user_data").upsert(
            {
              user_id: currentUser.id,
              data: cloudData,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" },
          );
          if (error) throw error;
          writeLocalData(cloudData);
          localStorage.setItem(
            importedKey(currentUser.id),
            JSON.stringify(pending),
          );
          localStorage.removeItem(accountKey(currentUser.id));
          syncStatus("Your browser entries were imported.", "success");
          window.location.reload();
        } catch (error) {
          button.disabled = false;
          syncStatus(
            `Could not import those entries. ${error.message}`,
            "error",
          );
        }
      });
    document
      .querySelector("#auth-signout")
      ?.addEventListener("click", async () => {
        const { error } = await window.mindfulCloud.signOut();
        if (error) syncStatus(error.message, "error");
      });
    renderAccountState();
  };

  const api = {
    get user() {
      return currentUser;
    },
    get ready() {
      return ready;
    },
    get configured() {
      return !!client;
    },
    async signOut() {
      if (!client) return { error: new Error("Supabase is not configured.") };
      await flush();
      return client.auth.signOut();
    },
    async save(key, value) {
      if (!APP_KEYS.includes(key)) return;
      if (!currentUser) {
        saveGuestSnapshot();
        return;
      }
      if (!ready) return;
      cloudData[key] = value;
      if (flushTimer && flushTimer !== -1) clearTimeout(flushTimer);
      if (isFlushing) flushTimer = -1;
      else
        flushTimer = setTimeout(() => {
          flushTimer = 0;
          void flush();
        }, 700);
    },
  };
  window.mindfulCloud = api;
  document.body?.classList.add("cloud-checking");
  setupToolbar();
  refreshHeader();

  if (
    !CONFIG?.url ||
    !CONFIG?.publishableKey ||
    !window.supabase?.createClient
  ) {
    ready = true;
    document.body?.classList.remove("cloud-checking");
    syncStatus(
      !window.supabase?.createClient
        ? "Supabase’s browser library did not load. Check your internet connection."
        : "Add the project URL and publishable key in supabase-config.js.",
      "error",
    );
    initializeAuthPage();
    return;
  }

  client = window.supabase.createClient(CONFIG.url, CONFIG.publishableKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  });
  window.mindfulCloud.client = client;
  initializeAuthPage();
  client.auth.onAuthStateChange((event, session) => {
    window.setTimeout(() => {
      void handleSession(session?.user || null, event);
    }, 0);
  });
  client.auth
    .getSession()
    .then(({ data, error }) => {
      if (error) {
        document.body.classList.remove("cloud-checking");
        syncStatus(error.message, "error");
        return;
      }
      return handleSession(data.session?.user || null, "INITIAL_SESSION");
    })
    .catch((error) => {
      document.body.classList.remove("cloud-checking");
      syncStatus(error.message, "error");
    });
})();
