"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "../../lib/AuthProvider";

export default function RequireAuth({ children, requiredRole = "admin" }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, isLoading, logout } = useAuth();

  const role = user?.role;
  const hasUnexpectedRole =
    isAuthenticated && user && role !== "user" && role !== "admin";

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated || !user) {
      const search =
        typeof window !== "undefined" ? window.location.search : "";
      const current = `${pathname || "/"}${search}`;
      const loginPath = current.startsWith("/login")
        ? "/login"
        : `/login?next=${encodeURIComponent(current)}`;

      router.replace(loginPath);
      return;
    }

    if (requiredRole === "admin" && role === "user") {
      router.replace("/home");
    }
  }, [
    isLoading,
    isAuthenticated,
    user,
    role,
    requiredRole,
    router,
    pathname,
  ]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600 dark:bg-slate-950 dark:text-slate-300">
        Loading...
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return null;
  }

  if (hasUnexpectedRole) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-center text-slate-700 dark:bg-slate-950 dark:text-slate-200">
        <div>
          <p className="text-lg font-semibold">Account role not recognized</p>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Please log in again.
          </p>
          <button
            onClick={logout}
            className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Log in again
          </button>
        </div>
      </div>
    );
  }

  if (requiredRole === "admin" && role === "user") {
    return null;
  }

  if (requiredRole === "admin" && role !== "admin") {
    return null;
  }

  return <>{children}</>;
}
