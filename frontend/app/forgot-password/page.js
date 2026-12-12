
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_URL } from "../../lib/auth";
import {
  Sparkles,
  BrainCircuit,
  ShieldCheck,
  Mail,
  ArrowLeft,
  Send,
  KeyRound,
  CheckCircle2,
} from "lucide-react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isLoading) return;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email.trim())) {
      setError("Please enter a valid email address.");
      setSuccess(false);
      return;
    }

    setIsLoading(true);
    setError("");
    setSuccess(false);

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
        setError(data?.message || "Could not send verification code. Please try again.");
        return;
      }

      sessionStorage.setItem("password_reset_email", email.trim().toLowerCase());
      sessionStorage.setItem("password_reset_otp_sent_at", String(Date.now()));
      setSuccess(true);

      window.setTimeout(() => {
        router.push("/verify-otp");
      }, 1000);
    } catch {
      setError("Cannot connect to the server. Please make sure the backend is running.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4 py-10 dark:bg-slate-950">

      <div className="grid w-full max-w-6xl overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 lg:grid-cols-2">

        {/* LEFT INFORMATION PANEL */}
        <section className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-blue-950 via-blue-900 to-indigo-900 p-8 text-white md:p-12">

          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-400/20 blur-3xl" />

          <div className="relative z-10">

            <Link href="/home" className="inline-flex items-center gap-3">

              <div className="rounded-xl bg-white/15 p-3">
                <Sparkles size={27} />
              </div>

              <span className="text-2xl font-bold">
                AI Publisher
              </span>

            </Link>

            <div className="mt-16">

              <div className="inline-flex items-center gap-2 rounded-full border border-blue-300/30 bg-blue-400/10 px-4 py-2 text-sm text-blue-100">
                <KeyRound size={16} />
                Account Recovery
              </div>

              <h1 className="mt-7 text-4xl font-bold leading-tight md:text-5xl">
                Don't Worry.
                <br />
                <span className="text-blue-300">
                  We've Got You.
                </span>
              </h1>

              <p className="mt-6 max-w-md leading-7 text-blue-100/80">
                Forgot your password? You can request a 6-digit
                verification code using the email address associated
                with your account.
              </p>

            </div>

            <div className="mt-12 space-y-6">

              <div className="flex items-center gap-4">

                <div className="rounded-xl bg-white/10 p-3">
                  <Mail size={23} className="text-blue-300" />
                </div>

                <div>
                  <h3 className="font-semibold">
                    Email Verification
                  </h3>

                  <p className="text-sm text-blue-100/70">
                    Use your registered email address.
                  </p>
                </div>

              </div>

              <div className="flex items-center gap-4">

                <div className="rounded-xl bg-white/10 p-3">
                  <ShieldCheck size={23} className="text-blue-300" />
                </div>

                <div>
                  <h3 className="font-semibold">
                    Account Security
                  </h3>

                  <p className="text-sm text-blue-100/70">
                    Protect your account with a new password.
                  </p>
                </div>

              </div>

              <div className="flex items-center gap-4">

                <div className="rounded-xl bg-white/10 p-3">
                  <BrainCircuit size={23} className="text-blue-300" />
                </div>

                <div>
                  <h3 className="font-semibold">
                    Continue Creating
                  </h3>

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

        {/* RIGHT RESET FORM */}
        <section className="flex items-center justify-center bg-white px-6 py-12 dark:bg-slate-900 md:px-12">

          <div className="w-full max-w-md">

            {/* Heading */}
            <div className="mb-8">

              <div className="mb-5 inline-flex rounded-xl bg-blue-50 p-3 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
                <KeyRound size={27} />
              </div>

              <h2 className="text-3xl font-bold text-slate-900 dark:text-white">
                Forgot Password?
              </h2>

              <p className="mt-3 leading-6 text-slate-500 dark:text-slate-400">
                Enter your registered email address. We'll help
                you recover access to your account.
              </p>

            </div>

            {/* Success Message */}
            {success ? (

              <div className="rounded-2xl border border-green-200 bg-green-50 p-6 dark:border-green-900/50 dark:bg-green-950/30">

                <CheckCircle2
                  size={45}
                  className="mb-4 text-green-600 dark:text-green-400"
                />

                <h3 className="text-xl font-bold text-green-800 dark:text-green-300">
                  Request Validated!
                </h3>

                <p className="mt-3 text-sm leading-6 text-green-700 dark:text-green-300/80">
                  If an account exists for this email, a 6-digit
                  verification code has been sent. Please check your inbox.
                </p>

                <button
                  type="button"
                  onClick={() => router.push("/verify-otp")}
                  className="mt-5 font-semibold text-green-800 underline dark:text-green-300"
                >
                  Enter Verification Code
                </button>

              </div>

            ) : (

              /* Reset Form */
              <form onSubmit={handleSubmit} className="space-y-6">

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
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setError("");
                      }}
                      placeholder="Enter your registered email"
                      required
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-4 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:bg-slate-800 dark:focus:ring-blue-500/10"
                    />

                  </div>

                  {error && (
                    <p className="mt-2 text-sm text-red-600 dark:text-red-400">
                      {error}
                    </p>
                  )}

                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-4 font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isLoading ? "Sending..." : "Send Verification Code"}
                  <Send size={18} />
                </button>

              </form>

            )}

            {/* Back to Login */}
            <div className="mt-8 border-t border-slate-100 pt-6 dark:border-slate-700">

              <Link
                href="/login"
                className="flex items-center justify-center gap-2 text-sm font-semibold text-blue-600 transition hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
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
