
"use client";

import { useState } from "react";
import {
  Mail,
  Phone,
  MapPin,
  Send,
  MessageSquare,
} from "lucide-react";

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    subject: "",
    message: "",
  });

  const [success, setSuccess] = useState(false);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });

    setSuccess(false);
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (
      !formData.name.trim() ||
      !formData.email.trim() ||
      !formData.subject.trim() ||
      !formData.message.trim()
    ) {
      return;
    }

    setSuccess(true);

    setFormData({
      name: "",
      email: "",
      subject: "",
      message: "",
    });
  };

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Hero */}
      <section className="bg-white px-6 py-20 text-center dark:bg-slate-950">
  <MessageSquare
    size={45}
    className="mx-auto mb-5 text-blue-700 dark:text-blue-400"
  />

  <h1 className="mb-4 text-4xl font-bold text-slate-900 dark:text-white md:text-5xl">
    Contact Us
  </h1>

  <p className="mx-auto max-w-2xl text-slate-600 dark:text-slate-300">
    Have questions or suggestions? We would love to hear from you.
  </p>
</section>

      {/* Contact Content */}
      <section className="mx-auto grid max-w-6xl gap-10 px-6 py-16 md:grid-cols-2">

        {/* Contact Information */}
        <div>
          <h2 className="mb-4 text-3xl font-bold text-slate-800 dark:text-white">
            Get in Touch
          </h2>

          <p className="mb-8 leading-7 text-slate-600 dark:text-slate-300">
            Contact our team for questions, feedback, or support
            regarding the AI Publisher platform.
          </p>

          <div className="space-y-6">

            <div className="flex items-center gap-4 rounded-xl bg-white p-5 shadow-sm dark:bg-slate-900 dark:shadow-none">
              <div className="rounded-lg bg-blue-100 p-3 text-blue-600 dark:bg-blue-950 dark:text-blue-400">
                <Mail size={24} />
              </div>

              <div>
                <h3 className="font-semibold text-slate-800 dark:text-white">
                  Email
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  support@aipublisher.com
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-xl bg-white p-5 shadow-sm dark:bg-slate-900 dark:shadow-none">
              <div className="rounded-lg bg-green-100 p-3 text-green-600 dark:bg-green-950 dark:text-green-400">
                <Phone size={24} />
              </div>

              <div>
                <h3 className="font-semibold text-slate-800 dark:text-white">
                  Phone
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Contact information coming soon
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-xl bg-white p-5 shadow-sm dark:bg-slate-900 dark:shadow-none">
              <div className="rounded-lg bg-purple-100 p-3 text-purple-600 dark:bg-purple-950 dark:text-purple-400">
                <MapPin size={24} />
              </div>

              <div>
                <h3 className="font-semibold text-slate-800 dark:text-white">
                  Location
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Ethiopia
                </p>
              </div>
            </div>

          </div>
        </div>

        {/* Contact Form */}
        <div className="rounded-2xl bg-white p-7 shadow-lg dark:bg-slate-900 dark:shadow-none">
          <h2 className="mb-6 text-2xl font-bold text-slate-800 dark:text-white">
            Send Us a Message
          </h2>

          {success && (
            <div className="mb-5 rounded-lg bg-green-100 p-4 text-sm text-green-700 dark:bg-green-950 dark:text-green-300">
              Your message has been received in this demo.
              Backend message delivery is not connected yet.
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Your Name
              </label>

              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Enter your name"
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:ring-blue-900"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Email Address
              </label>

              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="Enter your email"
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:ring-blue-900"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Subject
              </label>

              <input
                type="text"
                name="subject"
                value={formData.subject}
                onChange={handleChange}
                placeholder="Enter subject"
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:ring-blue-900"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Message
              </label>

              <textarea
                name="message"
                value={formData.message}
                onChange={handleChange}
                placeholder="Write your message..."
                rows={5}
                required
                className="w-full resize-none rounded-lg border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-blue-400 dark:focus:ring-blue-900"
              />
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white transition hover:bg-blue-700"
            >
              <Send size={18} />
              Send Message
            </button>

          </form>
        </div>

      </section>
    </main>
  );
}
