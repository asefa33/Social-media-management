"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_URL } from "../../lib/auth";
import {
  Sparkles,
  ShieldCheck,
  LockKeyhole,
  Eye,
  EyeOff,
  KeyRound,
  CheckCircle2,
  ArrowLeft,
  RefreshCw,
} from "lucide-react";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [resetToken, setResetToken] = useState("");
  const [tokenError, setTokenError] = useState("");
  const [formError, setFormError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);

  const [formData, setFormData] = useState({
    password: "",
    confirmPassword: "",
  });

  const [errors, setErrors] = useState({});
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem("password_reset_token") || "";

    setResetToken(token);

    if (!token) {
      setTokenError("Invalid or missing reset authorization. Please verify your OTP again.");
    }
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    setErrors((prev) => ({
      ...prev,
      [name]: "",
    }));

    setSuccess(false);
    setFormError("");
  };

  const getPasswordStrength = (password) => {
    let score = 0;

    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[a-z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    return score;
  };

  const strength = getPasswordStrength(formData.password);

  const validateForm = () => {
    const newErrors = {};

    if (formData.password.length < 8) {
      newErrors.password = "Password must be at least 8 characters.";
    } else if (
      !/[A-Z]/.test(formData.password) ||
      !/[a-z]/.test(formData.password) ||
      !/[0-9]/.test(formData.password)
    ) {
      newErrors.password =
        "Use uppercase, lowercase and at least one number.";
    }

    if (!formData.confirmPassword) {
      newErrors.confirmPassword = "Please confirm your password.";
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = "Passwords do not match.";
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isLoading || isRedirecting) return;

    if (!resetToken) {
      setFormError("Invalid or missing reset authorization. Please verify your OTP again.");
      return;
    }

    if (!validateForm()) return;

    setIsLoading(true);
    setFormError("");
    setSuccess(false);

    try {
      const response = await fetch(`${API_URL}/auth/reset-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          token: resetToken,
          password: formData.password,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || data?.success !== true) {
        setFormError(data?.message || "Password reset failed. Please try again.");
        return;
      }

      setSuccess(true);
      setIsRedirecting(true);
      setFormData({
        password: "",
        confirmPassword: "",
      });

      sessionStorage.removeItem("password_reset_token");
      sessionStorage.removeItem("password_reset_token_expires_at");
      sessionStorage.removeItem("password_reset_email");
      sessionStorage.removeItem("password_reset_otp_sent_at");

      window.setTimeout(() => {
        router.push("/login");
      }, 1800);
    } catch {
      setFormError("Cannot connect to the server. Please make sure the backend is running.");
    } finally {
      setIsLoading(false);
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
                Password Recovery
              </span>

              <h1 className="mt-7 text-4xl font-bold leading-tight md:text-5xl">
                Secure Your
                <br />
                <span className="text-blue-300">Account Again.</span>
              </h1>

              <p className="mt-6 max-w-md leading-7 text-blue-100/80">
                Create a strong new password to protect your
                AI Publisher account and continue your work.
              </p>
            </div>

            <div className="mt-12 space-y-6">
              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-white/10 p-3">
                  <LockKeyhole size={23} className="text-blue-300" />
                </div>
                <div>
                  <h3 className="font-semibold">Strong Password</h3>
                  <p className="text-sm text-blue-100/70">
                    Use a combination of characters and numbers.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-white/10 p-3">
                  <ShieldCheck size={23} className="text-blue-300" />
                </div>
                <div>
                  <h3 className="font-semibold">Account Protection</h3>
                  <p className="text-sm text-blue-100/70">
                    Keep your account credentials private.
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
                <RefreshCw size={27} />
              </div>

              <h2 className="text-3xl font-bold text-slate-900 dark:text-white">
                Reset Password
              </h2>

              <p className="mt-3 leading-6 text-slate-500 dark:text-slate-400">
                Enter your new password and confirm it below.
              </p>
            </div>

            {success ? (
              <div className="rounded-2xl border border-green-200 bg-green-50 p-6 dark:border-green-800 dark:bg-green-950/40">
                <CheckCircle2 size={45} className="mb-4 text-green-600 dark:text-green-400" />

                <h3 className="text-xl font-bold text-green-800 dark:text-green-300">
                  Password Reset!
                </h3>

                <p className="mt-3 text-sm leading-6 text-green-700 dark:text-green-400">
                  Your password has been reset successfully.
                  Redirecting you to login...
                </p>

                <Link
                  href="/login"
                  className="mt-6 inline-flex items-center gap-2 font-semibold text-green-800 hover:underline dark:text-green-300"
                >
                  Continue to Login
                  <ArrowLeft size={17} className="rotate-180" />
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-6">

                {(tokenError || formError) && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
                    {tokenError || formError}
                  </div>
                )}

                {/* New Password */}
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                    New Password
                  </label>

                  <div className="relative">
                    <LockKeyhole size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />

                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      placeholder="Enter new password"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-12 text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-slate-800 dark:focus:ring-blue-500/10"
                    />

                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>

                  {/* Password Strength */}
                  {formData.password && (
                    <div className="mt-3">
                      <div className="mb-2 flex justify-between text-xs">
                        <span className="text-slate-500 dark:text-slate-400">
                          Password strength
                        </span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {strength <= 2 ? "Weak" : strength <= 4 ? "Medium" : "Strong"}
                        </span>
                      </div>

                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((item) => (
                          <div
                            key={item}
                            className={`h-1.5 flex-1 rounded-full ${strength >= item
                              ? "bg-blue-600"
                              : "bg-slate-200 dark:bg-slate-700"
                              }`}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {errors.password && (
                    <p className="mt-2 text-xs text-red-600 dark:text-red-400">
                      {errors.password}
                    </p>
                  )}
                </div>

                {/* Confirm Password */}
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Confirm New Password
                  </label>

                  <div className="relative">
                    <LockKeyhole size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />

                    <input
                      type={showConfirm ? "text" : "password"}
                      name="confirmPassword"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      placeholder="Confirm new password"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-12 text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-slate-800 dark:focus:ring-blue-500/10"
                    />

                    <button
                      type="button"
                      onClick={() => setShowConfirm(!showConfirm)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirm ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>

                  {errors.confirmPassword && (
                    <p className="mt-2 text-xs text-red-600 dark:text-red-400">
                      {errors.confirmPassword}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isLoading || isRedirecting || !resetToken}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-4 font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isLoading
                    ? "Resetting..."
                    : isRedirecting
                      ? "Redirecting..."
                      : "Reset Password"}
                  <RefreshCw size={18} />
                </button>
              </form>
            )}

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
