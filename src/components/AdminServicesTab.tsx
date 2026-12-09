import { useState } from 'react';
import {
  Bug,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Radar,
  Save,
  Server,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type { AccentColor, CyberService, CyberServiceIconKey } from '../types';
import {
  createAdminService,
  deleteAdminService,
  updateAdminService,
} from '../lib/api';
import {
  getFirebaseIdToken,
  removeServiceFromFirestore,
  syncServiceToFirestore,
} from '../lib/firebase';
import { MAX_CYBER_SERVICES, validateCyberServiceInput } from '../utils/serviceHelpers';

interface AdminServicesTabProps {
  authToken: string;
  cloudConnected?: boolean;
  services: CyberService[];
  onServicesChanged: (next: CyberService[]) => void;
  onNotify: (msg: string) => void;
}

const ICON_OPTIONS: Array<{ id: CyberServiceIconKey; label: string }> = [
  { id: 'shield', label: 'Shield' },
  { id: 'smartphone', label: 'Mobile' },
  { id: 'bug', label: 'Recovery' },
  { id: 'lock', label: 'Lock' },
  { id: 'server', label: 'Server' },
  { id: 'radar', label: 'Radar' },
];

const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; dotClass: string }> = [
  { id: 'cyan', label: 'Cyan', dotClass: 'bg-cyan-500' },
  { id: 'violet', label: 'Violet', dotClass: 'bg-violet-500' },
  { id: 'orange', label: 'Orange', dotClass: 'bg-orange-500' },
];

const ACCENT_BADGE_CLASS: Record<AccentColor, string> = {
  cyan: 'border-cyan-500/25 bg-cyan-50 text-cyan-700 dark:border-cyan-400/25 dark:bg-cyan-400/10 dark:text-cyan-300',
  violet:
    'border-violet-500/25 bg-violet-50 text-violet-700 dark:border-violet-400/25 dark:bg-violet-400/10 dark:text-violet-300',
  orange:
    'border-orange-500/25 bg-orange-50 text-orange-700 dark:border-orange-400/25 dark:bg-orange-400/10 dark:text-orange-300',
};

function ServiceGlyph({
  iconKey,
  className = 'h-4 w-4',
}: {
  iconKey: CyberServiceIconKey;
  className?: string;
}) {
  switch (iconKey) {
    case 'smartphone':
      return <Smartphone className={className} aria-hidden="true" />;
    case 'bug':
      return <Bug className={className} aria-hidden="true" />;
    case 'lock':
      return <Lock className={className} aria-hidden="true" />;
    case 'server':
      return <Server className={className} aria-hidden="true" />;
    case 'radar':
      return <Radar className={className} aria-hidden="true" />;
    case 'shield':
    default:
      return <ShieldCheck className={className} aria-hidden="true" />;
  }
}

export function AdminServicesTab({
  authToken,
  cloudConnected = false,
  services,
  onServicesChanged,
  onNotify,
}: AdminServicesTabProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [scope, setScope] = useState('');
  const [turnaround, setTurnaround] = useState('');
  const [description, setDescription] = useState('');
  const [accentColor, setAccentColor] = useState<AccentColor>('cyan');
  const [iconKey, setIconKey] = useState<CyberServiceIconKey>('shield');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CyberService | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openCreateForm = () => {
    setEditingId(null);
    setTitle('');
    setScope('');
    setTurnaround('');
    setDescription('');
    setAccentColor('cyan');
    setIconKey('shield');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (svc: CyberService) => {
    setEditingId(svc.id);
    setTitle(svc.title);
    setScope(svc.scope);
    setTurnaround(svc.turnaround);
    setDescription(svc.description);
    setAccentColor(svc.accentColor);
    setIconKey(svc.iconKey);
    setFormError(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    setEditingId(null);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validated = validateCyberServiceInput({
      title,
      scope,
      turnaround,
      description,
      accentColor,
      iconKey,
    });
    if (!validated.ok) {
      setFormError(validated.error);
      return;
    }

    setSaving(true);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      let savedService: CyberService;
      let nextServices: CyberService[];
      let sortOrder = services.length;

      if (editingId) {
        sortOrder = Math.max(0, services.findIndex((s) => s.id === editingId));
        try {
          const res = await updateAdminService(editingId, validated.value, activeToken);
          savedService = res.service;
          nextServices = res.services;
        } catch (srvErr) {
          if (!cloudConnected) throw srvErr;
          savedService = { id: editingId, ...validated.value };
          nextServices = services.some((s) => s.id === editingId)
            ? services.map((s) => (s.id === editingId ? savedService : s))
            : [...services, savedService];
        }

        if (cloudConnected) {
          await syncServiceToFirestore(savedService, sortOrder, true, services);
        }
        onServicesChanged(nextServices);
        onNotify(`Updated service "${savedService.title}".`);
      } else {
        try {
          const res = await createAdminService(validated.value, activeToken);
          savedService = res.service;
          nextServices = res.services;
          sortOrder = Math.max(0, nextServices.findIndex((s) => s.id === savedService.id));
        } catch (srvErr) {
          if (!cloudConnected) throw srvErr;
          savedService = {
            id: `svc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            ...validated.value,
          };
          nextServices = [...services, savedService];
          sortOrder = nextServices.length - 1;
        }

        if (cloudConnected) {
          await syncServiceToFirestore(savedService, sortOrder, false, services);
        }
        onServicesChanged(nextServices);
        onNotify(`Added service "${savedService.title}".`);
      }
      setFormOpen(false);
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save service.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      const remainingLocal = services.filter((s) => s.id !== confirmDelete.id);

      let next = remainingLocal;
      try {
        next = await deleteAdminService(confirmDelete.id, activeToken);
      } catch (srvErr) {
        if (!cloudConnected) throw srvErr;
      }

      if (cloudConnected) {
        await removeServiceFromFirestore(confirmDelete.id, remainingLocal);
      }

      onServicesChanged(next);
      onNotify(`Removed service "${confirmDelete.title}".`);
      setConfirmDelete(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to remove service.');
    } finally {
      setDeleting(false);
    }
  };

  const canAddMore = services.length < MAX_CYBER_SERVICES;

  return (
    <section
      aria-label="Manage cybersecurity services"
      className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none"
    >
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-400/12">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50">
            Cybersecurity Services ({services.length})
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Add, edit, or remove the services shown publicly in the store&apos;s Services section
            and request form.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          disabled={!canAddMore}
          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Service</span>
        </button>
      </div>

      {/* Add / Edit Inline Panel */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-6 rounded-xl border border-cyan-500/35 bg-slate-50 p-5 sm:p-6 dark:border-cyan-400/30 dark:bg-[#090d1c]"
        >
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
              {editingId ? 'Edit Service' : 'Add New Service'}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Close service form"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200"
            >
              {formError}
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label
                htmlFor="svc-title"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Service Title *
              </label>
              <input
                id="svc-title"
                type="text"
                required
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Facebook Page Security"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60"
              />
            </div>

            <div>
              <label
                htmlFor="svc-scope"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Category / Scope *
              </label>
              <input
                id="svc-scope"
                type="text"
                required
                maxLength={50}
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                placeholder="e.g. Web & APIs"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60"
              />
            </div>

            <div>
              <label
                htmlFor="svc-turnaround"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Delivery Time *
              </label>
              <input
                id="svc-turnaround"
                type="text"
                required
                maxLength={36}
                value={turnaround}
                onChange={(e) => setTurnaround(e.target.value)}
                placeholder="e.g. 24–48 hrs or Flexible"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60"
              />
            </div>
          </div>

          <div className="mt-4">
            <label
              htmlFor="svc-desc"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Description *
            </label>
            <textarea
              id="svc-desc"
              rows={3}
              required
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what this service covers and what the client receives..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60"
            />
            <p className="mt-1 text-right font-mono text-[11px] text-slate-500">
              {description.length}/400
            </p>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Icon
              </span>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Service icon">
                {ICON_OPTIONS.map((opt) => {
                  const active = iconKey === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setIconKey(opt.id)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-cyan-600 bg-cyan-50 text-cyan-800 dark:border-cyan-400 dark:bg-cyan-400/15 dark:text-cyan-200'
                          : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400 dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-300'
                      }`}
                    >
                      <ServiceGlyph iconKey={opt.id} className="h-3.5 w-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Accent Color
              </span>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Accent color">
                {ACCENT_OPTIONS.map((opt) => {
                  const active = accentColor === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAccentColor(opt.id)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-cyan-600 bg-cyan-50 text-slate-900 dark:border-cyan-400 dark:bg-cyan-400/15 dark:text-white'
                          : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400 dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-300'
                      }`}
                    >
                      <span className={`h-2.5 w-2.5 rounded-full ${opt.dotClass}`} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-400/12">
            <button
              type="button"
              onClick={closeForm}
              disabled={saving}
              className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{saving ? 'Saving…' : editingId ? 'Save Changes' : 'Publish Service'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Services List */}
      {services.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center dark:border-slate-400/20 dark:bg-[#090d1c]">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            No services listed right now.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Click &ldquo;Add Service&rdquo; to publish one. Visitors can still submit custom
            inquiries.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {services.map((svc) => (
            <article
              key={svc.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-400/14 dark:bg-[#090d1c]"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${ACCENT_BADGE_CLASS[svc.accentColor]}`}
                    >
                      <ServiceGlyph iconKey={svc.iconKey} className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                        {svc.title}
                      </h3>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {svc.scope} · <span className="font-mono">{svc.turnaround}</span>
                      </p>
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {svc.description}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-400/10">
                <button
                  type="button"
                  onClick={() => openEditForm(svc)}
                  aria-label={`Edit ${svc.title}`}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500 hover:text-cyan-700 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-200 dark:hover:border-cyan-400/50 dark:hover:text-cyan-300"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(svc)}
                  aria-label={`Remove ${svc.title}`}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-orange-700 transition-colors hover:border-orange-400 hover:bg-orange-50 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-orange-300 dark:hover:border-orange-400/50 dark:hover:bg-orange-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/68 p-4 md:backdrop-blur-[2px] dark:bg-[#04060d]/86"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-service-title"
          onClick={() => {
            if (!deleting) setConfirmDelete(null);
          }}
        >
          <div
            className="w-full max-w-[420px] rounded-2xl border border-orange-300 bg-white p-6 shadow-2xl dark:border-orange-400/28 dark:bg-[#0d1225]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="delete-service-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-50"
            >
              Remove service?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              &ldquo;{confirmDelete.title}&rdquo; will be removed from the public Cybersecurity
              Services section. Existing inbox inquiries won&apos;t be deleted.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(null)}
                className="inline-flex min-h-[38px] items-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{deleting ? 'Removing…' : 'Remove Service'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
