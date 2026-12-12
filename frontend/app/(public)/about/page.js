
import Link from "next/link";
import Reveal, { RevealGroup } from "../../../components/ui/Reveal";
import {
  Target,
  Eye,
  Lightbulb,
  Users,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Globe,
} from "lucide-react";

export default function AboutPage() {
  return (
    <main className="bg-white dark:bg-slate-950">

      {/* HERO */}
      <section className="bg-gradient-to-br from-blue-50 via-white to-indigo-50 px-6 py-24 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950">
        <div className="mx-auto max-w-4xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white px-4 py-2 text-sm font-semibold text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-400">
            <Sparkles size={16} />
            About Our Platform
          </span>

          <h1 className="mt-7 text-4xl font-extrabold leading-tight text-gray-900 dark:text-white md:text-6xl">
            Empowering Content Creation Through
            <span className="block text-blue-700 dark:text-blue-400">
              Artificial Intelligence
            </span>
          </h1>

          <p className="mx-auto mt-7 max-w-2xl text-lg leading-8 text-gray-600 dark:text-gray-300">
            We provide an intelligent platform that simplifies
            technology content creation, review, and social media
            publishing through AI-powered tools.
          </p>
        </div>
      </section>

      {/* ABOUT DESCRIPTION */}
      <section className="mx-auto grid max-w-7xl items-center gap-14 px-6 py-24 md:grid-cols-2">

        <div>
          <span className="text-sm font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            Who We Are
          </span>

          <h2 className="mt-4 text-3xl font-bold leading-tight text-gray-900 dark:text-white md:text-4xl">
            Making Digital Content Management Simpler
          </h2>

          <p className="mt-6 leading-8 text-gray-600 dark:text-gray-300">
            AI Publisher is an AI-powered social media content
            management platform designed to help administrators
            generate, organize, review, and publish technology
            and programming content.
          </p>

          <p className="mt-4 leading-8 text-gray-600 dark:text-gray-300">
            Our platform brings content generation and publishing
            workflows together. It also includes a human approval
            process to ensure that content is reviewed before it
            is published.
          </p>

          <Link
            href="/features"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-6 py-3 font-semibold text-white transition hover:bg-blue-800"
          >
            Explore Our Features
            <ArrowRight size={18} />
          </Link>
        </div>

        <div className="relative rounded-3xl border border-blue-100 bg-gradient-to-br from-blue-50 to-indigo-100 p-8 dark:border-slate-700 dark:from-slate-800 dark:to-indigo-950 md:p-12">
          <div className="grid grid-cols-2 gap-5">

            <div className="rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-900">
              <div className="inline-flex rounded-xl bg-blue-100 p-3 text-blue-700 dark:bg-blue-950 dark:text-blue-400">
                <Sparkles size={27} />
              </div>
              <h3 className="mt-4 font-bold text-gray-900 dark:text-white">
                AI Powered
              </h3>
              <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-gray-400">
                Intelligent content generation.
              </p>
            </div>

            <div className="mt-10 rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-900">
              <div className="inline-flex rounded-xl bg-green-100 p-3 text-green-700 dark:bg-green-950 dark:text-green-400">
                <ShieldCheck size={27} />
              </div>
              <h3 className="mt-4 font-bold text-gray-900 dark:text-white">
                Secure Review
              </h3>
              <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-gray-400">
                Human approval before publishing.
              </p>
            </div>

            <div className="rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-900">
              <div className="inline-flex rounded-xl bg-purple-100 p-3 text-purple-700 dark:bg-purple-950 dark:text-purple-400">
                <Globe size={27} />
              </div>
              <h3 className="mt-4 font-bold text-gray-900 dark:text-white">
                Multi-platform
              </h3>
              <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-gray-400">
                Manage multiple social platforms.
              </p>
            </div>

            <div className="mt-10 rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-900">
              <div className="inline-flex rounded-xl bg-orange-100 p-3 text-orange-700 dark:bg-orange-950 dark:text-orange-400">
                <Users size={27} />
              </div>
              <h3 className="mt-4 font-bold text-gray-900 dark:text-white">
                User Focused
              </h3>
              <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-gray-400">
                A simple content workflow.
              </p>
            </div>

          </div>
        </div>
      </section>

      {/* MISSION AND VISION */}
      <section className="bg-gray-50 px-6 py-24 dark:bg-slate-900">
        <div className="mx-auto max-w-7xl">

          <div className="mx-auto max-w-2xl text-center">
            <span className="text-sm font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              Our Purpose
            </span>

            <h2 className="mt-4 text-3xl font-bold text-gray-900 dark:text-white md:text-4xl">
              Mission and Vision
            </h2>

            <p className="mt-5 leading-7 text-gray-500 dark:text-gray-400">
              Our purpose is to make digital content creation
              and management more efficient and accessible.
            </p>
          </div>

          <RevealGroup stagger={90} className="mt-14 grid gap-8 md:grid-cols-2">
            <Reveal variant="fade-up">
              <div className="rounded-3xl border border-gray-200 bg-white p-9 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <div className="inline-flex rounded-2xl bg-blue-100 p-4 text-blue-700 dark:bg-blue-950 dark:text-blue-400">
                  <Target size={30} />
                </div>

                <h3 className="mt-6 text-2xl font-bold text-gray-900 dark:text-white">
                  Our Mission
                </h3>

                <p className="mt-4 leading-8 text-gray-600 dark:text-gray-300">
                  To simplify technology content creation and
                  social media management by providing intelligent
                  AI-powered tools, organized workflows, and
                  human-controlled publishing.
                </p>
              </div>
            </Reveal>

            <Reveal variant="fade-up">
              <div className="rounded-3xl border border-gray-200 bg-white p-9 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <div className="inline-flex rounded-2xl bg-purple-100 p-4 text-purple-700 dark:bg-purple-950 dark:text-purple-400">
                  <Eye size={30} />
                </div>

                <h3 className="mt-6 text-2xl font-bold text-gray-900 dark:text-white">
                  Our Vision
                </h3>

                <p className="mt-4 leading-8 text-gray-600 dark:text-gray-300">
                  To become a useful and accessible platform
                  for intelligent content management, helping
                  individuals and organizations communicate
                  effectively across digital platforms.
                </p>
              </div>
            </Reveal>
          </RevealGroup>
        </div>
      </section>

      {/* VALUES */}
      <section className="mx-auto max-w-7xl px-6 py-24">
        <div className="text-center">
          <span className="text-sm font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            What Drives Us
          </span>

          <h2 className="mt-4 text-3xl font-bold text-gray-900 dark:text-white md:text-4xl">
            Our Core Values
          </h2>
        </div>

        <RevealGroup stagger={80} className="mt-14 grid gap-8 md:grid-cols-3">
          <Reveal variant="fade-up">
            <ValueCard
              icon={<Lightbulb size={27} />}
              title="Innovation"
              description="Using modern AI technologies to improve content creation."
            />
          </Reveal>

          <Reveal variant="fade-up">
            <ValueCard
              icon={<ShieldCheck size={27} />}
              title="Responsibility"
              description="Keeping human review and approval at the center of publishing."
            />
          </Reveal>

          <Reveal variant="fade-up">
            <ValueCard
              icon={<Users size={27} />}
              title="Simplicity"
              description="Making content management easier through a clear workflow."
            />
          </Reveal>
        </RevealGroup>
      </section>

      {/* CTA */}
      <section className="px-6 pb-24">
        <Reveal
          variant="fade-up"
          className="mx-auto max-w-5xl rounded-3xl bg-blue-700 px-8 py-16 text-center"
        >
          <h2 className="text-3xl font-bold text-white md:text-4xl">
            Discover What You Can Create
          </h2>

          <p className="mx-auto mt-5 max-w-2xl leading-7 text-blue-100">
            Explore our platform and see how AI can support
            your content management workflow.
          </p>

          <Link
            href="/register"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-7 py-4 font-semibold text-blue-700 hover:bg-blue-50"
          >
            Get Started
            <ArrowRight size={19} />
          </Link>
        </Reveal>
      </section>

    </main>
  );
}

function ValueCard({ icon, title, description }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-8 transition hover:-translate-y-2 hover:shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-800">
      <div className="inline-flex rounded-xl bg-blue-50 p-4 text-blue-700 dark:bg-blue-950 dark:text-blue-400">
        {icon}
      </div>

      <h3 className="mt-5 text-xl font-bold text-gray-900 dark:text-white">
        {title}
      </h3>

      <p className="mt-3 text-sm leading-7 text-gray-500 dark:text-gray-400">
        {description}
      </p>
    </div>
  );
}
