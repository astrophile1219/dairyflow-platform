import React, { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

import {
  BarChart3,
  BookOpen,
  Building2,
  ChevronRight,
  ClipboardList,
  CloudOff,
  LayoutDashboard,
  LogOut,
  Wallet,
  KeyRound,
  UserRound,
  Milk,
  Plus,
  ReceiptText,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { api, retryable } from "./services/api.js";
import { dayKey, receiptCode } from "./shared/format.js";
import { useConnectivity } from "./services/useConnectivity.js";
import {
  pending,
  drainQueue,
  retireClearedEntries,
} from "./services/offline.js";
import { Brand, Field, Modal, Receipt } from "./shared/components.jsx";
import { CollectionForm } from "./collections/CollectionForm.jsx";
import { FarmerForm } from "./farmers/FarmerForm.jsx";
import { Form } from "./shared/Form.jsx";
import { PaymentForm } from "./finance/PaymentForm.jsx";
import { Language, LangChange, Theme } from "./shared/Preferences.jsx";
import { Dashboard } from "./overview/Dashboard.jsx";
import { PasswordDialog } from "./staff/PasswordDialog.jsx";
import { PasswordField, SenderField } from "./staff/AccountFields.jsx";
import { ProfileDialog } from "./staff/ProfileDialog.jsx";
import { NavigationToggle } from "./app/NavigationToggle.jsx";
import { Settings } from "./staff/Settings.jsx";
import { Audit } from "./staff/Audit.jsx";
import { AdjustmentForm } from "./finance/AdjustmentForm.jsx";
import { Records } from "./app/Records.jsx";
import { Charts } from "./rates/Charts.jsx";
import { CollectionExport } from "./collections/CollectionLog.jsx";
import { Locale, useLocale } from "./shared/locale.js";

import "./style.css";

const nav = [
  [
    "Operations",
    [
      ["Overview", LayoutDashboard],
      ["Collections", Milk],
      ["Farmers", Users],
      ["Rate charts", SlidersHorizontal],
    ],
  ],
  [
    "Administration",
    [
      ["Payments", Wallet],
      ["Ledger", BookOpen],
      ["Receipts", ReceiptText],
      ["Reports", BarChart3],
      ["Offline queue", CloudOff],
      ["Staff", ShieldCheck],
      ["Audit log", ClipboardList],
      ["Settings", SlidersHorizontal],
    ],
  ],
];
const protectedPages = ["Ledger", "Reports", "Staff", "Audit log", "Settings"];
function readRoute() {
  try {
    return (
      nav
        .flatMap(([, items]) => items)
        .find(
          ([name]) =>
            name === decodeURIComponent(location.hash.slice(1).split("?")[0]),
        )?.[0] || "Overview"
    );
  } catch {
    return "Overview";
  }
}
const go = (page, filters = {}) => {
  const query = new URLSearchParams(filters).toString();
  location.hash = encodeURIComponent(page) + (query ? "?" + query : "");
};
function Login({ onLogin }) {
  const { t } = useLocale();
  return (
    <main className="login">
      <section className="login-art">
        <Brand />
        <div className="art-title">
          <span className="kicker">{t("Dairy operations")}</span>
          <h1>
            {t("Milk collection")}
            <br />
            <em>{t("and farmer accounts")}</em>
          </h1>
        </div>
        <div className="hills" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <footer>DairyFlow &nbsp; / &nbsp; {t("Collection centre")}</footer>
      </section>
      <section className="login-form">
        <div>
          <div className="login-preferences">
            <Theme />
            <Language />
          </div>
          <span className="logo-square">
            <ShieldCheck />
          </span>
          <p className="kicker">{t("Staff workspace")}</p>
          <h1>{t("Sign in")}</h1>
          <p>{t("Access your collection centre.")}</p>
          <Form
            label="Sign in"
            submit={async (f) => {
              if (!f.get("mobile")) f.delete("mobile");
              onLogin(await api("/auth/login", "POST", Object.fromEntries(f)));
            }}
          >
            <Field label="Email">
              <input
                autoFocus
                type="email"
                maxLength="254"
                name="email"
                autoComplete="username"
                required
              />
            </Field>
            <PasswordField label="Password" name="password" />
            <SenderField optional />
          </Form>
        </div>
      </section>
    </main>
  );
}
function Console() {
  const { lang, t } = useLocale();
  const [routeHash, setRouteHash] = useState(location.hash);
  const [user, setUser] = useState(undefined),
    [data, setData] = useState(null),
    [page, setPage] = useState(readRoute),
    [modal, setModal] = useState(null),
    [menu, setMenu] = useState(false),
    [queue, setQueue] = useState([]),
    [queueError, setQueueError] = useState(false),
    [working, setWorking] = useState(false),
    [reachable, setReachable] = useState(true),
    [notice, setNotice] = useState(""),
    [loadError, setLoadError] = useState("");
  const { network, server, internet } = useConnectivity(Boolean(user));
  const online = network && server !== false;
  const verifiedStorage = useRef(null);
  const latestWorkspace = useRef(0);
  const queuePending = useRef(false);
  queuePending.current = queue.some((item) => item.reason === "Pending sync");
  const syncing = useRef(Promise.resolve());
  const sessionEpoch = useRef(0);
  const admin = user?.roles?.some(
    (r) => (r.name || "").replace("ROLE_", "") === "ADMIN",
  );
  const allowed = (name) =>
    nav.some(([, items]) => items.some(([v]) => v === name)) &&
    (admin || !protectedPages.includes(name));
  const close = () => setModal(null);
  const clear = useCallback(() => {
    sessionEpoch.current++;
    verifiedStorage.current = null;
    setUser(null);
    setMenu(false);
    setData(null);
    setModal(null);
    setQueue([]);
    setQueueError(false);
    setWorking(false);
    setReachable(true);
    setLoadError("");
    setNotice("");
    sessionStorage.removeItem("workspace");
    sessionStorage.removeItem("staff");
    sessionStorage.removeItem("verifiedAt");
  }, []);
  useEffect(() => {
    const epoch = sessionEpoch.current;
    const otherTab = (event) => {
      if (event.key === "dairyflow-session-change") clear();
    };
    window.addEventListener("storage", otherTab);
    const expired = () => {
      clear();
      setNotice("Session expired. Sign in to continue.");
    };
    const route = () => {
      setPage(readRoute());
      setRouteHash(location.hash);
      window.scrollTo(0, 0);
      setMenu(false);
      setModal(null);
    };
    window.addEventListener("session-expired", expired);
    window.addEventListener("hashchange", route);
    api("/auth/me")
      .then((account) => {
        if (sessionEpoch.current === epoch) setUser(account);
      })
      .catch((e) => {
        if (sessionEpoch.current !== epoch) return;
        if (
          retryable(e) &&
          sessionStorage.staff &&
          Date.now() - Number(sessionStorage.verifiedAt || 0) < 30 * 60_000
        ) {
          try {
            setReachable(false);
            setUser(JSON.parse(sessionStorage.staff));
          } catch {
            clear();
          }
        } else clear();
      });
    return () => {
      window.removeEventListener("storage", otherTab);
      window.removeEventListener("session-expired", expired);
      window.removeEventListener("hashchange", route);
    };
  }, [clear]);
  const reload = useCallback(async () => {
    if (!user) return;
    const epoch = sessionEpoch.current;
    const request = ++latestWorkspace.current;
    const next = await api("/dairy/workspace");
    if (epoch !== sessionEpoch.current) return;
    if (request !== latestWorkspace.current) return next;
    setReachable(true);
    setData(next);
    setLoadError("");
    try {
      const cache = (data) =>
        sessionStorage.setItem(
          "workspace",
          JSON.stringify({ email: user.email, admin, data }),
        );
      try {
        cache(next);
      } catch {
        // A large journal can exceed session storage. Keep the desk usable on reload.
        const today = dayKey();
        cache({
          ...next,
          entries: next.entries.filter(
            (e) => e.kind === "Collection" && e.occurred_at.startsWith(today),
          ),
        });
      }
      sessionStorage.setItem("staff", JSON.stringify(user));
      sessionStorage.setItem("verifiedAt", String(Date.now()));
    } catch {
      sessionStorage.removeItem("workspace");
      setNotice("Offline storage is unavailable on this device.");
    }
    return next;
  }, [user, admin]);
  const sync = useCallback(async () => {
    if (!user) return;
    const epoch = sessionEpoch.current;
    const work = syncing.current
      .catch(() => {})
      .then(async () => {
        if (epoch !== sessionEpoch.current) return;
        const active = () => epoch === sessionEpoch.current;
        if (!navigator.onLine) return;
        setWorking(true);
        try {
          // Read the centre's reset boundary before replaying an old browser queue.
          const initial = !verifiedStorage.current ? await reload() : null;
          if (!active()) return;
          const scope = {
            email: user.email,
            storageId: initial?.settings.storage_id ?? verifiedStorage.current,
          };
          let sent = 0;
          try {
            if (initial) {
              await retireClearedEntries(
                scope,
                initial.settings.cleared_through_farmer_id,
              );
              if (!active()) return;
              verifiedStorage.current = scope.storageId;
            }
            ({ sent } = await drainQueue(scope, active));
            const rows = await pending(scope);
            if (active()) {
              setQueue(rows);
              setQueueError(false);
            }
          } catch {
            if (active()) {
              setQueueError(true);
              setNotice("Offline storage is unavailable on this device.");
            }
          }
          if (!active()) return;
          if (!initial || sent) await reload();
          if (active() && sent) setNotice(t("Synchronized") + " · " + sent);
        } catch (error) {
          if (active() && retryable(error)) setReachable(false);
          throw error;
        } finally {
          if (active()) setWorking(false);
        }
      });
    syncing.current = work;
    return work;
  }, [user, reload]);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    let cached;
    try {
      cached = JSON.parse(sessionStorage.getItem("workspace"));
    } catch {
      sessionStorage.removeItem("workspace");
    }
    const validCache =
      cached?.email === user.email && cached.admin === admin && cached.data?.settings?.storage_id;
    if (!online && validCache) setData((previous) => previous ?? cached.data);
    pending({ email: user.email, storageId: validCache })
      .then((rows) => {
        if (alive) setQueue(rows);
      })
      .catch(() => {
        if (alive) {
          setQueueError(true);
          setNotice("Offline storage is unavailable on this device.");
        }
      });
    if (online)
      sync().catch((e) => {
        if (!alive) return;
        if (validCache && retryable(e))
          setData((previous) => previous ?? cached.data);
        else setLoadError(e.message);
      });
    const activityKey = "dairyflow-activity:" + user.email;
    const markActivity = () =>
      localStorage.setItem(activityKey, String(Date.now()));
    if (!localStorage.getItem(activityKey)) markActivity();
    window.addEventListener("pointerdown", markActivity);
    window.addEventListener("keydown", markActivity);
    const resume = () => {
      if (
        online &&
        !document.hidden &&
        Date.now() - Number(localStorage.getItem(activityKey)) < 30 * 60_000
      )
        sync().catch(() => {});
    };
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    const timer = setInterval(() => {
      const idle = Date.now() - Number(localStorage.getItem(activityKey));
      if (idle >= 30 * 60_000) {
        if (navigator.onLine) api("/auth/logout", "POST").catch(() => {});
        window.dispatchEvent(new Event("session-expired"));
      } else if (
        (idle < 60_000 ||
          readRoute() === "Overview" ||
          readRoute() === "Receipts" ||
          readRoute() === "Offline queue" ||
          queuePending.current) &&
        online &&
        !document.hidden
      ) {
        sync().catch(() => {});
      }
    }, 20000);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pointerdown", markActivity);
      window.removeEventListener("keydown", markActivity);
    };
  }, [user, online, reload, sync, admin]);
  useEffect(() => {
    if (notice) {
      const tm = setTimeout(() => setNotice(""), 5000);
      return () => clearTimeout(tm);
    }
  }, [notice]);
  async function save(body, print = false) {
    const epoch = sessionEpoch.current;
    const active = () => epoch === sessionEpoch.current;
    const scope = { email: user.email, storageId: data.settings.storage_id };
    let outcome;
    try {
      outcome = await drainQueue(
        scope,
        active,
        body,
        online && verifiedStorage.current === scope.storageId,
      );
    } catch {
      if (active()) setQueueError(true);
      throw Error("Could not save offline. Keep this form open and reconnect.");
    }
    if (!active()) return;
    try {
      const rows = await pending(scope);
      if (!active()) return;
      setQueue(rows);
      setQueueError(false);
    } catch {
      // The POST may already have committed. Never ask the operator to post it again.
      if (!active()) return;
      setQueueError(true);
    }
    if (outcome.review) {
      close();
      setNotice(outcome.review + " · " + t("Offline queue"));
      return;
    }
    const result = outcome.confirmed;
    if (!result) {
      setReachable(false);
      close();
      setNotice("Collection saved on this device for synchronization.");
      if (online) sync().catch(() => {});
      return;
    }
    try {
      const next = await reload();
      if (!next) return;
      let row = next.entries.find((e) => e.id === result.id);
      if (!row) {
        const query = new URLSearchParams({
          farmer: body.farmerId,
          search: receiptCode(result.id),
          from: body.occurredAt.slice(0, 10),
          to: body.occurredAt.slice(0, 10),
        });
        row = (await api("/dairy/collections?" + query)).rows.find(
          (e) => e.id === result.id,
        );
      }
      if (!active()) return;
      setModal(row ? { name: "receipt", row, print } : null);
      setNotice("Collection saved");
    } catch (error) {
      // The server already committed the delivery. Retry the refresh only.
      if (error.status === 401) return;
      close();
      setLoadError(t("Collection saved. Refresh the log to see it."));
    }
  }
  const done = async () => {
    close();
    try {
      if (await reload()) setNotice("Changes saved");
    } catch (error) {
      if (error.status !== 401)
        setLoadError(t("Entry saved. Refresh the ledger to see it."));
    }
  };
  async function farmerSaved(code) {
    const confirmation =
      t(modal.row ? "Farmer updated" : "Farmer registered") + " · " + code;
    close();
    setNotice(confirmation);
    try {
      await reload();
    } catch (error) {
      if (error.status !== 401)
        setLoadError(
          confirmation +
            ". " +
            t("Refresh the directory to see the saved record."),
        );
    }
  }
  const guard =
    (fn) =>
    async (...args) => {
      try {
        await fn(...args);
      } catch (e) {
        setNotice(e.message);
      }
    };
  if (user === undefined)
    return (
      <main className="loading" role="status">
        <Brand />
        <p>{t("Opening workspace…")}</p>
      </main>
    );
  if (!user)
    return (
      <>
        <Login
          onLogin={(u) => {
            localStorage.setItem(
              "dairyflow-session-change",
              crypto.randomUUID(),
            );
            setNotice("");
            localStorage.setItem(
              "dairyflow-activity:" + u.email,
              String(Date.now()),
            );
            setUser(u);
          }}
        />
        {notice && (
          <div role="status" className="toast">
            {t(notice)}
          </div>
        )}
      </>
    );
  const connected = online && reachable;
  const connectionStatus =
    !connected || internet === false
      ? "Offline"
      : internet == null || server == null
        ? "Checking…"
        : "Online";
  const current = allowed(page) ? page : "Overview";
  const navigate = (name, filters) =>
    go(allowed(name) ? name : "Collections", filters);
  return (
    <div className="shell">
      <NavigationToggle menu={menu} setMenu={setMenu} />
      <aside id="navigation" className={"sidebar " + (menu ? "shown" : "")}>
        <Brand />
        <div className="centre">
          <Building2 />
          <div>
            <b>{t(data?.settings?.centre_name || "Collection centre")}</b>
            <small>{t("DairyFlow workspace")}</small>
          </div>
        </div>
        <nav>
          {nav.map(([section, items]) => (
            <section key={section}>
              <p>{t(section)}</p>
              {items
                .filter(([k]) => allowed(k))
                .map(([k, Icon]) => (
                  <a
                    key={k}
                    href={"#" + encodeURIComponent(k)}
                    aria-current={current === k ? "page" : undefined}
                    className={current === k ? "on" : ""}
                    onClick={() => setMenu(false)}
                  >
                    <Icon size={18} />
                    {t(k)}
                    {k === "Offline queue" && queue.length > 0 && (
                      <small>{queue.length}</small>
                    )}
                  </a>
                ))}
            </section>
          ))}
        </nav>
        <button
          className="password-action"
          disabled={!connected}
          onClick={() => {
            setMenu(false);
            setModal({ name: "profile" });
          }}
        >
          <UserRound size={16} />
          {t("My profile")}
        </button>
        <button
          className="password-action"
          onClick={() => {
            setMenu(false);
            setModal({ name: "password" });
          }}
        >
          <KeyRound size={16} />
          {t("Change password")}
        </button>
        <div className="account">
          <i>{user.name?.slice(0, 1)}</i>
          <div>
            <b>{user.name}</b>
            <small>{t(admin ? "Administrator" : "Operator")}</small>
          </div>
          <button
            className="icon"
            aria-label={t("Sign out")}
            onClick={guard(async () => {
              await api("/auth/logout", "POST");
              clear();
              localStorage.setItem(
                "dairyflow-session-change",
                crypto.randomUUID(),
              );
            })}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <main className="main" inert={menu}>
        <div className="topbar">
          <span>{t("Workspace")}</span>
          <ChevronRight size={14} />
          <b>{t(current)}</b>
          <div className="status" aria-live="polite">
            <i className={connectionStatus === "Online" ? "" : "offline"} />
            {t(connectionStatus)}
          </div>
          <Theme />
          <Language />
        </div>
        <div className="content">
          {connected && internet === false && (
            <p className="offline-banner">
              {t(
                "Internet unavailable. DairyFlow is connected to your centre and can still save collections.",
              )}
            </p>
          )}
          {!connected && (
            <p className="offline-banner">
              {t(
                "Offline. Balances show the last sync. New collections stay on this device.",
              )}
            </p>
          )}
          <div className="page-title">
            <div>
              <span className="kicker">{t("Collection centre")}</span>
              <h1>{t(current === "Overview" ? "Centre overview" : current)}</h1>
            </div>
            {current === "Collections" ? (
              <CollectionExport admin={admin} online={connected} />
            ) : (
              <button
                className="primary"
                disabled={!data}
                onClick={() => setModal({ name: "collect" })}
              >
                <Plus size={17} />
                {t("Record milk")}
              </button>
            )}
          </div>
          {loadError && (
            <p className="error">
              {loadError} <button onClick={guard(sync)}>{t("Retry")}</button>
            </p>
          )}
          {!data ? (
            <p className="loading-records" role="status">
              {t(loadError ? "No records" : "Loading centre records…")}
            </p>
          ) : !allowed(page) ? (
            <p>
              Page unavailable for this account.{" "}
              <a href="#Overview">Overview</a>
            </p>
          ) : current === "Overview" ? (
            <Dashboard
              data={data}
              admin={admin}
              open={setModal}
              queued={queue.length}
              go={navigate}
              receipt={(row) => setModal({ name: "receipt", row })}
            />
          ) : current === "Settings" ? (
            <Settings data={data} refresh={reload} />
          ) : current === "Audit log" ? (
            <Audit />
          ) : current === "Rate charts" ? (
            <Charts data={data} admin={admin} refresh={reload} />
          ) : (
            <Records
              routeHash={routeHash}
              done={done}
              key={current}
              save={save}
              online={connected}
              page={current}
              data={data}
              queue={queue}
              admin={admin}
              open={setModal}
              receipt={(row) => setModal({ name: "receipt", row })}
              working={working}
              queueError={queueError}
              internet={network && internet}
              refresh={guard(sync)}
              editQueue={(r) => setModal({ name: "collect", initial: r.body })}
              checkReceipt={guard(async (id) => {
                const result = await api("/dairy/notifications/" + id + "/check", "POST");
                await reload();
                setNotice(result.message);
              })}
              smsAction={guard(async (action, id) => {
                const path = id ? id + "/" + action : action;
                const result = await api("/dairy/notifications/" + path, "POST");
                await reload();
                if (action === "resolve") setNotice(t("Manually resolved"));
                else setNotice(t("Queued for retry") + " · " + (result?.count ?? 1));
              })}
            />
          )}
        </div>
      </main>
      {modal?.name === "profile" && (
        <ProfileDialog
          user={user}
          close={close}
          done={(profile) => {
            setUser(profile);
            close();
            setNotice("Changes saved");
          }}
        />
      )}
      {modal?.name === "password" && (
        <PasswordDialog
          close={close}
          done={() => {
            clear();
            localStorage.setItem(
              "dairyflow-session-change",
              crypto.randomUUID(),
            );
            setNotice("Password changed. Sign in again.");
          }}
        />
      )}
      {modal?.name === "collect" && (
        <CollectionForm
          data={data}
          queue={queue}
          online={connected}
          save={save}
          initial={modal.initial}
          close={close}
        />
      )}
      {modal?.name === "farmer" && (
        <FarmerForm row={modal.row} close={close} done={farmerSaved} />
      )}
      {modal?.name === "adjust" && (
        <AdjustmentForm data={data} done={done} close={close} />
      )}
      {modal?.name === "payment" && (
        <PaymentForm
          farmerId={modal.row?.id}
          data={data}
          close={close}
          done={done}
        />
      )}
      {modal?.name === "receipt" && (
        <Receipt
          row={modal.row}
          autoPrint={modal.print}
          close={close}
          next={() => {
            if (current === "Collections") {
              close();
              document.querySelector(".collection-desk input")?.focus();
            } else setModal({ name: "collect" });
          }}
        />
      )}
      {modal?.name === "success" && (
        <Modal title={modal.message} close={close} />
      )}
      {notice && (
        <div role="status" className="toast">
          {t(notice)}
          <button
            className="icon"
            aria-label="Dismiss"
            onClick={() => setNotice("")}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
function App() {
  const [lang, setLang] = useState(
    () => localStorage.getItem("language") || "en-IN",
  );
  useEffect(() => {
    localStorage.setItem("language", lang);
    document.documentElement.lang = lang;
  }, [lang]);
  return (
    <Locale.Provider value={lang}>
      <LangChange.Provider value={setLang}>
        <Console />
      </LangChange.Provider>
    </Locale.Provider>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
if ("serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
