
import Link from "next/link";
import Reveal, { RevealGroup } from "../../../components/ui/Reveal";
import {
  BrainCircuit,
  Send,
  ShieldCheck,
  Share2,
  CalendarClock,
  FileText,
  BarChart3,
  History,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Settings2,
} from "lucide-react";

export default function FeaturesPage() {
  const features = [
    {
      icon: BrainCircuit,
      title: "AI Content Generation",
      description:
        "Generate technology and programming content using AI based on your selected topic, platform, and preferred tone.",
      items: ["Topic-based generation", "Platform-specific content", "Multiple writing tones"],
      color: "blue",
    },
    {
      icon: ShieldCheck,
      title: "Human Approval System",
      description:
        "Keep control over your content with a review process before any post is published.",
      items: ["Review generated posts", "Edit content before approval", "Approve or reject posts"],
      color: "green",
    },
    {
      icon: Send,
      title: "Telegram Publishing",
      description:
        "Organize and publish approved content to your connected Telegram channel.",
      items: ["Telegram integration", "Post management", "Publishing status"],
      color: "sky",
    },
    {
      icon: Share2,
      title: "Facebook Publishing",
      description:
        "Manage your approved content publishing workflow for your Facebook platform.",
      items: ["Facebook integration", "Content preparation", "Publishing management"],
      color: "indigo",
    },
    {
      icon: CalendarClock,
      title: "Scheduled Publishing",
      description:
        "Plan your content publishing workflow and organize posts for future publication.",
      items: ["Schedule planning", "Date and time selection", "Publishing organization"],
      color: "purple",
    },
    {
      icon: FileText,
      title: "Content Management",
      description:
        "Keep generated, pending, approved, and published content organized in one place.",
      items: ["Pending approvals", "Published posts", "Content history"],
      color: "orange",
    },
    {
      icon: BarChart3,
      title: "Analytics and Reports",
      description:
        "Understand your content management activity through organized reports and dashboard statistics.",
      items: ["Dashboard statistics", "Publishing reports", "Content activity"],
      color: "cyan",
    },
    {
      icon: History,
      title: "Activity History",
      description:
        "Review previous content activities and keep track of your publishing workflow.",
      items: ["Previous activities", "Content records", "Status tracking"],
      color: "rose",
    },
    {
      icon: Settings2,
      title: "Platform Settings",
      description:
        "Manage your preferred publishing platforms and customize your content workflow settings.",
      items: ["Platform preferences", "Notification settings", "Content preferences"],
      color: "violet",
    },
  ];

  return (
    <main className="bg-white dark:bg-slate-950">

      {/* HERO */}
      <section className="bg-gradient-to-br from-blue-50 via-white to-indigo-50 px-6 py-24 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950">
        <div className="mx-auto max-w-4xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white px-4 py-2 text-sm font-semibold text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-400">
            <Sparkles size={16} />
            Platform Features
          </span>

          <h1 className="mt-7 text-4xl font-extrabold leading-tight text-gray-900 dark:text-white md:text-6xl">
            Powerful Features for
            <span className="block text-blue-700 dark:text-blue-400">
              Smarter Content Management
            </span>
          </h1>

          <p className="mx-auto mt-7 max-w-2xl text-lg leading-8 text-gray-600 dark:text-gray-300">
            Explore the tools that bring AI content generation,
            human review, and social media publishing together
            in one organized platform.
          </p>

          <Link
            href="/register"
            className="mt-9 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-7 py-4 font-semibold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-800 dark:shadow-none"
          >
            Get Started
            <ArrowRight size={19} />
          </Link>
        </div>
      </section>

      {/* FEATURE CARDS */}
      <section className="mx-auto max-w-7xl px-6 py-24">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-sm font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            What We Offer
          </span>

          <h2 className="mt-4 text-3xl font-bold text-gray-900 dark:text-white md:text-4xl">
            Everything in One Place
          </h2>

          <p className="mt-5 leading-7 text-gray-500 dark:text-gray-400">
            A complete workflow for creating, reviewing,
            organizing, and managing digital content.
          </p>
        </div>

        <RevealGroup stagger={70} className="mt-14 grid gap-7 md:grid-cols-2 lg:grid-cols-3">
          {features.map((feature, index) => {
            const Icon = feature.icon;

            return (
              <Reveal key={index} variant="fade-up">
                <div className="group rounded-2xl border border-gray-200 bg-white p-7 transition duration-300 hover:-translate-y-2 hover:border-blue-200 hover:shadow-xl hover:shadow-blue-100/50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-800 dark:hover:shadow-none">
                  <div className="inline-flex rounded-xl bg-blue-50 p-4 text-blue-700 transition group-hover:bg-blue-700 group-hover:text-white dark:bg-blue-950 dark:text-blue-400">
                    <Icon size={27} />
                  </div>

                  <h3 className="mt-5 text-xl font-bold text-gray-900 dark:text-white">
                    {feature.title}
                  </h3>

                  <p className="mt-3 text-sm leading-7 text-gray-500 dark:text-gray-400">
                    {feature.description}
                  </p>

                  <div className="mt-6 space-y-3">
                    {feature.items.map((item) => (
                      <div
                        key={item}
                        className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300"
                      >
                        <CheckCircle2
                          size={16}
                          className="shrink-0 text-green-600"
                        />
                        {item}
                      </div>
                    ))}
                  </div>
                </div>
              </Reveal>
            );
          })}
        </RevealGroup>
      </section>

      {/* WORKFLOW */}
      <section className="bg-gray-50 px-6 py-24 dark:bg-slate-900">
        <div className="mx-auto max-w-7xl">
          <div className="text-center">
            <span className="text-sm font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              Our Workflow
            </span>

            <h2 className="mt-4 text-3xl font-bold text-gray-900 dark:text-white md:text-4xl">
              From Idea to Publication
            </h2>
          </div>

          <RevealGroup stagger={90} className="mt-14 grid gap-8 md:grid-cols-4">
            {[
              {
                number: "01",
                title: "Create",
                description: "Choose a topic and generate content with AI.",
              },
              {
                number: "02",
                title: "Review",
                description: "Review and edit the generated content.",
              },
              {
                number: "03",
                title: "Approve",
                description: "Give final approval before publishing.",
              },
              {
                number: "04",
                title: "Publish",
                description: "Publish approved content to your platform.",
              },
            ].map((step) => (
              <Reveal key={step.number} variant="fade-up">
                <div className="rounded-2xl border border-gray-200 bg-white p-7 text-center dark:border-slate-700 dark:bg-slate-800">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-700 font-bold text-white">
                    {step.number}
                  </div>

                  <h3 className="mt-5 text-lg font-bold text-gray-900 dark:text-white">
                    {step.title}
                  </h3>

                  <p className="mt-3 text-sm leading-7 text-gray-500 dark:text-gray-400">
                    {step.description}
                  </p>
                </div>
              </Reveal>
            ))}
          </RevealGroup>
        </div>
      </section>

      {/* CTA */}
      <section className="px-6 py-24">
        <Reveal
          variant="fade-up"
          className="mx-auto max-w-5xl rounded-3xl bg-blue-700 px-8 py-16 text-center md:px-16"
        >
          <Sparkles className="mx-auto text-blue-200" size={35} />

          <h2 className="mt-5 text-3xl font-bold text-white md:text-4xl">
            Ready to Explore the Platform?
          </h2>

          <p className="mx-auto mt-5 max-w-2xl leading-7 text-blue-100">
            Start exploring the tools available for intelligent
            content generation and publishing management.
          </p>

          <Link
            href="/register"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-7 py-4 font-semibold text-blue-700 transition hover:bg-blue-50"
          >
            Get Started Now
            <ArrowRight size={19} />
          </Link>
        </Reveal>
      </section>

    </main>
  );
}
