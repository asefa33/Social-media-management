
import Link from "next/link";
import Marquee from "../../../components/ui/Marquee";
import Reveal, { RevealGroup } from "../../../components/ui/Reveal";
import {
  Sparkles,
  Send,
  CheckCircle,
  Clock,
  ShieldCheck,
  ArrowRight,
  BrainCircuit,
  FileText,
  Share2,
} from "lucide-react";

export default function HomePage() {
  return (
    <main className="overflow-hidden bg-white dark:bg-slate-950">

      {/* HERO SECTION */}
      <section className="bg-gradient-to-br from-blue-50 via-white to-indigo-50 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-24 md:grid-cols-2 md:py-32">

          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white px-4 py-2 text-sm font-medium text-blue-700 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-blue-400">
              <Sparkles size={16} />
              AI-Powered Social Media Publishing
            </div>

            <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-gray-900 dark:text-white md:text-6xl">
              Create Smarter.
              <span className="block text-blue-700 dark:text-blue-400">
                Publish Faster.
              </span>
              Grow Better.
            </h1>

            <p className="mt-6 max-w-xl text-lg leading-8 text-gray-600 dark:text-gray-300">
              Generate high-quality technology and programming content
              with AI, review it, and publish it to Telegram and Facebook
              from one simple platform.
            </p>

            <div className="mt-9 flex flex-wrap gap-4">
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-7 py-4 font-semibold text-white shadow-lg shadow-blue-200 transition hover:-translate-y-1 hover:bg-blue-800 dark:shadow-none"
              >
                Get Started
                <ArrowRight size={19} />
              </Link>

              <Link
                href="/features"
                className="rounded-xl border border-gray-300 bg-white px-7 py-4 font-semibold text-gray-700 transition hover:border-blue-600 hover:text-blue-700 dark:border-slate-600 dark:bg-slate-800 dark:text-gray-200 dark:hover:border-blue-500 dark:hover:text-blue-400"
              >
                Explore Features
              </Link>
            </div>

            <div className="mt-9 flex flex-wrap gap-5 text-sm text-gray-500 dark:text-gray-400">
              <span className="flex items-center gap-2">
                <CheckCircle size={17} className="text-green-600" />
                AI Content Generation
              </span>

              <span className="flex items-center gap-2">
                <CheckCircle size={17} className="text-green-600" />
                Human Approval
              </span>
            </div>
          </div>

          {/* HERO PREVIEW */}
          <div className="relative">
            <div className="absolute -left-10 -top-10 h-40 w-40 rounded-full bg-blue-200 opacity-40 blur-3xl dark:bg-blue-500" />

            <div className="relative rounded-3xl border border-gray-200 bg-white p-6 shadow-2xl shadow-blue-100 dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">

              <div className="flex items-center justify-between border-b border-gray-100 pb-5 dark:border-slate-700">
                <div>
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">
                    AI Content Generator
                  </p>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Create your next post
                  </p>
                </div>

                <div className="rounded-xl bg-blue-100 p-3 text-blue-700 dark:bg-blue-950 dark:text-blue-400">
                  <BrainCircuit size={25} />
                </div>
              </div>

              <div className="mt-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Content Topic
                </p>

                <div className="mt-2 rounded-xl bg-gray-50 p-4 text-sm text-gray-700 dark:bg-slate-800 dark:text-gray-200">
                  The Future of Artificial Intelligence
                </div>
              </div>

              <div className="mt-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Generated Content
                </p>

                <div className="mt-2 rounded-xl border border-blue-100 bg-blue-50/50 p-4 dark:border-blue-900 dark:bg-blue-950/40">
                  <div className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
                    <Sparkles size={16} className="text-blue-600 dark:text-blue-400" />
                    AI Generated Post
                  </div>

                  <p className="mt-3 text-sm leading-6 text-gray-600 dark:text-gray-300">
                    Artificial Intelligence is transforming how we
                    work, learn, and communicate. Discover how AI
                    is shaping our digital future...
                  </p>

                  <div className="mt-4 flex items-center justify-between">
                    <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700 dark:bg-green-950 dark:text-green-400">
                      Ready for Review
                    </span>

                    <span className="text-xs text-gray-400">
                      Preview
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center gap-3">
                <div className="flex flex-1 items-center gap-2 rounded-xl border border-gray-200 p-3 dark:border-slate-700">
                  <Send size={18} className="text-sky-500" />
                  <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
                    Telegram
                  </span>
                </div>

                <div className="flex flex-1 items-center gap-2 rounded-xl border border-gray-200 p-3 dark:border-slate-700">
                  <span className="text-lg font-bold text-blue-600">f</span>
                  <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
                    Facebook
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURE TICKER */}
      <Marquee
        items={[
          "AI Content Generation",
          "Human Approval System",
          "Telegram Publishing Workflow",
          "Facebook Publishing Workflow",
          "Scheduled Publishing",
          "Content History",
          "Analytics & Reports",
          "Team Management",
        ]}
        direction="left"
        speed={42}
        className="border-y border-gray-200 bg-white py-4 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
        ariaLabel="Platform feature highlights"
      />

      {/* FEATURES SECTION */}
      <section className="mx-auto max-w-7xl px-6 py-24">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-sm font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            Our Features
          </span>

          <h2 className="mt-4 text-3xl font-bold text-gray-900 dark:text-white md:text-4xl">
            Everything You Need in One Platform
          </h2>

          <p className="mt-5 leading-7 text-gray-500 dark:text-gray-400">
            Simplify your social media content workflow with
            intelligent tools designed to save time and improve quality.
          </p>
        </div>

        <RevealGroup stagger={80} className="mt-14 grid gap-7 md:grid-cols-3">
          <Reveal variant="fade-up">
            <FeatureCard
              icon={<BrainCircuit size={27} />}
              title="AI Content Generation"
              description="Generate engaging technology and programming content using AI."
            />
          </Reveal>

          <Reveal variant="fade-up">
            <FeatureCard
              icon={<ShieldCheck size={27} />}
              title="Approval System"
              description="Review, edit, approve, or reject generated content before publishing."
            />
          </Reveal>

          <Reveal variant="fade-up">
            <FeatureCard
              icon={<Share2 size={27} />}
              title="Multi-Platform Publishing"
              description="Manage your Telegram and Facebook publishing workflow in one place."
            />
          </Reveal>

          <Reveal variant="fade-up">
            <FeatureCard
              icon={<Clock size={27} />}
              title="Scheduled Publishing"
              description="Plan your content and organize publishing schedules."
            />
          </Reveal>

          <Reveal variant="fade-up">
            <FeatureCard
              icon={<FileText size={27} />}
              title="Content Management"
              description="Manage pending posts, published posts, and content history."
            />
          </Reveal>

          <Reveal variant="fade-up">
            <FeatureCard
              icon={<Sparkles size={27} />}
              title="Smart Workflow"
              description="Bring content generation, review, and publishing together."
            />
          </Reveal>
        </RevealGroup>
      </section>

      {/* HOW IT WORKS */}
      <section className="bg-gray-50 py-24 dark:bg-slate-900">
        <div className="mx-auto max-w-7xl px-6">
          <div className="text-center">
            <span className="text-sm font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              Simple Process
            </span>

            <h2 className="mt-4 text-3xl font-bold text-gray-900 dark:text-white md:text-4xl">
              How It Works
            </h2>
          </div>

          <RevealGroup stagger={100} className="mt-14 grid gap-8 md:grid-cols-3">
            <Reveal variant="fade-up">
              <StepCard
                number="01"
                title="Generate Content"
                description="Enter your topic and let AI help you create engaging content."
              />
            </Reveal>

            <Reveal variant="fade-up">
              <StepCard
                number="02"
                title="Review and Approve"
                description="Review the generated post and make changes before approval."
              />
            </Reveal>

            <Reveal variant="fade-up">
              <StepCard
                number="03"
                title="Publish Content"
                description="Publish approved content to your connected social platforms."
              />
            </Reveal>
          </RevealGroup>
        </div>
      </section>

      {/* CTA SECTION */}
      <section className="px-6 py-24">
        <Reveal
          variant="fade-up"
          className="mx-auto max-w-5xl rounded-3xl bg-blue-700 px-8 py-16 text-center shadow-xl shadow-blue-200 dark:shadow-none md:px-16"
        >
          <Sparkles className="mx-auto text-blue-200" size={35} />

          <h2 className="mt-5 text-3xl font-bold text-white md:text-4xl">
            Ready to Transform Your Content Workflow?
          </h2>

          <p className="mx-auto mt-5 max-w-2xl leading-7 text-blue-100">
            Start creating, reviewing, and managing your social media
            content with the power of AI.
          </p>

          <Link
            href="/login"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-7 py-4 font-semibold text-blue-700 transition hover:bg-blue-50"
          >
            Get Started Now
            <ArrowRight size={19} />
          </Link>
        </Reveal>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-gray-200 bg-white py-10 dark:border-slate-700 dark:bg-slate-950">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 md:flex-row">
          <Link href="/home" className="text-xl font-bold text-blue-700">
            AI Publisher.
          </Link>

          <p className="text-center text-sm text-gray-500 dark:text-gray-400">
            © {new Date().getFullYear()} AI Publisher. All rights reserved.
          </p>

          <div className="flex gap-5 text-sm text-gray-500 dark:text-gray-400">
            <Link href="/about" className="hover:text-blue-700 dark:hover:text-blue-400">
              About
            </Link>
            <Link href="/faq" className="hover:text-blue-700 dark:hover:text-blue-400">
              FAQ
            </Link>
            <Link href="/contact" className="hover:text-blue-700 dark:hover:text-blue-400">
              Contact
            </Link>
          </div>
        </div>
      </footer>

    </main>
  );
}

function FeatureCard({ icon, title, description }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-7 transition duration-300 hover:-translate-y-2 hover:border-blue-200 hover:shadow-xl hover:shadow-blue-100/50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-800 dark:hover:shadow-none">
      <div className="inline-flex rounded-xl bg-blue-50 p-4 text-blue-700 dark:bg-blue-950 dark:text-blue-400">
        {icon}
      </div>

      <h3 className="mt-5 text-lg font-bold text-gray-900 dark:text-white">
        {title}
      </h3>

      <p className="mt-3 text-sm leading-7 text-gray-500 dark:text-gray-400">
        {description}
      </p>
    </div>
  );
}

function StepCard({ number, title, description }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:shadow-none">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-700 text-lg font-bold text-white">
        {number}
      </div>

      <h3 className="mt-6 text-xl font-bold text-gray-900 dark:text-white">
        {title}
      </h3>

      <p className="mt-3 text-sm leading-7 text-gray-500 dark:text-gray-400">
        {description}
      </p>
    </div>
  );
}
