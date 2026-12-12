"use client";

import { useEffect, useState } from "react";
import { useCompany } from "../../../components/company/CompanyShell";
import { useAuth } from "../../../lib/AuthProvider";
import {
  addCompanyMember,
  getCompany,
  getCompanyMembers,
  removeCompanyMember,
  updateCompanyMember,
  updateCompanyMemberPermissions,
} from "../../../lib/company";
import {
  Mail,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-800";

const labelClass =
  "mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200";

export default function CompanyMembersPage() {
  const { activeCompany, loading: companiesLoading } = useCompany();
  const { user } = useAuth();
  const [members, setMembers] = useState([]);
  const [companyInfo, setCompanyInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [permissionSaving, setPermissionSaving] = useState(false);
  const [actionId, setActionId] = useState("");
  const [permissionEditorId, setPermissionEditorId] = useState("");
  const [permissionForm, setPermissionForm] = useState({
    permissionPreset: "default",
    permissionGrants: [],
    permissionDenials: [],
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [addForm, setAddForm] = useState({ email: "", role: "member" });

  const effectivePermissions = Array.isArray(companyInfo?.membership?.permissions)
    ? companyInfo.membership.permissions
    : [];
  const roleFallbackCanManage = ["owner", "admin"].includes(activeCompany?.role);

  const can = (permission) =>
    companyInfo ? effectivePermissions.includes(permission) : roleFallbackCanManage;

  const canManageMembers = can("members.manage");
  const canManagePermissions = can("permissions.manage");
  const permissionCatalog = companyInfo?.permissionCatalog || null;
  const actorRole = companyInfo?.membership?.role || activeCompany?.role || "";
  const actorIsOwner = actorRole === "owner";

  const loadMembers = async () => {
    if (!activeCompany?.companyId) {
      setMembers([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const data = await getCompanyMembers(activeCompany.companyId);
      setMembers(Array.isArray(data?.members) ? data.members : []);
    } catch (loadError) {
      setError(loadError.message || "Could not load company members");
      setMembers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const loadWorkspace = async () => {
      if (!activeCompany?.companyId) {
        setMembers([]);
        setCompanyInfo(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");
      setPermissionEditorId("");

      try {
        const [membersData, details] = await Promise.all([
          getCompanyMembers(activeCompany.companyId),
          getCompany(activeCompany.companyId),
        ]);

        if (cancelled) return;

        setMembers(Array.isArray(membersData?.members) ? membersData.members : []);
        setCompanyInfo(details || null);
      } catch (loadError) {
        if (cancelled) return;

        setError(loadError.message || "Could not load company members");
        setMembers([]);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadWorkspace();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompany?.companyId]);

  const handleAddMember = async (event) => {
    event.preventDefault();

    if (!canManageMembers || saving || !activeCompany?.companyId) return;

    const email = addForm.email.trim().toLowerCase();

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      await addCompanyMember(activeCompany.companyId, {
        email,
        role: addForm.role,
      });

      setAddForm({ email: "", role: "member" });
      setMessage("Member added successfully.");
      await loadMembers();
    } catch (addError) {
      setError(addError.message || "Could not add member.");
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (member, role) => {
    if (!canManageMembers || member.companyRole === "owner") return;

    setActionId(member.id);
    setError("");
    setMessage("");

    try {
      await updateCompanyMember(activeCompany.companyId, member.id, { role });
      setMessage("Member role updated.");
      await loadMembers();
    } catch (updateError) {
      setError(updateError.message || "Could not update member role.");
    } finally {
      setActionId("");
    }
  };

  const handleStatusChange = async (member) => {
    if (!canManageMembers || member.companyRole === "owner") return;

    const nextStatus = member.status === "active" ? "suspended" : "active";

    setActionId(member.id);
    setError("");
    setMessage("");

    try {
      await updateCompanyMember(activeCompany.companyId, member.id, {
        status: nextStatus,
      });
      setMessage(`Member ${nextStatus === "active" ? "reactivated" : "suspended"}.`);
      await loadMembers();
    } catch (updateError) {
      setError(updateError.message || "Could not update member status.");
    } finally {
      setActionId("");
    }
  };

  const handleRemoveMember = async (member) => {
    if (!canManageMembers || member.companyRole === "owner") return;

    const confirmed = window.confirm(
      `Remove ${member.user?.name || "this member"} from ${activeCompany?.name}?`
    );

    if (!confirmed) return;

    setActionId(member.id);
    setError("");
    setMessage("");

    try {
      await removeCompanyMember(activeCompany.companyId, member.id);
      setMessage("Member removed successfully.");
      await loadMembers();
    } catch (removeError) {
      setError(removeError.message || "Could not remove member.");
    } finally {
      setActionId("");
    }
  };

  const openPermissionEditor = (member) => {
    setPermissionEditorId(member.id);
    setPermissionForm({
      permissionPreset: member.permissionPreset || "default",
      permissionGrants: Array.isArray(member.permissionGrants)
        ? [...member.permissionGrants]
        : [],
      permissionDenials: Array.isArray(member.permissionDenials)
        ? [...member.permissionDenials]
        : [],
    });
    setMessage("");
    setError("");
  };

  const closePermissionEditor = () => {
    setPermissionEditorId("");
  };

  const togglePermission = (listKey, permission) => {
    setPermissionForm((previous) => {
      const otherKey =
        listKey === "permissionGrants" ? "permissionDenials" : "permissionGrants";
      const isSelected = previous[listKey].includes(permission);

      return {
        ...previous,
        [listKey]: isSelected
          ? previous[listKey].filter((item) => item !== permission)
          : [...previous[listKey], permission],
        [otherKey]: previous[otherKey].filter((item) => item !== permission),
      };
    });
  };

  const handleSavePermissions = async (member) => {
    if (!canManagePermissions || permissionSaving || !activeCompany?.companyId) {
      return;
    }

    setPermissionSaving(true);
    setError("");
    setMessage("");

    try {
      await updateCompanyMemberPermissions(activeCompany.companyId, member.id, {
        permissionPreset: permissionForm.permissionPreset,
        permissionGrants: permissionForm.permissionGrants,
        permissionDenials: permissionForm.permissionDenials,
      });

      setMessage("Member permissions updated.");
      setPermissionEditorId("");
      await loadMembers();
    } catch (saveError) {
      setError(saveError.message || "Could not update member permissions.");
    } finally {
      setPermissionSaving(false);
    }
  };

  if (companiesLoading || loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Loading company members...
      </div>
    );
  }

  if (!activeCompany) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Select or create a company to manage members.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="flex items-center gap-3 text-2xl font-bold text-slate-900 dark:text-white">
              <Users className="text-blue-600 dark:text-blue-400" size={28} />
              Company Members
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Manage who can access {activeCompany.name}.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <ShieldCheck size={16} className="text-blue-600 dark:text-blue-400" />
            Your role: {activeCompany.role}
          </div>
        </div>
      </div>

      {!canManageMembers && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          You can view members, but managing them requires the members.manage
          permission.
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

      {canManageMembers && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <UserPlus size={20} className="text-blue-600 dark:text-blue-400" />
            Add Member
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Add an existing registered user by email. They must already have an
            AI Publisher account.
          </p>

          <form
            onSubmit={handleAddMember}
            className="mt-5 grid gap-4 md:grid-cols-[1fr_180px_auto]"
          >
            <div>
              <label className={labelClass}>Email Address</label>
              <input
                type="email"
                value={addForm.email}
                onChange={(event) =>
                  setAddForm((previous) => ({
                    ...previous,
                    email: event.target.value,
                  }))
                }
                placeholder="member@example.com"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Role</label>
              <select
                value={addForm.role}
                onChange={(event) =>
                  setAddForm((previous) => ({
                    ...previous,
                    role: event.target.value,
                  }))
                }
                className={inputClass}
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-70 md:w-auto"
              >
                <Mail size={16} />
                {saving ? "Adding..." : "Add Member"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Members ({members.length})
        </h2>

        <div className="mt-5 space-y-3">
          {members.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No members found.
            </div>
          )}

          {members.map((member) => {
            const isOwner = member.companyRole === "owner";
            const isBusy = actionId === member.id;
            const isSelf =
              Boolean(member.user?.id) &&
              Boolean(user?._id) &&
              String(member.user.id) === String(user._id);
            const canEditThisMemberPermissions =
              Boolean(canManagePermissions) &&
              Boolean(permissionCatalog) &&
              !isOwner &&
              !isSelf &&
              !(member.companyRole === "admin" && !actorIsOwner);

            return (
              <div
                key={member.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/40"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {member.user?.name || "Unknown user"}
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      {member.user?.email || "Email restricted"}
                      {member.user?.platformRole
                        ? ` • Platform: ${member.user.platformRole}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        member.companyRole === "owner"
                          ? "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                          : member.companyRole === "admin"
                            ? "bg-purple-100 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300"
                            : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {member.companyRole}
                    </span>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        member.status === "active"
                          ? "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                      }`}
                    >
                      {member.status}
                    </span>

                    {canManagePermissions && member.permissionPreset && (
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        preset: {member.permissionPreset}
                      </span>
                    )}

                    {canManagePermissions &&
                      Array.isArray(member.permissionGrants) &&
                      member.permissionGrants.length > 0 && (
                        <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700 dark:bg-green-950/40 dark:text-green-300">
                          +{member.permissionGrants.length} grants
                        </span>
                      )}

                    {canManagePermissions &&
                      Array.isArray(member.permissionDenials) &&
                      member.permissionDenials.length > 0 && (
                        <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                          -{member.permissionDenials.length} denials
                        </span>
                      )}

                    {canManageMembers && !isOwner && (
                      <>
                        <select
                          value={member.companyRole}
                          onChange={(event) =>
                            handleRoleChange(member, event.target.value)
                          }
                          disabled={isBusy}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-blue-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          <option value="admin">Admin</option>
                          <option value="member">Member</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => handleStatusChange(member)}
                          disabled={isBusy}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-white disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
                        >
                          {member.status === "active" ? "Suspend" : "Reactivate"}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveMember(member)}
                          disabled={isBusy}
                          className="flex items-center gap-2 rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-60 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
                        >
                          <Trash2 size={15} />
                          Remove
                        </button>
                      </>
                    )}

                    {canEditThisMemberPermissions && (
                      <button
                        type="button"
                        onClick={() =>
                          permissionEditorId === member.id
                            ? closePermissionEditor()
                            : openPermissionEditor(member)
                        }
                        disabled={isBusy || permissionSaving}
                        className="flex items-center gap-2 rounded-xl border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-50 disabled:opacity-60 dark:border-blue-900/60 dark:text-blue-300 dark:hover:bg-blue-950/30"
                      >
                        <ShieldCheck size={15} />
                        {permissionEditorId === member.id
                          ? "Close Permissions"
                          : "Permissions"}
                      </button>
                    )}
                  </div>
                </div>

                {permissionEditorId === member.id &&
                  canEditThisMemberPermissions &&
                  permissionCatalog && (
                    <div className="mt-4 rounded-xl border border-blue-200 bg-white p-4 dark:border-blue-900/60 dark:bg-slate-900">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white">
                            Manage Permissions
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            The preset applies first; grants add permissions and
                            denials remove them.
                          </p>
                        </div>

                        <div className="w-full sm:w-56">
                          <label className={labelClass}>Permission Preset</label>
                          <select
                            value={permissionForm.permissionPreset}
                            onChange={(event) =>
                              setPermissionForm((previous) => ({
                                ...previous,
                                permissionPreset: event.target.value,
                              }))
                            }
                            disabled={permissionSaving}
                            className={inputClass}
                          >
                            {Object.keys(permissionCatalog.presets).map((preset) => (
                              <option key={preset} value={preset}>
                                {preset}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1">
                        {permissionCatalog.permissions.map((permission) => (
                          <div
                            key={permission}
                            className="flex flex-col gap-2 rounded-lg border border-slate-200 px-3 py-2 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800"
                          >
                            <span className="text-sm text-slate-700 dark:text-slate-200">
                              {permission}
                            </span>

                            <div className="flex items-center gap-4">
                              <label className="flex items-center gap-2 text-xs font-semibold text-green-700 dark:text-green-400">
                                <input
                                  type="checkbox"
                                  checked={permissionForm.permissionGrants.includes(
                                    permission
                                  )}
                                  onChange={() =>
                                    togglePermission("permissionGrants", permission)
                                  }
                                  disabled={permissionSaving}
                                />
                                Grant
                              </label>

                              <label className="flex items-center gap-2 text-xs font-semibold text-red-600 dark:text-red-400">
                                <input
                                  type="checkbox"
                                  checked={permissionForm.permissionDenials.includes(
                                    permission
                                  )}
                                  onChange={() =>
                                    togglePermission("permissionDenials", permission)
                                  }
                                  disabled={permissionSaving}
                                />
                                Deny
                              </label>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="mt-4 flex justify-end gap-3">
                        <button
                          type="button"
                          onClick={closePermissionEditor}
                          disabled={permissionSaving}
                          className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSavePermissions(member)}
                          disabled={permissionSaving}
                          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                        >
                          {permissionSaving ? "Saving..." : "Save Permissions"}
                        </button>
                      </div>
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
