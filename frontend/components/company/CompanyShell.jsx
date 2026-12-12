"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "../../lib/AuthProvider";
import {
  getCompanies,
  getCompany,
  getActiveCompanyId,
  setActiveCompanyId as persistActiveCompanyId,
} from "../../lib/company";
import {
  Activity,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  FileText,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Send,
  Sparkles,
  UserRound,
  Users,
  X,
} from "lucide-react";
import PageTransition from "../ui/PageTransition";

const CompanyContext = createContext(null);

export const useCompany = () => useContext(CompanyContext);

const NAV_GROUPS = [
  {
    title: "Overview",
    items: [
      {
        href: "/company",
        label: "Dashboard",
        icon: LayoutDashboard,
      },
    ],
  },
  {
    title: "Company Management",
    items: [
      {
        href: "/company/profile",
        label: "Profile & Brand",
        icon: Building2,
        permission: "company.view",
      },
      {
        href: "/company/members",
        label: "Team & Permissions",
        icon: Users,
        permission: "members.view",
      },
    ],
  },
  {
    title: "Social Media",
    items: [
      {
        href: "/company/social",
        label: "Social Accounts",
        icon: Link2,
        permission: "social_accounts.view",
      },
      {
        href: "/company/posts",
        label: "Posts",
        icon: FileText,
        permission: "posts.view",
      },
      {
        href: "/company/schedule",
        label: "Content Schedule",
        icon: CalendarClock,
        permission: "posts.view",
      },
      {
        href: "/publish-post",
        label: "Publish Content",
        icon: Send,
        permission: "posts.create",
      },
      {
        href: "/pending-approvals",
        label: "Approval Center",
        icon: CheckCircle2,
        permission: ["posts.approve", "posts.reject"],
      },
      {
        href: "/published-posts",
        label: "Published Posts",
        icon: Activity,
        permission: "posts.view",
      },
    ],
  },
  {
    title: "AI Content",
    items: [
      {
        href: "/ai-generator",
        label: "AI Content Studio",
        icon: Sparkles,
        permission: "ai.generate",
      },
      {
        href: "/content-history",
        label: "Content Library",
        icon: History,
        permission: "posts.view",
      },
      {
        href: "/media-library",
        label: "Media Library",
        icon: ImageIcon,
        permission: "media.view",
      },
    ],
  },
  {
    title: "Insights",
    items: [
      {
        href: "/analytics",
        label: "Platform Analytics",
        icon: BarChart3,
        platformAdminOnly: true,
      },
    ],
  },
  {
    title: "Settings",
    items: [
      {
        href: "/profile",
        label: "My Account",
        icon: UserRound,
      },
    ],
  },
];

export default function CompanyShell({ children }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const [companies, setCompanies] = useState([]);
  const [activeCompanyId, setActiveCompanyIdState] = useState(null);
  const [permissions, setPermissions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadCompanies = async () => {
      setLoading(true);
      setError("");

      try {
        const data = await getCompanies();
        const list = Array.isArray(data?.companies) ? data.companies : [];

        if (cancelled) return;

        setCompanies(list);

        const storedId = getActiveCompanyId();
        const preferred = list.find(
          (company) => String(company.companyId) === String(storedId)
        );
        const nextCompany = preferred || list[0] || null;
        const nextId = nextCompany ? String(nextCompany.companyId) : null;

        setActiveCompanyIdState(nextId);
        persistActiveCompanyId(nextId);
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message || "Could not load companies");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadCompanies();

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  useEffect(() => {
    let cancelled = false;

    const loadMembershipPermissions = async () => {
      setPermissions(null);

      if (!activeCompanyId) {
        return;
      }

      try {
        const data = await getCompany(activeCompanyId);

        if (!cancelled) {
          setPermissions(
            Array.isArray(data?.membership?.permissions)
              ? data.membership.permissions
              : []
          );
        }
      } catch {
        if (!cancelled) {
          // Mark permissions as resolved so the UI does not wait forever.
          setPermissions([]);
        }
      }
    };

    loadMembershipPermissions();

    return () => {
      cancelled = true;
    };
  }, [activeCompanyId]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  const activeCompany = useMemo(
    () =>
      companies.find(
        (company) => String(company.companyId) === String(activeCompanyId)
      ) || null,
    [companies, activeCompanyId]
  );

  const setActiveCompany = useCallback((companyId) => {
    const nextId = companyId ? String(companyId) : null;
    setActiveCompanyIdState(nextId);
    persistActiveCompanyId(nextId);
  }, []);

  const refreshCompanies = useCallback(
    () => setRefreshKey((value) => value + 1),
    []
  );

  const role = activeCompany?.role || null;

  const can = useCallback(
    (permission) => {
      if (!permission) return true;

      if (permissions !== null) {
        const required = Array.isArray(permission) ? permission : [permission];
        return required.some((item) => permissions.includes(item));
      }

      // While permissions load, only owners are assumed to have full access.
      return role === "owner";
    },
    [permissions, role]
  );

  const visibleNavGroups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => {
          if (item.platformAdminOnly) return user?.role === "admin";
          return can(item.permission);
        }),
      })).filter((group) => group.items.length > 0),
    [can, user?.role]
  );

  const contextValue = useMemo(
    () => ({
      user,
      companies,
      activeCompany,
      activeCompanyId,
      role,
      permissions,
      can,
      setActiveCompany,
      refreshCompanies,
      loading,
      error,
    }),
    [
      user,
      companies,
      activeCompany,
      activeCompanyId,
      role,
      permissions,
      can,
      setActiveCompany,
      refreshCompanies,
      loading,
      error,
    ]
  );

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-300">
        <div className="flex items-center gap-3">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          Loading company workspace...
        </div>
      </div>
    );
  }

  const isActivePath = (href) =>
    href === "/company" || href === "/profile"
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);

  const renderNav = () => (
    <nav className="flex-1 space-y-6 overflow-y-auto px-4 py-5">
      {visibleNavGroups.map((group) => (
        <div key={group.title}>
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {group.title}
          </p>
          <div className="mt-2 space-y-1">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = isActivePath(href);

              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                    active
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                  }`}
                >
                  <Icon size={17} />
                  {label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <CompanyContext.Provider value={contextValue}>
      <div className="min-h-screen bg-slate-50 text-slate-800 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-200">
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex">
          <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-5 dark:border-slate-800">
            <Link
              href="/company"
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white"
              aria-label="Company workspace home"
            >
              <Building2 size={22} />
            </Link>
            <div>
              <p className="text-base font-bold text-slate-900 dark:text-white">
                Asefa Media AI
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Company Workspace
              </p>
            </div>
          </div>

          <div className="border-b border-slate-200 px-4 py-4 dark:border-slate-800">
            {activeCompany ? (
              <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-950/60">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Active company
                </p>
                <p className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-white">
                  {activeCompany.name}
                </p>
                <p className="mt-0.5 text-xs capitalize text-slate-500 dark:text-slate-400">
                  {activeCompany.role}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 px-4 py-3 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No company yet. Create one to get started.
              </div>
            )}
          </div>

          {renderNav()}

          <div className="border-t border-slate-200 px-4 py-4 dark:border-slate-800">
            <div className="mb-3 flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-200 text-sm font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {(user?.name || "U").charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {user?.name || "User"}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {user?.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <LogOut size={16} />
              Logout
            </button>
          </div>
        </aside>

        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileNavOpen(false)}
              className="absolute inset-0 bg-slate-900/50"
            />
            <aside className="relative flex h-full w-72 max-w-[85%] flex-col bg-white shadow-xl dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
                    <Building2 size={20} />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Asefa Media AI
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Company Workspace
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  aria-label="Close menu"
                >
                  <X size={18} />
                </button>
              </div>

              {activeCompany && (
                <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {activeCompany.name}
                  </p>
                  <p className="text-xs capitalize text-slate-500 dark:text-slate-400">
                    {activeCompany.role}
                  </p>
                </div>
              )}

              {renderNav()}

              <div className="border-t border-slate-200 px-4 py-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={logout}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <LogOut size={16} />
                  Logout
                </button>
              </div>
            </aside>
          </div>
        )}

        <div className="lg:pl-72">
          <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
                aria-label="Open navigation"
              >
                <Menu size={18} />
              </button>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  {activeCompany ? activeCompany.name : "Company Workspace"}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {activeCompany
                    ? `${activeCompany.role} workspace`
                    : "Create a company to begin"}
                </p>
              </div>

              {companies.length > 0 && (
                <select
                  value={activeCompanyId || ""}
                  onChange={(event) => setActiveCompany(event.target.value)}
                  className="max-w-[220px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  aria-label="Active company"
                >
                  {companies.map((company) => (
                    <option
                      key={String(company.companyId)}
                      value={String(company.companyId)}
                    >
                      {company.name} · {company.role}
                    </option>
                  ))}
                </select>
              )}

              <div className="hidden items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300 sm:flex">
                <UserRound size={15} />
                <span className="max-w-[140px] truncate">{user?.name}</span>
              </div>
            </div>
          </header>

          <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
            {error && (
              <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                {error}
              </div>
            )}
            <PageTransition>{children}</PageTransition>
          </main>
        </div>
      </div>
    </CompanyContext.Provider>
  );
}
