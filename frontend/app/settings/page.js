
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Settings,
  Bell,
  Send,
  Save,
  RotateCcw,
} from "lucide-react";
import RequireAuth from "../../components/auth/RequireAuth";

const defaultSettings = {
  emailNotifications: true,
  pendingAlerts: true,
  publishAlerts: true,
  weeklySummary: false,
  defaultPlatform: "Telegram",
  defaultTone: "Professional",
  language: "English",
};

export default function SettingsPage() {
  const router = useRouter();
  const [settings, setSettings] = useState(defaultSettings);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("admin_settings");

      if (stored) {
        setSettings({
          ...defaultSettings,
          ...JSON.parse(stored),
        });
      }
    } catch (error) {
      console.error("Could not load settings:", error);
    }
  }, []);

  const updateSetting = (name, value) => {
    setSettings((previous) => ({
      ...previous,
      [name]: value,
    }));
    setSaved(false);
  };

  const saveSettings = () => {
    try {
      localStorage.setItem("admin_settings", JSON.stringify(settings));
      setSaved(true);
    } catch (error) {
      console.error("Could not save settings:", error);
      alert("Unable to save settings.");
    }
  };

  const resetSettings = () => {
    setSettings(defaultSettings);
    localStorage.setItem(
      "admin_settings",
      JSON.stringify(defaultSettings)
    );
    setSaved(true);
  };

  const toggleStyle =
    "relative h-6 w-11 cursor-pointer rounded-full transition-colors";

  return (
    <RequireAuth requiredRole="admin">
      <main className="min-h-screen bg-gray-50 p-4 text-gray-800 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-200 md:p-8">
        <div className="mx-auto max-w-5xl">

          {/* Header */}
          <div className="mb-8 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => router.push("/")}
                className="rounded-lg border border-gray-200 bg-white p-2 transition hover:bg-gray-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
              >
                <ArrowLeft size={20} className="text-gray-700 dark:text-slate-200" />
              </button>

              <div>
                <h1 className="text-2xl font-bold text-gray-800 dark:text-white">
                  Settings
                </h1>
                <p className="text-sm text-gray-500 dark:text-slate-400">
                  Manage your dashboard preferences
                </p>
              </div>
            </div>

            <Settings size={28} className="text-blue-600 dark:text-blue-400" />
          </div>

          {/* Notification Settings */}
          <section className="mb-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-6 flex items-center gap-3">
              <Bell className="text-blue-600 dark:text-blue-400" size={22} />
              <div>
                <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
                  Notifications
                </h2>
                <p className="text-sm text-gray-500 dark:text-slate-400">
                  Control which notifications you receive
                </p>
              </div>
            </div>

            {[
              {
                key: "emailNotifications",
                title: "Email Notifications",
                description: "Receive notifications through email.",
              },
              {
                key: "pendingAlerts",
                title: "Pending Approval Alerts",
                description: "Get notified when content needs approval.",
              },
              {
                key: "publishAlerts",
                title: "Publishing Notifications",
                description: "Get notified when content is published.",
              },
              {
                key: "weeklySummary",
                title: "Weekly Summary",
                description: "Receive a weekly content activity summary.",
              },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between border-b border-gray-100 py-4 last:border-0 dark:border-slate-800"
              >
                <div>
                  <h3 className="font-medium text-gray-800 dark:text-slate-200">
                    {item.title}
                  </h3>
                  <p className="text-sm text-gray-500 dark:text-slate-400">
                    {item.description}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={settings[item.key]}
                  onClick={() =>
                    updateSetting(item.key, !settings[item.key])
                  }
                  className={`${toggleStyle} ${settings[item.key]
                      ? "bg-blue-600"
                      : "bg-gray-300 dark:bg-slate-600"
                    }`}
                >
                  <span
                    className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${settings[item.key] ? "left-6" : "left-1"
                      }`}
                  />
                </button>
              </div>
            ))}
          </section>

          {/* Publishing Preferences */}
          <section className="mb-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-6 flex items-center gap-3">
              <Send className="text-blue-600 dark:text-blue-400" size={22} />
              <div>
                <h2 className="text-lg font-semibold text-gray-800 dark:text-white">
                  Publishing Preferences
                </h2>
                <p className="text-sm text-gray-500 dark:text-slate-400">
                  Set your default content preferences
                </p>
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-slate-300">
                  Default Publishing Platform
                </label>
                <select
                  value={settings.defaultPlatform}
                  onChange={(e) =>
                    updateSetting("defaultPlatform", e.target.value)
                  }
                  className="w-full rounded-lg border border-gray-200 bg-white p-3 text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option>Telegram</option>
                  <option>Facebook</option>
                  <option>Both</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-slate-300">
                  Default Content Tone
                </label>
                <select
                  value={settings.defaultTone}
                  onChange={(e) =>
                    updateSetting("defaultTone", e.target.value)
                  }
                  className="w-full rounded-lg border border-gray-200 bg-white p-3 text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option>Professional</option>
                  <option>Educational</option>
                  <option>Friendly</option>
                  <option>Technical</option>
                </select>
              </div>
            </div>
          </section>

          {/* Language */}
          <section className="mb-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-2 text-lg font-semibold text-gray-800 dark:text-white">
              Language Preferences
            </h2>
            <p className="mb-4 text-sm text-gray-500 dark:text-slate-400">
              Choose your preferred dashboard language.
            </p>

            <select
              value={settings.language}
              onChange={(e) =>
                updateSetting("language", e.target.value)
              }
              className="w-full rounded-lg border border-gray-200 bg-white p-3 text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white md:w-1/2"
            >
              <option>English</option>
              <option>Amharic</option>
              <option>Afaan Oromo</option>
            </select>
          </section>

          {/* Social Platforms Information */}
          <section className="mb-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-lg font-semibold text-gray-800 dark:text-white">
              Social Media Platforms
            </h2>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex items-center gap-3 rounded-lg border border-gray-200 p-4 dark:border-slate-700 dark:bg-slate-800">
                <Send className="text-sky-500" size={25} />
                <div>
                  <h3 className="font-medium text-gray-800 dark:text-slate-200">
                    Telegram
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    Manage connection from Dashboard
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-lg border border-gray-200 p-4 dark:border-slate-700 dark:bg-slate-800">
                <span className="text-xl font-bold text-blue-600">f</span>
                <div>
                  <h3 className="font-medium text-gray-800 dark:text-slate-200">
                    Facebook
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    Manage connection from Dashboard
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-8">
            <button
              onClick={resetSettings}
              className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 text-gray-700 transition hover:bg-gray-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw size={18} />
              Reset Settings
            </button>

            <div className="flex items-center gap-4">
              {saved && (
                <span className="text-sm text-green-600 dark:text-green-400">
                  Settings saved successfully!
                </span>
              )}

              <button
                onClick={saveSettings}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-white transition hover:bg-blue-700"
              >
                <Save size={18} />
                Save Changes
              </button>
            </div>
          </div>
        </div>
      </main>
    </RequireAuth>
  );
}
