"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  clearAuth,
  getCurrentUser,
  getToken,
  saveAuth,
  API_URL,
} from "./auth";
import {
  createLogoutGate,
  decideTokenVerification,
  resolveSession,
} from "./session";

const AuthContext = createContext(null);

const isRememberedSession = () => {
  try {
    return Boolean(window.localStorage.getItem("auth_token"));
  } catch {
    return false;
  }
};

export function AuthProvider({ children }) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const logoutGateRef = useRef(null);

  if (!logoutGateRef.current) {
    logoutGateRef.current = createLogoutGate();
  }

  const applySession = useCallback((nextToken, nextUser) => {
    logoutGateRef.current.reset();
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const verifyRecoveredToken = async (storedToken) => {
      try {
        const response = await fetch(`${API_URL}/auth/me`, {
          headers: {
            Authorization: `Bearer ${storedToken}`,
          },
        });

        const data = await response.json().catch(() => null);

        if (cancelled) return;

        const outcome = decideTokenVerification({
          status: response.status,
          ok: response.ok,
          success: data?.success === true,
        });

        if (outcome === "expire") {
          clearAuth();
          setToken(null);
          setUser(null);
          return;
        }

        if (outcome !== "update") return;

        const freshUser = data?.data?.user || data?.user;

        if (!freshUser || typeof freshUser !== "object") return;

        if (
          saveAuth({
            token: storedToken,
            user: freshUser,
            rememberMe: isRememberedSession(),
          })
        ) {
          setUser(freshUser);
        }
      } catch {
        // Temporary network failure: keep the recovered session instead of
        // signing the user out. The backend still validates every request.
      }
    };

    const restoreSession = () => {
      const resolved = resolveSession({
        token: getToken(),
        user: getCurrentUser(),
      });

      if (cancelled) return;

      if (resolved.status === "authenticated" || resolved.status === "recover") {
        applySession(resolved.token, resolved.user);
        setIsLoading(false);

        if (resolved.status === "recover") {
          verifyRecoveredToken(resolved.token);
        }

        return;
      }

      if (resolved.status === "expired" || resolved.status === "invalid") {
        clearAuth();
      }

      setToken(null);
      setUser(null);
      setIsLoading(false);
    };

    restoreSession();

    return () => {
      cancelled = true;
    };
  }, [applySession]);

  const login = useCallback(({ token: nextToken, user: nextUser, rememberMe = false }) => {
    const saved = saveAuth({
      token: nextToken,
      user: nextUser,
      rememberMe,
    });

    if (!saved) return false;

    logoutGateRef.current.reset();
    setToken(nextToken);
    setUser(nextUser);
    return true;
  }, []);

  const logout = useCallback(() => {
    logoutGateRef.current.attempt(() => {
      clearAuth();
      setToken(null);
      setUser(null);
      router.replace("/login");
    });
  }, [router]);

  const refreshUser = useCallback(async () => {
    try {
      const currentToken = getToken();
      if (!currentToken) return false;

      const response = await fetch(`${API_URL}/auth/me`, {
        headers: {
          Authorization: `Bearer ${currentToken}`,
        },
      });

      const data = await response.json();

      const updatedUser = data?.data?.user || data?.user;

      if (!response.ok || !data.success || !updatedUser) {
        return false;
      }

      const saved = saveAuth({
        token: currentToken,
        user: updatedUser,
        rememberMe: isRememberedSession(),
      });

      if (!saved) return false;

      logoutGateRef.current.reset();
      setUser(updatedUser);
      setToken(currentToken);

      return true;
    } catch (error) {
      console.error("Failed to refresh user:", error);
      return false;
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      isLoading,
      login,
      logout,
      refreshUser,
    }),
    [user, token, isLoading, login, logout, refreshUser]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }

  return context;
}
