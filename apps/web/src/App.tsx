import type { ReactElement } from "react";
import { useEffect } from "react";
import { useI18n } from "./i18n/index.js";
import { useRoute } from "./lib/router.js";
import { Icon, type IconName } from "./ui/Icon.js";
import { ProjectsPage } from "./pages/ProjectsPage.js";
import { ProjectPage } from "./pages/ProjectPage.js";
import { PacksPage } from "./pages/PacksPage.js";
import { SettingsPage } from "./pages/SettingsPage.js";

interface NavItem {
  to: string;
  labelKey: "nav.projects" | "nav.packs" | "nav.settings";
  icon: IconName;
}

const NAV: NavItem[] = [
  { to: "/", labelKey: "nav.projects", icon: "projects" },
  { to: "/packs", labelKey: "nav.packs", icon: "layers" },
  { to: "/settings", labelKey: "nav.settings", icon: "settings" },
];

export function App(): ReactElement {
  const { path, navigate } = useRoute();
  const { t, locale, setLocale } = useI18n();

  useEffect(() => {
    document.title = t("app.name");
  }, [t, locale]);

  const projectMatch = /^\/projects\/([^/]+)$/.exec(path);
  const active = projectMatch ? "/" : path;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">
            <Icon name="film" size={18} />
          </span>
          <span>
            <span className="brand-name">{t("app.name")}</span>
            <span className="brand-sub" style={{ display: "block" }}>
              {t("app.tagline")}
            </span>
          </span>
        </div>

        <nav className="nav">
          {NAV.map((item) => (
            <button
              key={item.to}
              type="button"
              className="nav-item"
              aria-current={active === item.to ? "page" : undefined}
              onClick={() => navigate(item.to)}
            >
              <Icon name={item.icon} size={18} />
              <span className="nav-label">{t(item.labelKey)}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-foot">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLocale(locale === "ar" ? "en" : "ar")}>
            {t("common.language")}
          </button>
          <div className="sidebar-note">
            {t("app.version")} · 0.1.0
          </div>
        </div>
      </aside>

      <main className="main">
        {projectMatch ? (
          <ProjectPage id={projectMatch[1] ?? ""} navigate={navigate} />
        ) : path === "/packs" ? (
          <PacksPage />
        ) : path === "/settings" ? (
          <SettingsPage />
        ) : (
          <ProjectsPage navigate={navigate} />
        )}
      </main>
    </div>
  );
}
