
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "../../../lib/AuthProvider";
import { API_URL } from "../../../lib/auth";
import { resolveLoginDestination } from "../../../lib/session";
import {
  Sparkles,
  BrainCircuit,
  Send,
  ShieldCheck,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";

const readNextPath = () => {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("next") || "";
};

export default function LoginPage() {
  const router = useRouter();
  const {
    login,
    user,
    isAuthenticated,
    isLoading: authLoading,
  } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const [error, setError] = useState("");

  useEffect(() => {
    if (authLoading || !isAuthenticated || !user) return;
    router.replace(resolveLoginDestination(user, readNextPath()));
  }, [authLoading, isAuthenticated, user, router]);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });

    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isSubmitting) return;

    const email = formData.email.trim().toLowerCase();
    const password = formData.password;

    if (!email || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setError(data?.message || "Login failed. Please try again.");
        return;
      }

      const token = data?.data?.token;
      const user = data?.data?.user;

      if (
        !token ||
        typeof token !== "string" ||
        !user ||
        typeof user !== "object"
      ) {
        setError("Login succeeded but returned invalid data. Please try again.");
        return;
      }

      if (user.role !== "admin" && user.role !== "user") {
        setError("Your account role is not recognized. Please contact support.");
        return;
      }

      const saved = login({ token, user, rememberMe });

      if (!saved) {
        setError("Could not save your session. Please try again.");
        return;
      }

      router.replace(resolveLoginDestination(user, readNextPath()));
    } catch {
      setError("Cannot connect to the server. Please make sure the backend is running.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4 py-10 dark:bg-slate-950">

      <div className="grid w-full max-w-6xl overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 lg:grid-cols-2">

        {/* LEFT PANEL */}
        <section className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-blue-950 via-blue-900 to-indigo-900 p-8 text-white md:p-12">

          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl" />

          <div className="absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-indigo-400/20 blur-3xl" />

          <div className="relative z-10">

            <Link
              href="/home"
              className="mb-16 inline-flex items-center gap-3"
            >
              <div className="rounded-xl bg-white/15 p-3">
                <Sparkles size={27} />
              </div>

              <span className="text-2xl font-bold tracking-tight">
                AI Publisher
              </span>
            </Link>

            <div className="mt-8">

              <span className="inline-flex items-center gap-2 rounded-full border border-blue-300/30 bg-blue-400/10 px-4 py-2 text-sm text-blue-100">
                <Sparkles size={15} />
                Intelligent Content Platform
              </span>

              <h1 className="mt-7 text-4xl font-bold leading-tight md:text-5xl">
                Create Smarter.
                <br />
                Publish Faster.
                <br />
                <span className="text-blue-300">
                  Grow Better.
                </span>
              </h1>

              <p className="mt-6 max-w-md text-base leading-7 text-blue-100/80">
                Transform your ideas into engaging content with AI.
                Manage, review and publish your content across
                multiple social media platforms.
              </p>

            </div>

            <div className="mt-10 space-y-5">

              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-white/10 p-3">
                  <BrainCircuit
                    size={23}
                    className="text-blue-300"
                  />
                </div>

                <div>
                  <h3 className="font-semibold">
                    AI-Powered Generation
                  </h3>

                  <p className="text-sm text-blue-100/70">
                    Generate quality content with AI.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-white/10 p-3">
                  <Send
                    size={23}
                    className="text-blue-300"
                  />
                </div>

                <div>
                  <h3 className="font-semibold">
                    Multi-Platform Publishing
                  </h3>

                  <p className="text-sm text-blue-100/70">
                    Manage Telegram and Facebook content.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-white/10 p-3">
                  <ShieldCheck
                    size={23}
                    className="text-blue-300"
                  />
                </div>

                <div>
                  <h3 className="font-semibold">
                    Human Approval System
                  </h3>

                  <p className="text-sm text-blue-100/70">
                    Review and approve before publishing.
                  </p>
                </div>
              </div>

            </div>
          </div>

          <div className="relative z-10 mt-12 border-t border-white/15 pt-6">
            <p className="text-sm text-blue-100/70">
              © 2026 AI Publisher. All rights reserved.
            </p>
          </div>

        </section>

        {/* RIGHT PANEL */}
        <section className="flex items-center justify-center bg-white px-6 py-12 dark:bg-slate-900 md:px-12 lg:py-16">

          <div className="w-full max-w-md">

            {/* Heading */}
            <div className="mb-8">

              <div className="mb-5 inline-flex rounded-xl bg-blue-50 p-3 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
                <LockKeyhole size={27} />
              </div>

              <h2 className="text-3xl font-bold text-slate-900 dark:text-white">
                Welcome Back!
              </h2>

              <p className="mt-2 text-slate-500 dark:text-slate-400">
                Sign in to continue to your AI Publisher account.
              </p>

            </div>

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-6">

              {/* Email */}
              <div>

                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Email Address
                </label>

                <div className="relative">

                  <Mail
                    size={19}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="Enter your email"
                    required
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3.5 pl-12 pr-4 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:bg-slate-800 dark:focus:ring-blue-500/10"
                  />

                </div>
              </div>

              {/* Password */}
              <div>

                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Password
                </label>

                <div className="relative">

                  <LockKeyhole
                    size={19}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="Enter your password"
                    required
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3.5 pl-12 pr-12 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:bg-slate-800 dark:focus:ring-blue-500/10"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-blue-600 dark:hover:text-blue-400"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? (
                      <EyeOff size={19} />
                    ) : (
                      <Eye size={19} />
                    )}
                  </button>

                </div>
              </div>

              {/* Remember & Forgot */}
              <div className="flex flex-wrap items-center justify-between gap-3">

                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">

                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-blue-600"
                  />

                  Remember me

                </label>

                <Link
                  href="/forgot-password"
                  className="text-sm font-semibold text-blue-600 transition hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                >
                  Forgot Password?
                </Link>

              </div>

              {/* Error */}
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
                  {error}
                </div>
              )}

              {/* Login Button */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-4 font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSubmitting ? "Signing in..." : "Sign In"}
                <ArrowRight size={19} />
              </button>

            </form>

            {/* Divider */}
            <div className="my-8 flex items-center gap-4">

              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />

              <span className="text-xs text-slate-400 dark:text-slate-500">
                SECURE ACCESS
              </span>

              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />

            </div>

            {/* Security Message */}
            <div className="flex items-start gap-3 rounded-xl bg-green-50 p-4 dark:bg-green-950/30">

              <CheckCircle2
                size={21}
                className="mt-0.5 shrink-0 text-green-600 dark:text-green-400"
              />

              <p className="text-sm leading-6 text-green-800 dark:text-green-300">
                Your account access is designed to be protected
                through secure authentication.
              </p>

            </div>

            {/* Register Link */}
            <p className="mt-8 text-center text-sm text-slate-500 dark:text-slate-400">

              Don't have an account?{" "}

              <Link
                href="/register"
                className="font-semibold text-blue-600 transition hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
              >
                Create Account
              </Link>

            </p>

            {/* Back to Home */}
            <p className="mt-6 text-center text-xs text-slate-400 dark:text-slate-500">

              <Link
                href="/home"
                className="transition hover:text-blue-600 dark:hover:text-blue-400"
              >
                ← Back to Home
              </Link>

            </p>

          </div>
        </section>

      </div>
    </main>
  );
}
