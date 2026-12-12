"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_URL } from "../../lib/auth";
import {
  Sparkles,
  BrainCircuit,
  ShieldCheck,
  Mail,
  ArrowLeft,
  KeyRound,
  RefreshCw,
} from "lucide-react";

const RESEND_COOLDOWN_SECONDS = 60;

export default function VerifyOtpPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    const savedEmail = sessionStorage.getItem("password_reset_email") || "";
    const sentAt = Number(sessionStorage.getItem("password_reset_otp_sent_at") || 0);

    if (savedEmail) {
      setEmail(savedEmail);
    }

    if (sentAt) {
      const elapsedSeconds = Math.floor((Date.now() - sentAt) / 1000);
      const remaining = Math.max(0, RESEND_COOLDOWN_SECONDS - elapsedSeconds);
      setCooldown(remaining);
    }
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;

    const timer = window.setTimeout(() => {
      setCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isLoading || isRedirecting) return;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email.trim())) {
      setError("Please enter a valid email address.");
      setNotice("");
      return;
    }

    if (!/^\d{6}$/.test(otp.trim())) {
      setError("Enter the 6-digit verification code.");
      setNotice("");
      return;
    }

    setIsLoading(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(`${API_URL}/auth/verify-otp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          otp: otp.trim(),
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || data?.success !== true) {
        setError(data?.message || "Invalid or expired verification code.");
        return;
      }

      const resetToken = data?.data?.resetToken;

      if (!resetToken) {
        setError("Verification succeeded but no reset token was returned. Please try again.");
        return;
      }

      const expiresInMs = Number(data?.data?.expiresIn || 600) * 1000;

      sessionStorage.setItem("password_reset_token", resetToken);
      sessionStorage.setItem(
        "password_reset_token_expires_at",
        String(Date.now() + expiresInMs)
      );

      setNotice("Verification successful. Redirecting to reset password...");
      setIsRedirecting(true);

      window.setTimeout(() => {
        router.push("/reset-password");
      }, 800);
    } catch {
      setError("Cannot connect to the server. Please make sure the backend is running.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (isResending || cooldown > 0) return;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email.trim())) {
      setError("Please enter a valid email address before resending.");
      setNotice("");
      return;
    }

    setIsResending(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(`${API_URL}/auth/forgot-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || data?.success !== true) {
        setError(data?.message || "Could not resend verification code. Please try again.");
        return;
      }

      sessionStorage.setItem("password_reset_email", email.trim().toLowerCase());
      sessionStorage.setItem("password_reset_otp_sent_at", String(Date.now()));
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setOtp("");
      setNotice("If an account exists for this email, a new 6-digit code has been sent.");
    } catch {
      setError("Cannot connect to the server. Please make sure the backend is running.");
    } finally {
      setIsResending(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10 transition-colors duration-300 dark:bg-slate-950">
      <div className="grid w-full max-w-6xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 lg:grid-cols-2">

        {/* LEFT PANEL */}
        <section className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-blue-950 via-blue-900 to-indigo-900 p-8 text-white md:p-12">

          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-400/20 blur-3xl" />

          <div className="relative z-10">
            <Link href="/home" className="inline-flex items-center gap-3">
              <div className="rounded-xl bg-white/15 p-3">
                <Sparkles size={27} />
              </div>
              <span className="text-2xl font-bold">AI Publisher</span>
            </Link>

            <div className="mt-16">
              <span className="inline-flex items-center gap-2 rounded-full border border-blue-300/30 bg-blue-400/10 px-4 py-2 text-sm text-blue-100">
                <KeyRound size={16} />
                Verify Email
              </span>

              <h1 className="mt-7 text-4xl font-bold leading-tight md:text-5xl">
                Check Your
                <br />
                <span className="text-blue-300">Inbox.</span>
              </h1>

              <p className="mt-6 max-w-md leading-7 text-blue-100/80">
                Enter the 6-digit verification code we sent to your
                email to continue resetting your password.
              </p>
            </div>

            <div className="mt-12 space-y-6">
              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-white/10 p-3">
                  <Mail size={23} className="text-blue-300" />
                </div>
                <div>
                  <h3 className="font-semibold">Verification Code</h3>
                  <p className="text-sm text-blue-100/70">
                    Enter the 6-digit code sent to your email.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-white/10 p-3">
                  <ShieldCheck size={23} className="text-blue-300" />
                </div>
                <div>
                  <h3 className="font-semibold">Secure Reset</h3>
                  <p className="text-sm text-blue-100/70">
                    Codes expire after 5 minutes and can be used once.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-white/10 p-3">
                  <BrainCircuit size={23} className="text-blue-300" />
                </div>
                <div>
                  <h3 className="font-semibold">Continue Creating</h3>
                  <p className="text-sm text-blue-100/70">
                    Get back to your content workflow.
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
        <section className="flex items-center justify-center bg-white px-6 py-12 transition-colors duration-300 dark:bg-slate-900 md:px-12">
          <div className="w-full max-w-md">

            <div className="mb-8">
              <div className="mb-5 inline-flex rounded-xl bg-blue-50 p-3 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
                <ShieldCheck size={27} />
              </div>

              <h2 className="text-3xl font-bold text-slate-900 dark:text-white">
                Verify OTP
              </h2>

              <p className="mt-3 leading-6 text-slate-500 dark:text-slate-400">
                Enter your email and the 6-digit code sent to you.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-6">

              {notice && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-700 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-300">
                  {notice}
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
                  {error}
                </div>
              )}

              {/* Email */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Email Address
                </label>

                <div className="relative">
                  <Mail size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />

                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setError("");
                      setNotice("");
                    }}
                    placeholder="Enter your registered email"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-4 text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-slate-800 dark:focus:ring-blue-500/10"
                  />
                </div>
              </div>

              {/* OTP */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Verification Code
                </label>

                <div className="relative">
                  <KeyRound size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />

                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "").slice(0, 6);
                      setOtp(value);
                      setError("");
                      setNotice("");
                    }}
                    placeholder="Enter 6-digit code"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-4 text-center text-lg font-semibold tracking-[0.4em] text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-slate-800 dark:focus:ring-blue-500/10"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading || isRedirecting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-4 font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isLoading
                  ? "Verifying..."
                  : isRedirecting
                    ? "Redirecting..."
                    : "Verify Code"}
                <ShieldCheck size={18} />
              </button>

              <button
                type="button"
                onClick={handleResend}
                disabled={isResending || cooldown > 0}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-3 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-300 dark:hover:border-blue-500/50 dark:hover:text-blue-400"
              >
                <RefreshCw size={16} />
                {cooldown > 0
                  ? `Resend code in ${cooldown}s`
                  : isResending
                    ? "Resending..."
                    : "Resend code"}
              </button>

              <div className="text-center">
                <Link
                  href="/forgot-password"
                  className="text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                >
                  Use a different email
                </Link>
              </div>
            </form>

            <div className="mt-8 border-t border-slate-100 pt-6 dark:border-slate-800">
              <Link
                href="/login"
                className="flex items-center justify-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
              >
                <ArrowLeft size={18} />
                Back to Login
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
