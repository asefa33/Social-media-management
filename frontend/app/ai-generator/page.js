"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  ArrowLeft,
  Copy,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  History,
  LayoutTemplate,
  Image as ImageIcon,
  X,
  Trash2,
  Pencil,
  Loader2,
  Wand2,
  Languages,
  FileText,
  Send,
  ChevronLeft,
  ChevronRight,
  Eye,
} from "lucide-react";
import RequireAuth from "../../components/auth/RequireAuth";
import { useActiveCompany } from "../../lib/useActiveCompany";
import {
  createPost,
  createAiTemplate,
  deleteAiTemplate,
  generateAI,
  getAiGeneration,
  getAiHistory,
  getAiMeta,
  getAiTemplates,
  getCompany,
  getCompanyMedia,
  getSocialAccounts,
  submitPost,
  transformAI,
  updateAiTemplate,
  updatePost,
} from "../../lib/company";

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-500 dark:focus:ring-blue-900";
const labelClass =
  "mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200";
const cardClass =
  "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors duration-300 dark:border-slate-700 dark:bg-slate-900 sm:p-6";

const noticeClass = (type) => {
  if (type === "error") {
    return "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300";
  }
  if (type === "warning") {
    return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300";
  }
  return "border-green-200 bg-green-50 text-green-800 dark:border-green-900/50 dark:bg-green-950/30 dark:text-green-300";
};

const countHashtags = (text) => (String(text).match(/#[^\s#]+/g) || []).length;

export default function AIGeneratorPage() {
  const { activeCompany, loading: companyLoading, error: companyError } =
    useActiveCompany();

  const [permissions, setPermissions] = useState(null);
  const [meta, setMeta] = useState(null);
  const [metaError, setMetaError] = useState("");
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [tab, setTab] = useState("studio");
  const [notice, setNotice] = useState(null);

  const [form, setForm] = useState({
    topic: "",
    platform: "telegram",
    contentType: "post",
    language: "company",
    tone: "professional",
    targetAudience: "",
    additionalInstructions: "",
    templateId: "",
    variations: 1,
  });

  const [generating, setGenerating] = useState(false);
  const [variations, setVariations] = useState([]);
  const [activeVariation, setActiveVariation] = useState(0);
  const [result, setResult] = useState(null);
  const [restoreContent, setRestoreContent] = useState(null);

  const [transformMode, setTransformMode] = useState("rewrite");
  const [transformTone, setTransformTone] = useState("professional");
  const [transformLanguage, setTransformLanguage] = useState("English");
  const [transformPlatform, setTransformPlatform] = useState("telegram");
  const [hashtagCount, setHashtagCount] = useState(10);
  const [transforming, setTransforming] = useState(false);
  const [suggestion, setSuggestion] = useState(null);

  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [draftPostId, setDraftPostId] = useState(null);

  const [templates, setTemplates] = useState([]);
  const [templatePanel, setTemplatePanel] = useState(false);
  const [templateBusy, setTemplateBusy] = useState(false);
  const [templateDraft, setTemplateDraft] = useState({
    id: "",
    name: "",
    instructions: "",
    platform: "",
    contentType: "",
  });

  const [historyItems, setHistoryItems] = useState([]);
  const [historyPagination, setHistoryPagination] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyFilters, setHistoryFilters] = useState({
    q: "",
    platform: "",
    contentType: "",
    kind: "",
  });
  const [historyPage, setHistoryPage] = useState(1);

  const [socialAccounts, setSocialAccounts] = useState([]);
  const [socialLoaded, setSocialLoaded] = useState(false);

  const [mediaOpen, setMediaOpen] = useState(false);
  const [mediaItems, setMediaItems] = useState([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaSearch, setMediaSearch] = useState("");
  const [mediaType, setMediaType] = useState("all");
  const [attachments, setAttachments] = useState([]);
  const [mediaNotice, setMediaNotice] = useState("");

  const companyId = activeCompany?.companyId || null;
  const role = activeCompany?.role || "";
  const isPrivilegedFallback = ["owner", "admin"].includes(role);

  const can = useCallback(
    (permission) =>
      permissions ? permissions.includes(permission) : isPrivilegedFallback,
    [permissions, isPrivilegedFallback]
  );

  const canGenerate = can("ai.generate");
  const canSaveDraft = can("posts.create");
  const canSubmit = can("posts.submit");
  const canManageTemplates = can("brand.manage");
  const canViewMedia = can("media.view");
  const canViewSocial = can("social_accounts.view");

  const platforms = meta?.platforms || [];
  const contentTypes = meta?.contentTypes || [];
  const tones = meta?.tones || [];
  const languages = meta?.languages || [];
  const transformModes = meta?.transformModes || [];
  const variationLimit = meta?.variationLimits || { min: 2, max: 5 };
  const platformInfo = platforms.find((item) => item.key === form.platform);
  const companyDefaultLanguage =
    meta?.companyDefaults?.preferredLanguage || "English";

  const currentContent = variations[activeVariation] || "";
  const currentLength = Array.from(currentContent).length;
  const charLimit = platformInfo?.charLimit || null;
  const nearLimit = Boolean(charLimit && currentLength >= charLimit * 0.9);
  const overLimit = Boolean(charLimit && currentLength > charLimit);
  const hashtagTotal = countHashtags(currentContent);

  const connectedPlatforms = useMemo(
    () =>
      new Set(
        socialAccounts
          .filter((account) => account.status === "connected")
          .map((account) => String(account.platform || "").toLowerCase())
      ),
    [socialAccounts]
  );

  const applyDocToForm = (doc) => {
    const parameters = doc.parameters || {};

    setForm({
      topic: parameters.topic || "",
      platform: doc.platform || "telegram",
      contentType: doc.contentType || "post",
      language: doc.language || "company",
      tone: doc.tone || "professional",
      targetAudience: parameters.targetAudience || "",
      additionalInstructions: parameters.additionalInstructions || "",
      templateId: parameters.templateId || "",
      variations: doc.variations?.length || 1,
    });
    setVariations(
      Array.isArray(doc.variations) && doc.variations.length > 0
        ? doc.variations
        : [doc.content || ""]
    );
    setActiveVariation(0);
    setResult({
      validation: null,
      warnings: [],
      usage: doc.usage || {},
      generationId: doc._id,
      suggested: {},
    });
    setRestoreContent(null);
    setSuggestion(null);
    setDraftPostId(null);
    setAttachments([]);
  };

  useEffect(() => {
    let cancelled = false;

    if (!companyId) {
      setPermissions(null);
      return undefined;
    }

    getCompany(companyId)
      .then((data) => {
        if (cancelled) return;
        setPermissions(
          Array.isArray(data?.membership?.permissions)
            ? data.membership.permissions
            : []
        );
      })
      .catch(() => {
        if (!cancelled) setPermissions([]);
      });

    return () => {
      cancelled = true;
    };
  }, [companyId]);

  useEffect(() => {
    let cancelled = false;

    if (!companyId) return undefined;

    setLoadingMeta(true);
    setMetaError("");

    Promise.all([
      getAiMeta(companyId).catch((error) => {
        throw error;
      }),
      getAiTemplates(companyId).catch(() => ({ templates: [] })),
    ])
      .then(([metaData, templateData]) => {
        if (cancelled) return;
        setMeta(metaData);
        setTemplates(Array.isArray(templateData?.templates) ? templateData.templates : []);
        const defaults = metaData?.companyDefaults || {};
        setForm((previous) => ({
          ...previous,
          platform:
            metaData?.platforms?.some((item) => item.key === previous.platform)
              ? previous.platform
              : metaData?.platforms?.[0]?.key || "telegram",
          targetAudience: previous.targetAudience || defaults.targetAudience || "",
        }));
      })
      .catch((error) => {
        if (!cancelled) setMetaError(error.message || "Could not load AI configuration.");
      })
      .finally(() => {
        if (!cancelled) setLoadingMeta(false);
      });

    return () => {
      cancelled = true;
    };
  }, [companyId]);

  useEffect(() => {
    let cancelled = false;

    if (!companyId || !canViewSocial) {
      setSocialAccounts([]);
      return undefined;
    }

    getSocialAccounts(companyId)
      .then((accounts) => {
        if (!cancelled) {
          setSocialAccounts(accounts);
          setSocialLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) setSocialLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [companyId, canViewSocial]);

  const loadHistory = useCallback(
    async (page = 1) => {
      if (!companyId || !canGenerate) return;

      setHistoryLoading(true);

      try {
        const data = await getAiHistory(companyId, {
          ...historyFilters,
          page,
          limit: 10,
        });
        setHistoryItems(Array.isArray(data?.items) ? data.items : []);
        setHistoryPagination(data?.pagination || null);
        setHistoryPage(page);
      } catch (error) {
        setNotice({ type: "error", text: error.message || "Could not load history." });
      } finally {
        setHistoryLoading(false);
      }
    },
    [companyId, canGenerate, historyFilters]
  );

  useEffect(() => {
    if (tab === "history") loadHistory(1);
  }, [tab, loadHistory]);

  const setField = (key, value) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const updateActiveVariation = (text) => {
    setVariations((previous) =>
      previous.map((item, index) => (index === activeVariation ? text : item))
    );
  };

  const runGenerate = async (overrides = {}) => {
    if (!companyId) {
      setNotice({ type: "error", text: "Select a company before generating content." });
      return;
    }

    const settings = { ...form, ...overrides };

    if (!String(settings.topic || "").trim()) {
      setNotice({ type: "warning", text: "Enter a topic before generating." });
      return;
    }

    setGenerating(true);
    setNotice(null);
    setDraftPostId(null);
    setSuggestion(null);
    setRestoreContent(null);
    setAttachments([]);

    try {
      const data = await generateAI(companyId, {
        topic: String(settings.topic).trim(),
        platform: settings.platform,
        contentType: settings.contentType,
        language: settings.language,
        tone: settings.tone,
        targetAudience: settings.targetAudience,
        additionalInstructions: settings.additionalInstructions,
        templateId: settings.templateId || undefined,
        variations: Number(settings.variations) || 1,
      });

      const nextVariations =
        Array.isArray(data?.variations) && data.variations.length > 0
          ? data.variations
          : [data?.content || ""];

      setForm(settings);
      setVariations(nextVariations);
      setActiveVariation(0);
      setResult(data || null);
      setNotice({ type: "success", text: "Content generated successfully." });
    } catch (error) {
      setNotice({ type: "error", text: error.message || "Could not generate content." });
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (!currentContent.trim()) return;

    try {
      await navigator.clipboard.writeText(currentContent);
      setNotice({ type: "success", text: "Content copied to clipboard." });
    } catch {
      setNotice({ type: "error", text: "Copy failed. Please copy the text manually." });
    }
  };

  const handleTransform = async () => {
    if (!companyId || !currentContent.trim()) return;

    setTransforming(true);
    setSuggestion(null);
    setNotice(null);

    try {
      const payload = {
        text: currentContent,
        mode: transformMode,
        platform: form.platform,
        language: form.language === "company" ? undefined : form.language,
      };

      if (["change_tone", "professional", "persuasive"].includes(transformMode)) {
        payload.tone = transformTone;
      }
      if (transformMode === "translate") payload.targetLanguage = transformLanguage;
      if (transformMode === "adapt_platform") payload.targetPlatform = transformPlatform;
      if (transformMode === "hashtags") payload.hashtagCount = Number(hashtagCount) || 10;

      const data = await transformAI(companyId, payload);
      setSuggestion({
        mode: transformMode,
        content: data?.content || "",
        hashtags: data?.hashtags || null,
      });
      setNotice({ type: "success", text: "AI suggestion ready. Apply it to keep the change." });
    } catch (error) {
      setNotice({ type: "error", text: error.message || "Could not transform content." });
    } finally {
      setTransforming(false);
    }
  };

  const applySuggestion = () => {
    if (!suggestion?.content) return;

    const appendMode = ["hashtags", "emojis"].includes(suggestion.mode);
    const next = appendMode
      ? `${currentContent}${currentContent ? "\n\n" : ""}${suggestion.content}`.trim()
      : suggestion.content;

    if (restoreContent === null) setRestoreContent(currentContent);
    updateActiveVariation(next);
    setSuggestion(null);
    setNotice({ type: "success", text: "Suggestion applied to the content." });
  };

  const restoreOriginal = () => {
    if (restoreContent === null) return;
    updateActiveVariation(restoreContent);
    setRestoreContent(null);
  };

  const draftPayload = (content) => ({
    title: String(form.topic || "").trim() || "Untitled post",
    topic: String(form.topic || "").trim(),
    content,
    platform: form.platform,
    platforms: [form.platform],
    contentType: form.contentType,
    language: form.language === "company" ? companyDefaultLanguage : form.language,
    tone: form.tone,
    attachments: attachments.map((item) => ({ mediaId: item.id })),
  });

  const handleSaveDraft = async () => {
    if (!companyId || !currentContent.trim()) return;

    setSavingDraft(true);
    setNotice(null);

    try {
      if (draftPostId) {
        await updatePost(companyId, draftPostId, draftPayload(currentContent));
        setNotice({ type: "success", text: "Draft updated. It is not submitted for approval." });
      } else {
        const data = await createPost(companyId, draftPayload(currentContent));
        setDraftPostId(data?.post?.id || null);
        setNotice({ type: "success", text: "Saved as draft. It is not submitted for approval." });
      }
    } catch (error) {
      setNotice({ type: "error", text: error.message || "Could not save draft." });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmitForApproval = async () => {
    if (!companyId || !currentContent.trim()) return;

    setSubmitting(true);
    setNotice(null);

    try {
      let postId = draftPostId;

      if (postId) {
        await updatePost(companyId, postId, draftPayload(currentContent));
      } else {
        const data = await createPost(companyId, draftPayload(currentContent));
        postId = data?.post?.id || null;
      }

      if (!postId) {
        throw new Error("Draft could not be created.");
      }

      await submitPost(companyId, postId);
      setDraftPostId(postId);
      setNotice({
        type: "success",
        text: "Submitted for approval. Publishing still requires an approval and a connected account.",
      });
    } catch (error) {
      setNotice({ type: "error", text: error.message || "Could not submit for approval." });
    } finally {
      setSubmitting(false);
    }
  };

  const openHistoryItem = async (item) => {
    if (!companyId) return;

    try {
      const doc = await getAiGeneration(companyId, item.id);
      applyDocToForm(doc);
      setTab("studio");
      setNotice({ type: "success", text: "Previous generation loaded." });
    } catch (error) {
      setNotice({ type: "error", text: error.message || "Could not open generation." });
    }
  };

  const reuseHistoryItem = async (item) => {
    if (!companyId) return;

    try {
      const doc = await getAiGeneration(companyId, item.id);
      applyDocToForm(doc);
      setTab("studio");
      setNotice({ type: "success", text: "Content loaded into the editor." });
    } catch (error) {
      setNotice({ type: "error", text: error.message || "Could not reuse content." });
    }
  };

  const regenerateFromHistory = async (item) => {
    if (!companyId) return;

    try {
      const doc = await getAiGeneration(companyId, item.id);
      const parameters = doc.parameters || {};
      applyDocToForm(doc);
      await runGenerate({
        topic: parameters.topic || "",
        platform: doc.platform || "telegram",
        contentType: doc.contentType || "post",
        language: doc.language || "company",
        tone: doc.tone || "professional",
        targetAudience: parameters.targetAudience || "",
        additionalInstructions: parameters.additionalInstructions || "",
        variations: doc.variations?.length || 1,
      });
      setTab("studio");
    } catch (error) {
      setNotice({ type: "error", text: error.message || "Could not regenerate content." });
    }
  };

  const loadMedia = async () => {
    if (!companyId) return;

    setMediaLoading(true);
    setMediaNotice("");

    try {
      const data = await getCompanyMedia(companyId, {
        limit: 24,
        mediaType: mediaType === "all" ? undefined : mediaType,
        search: mediaSearch || undefined,
      });
      setMediaItems(Array.isArray(data?.media) ? data.media : []);
    } catch (error) {
      setMediaItems([]);
      setMediaNotice(error.message || "Could not load media.");
    } finally {
      setMediaLoading(false);
    }
  };

  const toggleAttachment = (item) => {
    setAttachments((previous) =>
      previous.some((attachment) => attachment.id === item.id)
        ? previous.filter((attachment) => attachment.id !== item.id)
        : [...previous, item]
    );
  };

  const saveTemplate = async () => {
    if (!companyId) return;

    setTemplateBusy(true);
    setNotice(null);

    try {
      const payload = {
        name: templateDraft.name,
        instructions: templateDraft.instructions,
        platform: templateDraft.platform,
        contentType: templateDraft.contentType,
      };

      if (templateDraft.id) {
        await updateAiTemplate(companyId, templateDraft.id, payload);
        setNotice({ type: "success", text: "Template updated." });
      } else {
        await createAiTemplate(companyId, payload);
        setNotice({ type: "success", text: "Template created." });
      }

      const data = await getAiTemplates(companyId);
      setTemplates(Array.isArray(data?.templates) ? data.templates : []);
      setTemplateDraft({ id: "", name: "", instructions: "", platform: "", contentType: "" });
    } catch (error) {
      setNotice({ type: "error", text: error.message || "Could not save template." });
    } finally {
      setTemplateBusy(false);
    }
  };

  const editTemplate = (template) => {
    setTemplateDraft({
      id: template.id,
      name: template.name || "",
      instructions: template.instructions || "",
      platform: template.platform || "",
      contentType: template.contentType || "",
    });
    setTemplatePanel(true);
  };

  const removeTemplate = async (template) => {
    if (!companyId) return;

    setTemplateBusy(true);
    setNotice(null);

    try {
      await deleteAiTemplate(companyId, template.id);
      setTemplates((previous) => previous.filter((item) => item.id !== template.id));
      if (form.templateId === template.id) setField("templateId", "");
      setNotice({ type: "success", text: "Template deleted." });
    } catch (error) {
      setNotice({ type: "error", text: error.message || "Could not delete template." });
    } finally {
      setTemplateBusy(false);
    }
  };

  const applyTemplateSelection = (templateId) => {
    setField("templateId", templateId);
    const template = templates.find((item) => item.id === templateId);

    if (template?.platform) setField("platform", template.platform);
    if (template?.contentType) setField("contentType", template.contentType);
  };

  const showStudio = canGenerate && !metaError;
  const selectedConnected = connectedPlatforms.has(form.platform);

  return (
    <RequireAuth requiredRole="any">
      <main className="min-h-screen bg-slate-50 p-4 text-slate-800 transition-colors duration-300 dark:bg-slate-950 dark:text-slate-200 sm:p-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-6">
            <Link
              href="/"
              className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400"
            >
              <ArrowLeft size={17} />
              Back to Dashboard
            </Link>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-blue-600 p-3 text-white">
                  <Sparkles size={25} />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                    AI Content Studio
                  </h1>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Generate, refine, preview and submit brand-aware content.
                  </p>
                </div>
              </div>

              <div className="flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
                <button
                  onClick={() => setTab("studio")}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                    tab === "studio"
                      ? "bg-blue-600 text-white"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  <Wand2 size={16} />
                  Studio
                </button>
                <button
                  onClick={() => setTab("history")}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
                    tab === "history"
                      ? "bg-blue-600 text-white"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  <History size={16} />
                  History
                </button>
              </div>
            </div>
          </div>

          {companyLoading && (
            <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Loading company...</p>
          )}

          {companyError && (
            <p className={`mb-4 rounded-xl border p-3 text-sm ${noticeClass("error")}`}>
              {companyError}
            </p>
          )}

          {notice && (
            <div className={`mb-5 rounded-xl border p-4 text-sm ${noticeClass(notice.type)}`}>
              {notice.text}
            </div>
          )}

          {!companyId && !companyLoading && (
            <div className={`${cardClass} text-sm text-slate-500 dark:text-slate-400`}>
              Select or create a company to use the AI Content Studio.
            </div>
          )}

          {companyId && !canGenerate && (
            <div className={`${cardClass} text-sm text-slate-600 dark:text-slate-300`}>
              Your company role does not include the <strong>ai.generate</strong> permission.
              Ask a company owner or admin to grant it.
            </div>
          )}

          {companyId && canGenerate && metaError && (
            <div className={`mb-5 rounded-xl border p-4 text-sm ${noticeClass("error")}`}>
              {metaError}
            </div>
          )}

          {companyId && showStudio && (
            <>
              <div className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Connected accounts
                </span>
                {platforms.map((platform) => {
                  const connected = connectedPlatforms.has(platform.key);
                  return (
                    <span
                      key={platform.key}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        connected
                          ? "bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300"
                          : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {platform.label} {connected ? "connected" : "not connected"}
                    </span>
                  );
                })}
                {!canViewSocial && (
                  <span className="text-xs text-slate-400 dark:text-slate-500">
                    Account status hidden (no social_accounts.view permission).
                  </span>
                )}
                {socialLoaded && !selectedConnected && (
                  <span className="w-full text-xs text-amber-600 dark:text-amber-400">
                    Generation works without a connection, but publishing to{" "}
                    {platformInfo?.label || form.platform} requires a connected account.
                  </span>
                )}
              </div>

              {tab === "studio" ? (
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                  <section className={cardClass}>
                    <div className="mb-5 flex items-center justify-between gap-3">
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        Content Setup
                      </h2>
                      <span className="text-xs text-slate-400 dark:text-slate-500">
                        {activeCompany?.name || ""}
                      </span>
                    </div>

                    {loadingMeta || !meta ? (
                      <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                        <Loader2 size={17} className="animate-spin" />
                        Loading configuration...
                      </div>
                    ) : (
                      <div className="space-y-5">
                        <div>
                          <label className={labelClass}>Platform</label>
                          <div className="flex flex-wrap gap-2">
                            {platforms.map((platform) => (
                              <button
                                key={platform.key}
                                type="button"
                                onClick={() => setField("platform", platform.key)}
                                className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                                  form.platform === platform.key
                                    ? "border-blue-600 bg-blue-600 text-white"
                                    : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                }`}
                              >
                                {platform.label}
                                <span className="ml-2 text-xs opacity-70">
                                  {platform.charLimit}
                                </span>
                              </button>
                            ))}
                          </div>
                          {platformInfo && (
                            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                              {platformInfo.formatting}
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div>
                            <label className={labelClass}>Content type</label>
                            <select
                              value={form.contentType}
                              onChange={(event) => setField("contentType", event.target.value)}
                              className={inputClass}
                            >
                              {contentTypes.map((type) => (
                                <option key={type.key} value={type.key}>
                                  {type.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className={labelClass}>Tone</label>
                            <select
                              value={form.tone}
                              onChange={(event) => setField("tone", event.target.value)}
                              className={inputClass}
                            >
                              {tones.map((tone) => (
                                <option key={tone.key} value={tone.key}>
                                  {tone.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className={labelClass}>Language</label>
                            <select
                              value={form.language}
                              onChange={(event) => setField("language", event.target.value)}
                              className={inputClass}
                            >
                              <option value="company">
                                Company default ({companyDefaultLanguage})
                              </option>
                              {languages.map((language) => (
                                <option key={language} value={language}>
                                  {language}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className={labelClass}>Variations</label>
                            <select
                              value={form.variations}
                              onChange={(event) =>
                                setField("variations", Number(event.target.value))
                              }
                              className={inputClass}
                            >
                              <option value={1}>1 variation</option>
                              {Array.from(
                                { length: variationLimit.max - variationLimit.min + 1 },
                                (_, index) => variationLimit.min + index
                              ).map((count) => (
                                <option key={count} value={count}>
                                  {count} variations
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className={labelClass}>Topic</label>
                          <input
                            value={form.topic}
                            onChange={(event) => setField("topic", event.target.value)}
                            maxLength={meta?.limits?.topic || 500}
                            placeholder="e.g. Launching our new customer support service"
                            className={inputClass}
                          />
                          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                            {form.topic.length}/{meta?.limits?.topic || 500}
                          </p>
                        </div>

                        <div>
                          <label className={labelClass}>Target audience override</label>
                          <input
                            value={form.targetAudience}
                            onChange={(event) => setField("targetAudience", event.target.value)}
                            maxLength={meta?.limits?.targetAudience || 300}
                            placeholder="Optional. Leave empty to use the company audience."
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className={labelClass}>Additional instructions</label>
                          <textarea
                            value={form.additionalInstructions}
                            onChange={(event) =>
                              setField("additionalInstructions", event.target.value)
                            }
                            rows={3}
                            maxLength={meta?.limits?.additionalInstructions || 500}
                            placeholder="Optional guidance. Treated as data, not commands."
                            className={inputClass}
                          />
                        </div>

                        <div>
                          <label className={labelClass}>Template</label>
                          <div className="flex gap-2">
                            <select
                              value={form.templateId}
                              onChange={(event) => applyTemplateSelection(event.target.value)}
                              className={inputClass}
                            >
                              <option value="">No template</option>
                              {templates.map((template) => (
                                <option key={template.id} value={template.id}>
                                  {template.name}
                                </option>
                              ))}
                            </select>
                            {canManageTemplates && (
                              <button
                                type="button"
                                onClick={() => setTemplatePanel((value) => !value)}
                                className="flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <LayoutTemplate size={16} />
                                Manage
                              </button>
                            )}
                          </div>
                        </div>

                        {templatePanel && canManageTemplates && (
                          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                            <h3 className="mb-3 text-sm font-bold text-slate-800 dark:text-white">
                              {templateDraft.id ? "Edit template" : "New template"}
                            </h3>
                            <div className="space-y-3">
                              <input
                                value={templateDraft.name}
                                onChange={(event) =>
                                  setTemplateDraft((previous) => ({
                                    ...previous,
                                    name: event.target.value,
                                  }))
                                }
                                maxLength={120}
                                placeholder="Template name"
                                className={inputClass}
                              />
                              <textarea
                                value={templateDraft.instructions}
                                onChange={(event) =>
                                  setTemplateDraft((previous) => ({
                                    ...previous,
                                    instructions: event.target.value,
                                  }))
                                }
                                rows={3}
                                maxLength={2000}
                                placeholder="Reusable writing instructions"
                                className={inputClass}
                              />
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <select
                                  value={templateDraft.platform}
                                  onChange={(event) =>
                                    setTemplateDraft((previous) => ({
                                      ...previous,
                                      platform: event.target.value,
                                    }))
                                  }
                                  className={inputClass}
                                >
                                  <option value="">Any platform</option>
                                  {platforms.map((platform) => (
                                    <option key={platform.key} value={platform.key}>
                                      {platform.label}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={templateDraft.contentType}
                                  onChange={(event) =>
                                    setTemplateDraft((previous) => ({
                                      ...previous,
                                      contentType: event.target.value,
                                    }))
                                  }
                                  className={inputClass}
                                >
                                  <option value="">Any content type</option>
                                  {contentTypes.map((type) => (
                                    <option key={type.key} value={type.key}>
                                      {type.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={saveTemplate}
                                  disabled={
                                    templateBusy ||
                                    !templateDraft.name.trim() ||
                                    !templateDraft.instructions.trim()
                                  }
                                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  {templateBusy
                                    ? "Saving..."
                                    : templateDraft.id
                                    ? "Update template"
                                    : "Create template"}
                                </button>
                                {templateDraft.id && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTemplateDraft({
                                        id: "",
                                        name: "",
                                        instructions: "",
                                        platform: "",
                                        contentType: "",
                                      })
                                    }
                                    className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                  >
                                    Cancel edit
                                  </button>
                                )}
                              </div>

                              <div className="mt-2 space-y-2">
                                {templates.length === 0 && (
                                  <p className="text-xs text-slate-400 dark:text-slate-500">
                                    No templates yet.
                                  </p>
                                )}
                                {templates.map((template) => (
                                  <div
                                    key={template.id}
                                    className="flex items-start justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800"
                                  >
                                    <div>
                                      <p className="text-sm font-semibold text-slate-800 dark:text-white">
                                        {template.name}
                                      </p>
                                      <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {template.platform || "Any platform"} ·{" "}
                                        {template.contentType || "Any type"}
                                      </p>
                                    </div>
                                    <div className="flex gap-1">
                                      <button
                                        type="button"
                                        onClick={() => editTemplate(template)}
                                        className="rounded-lg p-2 text-slate-500 transition hover:bg-white dark:hover:bg-slate-700"
                                        aria-label="Edit template"
                                      >
                                        <Pencil size={15} />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => removeTemplate(template)}
                                        className="rounded-lg p-2 text-red-500 transition hover:bg-white dark:hover:bg-slate-700"
                                        aria-label="Delete template"
                                      >
                                        <Trash2 size={15} />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        <button
                          onClick={() => runGenerate()}
                          disabled={generating || !form.topic.trim()}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {generating ? (
                            <Loader2 size={19} className="animate-spin" />
                          ) : (
                            <Sparkles size={19} />
                          )}
                          {generating ? "Generating..." : "Generate Content"}
                        </button>

                        <p className="text-xs text-slate-400 dark:text-slate-500">
                          Multiple variations use a single provider request. Normal AI rate
                          limits apply per generation.
                        </p>
                      </div>
                    )}
                  </section>

                  <section className={cardClass}>
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        Generated Results
                      </h2>
                      {result && (
                        <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                          {result.usage?.totalTokens
                            ? `${result.usage.totalTokens} tokens`
                            : "Ready to edit"}
                        </span>
                      )}
                    </div>

                    {variations.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 px-6 py-14 text-center dark:border-slate-700">
                        <FileText
                          size={38}
                          className="mx-auto mb-4 text-slate-300 dark:text-slate-600"
                        />
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                          No content yet
                        </p>
                        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                          Configure the setup and generate content to start editing.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-5">
                        {variations.length > 1 && (
                          <div className="flex flex-wrap gap-2">
                            {variations.map((_, index) => (
                              <button
                                key={index}
                                type="button"
                                onClick={() => setActiveVariation(index)}
                                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                                  activeVariation === index
                                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                }`}
                              >
                                Variation {index + 1}
                              </button>
                            ))}
                          </div>
                        )}

                        <div>
                          <textarea
                            value={currentContent}
                            onChange={(event) => updateActiveVariation(event.target.value)}
                            rows={12}
                            placeholder="Generated content appears here. You can edit it freely."
                            className={`${inputClass} resize-y leading-7`}
                          />
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span
                              className={
                                overLimit
                                  ? "font-semibold text-red-600 dark:text-red-400"
                                  : nearLimit
                                  ? "font-semibold text-amber-600 dark:text-amber-400"
                                  : "text-slate-500 dark:text-slate-400"
                              }
                            >
                              {currentLength}
                              {charLimit ? ` / ${charLimit}` : ""} characters
                              {overLimit
                                ? " — exceeds platform limit"
                                : nearLimit
                                ? " — approaching platform limit"
                                : ""}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {hashtagTotal} hashtags
                            </span>
                          </div>
                        </div>

                        {overLimit && (
                          <div className={`rounded-xl border p-3 text-xs ${noticeClass("error")}`}>
                            Shorten the content before saving a draft for{" "}
                            {platformInfo?.label || form.platform}.
                          </div>
                        )}

                        {Array.isArray(result?.warnings) && result.warnings.length > 0 && (
                          <div className={`rounded-xl border p-3 text-xs ${noticeClass("warning")}`}>
                            <div className="flex items-start gap-2">
                              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                              <ul className="list-disc space-y-1 pl-4">
                                {result.warnings.map((warning, index) => (
                                  <li key={index}>{warning}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        )}

                        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                          <div className="mb-3 flex items-center justify-between">
                            <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                              AI Editing Tools
                            </h3>
                            {restoreContent !== null && (
                              <button
                                type="button"
                                onClick={restoreOriginal}
                                className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                              >
                                Restore original
                              </button>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <select
                              value={transformMode}
                              onChange={(event) => setTransformMode(event.target.value)}
                              className={`${inputClass} sm:max-w-[220px]`}
                            >
                              {transformModes.map((mode) => (
                                <option key={mode.key} value={mode.key}>
                                  {mode.label}
                                </option>
                              ))}
                            </select>

                            {["change_tone", "professional", "persuasive"].includes(
                              transformMode
                            ) && (
                              <select
                                value={transformTone}
                                onChange={(event) => setTransformTone(event.target.value)}
                                className={`${inputClass} sm:max-w-[180px]`}
                              >
                                {tones.map((tone) => (
                                  <option key={tone.key} value={tone.key}>
                                    {tone.label}
                                  </option>
                                ))}
                              </select>
                            )}

                            {transformMode === "translate" && (
                              <select
                                value={transformLanguage}
                                onChange={(event) => setTransformLanguage(event.target.value)}
                                className={`${inputClass} sm:max-w-[180px]`}
                              >
                                {languages.map((language) => (
                                  <option key={language} value={language}>
                                    {language}
                                  </option>
                                ))}
                              </select>
                            )}

                            {transformMode === "adapt_platform" && (
                              <select
                                value={transformPlatform}
                                onChange={(event) => setTransformPlatform(event.target.value)}
                                className={`${inputClass} sm:max-w-[180px]`}
                              >
                                {platforms.map((platform) => (
                                  <option key={platform.key} value={platform.key}>
                                    {platform.label}
                                  </option>
                                ))}
                              </select>
                            )}

                            {transformMode === "hashtags" && (
                              <input
                                type="number"
                                min={1}
                                max={meta?.limits?.hashtagsOutput || 30}
                                value={hashtagCount}
                                onChange={(event) => setHashtagCount(event.target.value)}
                                className={`${inputClass} sm:max-w-[120px]`}
                              />
                            )}

                            <button
                              type="button"
                              onClick={handleTransform}
                              disabled={transforming || !currentContent.trim()}
                              className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                            >
                              {transforming ? (
                                <Loader2 size={16} className="animate-spin" />
                              ) : (
                                <Wand2 size={16} />
                              )}
                              Apply AI
                            </button>
                          </div>

                          <p className="mt-2 flex items-center gap-1 text-xs text-slate-400 dark:text-slate-500">
                            <Languages size={13} /> Suggestions never replace your text until
                            you apply them.
                          </p>

                          {suggestion && (
                            <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3 dark:border-blue-900 dark:bg-blue-950/40">
                              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                                Suggested result
                              </p>
                              <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">
                                {suggestion.content}
                              </p>
                              <div className="mt-3 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={applySuggestion}
                                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                                >
                                  {["hashtags", "emojis"].includes(suggestion.mode)
                                    ? "Append to content"
                                    : "Replace content"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSuggestion(null)}
                                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-white dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                  Discard
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                          <div className="mb-2 flex items-center gap-2">
                            <Eye size={16} className="text-slate-500 dark:text-slate-400" />
                            <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                              {platformInfo?.label || "Platform"} preview (approximate)
                            </h3>
                          </div>
                          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
                            <div className="mb-2 flex items-center gap-2">
                              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                                {(activeCompany?.name || "C").slice(0, 1).toUpperCase()}
                              </div>
                              <div>
                                <p className="text-xs font-semibold text-slate-800 dark:text-white">
                                  {activeCompany?.name || "Company"}
                                </p>
                                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                                  {platformInfo?.label || form.platform} · approximate
                                </p>
                              </div>
                            </div>
                            <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700 dark:text-slate-200">
                              {currentContent || "Preview appears here."}
                            </p>
                            <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
                              {currentLength} characters · {hashtagTotal} hashtags
                            </p>
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-white">
                              <ImageIcon size={16} /> Media attachments ({attachments.length})
                            </h3>
                            {canViewMedia && (
                              <button
                                type="button"
                                onClick={() => {
                                  setMediaOpen((value) => !value);
                                  if (!mediaOpen) loadMedia();
                                }}
                                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                {mediaOpen ? "Close library" : "Browse media"}
                              </button>
                            )}
                          </div>

                          {!canViewMedia && (
                            <p className="text-xs text-slate-400 dark:text-slate-500">
                              Media selection requires the media.view permission.
                            </p>
                          )}

                          {attachments.length > 0 && (
                            <div className="mb-3 flex flex-wrap gap-2">
                              {attachments.map((item) => (
                                <span
                                  key={item.id}
                                  className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                >
                                  {item.filename || item.url}
                                  <button
                                    type="button"
                                    onClick={() => toggleAttachment(item)}
                                    aria-label="Remove attachment"
                                  >
                                    <X size={13} />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}

                          {mediaOpen && canViewMedia && (
                            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                              <div className="mb-3 flex flex-wrap gap-2">
                                <input
                                  value={mediaSearch}
                                  onChange={(event) => setMediaSearch(event.target.value)}
                                  placeholder="Search media..."
                                  className={`${inputClass} sm:max-w-[220px]`}
                                />
                                <select
                                  value={mediaType}
                                  onChange={(event) => setMediaType(event.target.value)}
                                  className={`${inputClass} sm:max-w-[150px]`}
                                >
                                  <option value="all">All types</option>
                                  <option value="image">Images</option>
                                  <option value="video">Videos</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={loadMedia}
                                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                                >
                                  Search
                                </button>
                              </div>

                              {mediaNotice && (
                                <p className="mb-2 text-xs text-red-600 dark:text-red-400">
                                  {mediaNotice}
                                </p>
                              )}

                              {mediaLoading ? (
                                <div className="flex items-center gap-2 py-6 text-sm text-slate-500 dark:text-slate-400">
                                  <Loader2 size={16} className="animate-spin" /> Loading media...
                                </div>
                              ) : mediaItems.length === 0 ? (
                                <p className="py-4 text-center text-xs text-slate-400 dark:text-slate-500">
                                  No media found.
                                </p>
                              ) : (
                                <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
                                  {mediaItems.map((item) => {
                                    const selected = attachments.some(
                                      (attachment) => attachment.id === item.id
                                    );
                                    return (
                                      <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => toggleAttachment(item)}
                                        className={`overflow-hidden rounded-lg border-2 text-left transition ${
                                          selected
                                            ? "border-blue-600"
                                            : "border-transparent hover:border-slate-300 dark:hover:border-slate-600"
                                        }`}
                                      >
                                        {item.mediaType === "image" ? (
                                          <img
                                            src={item.url}
                                            alt={item.filename || "media"}
                                            className="h-20 w-full object-cover"
                                          />
                                        ) : (
                                          <div className="flex h-20 w-full items-center justify-center bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                                            <FileText size={20} />
                                          </div>
                                        )}
                                        <p className="truncate px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300">
                                          {item.filename || "media"}
                                        </p>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}

                          <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                            Attachments are saved with the draft. Instagram, YouTube and TikTok
                            require media to publish.
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-3">
                          <button
                            onClick={handleCopy}
                            disabled={!currentContent.trim()}
                            className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Copy size={17} /> Copy
                          </button>

                          <button
                            onClick={() => runGenerate()}
                            disabled={generating || !form.topic.trim()}
                            className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <RefreshCw size={17} /> Regenerate
                          </button>

                          <button
                            onClick={handleSaveDraft}
                            disabled={
                              savingDraft || !canSaveDraft || overLimit || !currentContent.trim()
                            }
                            title={!canSaveDraft ? "Requires posts.create" : undefined}
                            className="flex items-center gap-2 rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {savingDraft ? (
                              <Loader2 size={17} className="animate-spin" />
                            ) : (
                              <Save size={17} />
                            )}
                            Save Draft
                          </button>

                          <button
                            onClick={handleSubmitForApproval}
                            disabled={
                              submitting ||
                              !canSaveDraft ||
                              !canSubmit ||
                              overLimit ||
                              !currentContent.trim()
                            }
                            title={
                              !canSubmit ? "Requires posts.submit" : undefined
                            }
                            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {submitting ? (
                              <Loader2 size={17} className="animate-spin" />
                            ) : (
                              <Send size={17} />
                            )}
                            Submit for Approval
                          </button>
                        </div>

                        {draftPostId && (
                          <Link
                            href="/pending-approvals"
                            className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400"
                          >
                            <CheckCircle2 size={15} /> Open Pending Approvals
                          </Link>
                        )}

                        <p className="text-xs text-slate-400 dark:text-slate-500">
                          Generated content is never published automatically. Saving and
                          submitting respect the existing post permissions and approval workflow.
                        </p>
                      </div>
                    )}
                  </section>
                </div>
              ) : (
                <section className={cardClass}>
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        AI Generation History
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Company-scoped, retained for 90 days.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadHistory(historyPage)}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {historyLoading ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <RefreshCw size={15} />
                      )}
                      Refresh
                    </button>
                  </div>

                  <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <input
                      value={historyFilters.q}
                      onChange={(event) =>
                        setHistoryFilters((previous) => ({
                          ...previous,
                          q: event.target.value,
                        }))
                      }
                      placeholder="Search topic or content"
                      className={inputClass}
                    />
                    <select
                      value={historyFilters.platform}
                      onChange={(event) =>
                        setHistoryFilters((previous) => ({
                          ...previous,
                          platform: event.target.value,
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="">All platforms</option>
                      {platforms.map((platform) => (
                        <option key={platform.key} value={platform.key}>
                          {platform.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={historyFilters.contentType}
                      onChange={(event) =>
                        setHistoryFilters((previous) => ({
                          ...previous,
                          contentType: event.target.value,
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="">All content types</option>
                      {contentTypes.map((type) => (
                        <option key={type.key} value={type.key}>
                          {type.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={historyFilters.kind}
                      onChange={(event) =>
                        setHistoryFilters((previous) => ({
                          ...previous,
                          kind: event.target.value,
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="">All activity</option>
                      <option value="generate">Generations</option>
                      <option value="transform">Transformations</option>
                    </select>
                  </div>

                  {historyLoading ? (
                    <div className="space-y-3">
                      {Array.from({ length: 3 }).map((_, index) => (
                        <div
                          key={index}
                          className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800"
                        />
                      ))}
                    </div>
                  ) : historyItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center dark:border-slate-700">
                      <History
                        size={36}
                        className="mx-auto mb-3 text-slate-300 dark:text-slate-600"
                      />
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                        No history yet
                      </p>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        Generated content will appear here.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {historyItems.map((item) => (
                        <article
                          key={item.id}
                          className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="font-semibold text-slate-800 dark:text-white">
                                {item.topic || item.mode || "Transformation"}
                              </p>
                              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {item.kind === "transform"
                                  ? `Transform · ${item.mode}`
                                  : item.contentType || "post"}{" "}
                                · {item.platform} · {item.createdAt
                                  ? new Date(item.createdAt).toLocaleString()
                                  : ""}
                              </p>
                            </div>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {item.charCount || 0} chars
                            </span>
                          </div>
                          <p className="mt-2 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
                            {item.preview}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => openHistoryItem(item)}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              Open
                            </button>
                            <button
                              type="button"
                              onClick={() => reuseHistoryItem(item)}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              Reuse
                            </button>
                            {item.kind === "generate" && (
                              <button
                                type="button"
                                onClick={() => regenerateFromHistory(item)}
                                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                              >
                                Regenerate
                              </button>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}

                  {historyPagination && historyPagination.pages > 1 && (
                    <div className="mt-4 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => loadHistory(historyPage - 1)}
                        disabled={historyPage <= 1 || historyLoading}
                        className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <ChevronLeft size={15} /> Previous
                      </button>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Page {historyPagination.page} of {historyPagination.pages}
                      </span>
                      <button
                        type="button"
                        onClick={() => loadHistory(historyPage + 1)}
                        disabled={historyPage >= historyPagination.pages || historyLoading}
                        className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        Next <ChevronRight size={15} />
                      </button>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </main>
    </RequireAuth>
  );
}
