
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_URL } from "../../../lib/auth";
import {
  Sparkles,
  BrainCircuit,
  Send,
  ShieldCheck,
  UserRound,
  Mail,
  Phone,
  LockKeyhole,
  Eye,
  EyeOff,
  UserPlus,
  CheckCircle2,
} from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);

  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    terms: false,
  });

  const [errors, setErrors] = useState({});
  const [success, setSuccess] = useState("");
  const [formError, setFormError] = useState("");

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));

    setErrors((prev) => ({
      ...prev,
      [name]: "",
    }));

    setSuccess("");
    setFormError("");
  };

  const validateForm = () => {
    const newErrors = {};

    // Full name validation
    const nameParts = formData.fullName.trim().split(/\s+/);
    const nameRegex = /^[\p{L}]+(?:[ '-][\p{L}]+)*$/u;

    if (
      nameParts.length < 2 ||
      !nameParts.every((part) => nameRegex.test(part))
    ) {
      newErrors.fullName =
        "Enter your full name using valid letters.";
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(formData.email.trim())) {
      newErrors.email = "Enter a valid email address.";
    }

    // Ethiopian phone validation
    const phone = formData.phone.replace(/\s|-/g, "");
    const phoneRegex = /^(\+251|0)(9|7)\d{8}$/;

    if (!phoneRegex.test(phone)) {
      newErrors.phone =
        "Use an Ethiopian mobile number: 09XXXXXXXX or 07XXXXXXXX,+2519XXXXXXXX, or +2517XXXXXXXX.";
    }

    // Password validation
    if (formData.password.length < 8) {
      newErrors.password =
        "Password must contain at least 8 characters.";
    } else if (
      !/[A-Z]/.test(formData.password) ||
      !/[a-z]/.test(formData.password) ||
      !/[0-9]/.test(formData.password)
    ) {
      newErrors.password =
        "Use uppercase, lowercase and a number.";
    }

    // Confirm password
    if (formData.confirmPassword !== formData.password) {
      newErrors.confirmPassword = "Passwords do not match.";
    }

    // Terms
    if (!formData.terms) {
      newErrors.terms =
        "Please accept the Terms and Conditions.";
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isLoading || isRedirecting) return;
    if (!validateForm()) return;

    setIsLoading(true);
    setFormError("");
    setSuccess("");

    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: formData.fullName.trim(),
          email: formData.email.trim().toLowerCase(),
          password: formData.password,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok || data?.success !== true) {
        setFormError(data?.message || "Registration failed. Please try again.");
        return;
      }

      setSuccess("Account created successfully! Redirecting to login...");
      setIsRedirecting(true);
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
    <main className="min-h-screen bg-white px-4 py-10 dark:bg-slate-950">

      <div className="mx-auto grid w-full max-w-7xl overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 lg:grid-cols-2">

        {/* LEFT INFORMATION PANEL */}
        <section className="relative overflow-hidden bg-gradient-to-br from-blue-950 via-blue-900 to-indigo-900 p-8 text-white md:p-12">

          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-400/20 blur-3xl" />

          <div className="relative z-10">

            <Link
              href="/home"
              className="inline-flex items-center gap-3"
            >
              <div className="rounded-xl bg-white/15 p-3">
                <Sparkles size={27} />
              </div>

              <span className="text-2xl font-bold">
                AI Publisher
              </span>
            </Link>

            <div className="mt-16">

              <span className="inline-flex rounded-full border border-blue-300/30 bg-blue-400/10 px-4 py-2 text-sm text-blue-100">
                Join Our Platform
              </span>

              <h1 className="mt-7 text-4xl font-bold leading-tight md:text-5xl">
                Start Your
                <br />
                <span className="text-blue-300">
                  Creative Journey.
                </span>
              </h1>

              <p className="mt-6 max-w-md leading-7 text-blue-100/80">
                Create engaging content, manage your social media
                publishing and use AI to make your workflow easier.
              </p>

            </div>

            <div className="mt-12 space-y-6">

              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-white/10 p-3">
                  <BrainCircuit size={24} className="text-blue-300" />
                </div>

                <div>
                  <h3 className="font-semibold">
                    Smart AI Generation
                  </h3>

                  <p className="text-sm text-blue-100/70">
                    Generate content from your ideas.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-white/10 p-3">
                  <Send size={24} className="text-blue-300" />
                </div>

                <div>
                  <h3 className="font-semibold">
                    Social Media Publishing
                  </h3>

                  <p className="text-sm text-blue-100/70">
                    Manage Telegram and Facebook posts.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="rounded-xl bg-white/10 p-3">
                  <ShieldCheck size={24} className="text-blue-300" />
                </div>

                <div>
                  <h3 className="font-semibold">
                    Controlled Publishing
                  </h3>

                  <p className="text-sm text-blue-100/70">
                    Content is reviewed before publishing.
                  </p>
                </div>
              </div>

            </div>

            <div className="mt-16 border-t border-white/15 pt-6">
              <p className="text-sm text-blue-100/70">
                © 2026 AI Publisher. All rights reserved.
              </p>
            </div>

          </div>
        </section>

        {/* RIGHT REGISTRATION FORM */}
        <section className="flex items-center justify-center bg-white px-6 py-12 dark:bg-slate-900 md:px-12">

          <div className="w-full max-w-md">

            {/* Heading */}
            <div className="mb-7">

              <div className="mb-4 inline-flex rounded-xl bg-blue-50 p-3 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
                <UserPlus size={27} />
              </div>

              <h2 className="text-3xl font-bold text-slate-900 dark:text-white">
                Create Account
              </h2>

              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Fill in your information to get started.
              </p>

            </div>

            {/* Registration Form */}
            <form
              onSubmit={handleSubmit}
              noValidate
              className="space-y-4"
            >

              {/* Full Name */}
              <div>

                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Full Name
                </label>

                <div className="relative">

                  <UserRound
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                    size={18}
                  />

                  <input
                    name="fullName"
                    value={formData.fullName}
                    onChange={handleChange}
                    placeholder="e.g. Abebe Kebede"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:bg-slate-800 dark:focus:ring-blue-500/10"
                  />

                </div>

                {errors.fullName && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {errors.fullName}
                  </p>
                )}

              </div>

              {/* Email */}
              <div>

                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Email Address
                </label>

                <div className="relative">

                  <Mail
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                    size={18}
                  />

                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="name@example.com"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:bg-slate-800 dark:focus:ring-blue-500/10"
                  />

                </div>

                {errors.email && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {errors.email}
                  </p>
                )}

              </div>

              {/* Phone */}
              <div>

                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Ethiopian Phone Number
                </label>

                <div className="relative">

                  <Phone
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                    size={18}
                  />

                  <span className="absolute left-11 top-1/2 -translate-y-1/2 text-sm text-slate-500 dark:text-slate-400">
                    +251
                  </span>

                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="09XXXXXXXX"
                    maxLength={13}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-24 pr-4 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:bg-slate-800 dark:focus:ring-blue-500/10"
                  />

                </div>

                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  Enter 09XXXXXXXX or 07XXXXXXXX.
                </p>

                {errors.phone && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {errors.phone}
                  </p>
                )}

              </div>

              {/* Password */}
              <div>

                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Password
                </label>

                <div className="relative">

                  <LockKeyhole
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                    size={18}
                  />

                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="Create a password"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-12 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:bg-slate-800 dark:focus:ring-blue-500/10"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? (
                      <EyeOff size={18} />
                    ) : (
                      <Eye size={18} />
                    )}
                  </button>

                </div>

                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  At least 8 characters, uppercase, lowercase and number.
                </p>

                {errors.password && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {errors.password}
                  </p>
                )}

              </div>

              {/* Confirm Password */}
              <div>

                <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Confirm Password
                </label>

                <div className="relative">

                  <LockKeyhole
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                    size={18}
                  />

                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    name="confirmPassword"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    placeholder="Confirm your password"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-12 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:bg-slate-800 dark:focus:ring-blue-500/10"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowConfirmPassword(!showConfirmPassword)
                    }
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                    aria-label={
                      showConfirmPassword
                        ? "Hide password"
                        : "Show password"
                    }
                  >
                    {showConfirmPassword ? (
                      <EyeOff size={18} />
                    ) : (
                      <Eye size={18} />
                    )}
                  </button>

                </div>

                {errors.confirmPassword && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {errors.confirmPassword}
                  </p>
                )}

              </div>

              {/* Terms */}
              <div>

                <label className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">

                  <input
                    type="checkbox"
                    name="terms"
                    checked={formData.terms}
                    onChange={handleChange}
                    className="mt-1 h-4 w-4 accent-blue-600"
                  />

                  <span>
                    I agree to the Terms and Conditions.
                  </span>

                </label>

                {errors.terms && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {errors.terms}
                  </p>
                )}

              </div>

              {/* Form Error */}
              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
                  {formError}
                </div>
              )}

              {/* Success */}
              {success && (
                <div className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-700 dark:border-green-900/50 dark:bg-green-950/30 dark:text-green-300">

                  <CheckCircle2 size={19} className="mt-0.5 shrink-0" />

                  <p>{success}</p>

                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading || isRedirecting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3.5 font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isLoading
                  ? "Creating Account..."
                  : isRedirecting
                    ? "Redirecting..."
                    : "Create Account"}
                <UserPlus size={19} />
              </button>

            </form>

            {/* Login Link */}
            <p className="mt-7 text-center text-sm text-slate-500 dark:text-slate-400">

              Already have an account?{" "}

              <Link
                href="/login"
                className="font-semibold text-blue-600 transition hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
              >
                Sign In
              </Link>

            </p>

            {/* Back to Home */}
            <p className="mt-5 text-center text-xs text-slate-400 dark:text-slate-500">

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
