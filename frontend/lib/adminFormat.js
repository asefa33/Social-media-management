export const ADMIN_PLATFORM_LABELS = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  youtube: "YouTube",
  tiktok: "TikTok",
  twitter: "X (Twitter)",
  telegram: "Telegram",
};

export const ADMIN_PLATFORM_OPTIONS = [
  { value: "", label: "All platforms" },
  ...Object.entries(ADMIN_PLATFORM_LABELS).map(([value, label]) => ({
    value,
    label,
  })),
];

export const formatAdminDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString();
};

export const formatAdminDateTime = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const formatAdminLabel = (value) => {
  if (!value) return "Unknown";

  return String(value)
    .split(/[._]/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

export const getHealthBadge = (state) => {
  switch (state) {
    case "healthy":
      return {
        label: "Healthy",
        className:
          "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400",
      };
    case "expiring_soon":
      return {
        label: "Expiring soon",
        className:
          "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400",
      };
    case "expired":
      return {
        label: "Expired",
        className: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400",
      };
    case "disconnected":
      return {
        label: "Disconnected",
        className:
          "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
      };
    case "inactive":
      return {
        label: "Inactive",
        className:
          "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400",
      };
    case "error":
      return {
        label: "Error",
        className: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400",
      };
    default:
      return {
        label: "Unknown",
        className:
          "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
      };
  }
};

export const getCompanyStatusBadge = (status) =>
  status === "active"
    ? "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400"
    : "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400";

export const getOutcomeBadge = (outcome) => {
  switch (outcome) {
    case "success":
      return "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400";
    case "failure":
      return "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400";
    case "denied":
      return "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400";
    default:
      return "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
  }
};
