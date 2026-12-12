
"use client";

import { useState } from "react";
import Link from "next/link";
import {
  MessageSquare,
  Star,
  Lightbulb,
  Bug,
  Send,
  ArrowLeft,
  CheckCircle,
} from "lucide-react";

export default function FeedbackPage() {
  const [rating, setRating] = useState(0);
  const [type, setType] = useState("Suggestion");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");
    setSuccess(false);

    if (rating === 0) {
      setError("Please select a rating.");
      return;
    }

    if (message.trim().length < 10) {
      setError("Please enter at least 10 characters.");
      return;
    }

    const feedback = {
      id: Date.now(),
      rating,
      type,
      message: message.trim(),
      email: email.trim(),
      createdAt: new Date().toISOString(),
    };

    try {
      const saved = JSON.parse(
        localStorage.getItem("app_feedback") || "[]"
      );

      localStorage.setItem(
        "app_feedback",
        JSON.stringify([feedback, ...saved])
      );

      setSuccess(true);
      setRating(0);
      setType("Suggestion");
      setMessage("");
      setEmail("");
    } catch {
      setError("Could not save feedback. Please try again.");
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900 dark:bg-slate-950 dark:text-white">
      <div className="mx-auto max-w-2xl">

        <Link
          href="/home"
          className="mb-8 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"
        >
          <ArrowLeft size={17} />
          Back to Home
        </Link>

        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300">
            <MessageSquare size={30} />
          </div>

          <h1 className="text-3xl font-bold">
            We value your feedback
          </h1>

          <p className="mt-3 text-slate-500 dark:text-slate-400">
            Help us improve AI Social Media Publisher.
            Share your ideas, suggestions and experience.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8"
        >

          {/* Rating */}
          <div>
            <label className="mb-3 block font-semibold">
              How would you rate your experience?
            </label>

            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((number) => (
                <button
                  key={number}
                  type="button"
                  onClick={() => setRating(number)}
                  aria-label={`Rate ${number} out of 5`}
                  className="rounded-lg p-1 transition hover:scale-110"
                >
                  <Star
                    size={32}
                    fill={number <= rating ? "#F59E0B" : "none"}
                    color={number <= rating ? "#F59E0B" : "#94A3B8"}
                  />
                </button>
              ))}
            </div>

            <p className="mt-2 text-xs text-slate-500">
              {rating === 0
                ? "Select your rating"
                : `${rating} out of 5 stars`}
            </p>
          </div>

          {/* Feedback Type */}
          <div>
            <label className="mb-3 block font-semibold">
              Feedback category
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { name: "Suggestion", icon: Lightbulb },
                { name: "Bug Report", icon: Bug },
                { name: "General", icon: MessageSquare },
              ].map((item) => {
                const Icon = item.icon;

                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => setType(item.name)}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-medium transition ${
                      type === item.name
                        ? "border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                        : "border-slate-200 text-slate-600 hover:border-blue-300 dark:border-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <Icon size={18} />
                    {item.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Email */}
          <div>
            <label className="mb-2 block font-semibold">
              Email address (optional)
            </label>

            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your@email.com"
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          {/* Message */}
          <div>
            <label className="mb-2 block font-semibold">
              Your feedback
            </label>

            <textarea
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us what you think..."
              className="w-full resize-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
            />

            <p className="mt-2 text-right text-xs text-slate-400">
              {message.length} characters
            </p>
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600 dark:bg-red-950/40">
              {error}
            </p>
          )}

          {success && (
            <div className="flex items-center gap-2 rounded-lg bg-green-50 p-3 text-sm text-green-700 dark:bg-green-950/40 dark:text-green-300">
              <CheckCircle size={19} />
              Thank you! Your feedback has been saved.
            </div>
          )}

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 font-semibold text-white transition hover:bg-blue-700"
          >
            <Send size={18} />
            Submit Feedback
          </button>

        </form>

        <p className="mt-6 text-center text-xs text-slate-400">
          Your feedback helps us build a better platform.
        </p>

      </div>
    </main>
  );
}
