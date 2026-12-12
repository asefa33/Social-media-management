"use client";

import { useEffect, useState } from "react";
import { useCompany } from "../../../components/company/CompanyShell";
import { getCompany, updateCompany } from "../../../lib/company";
import {
  Building2,
  Globe,
  Languages,
  Mail,
  Package,
  Phone,
  Save,
  ShieldCheck,
} from "lucide-react";

const emptyProduct = {
  name: "",
  description: "",
  kind: "product",
  link: "",
  price: "",
};

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white disabled:cursor-not-allowed disabled:opacity-70 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-800";

const labelClass =
  "mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200";

const sectionClass =
  "rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900";

const mapCompanyToForm = (company) => ({
  name: company?.name || "",
  description: company?.description || "",
  logoUrl: company?.logoUrl || "",
  industry: company?.industry || "",
  website: company?.website || "",
  contactEmail: company?.contactEmail || "",
  contactPhone: company?.contactPhone || "",
  brandVoice: company?.brandVoice || "",
  targetAudience: company?.targetAudience || "",
  preferredLanguage: company?.preferredLanguage || "English",
  contentPreferences: company?.contentPreferences || "",
  brandGuidelines: {
    writingStyle: company?.brandGuidelines?.writingStyle || "",
    hashtagRules: {
      maxCount: company?.brandGuidelines?.hashtagRules?.maxCount ?? 5,
      requiredTags: (company?.brandGuidelines?.hashtagRules?.requiredTags || []).join(", "),
      bannedTags: (company?.brandGuidelines?.hashtagRules?.bannedTags || []).join(", "),
      styleNotes: company?.brandGuidelines?.hashtagRules?.styleNotes || "",
    },
    platformGuidelines: {
      telegram: company?.brandGuidelines?.platformGuidelines?.telegram || "",
      facebook: company?.brandGuidelines?.platformGuidelines?.facebook || "",
      instagram: company?.brandGuidelines?.platformGuidelines?.instagram || "",
      linkedin: company?.brandGuidelines?.platformGuidelines?.linkedin || "",
      youtube: company?.brandGuidelines?.platformGuidelines?.youtube || "",
      tiktok: company?.brandGuidelines?.platformGuidelines?.tiktok || "",
      x: company?.brandGuidelines?.platformGuidelines?.x || "",
    },
    restrictedTopics: (company?.brandGuidelines?.restrictedTopics || []).join(", "),
    externalResearchPolicy: company?.brandGuidelines?.externalResearchPolicy || "on_request",
    allowedExternalDomains: (company?.brandGuidelines?.allowedExternalDomains || []).join(", "),
  },
  products: Array.isArray(company?.products)
    ? company.products.map((product) => ({
        _id: product._id,
        name: product.name || "",
        description: product.description || "",
        kind: product.kind || "product",
        link: product.link || "",
        price: product.price || "",
      }))
    : [],
});

export default function CompanyProfilePage() {
  const { activeCompany, loading: companiesLoading } = useCompany();
  const [form, setForm] = useState(mapCompanyToForm(null));
  const [membershipRole, setMembershipRole] = useState("");
  const [membershipPermissions, setMembershipPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const loadCompany = async () => {
      if (!activeCompany?.companyId) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");
      setMessage("");

      try {
        const data = await getCompany(activeCompany.companyId);

        if (cancelled) return;

        setForm(mapCompanyToForm(data?.company));
        setMembershipRole(data?.membership?.role || "");
        setMembershipPermissions(
          Array.isArray(data?.membership?.permissions)
            ? data.membership.permissions
            : []
        );
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message || "Could not load company profile");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadCompany();

    return () => {
      cancelled = true;
    };
  }, [activeCompany?.companyId]);

  const effectivePermissions = Array.isArray(membershipPermissions)
    ? membershipPermissions
    : [];
  const can = (permission) => effectivePermissions.includes(permission);
  const canUpdateCompany = can("company.update");
  const canManageBrand = can("brand.manage");
  const canManageProducts = can("products.manage");
  const canEditAnything =
    canUpdateCompany || canManageBrand || canManageProducts;

  const updateField = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setMessage("");
    setError("");
  };

  const updateProduct = (index, field, value) => {
    setForm((previous) => ({
      ...previous,
      products: previous.products.map((product, productIndex) =>
        productIndex === index ? { ...product, [field]: value } : product
      ),
    }));
    setMessage("");
    setError("");
  };

  const addProduct = () => {
    setForm((previous) => ({
      ...previous,
      products: [...previous.products, { ...emptyProduct }],
    }));
  };

  const removeProduct = (index) => {
    setForm((previous) => ({
      ...previous,
      products: previous.products.filter((_, productIndex) => productIndex !== index),
    }));
  };

  const handleSave = async (event) => {
    event.preventDefault();

    if (!canEditAnything || saving || !activeCompany?.companyId) return;

    if (canUpdateCompany && form.name.trim().length < 2) {
      setError("Company name must be at least 2 characters.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const payload = {};

      if (canUpdateCompany) {
        Object.assign(payload, {
          name: form.name,
          description: form.description,
          logoUrl: form.logoUrl,
          industry: form.industry,
          website: form.website,
          contactEmail: form.contactEmail,
          contactPhone: form.contactPhone,
        });
      }

      if (canManageBrand) {
        Object.assign(payload, {
          brandVoice: form.brandVoice,
          targetAudience: form.targetAudience,
          preferredLanguage: form.preferredLanguage,
          contentPreferences: form.contentPreferences,
          brandGuidelines: {
            writingStyle: form.brandGuidelines.writingStyle,
            hashtagRules: {
              maxCount: Number(form.brandGuidelines.hashtagRules.maxCount),
              requiredTags: form.brandGuidelines.hashtagRules.requiredTags.split(",").map((tag) => tag.trim()).filter(Boolean),
              bannedTags: form.brandGuidelines.hashtagRules.bannedTags.split(",").map((tag) => tag.trim()).filter(Boolean),
              styleNotes: form.brandGuidelines.hashtagRules.styleNotes,
            },
            platformGuidelines: form.brandGuidelines.platformGuidelines,
            restrictedTopics: form.brandGuidelines.restrictedTopics.split(",").map((topic) => topic.trim()).filter(Boolean),
            externalResearchPolicy: form.brandGuidelines.externalResearchPolicy,
            allowedExternalDomains: form.brandGuidelines.allowedExternalDomains.split(",").map((domain) => domain.trim()).filter(Boolean),
          },
        });
      }

      if (canManageProducts) {
        payload.products = form.products.map((product) => {
          const item = {
            name: product.name,
            description: product.description,
            kind: product.kind,
            link: product.link,
            price: product.price,
          };

          if (product._id) {
            item._id = product._id;
          }

          return item;
        });
      }

      const data = await updateCompany(activeCompany.companyId, payload);

      setForm(mapCompanyToForm(data?.company));
      setMembershipRole(data?.membership?.role || membershipRole);
      setMembershipPermissions(
        Array.isArray(data?.membership?.permissions)
          ? data.membership.permissions
          : effectivePermissions
      );
      setMessage("Company profile saved successfully.");
    } catch (saveError) {
      setError(saveError.message || "Could not save company profile.");
    } finally {
      setSaving(false);
    }
  };

  if (companiesLoading || loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Loading company profile...
      </div>
    );
  }

  if (!activeCompany) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Select or create a company to manage its profile.
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-bold text-slate-900 dark:text-white">
            <Building2 className="text-blue-600 dark:text-blue-400" size={28} />
            Company Profile
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage {activeCompany.name} details, brand settings, and products.
          </p>
        </div>

        {canEditAnything ? (
          <button
            type="submit"
            disabled={saving}
            className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
          >
            <Save size={16} />
            {saving ? "Saving..." : "Save Changes"}
          </button>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <ShieldCheck size={16} className="text-blue-600 dark:text-blue-400" />
            View only â€¢ {membershipRole}
          </div>
        )}
      </div>

      {!canEditAnything && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          You can view this company profile. Editing requires the company.update,
          brand.manage, or products.manage permission.
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700 dark:border-green-900/50 dark:bg-green-950/30 dark:text-green-300">
          {message}
        </div>
      )}

      <section className={sectionClass}>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Basic Information
        </h2>
        {!canUpdateCompany && (
          <p className="mt-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
            Requires the company.update permission to edit.
          </p>
        )}
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className={labelClass}>Company Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(event) => updateField("name", event.target.value)}
              disabled={!canUpdateCompany}
              className={inputClass}
            />
          </div>

          <div className="md:col-span-2">
            <label className={labelClass}>Description</label>
            <textarea
              value={form.description}
              onChange={(event) => updateField("description", event.target.value)}
              disabled={!canUpdateCompany}
              rows={4}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Logo URL</label>
            <input
              type="url"
              value={form.logoUrl}
              onChange={(event) => updateField("logoUrl", event.target.value)}
              disabled={!canUpdateCompany}
              placeholder="https://example.com/logo.png"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Industry</label>
            <input
              type="text"
              value={form.industry}
              onChange={(event) => updateField("industry", event.target.value)}
              disabled={!canUpdateCompany}
              placeholder="Technology, Education, Retail..."
              className={inputClass}
            />
          </div>

          <div>
            <label className={`${labelClass} flex items-center gap-2`}>
              <Globe size={15} className="text-slate-400" />
              Website
            </label>
            <input
              type="url"
              value={form.website}
              onChange={(event) => updateField("website", event.target.value)}
              disabled={!canUpdateCompany}
              placeholder="https://example.com"
              className={inputClass}
            />
          </div>

          <div>
            <label className={`${labelClass} flex items-center gap-2`}>
              <Mail size={15} className="text-slate-400" />
              Contact Email
            </label>
            <input
              type="email"
              value={form.contactEmail}
              onChange={(event) => updateField("contactEmail", event.target.value)}
              disabled={!canUpdateCompany}
              placeholder="contact@example.com"
              className={inputClass}
            />
          </div>

          <div>
            <label className={`${labelClass} flex items-center gap-2`}>
              <Phone size={15} className="text-slate-400" />
              Contact Phone
            </label>
            <input
              type="tel"
              value={form.contactPhone}
              onChange={(event) => updateField("contactPhone", event.target.value)}
              disabled={!canUpdateCompany}
              placeholder="+251..."
              className={inputClass}
            />
          </div>
        </div>
      </section>

      <section className={sectionClass}>
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
          <Languages size={20} className="text-blue-600 dark:text-blue-400" />
          Brand & Content Settings
        </h2>
        {!canManageBrand && (
          <p className="mt-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
            Requires the brand.manage permission to edit.
          </p>
        )}
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className={labelClass}>Brand Voice</label>
            <textarea
              value={form.brandVoice}
              onChange={(event) => updateField("brandVoice", event.target.value)}
              disabled={!canManageBrand}
              rows={3}
              placeholder="Professional, friendly, technical, playful..."
              className={inputClass}
            />
          </div>

          <div className="md:col-span-2">
            <label className={labelClass}>Target Audience</label>
            <textarea
              value={form.targetAudience}
              onChange={(event) => updateField("targetAudience", event.target.value)}
              disabled={!canManageBrand}
              rows={3}
              placeholder="Who should this content speak to?"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Preferred Language</label>
            <select
              value={form.preferredLanguage}
              onChange={(event) => updateField("preferredLanguage", event.target.value)}
              disabled={!canManageBrand}
              className={inputClass}
            >
              <option value="English">English</option>
              <option value="Amharic">Amharic</option>
              <option value="Afar">Afar</option>
              <option value="Somali">Somali</option>
              <option value="Oromo">Oromo</option>
              <option value="Tigrinya">Tigrinya</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className={labelClass}>Content Preferences</label>
            <input
              type="text"
              value={form.contentPreferences}
              onChange={(event) => updateField("contentPreferences", event.target.value)}
              disabled={!canManageBrand}
              placeholder="Topics, hashtags, formats, CTAs..."
              className={inputClass}
            />
          </div>
        </div>
      </section>

      <section className={sectionClass}>
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            General Brand Guidelines
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Define shared content rules that guide AI-generated content across all social media platforms.
          </p>
          {!canManageBrand && (
            <p className="mt-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
              Requires the brand.manage permission to edit.
            </p>
          )}
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <label className={labelClass}>Writing Style</label>
            <textarea
              value={form.brandGuidelines.writingStyle}
              onChange={(event) =>
                updateField("brandGuidelines", {
                  ...form.brandGuidelines,
                  writingStyle: event.target.value,
                })
              }
              disabled={!canManageBrand}
              rows={3}
              maxLength={1000}
              placeholder="Example: Use clear, professional, friendly, and engaging language..."
              className={inputClass}
            />
            <p className="mt-1 text-right text-xs text-slate-400">
              {form.brandGuidelines.writingStyle.length}/1000
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className={labelClass}>Maximum Hashtags</label>
              <input
                type="number"
                min="0"
                max="30"
                value={form.brandGuidelines.hashtagRules.maxCount}
                onChange={(event) =>
                  updateField("brandGuidelines", {
                    ...form.brandGuidelines,
                    hashtagRules: {
                      ...form.brandGuidelines.hashtagRules,
                      maxCount: event.target.value,
                    },
                  })
                }
                disabled={!canManageBrand}
                className={inputClass}
              />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Choose between 0 and 30 hashtags per post.
              </p>
            </div>

            <div>
              <label className={labelClass}>Required Hashtags</label>
              <input
                type="text"
                value={form.brandGuidelines.hashtagRules.requiredTags}
                onChange={(event) =>
                  updateField("brandGuidelines", {
                    ...form.brandGuidelines,
                    hashtagRules: {
                      ...form.brandGuidelines.hashtagRules,
                      requiredTags: event.target.value,
                    },
                  })
                }
                disabled={!canManageBrand}
                placeholder="#YourBrand, #YourCampaign"
                className={inputClass}
              />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Separate hashtags with commas.
              </p>
            </div>

            <div>
              <label className={labelClass}>Banned Hashtags</label>
              <input
                type="text"
                value={form.brandGuidelines.hashtagRules.bannedTags}
                onChange={(event) =>
                  updateField("brandGuidelines", {
                    ...form.brandGuidelines,
                    hashtagRules: {
                      ...form.brandGuidelines.hashtagRules,
                      bannedTags: event.target.value,
                    },
                  })
                }
                disabled={!canManageBrand}
                placeholder="#BannedTag, #AvoidThis"
                className={inputClass}
              />
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Hashtags the AI should never use.
              </p>
            </div>

            <div>
              <label className={labelClass}>Hashtag Style Notes</label>
              <textarea
                value={form.brandGuidelines.hashtagRules.styleNotes}
                onChange={(event) =>
                  updateField("brandGuidelines", {
                    ...form.brandGuidelines,
                    hashtagRules: {
                      ...form.brandGuidelines.hashtagRules,
                      styleNotes: event.target.value,
                    },
                  })
                }
                disabled={!canManageBrand}
                rows={3}
                maxLength={500}
                placeholder="Describe how hashtags should be selected and used..."
                className={inputClass}
              />
              <p className="mt-1 text-right text-xs text-slate-400">
                {form.brandGuidelines.hashtagRules.styleNotes.length}/500
              </p>
            </div>
          </div>

          <div>
            <label className={labelClass}>Restricted Topics</label>
            <textarea
              value={form.brandGuidelines.restrictedTopics}
              onChange={(event) =>
                updateField("brandGuidelines", {
                  ...form.brandGuidelines,
                  restrictedTopics: event.target.value,
                })
              }
              disabled={!canManageBrand}
              rows={3}
              placeholder="Political controversy, competitor attacks, unverified claims..."
              className={inputClass}
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Separate topics with commas. The AI should avoid these subjects.
            </p>
          </div>

          <div>
            <label className={labelClass}>External Research Policy</label>
            <select
              value={form.brandGuidelines.externalResearchPolicy}
              onChange={(event) =>
                updateField("brandGuidelines", {
                  ...form.brandGuidelines,
                  externalResearchPolicy: event.target.value,
                })
              }
              disabled={!canManageBrand}
              className={inputClass}
            >
              <option value="disabled">Disabled — do not use external research</option>
              <option value="on_request">On request — research only when requested</option>
              <option value="auto">Automatic — research when useful</option>
            </select>
          </div>

          <div>
            <label className={labelClass}>Allowed External Domains</label>
            <textarea
              value={form.brandGuidelines.allowedExternalDomains}
              onChange={(event) =>
                updateField("brandGuidelines", {
                  ...form.brandGuidelines,
                  allowedExternalDomains: event.target.value,
                })
              }
              disabled={!canManageBrand}
              rows={3}
              placeholder="example.com, wikipedia.org, who.int"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Enter domain names only, separated by commas. Do not include https:// or page paths.
            </p>
          </div>
        </div>
      </section>
      <section className={sectionClass}>
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Brand Guidelines by Platform
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Define platform-specific content rules for AI-generated posts. Each platform can have its own tone, format, and publishing instructions.
          </p>
          {!canManageBrand && (
            <p className="mt-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
              Requires the brand.manage permission to edit.
            </p>
          )}
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          {[
            { key: "telegram", label: "Telegram", hint: "Message style, length, channel formatting..." },
            { key: "facebook", label: "Facebook", hint: "Community tone, post structure, calls to action..." },
            { key: "instagram", label: "Instagram", hint: "Caption style, hashtags, visual content..." },
            { key: "linkedin", label: "LinkedIn", hint: "Professional tone, industry insights, thought leadership..." },
            { key: "youtube", label: "YouTube", hint: "Video descriptions, titles, calls to action..." },
            { key: "tiktok", label: "TikTok", hint: "Short-form tone, hooks, trends, captions..." },
            { key: "x", label: "X", hint: "Concise posts, threads, hashtags..." },
          ].map((platform) => (
            <div key={platform.key}>
              <label className={labelClass}>{platform.label} Guidelines</label>
              <textarea
                value={form.brandGuidelines.platformGuidelines[platform.key]}
                onChange={(event) =>
                  updateField("brandGuidelines", {
                    ...form.brandGuidelines,
                    platformGuidelines: {
                      ...form.brandGuidelines.platformGuidelines,
                      [platform.key]: event.target.value,
                    },
                  })
                }
                disabled={!canManageBrand}
                rows={4}
                maxLength={1000}
                placeholder={platform.hint}
                className={inputClass}
              />
              <p className="mt-1 text-right text-xs text-slate-400">
                {form.brandGuidelines.platformGuidelines[platform.key].length}/1000
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className={sectionClass}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <Package size={20} className="text-blue-600 dark:text-blue-400" />
              Products & Services
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Add the products or services this company wants AI content to promote.
            </p>
            {!canManageProducts && (
              <p className="mt-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                Requires the products.manage permission to edit.
              </p>
            )}
          </div>

          {canManageProducts && (
            <button
              type="button"
              onClick={addProduct}
              className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-300"
            >
              Add Item
            </button>
          )}
        </div>

        <div className="mt-5 space-y-4">
          {form.products.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No products or services added yet.
            </div>
          )}

          {form.products.map((product, index) => (
            <div
              key={product._id || `new-product-${index}`}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/40"
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className={labelClass}>Name</label>
                  <input
                    type="text"
                    value={product.name}
                    onChange={(event) => updateProduct(index, "name", event.target.value)}
                    disabled={!canManageProducts}
                    placeholder="Product or service name"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Type</label>
                  <select
                    value={product.kind}
                    onChange={(event) => updateProduct(index, "kind", event.target.value)}
                    disabled={!canManageProducts}
                    className={inputClass}
                  >
                    <option value="product">Product</option>
                    <option value="service">Service</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className={labelClass}>Description</label>
                  <textarea
                    value={product.description}
                    onChange={(event) => updateProduct(index, "description", event.target.value)}
                    disabled={!canManageProducts}
                    rows={2}
                    placeholder="What does it do? Who is it for?"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Link</label>
                  <input
                    type="url"
                    value={product.link}
                    onChange={(event) => updateProduct(index, "link", event.target.value)}
                    disabled={!canManageProducts}
                    placeholder="https://example.com/product"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Price</label>
                  <input
                    type="text"
                    value={product.price}
                    onChange={(event) => updateProduct(index, "price", event.target.value)}
                    disabled={!canManageProducts}
                    placeholder="e.g. 1,500 ETB or Free"
                    className={inputClass}
                  />
                </div>
              </div>

              {canManageProducts && (
                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => removeProduct(index)}
                    className="rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </form>
  );
}




