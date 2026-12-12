
"use client";

import { useState } from "react";
import { ChevronDown, MessageCircle, HelpCircle } from "lucide-react";

const faqs = [
  {
    question: "What is AI Publisher?",
    answer:
      "AI Publisher is a platform that helps users generate technology and programming content using Artificial Intelligence and manage publishing across social media platforms.",
  },
  {
    question: "How does AI content generation work?",
    answer:
      "You provide a topic or prompt, and the AI generates content based on your request. You can review and edit the generated content before submitting it.",
  },
  {
    question: "Can I publish content to Telegram and Facebook?",
    answer:
      "Yes. The platform is designed to support Telegram and Facebook publishing after the required platform connections are configured.",
  },
  {
    question: "Is admin approval required before publishing?",
    answer:
      "Yes. Generated content must be reviewed and approved by an administrator before it can be published.",
  },
  {
    question: "Can I edit generated content?",
    answer:
      "Yes. You can review and edit generated content before submitting it for approval.",
  },
  {
    question: "Is my account information secure?",
    answer:
      "The platform is designed with account security and controlled access in mind. Security features will be connected to the backend authentication system.",
  },
  {
    question: "Can I see my previously published posts?",
    answer:
      "Yes. The platform includes published posts and content history sections for tracking content.",
  },
];

export default function FAQPage() {
  const [activeIndex, setActiveIndex] = useState(null);

  const toggleFAQ = (index) => {
    setActiveIndex(activeIndex === index ? null : index);
  };

  return (
   <main className="min-h-screen bg-white dark:bg-slate-950">
      {/* Hero */}
      {/* Hero */}
<section className="bg-white px-6 py-20 text-center dark:bg-slate-950">
  <div className="mx-auto max-w-3xl">
    <HelpCircle
      size={48}
      className="mx-auto mb-5 text-blue-700 dark:text-blue-400"
    />

    <h1 className="mb-4 text-4xl font-bold text-slate-900 dark:text-white md:text-5xl">
      Frequently Asked Questions
    </h1>

    <p className="text-lg text-slate-600 dark:text-slate-300">
      Find answers to common questions about AI Publisher.
    </p>
  </div>
</section>

      {/* FAQ Content */}
      <section className="mx-auto max-w-4xl px-6 py-16">
        <div className="mb-10 text-center">
          <MessageCircle
            size={35}
            className="mx-auto mb-3 text-blue-600 dark:text-blue-400"
          />

          <h2 className="text-2xl font-bold text-slate-800 dark:text-white">
            How can we help you?
          </h2>

          <p className="mt-2 text-slate-500 dark:text-slate-400">
            Click a question below to see its answer.
          </p>
        </div>

        <div className="space-y-4">
          {faqs.map((faq, index) => (
            <div
              key={index}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <button
                onClick={() => toggleFAQ(index)}
                aria-expanded={activeIndex === index}
                className="flex w-full items-center justify-between gap-4 p-5 text-left transition hover:bg-blue-50 dark:hover:bg-slate-800"
              >
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {faq.question}
                </span>

                <ChevronDown
                  size={22}
                  className={`shrink-0 text-blue-600 transition-transform dark:text-blue-400 ${
                    activeIndex === index ? "rotate-180" : ""
                  }`}
                />
              </button>

              {activeIndex === index && (
                <div className="border-t border-slate-100 px-5 py-5 text-sm leading-7 text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  {faq.answer}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Contact CTA */}
      <section className="px-6 pb-16">
        <div className="mx-auto max-w-4xl rounded-2xl bg-blue-50 p-8 text-center dark:bg-slate-900">
          <h2 className="text-2xl font-bold text-slate-800 dark:text-white">
            Still have questions?
          </h2>

          <p className="mt-3 text-slate-600 dark:text-slate-300">
            Contact us if you need additional information.
          </p>

          <a
            href="/contact"
            className="mt-6 inline-block rounded-lg bg-blue-600 px-7 py-3 font-semibold text-white transition hover:bg-blue-700"
          >
            Contact Us
          </a>
        </div>
      </section>
    </main>
  );
}
