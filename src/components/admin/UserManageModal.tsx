import {
  AlertCircle,
  CalendarDays,
  Clock,
  Globe2,
  Lock,
  Mail,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  UserRound,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Toggle } from '@/components/ui/Toggle';
import { useToast } from '@/contexts/ToastContext';
import { LIMITS } from '@/lib/constants';
import { getErrorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { formatDate, timeAgo } from '@/lib/utils';
import type { AdminUserRow } from '@/types/database';

export function UserManageModal({
  open,
  user,
  currentUserId,
  onClose,
  onChanged,
}: {
  open: boolean;
  user: AdminUserRow | null;
  currentUserId: string | null;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { toast } = useToast();

  const isSelf = Boolean(user && currentUserId && user.id === currentUserId);

  // ── Status ──
  const [restricted, setRestricted] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);

  // ── Warning ──
  const [warningEn, setWarningEn] = useState('');
  const [warningAr, setWarningAr] = useState('');
  const [warningErrors, setWarningErrors] = useState<{ en?: string; ar?: string }>({});
  const [warningSending, setWarningSending] = useState(false);

  // ── Delete ──
  const [confirmDelete, setConfirmDelete] = useState(false);

  const userId = user?.id ?? null;

  // Re-initialise drafts when a different account is opened.
  useEffect(() => {
    if (!open) return;
    setRestricted(user?.is_restricted ?? false);
    setDisabled(user?.is_disabled ?? false);
    setWarningEn('');
    setWarningAr('');
    setWarningErrors({});
    setStatusSaving(false);
    setWarningSending(false);
    setConfirmDelete(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, userId]);

  if (!user) return null;

  const statusDirty = restricted !== user.is_restricted || disabled !== user.is_disabled;

  const handleSaveStatus = async () => {
    if (!statusDirty || statusSaving || isSelf) return;
    setStatusSaving(true);
    try {
      const { error } = await supabase.rpc('admin_set_user_status', {
        p_user_id: user.id,
        p_is_restricted: restricted,
        p_is_disabled: disabled,
      });
      if (error) {
        toast.error(getErrorMessage(error, t));
        return;
      }
      toast.success(t('admin.users.statusSaved'));
      await onChanged();
    } finally {
      setStatusSaving(false);
    }
  };

  const handleSendWarning = async (event: FormEvent) => {
    event.preventDefault();
    if (warningSending || isSelf) return;
    const cleanEn = warningEn.trim();
    const cleanAr = warningAr.trim();
    const nextErrors: typeof warningErrors = {};
    if (!cleanEn) nextErrors.en = t('validation.messageRequired');
    else if (cleanEn.length > LIMITS.WARNING_MAX) {
      nextErrors.en = t('validation.nameTooLong', { max: LIMITS.WARNING_MAX });
    }
    if (!cleanAr) nextErrors.ar = t('validation.messageRequired');
    else if (cleanAr.length > LIMITS.WARNING_MAX) {
      nextErrors.ar = t('validation.nameTooLong', { max: LIMITS.WARNING_MAX });
    }
    setWarningErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setWarningSending(true);
    try {
      const { error } = await supabase.rpc('admin_send_warning', {
        p_user_id: user.id,
        p_message_en: cleanEn,
        p_message_ar: cleanAr,
      });
      if (error) {
        toast.error(getErrorMessage(error, t));
        return;
      }
      setWarningEn('');
      setWarningAr('');
      toast.success(t('admin.users.warningSent'));
      await onChanged();
    } finally {
      setWarningSending(false);
    }
  };

  const handleDelete = async () => {
    if (isSelf) return;
    const { error } = await supabase.rpc('admin_delete_user', { p_user_id: user.id });
    if (error) {
      toast.error(getErrorMessage(error, t));
      throw error;
    }
    toast.success(t('admin.users.userDeleted'));
    await onChanged();
    onClose();
  };

  return (
    <>
      <Modal open={open} onClose={onClose} title={t('admin.users.manageTitle', { username: user.username })} size="xl">
        <div className="space-y-6">
          {/* ── Identity ── */}
          <div className="flex flex-col gap-4 rounded-3xl border border-cream-200 bg-white/80 p-4 sm:flex-row sm:items-center">
            <Avatar src={user.avatar_url} name={user.username} size="lg" className="mx-auto sm:mx-0" />
            <div className="min-w-0 flex-1 text-center sm:text-start">
              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                <p className="break-all font-display text-xl font-bold text-cocoa-900" dir="ltr">
                  @{user.username}
                </p>
                {isSelf ? <Badge tone="cocoa">{t('admin.users.you')}</Badge> : null}
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                <Badge tone={user.role === 'admin' ? 'orange' : 'neutral'}>
                  {user.role === 'admin' ? <ShieldCheck aria-hidden /> : <UserRound aria-hidden />}
                  {user.role === 'admin' ? t('admin.users.roleAdmin') : t('admin.users.roleUser')}
                </Badge>
                {user.is_disabled ? (
                  <Badge tone="berry">{t('admin.users.statusDisabled')}</Badge>
                ) : user.is_restricted ? (
                  <Badge tone="honey">{t('admin.users.statusRestricted')}</Badge>
                ) : (
                  <Badge tone="sage">{t('admin.users.statusActive')}</Badge>
                )}
                <Badge tone={user.privacy === 'friends' ? 'grape' : 'sage'}>
                  {user.privacy === 'friends' ? <Lock aria-hidden /> : <Globe2 aria-hidden />}
                  {user.privacy === 'friends' ? t('admin.users.privacyFriends') : t('admin.users.privacyPublic')}
                </Badge>
              </div>
            </div>
          </div>

          {/* ── Details ── */}
          <section>
            <h3 className="mb-2 text-sm font-bold text-cocoa-700">{t('admin.users.detailsTitle')}</h3>
            <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="flex items-start gap-2.5 rounded-2xl border border-cream-200 bg-cream-50/70 px-3.5 py-3">
                <Mail className="mt-0.5 size-4 shrink-0 text-cocoa-400" aria-hidden />
                <div className="min-w-0">
                  <dt className="text-xs font-bold text-cocoa-400">{t('admin.users.colEmail')}</dt>
                  <dd className="mt-0.5 break-all text-sm font-bold text-cocoa-900" dir="ltr">
                    {user.email || t('common.notProvided')}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-2xl border border-cream-200 bg-cream-50/70 px-3.5 py-3">
                <ShoppingBag className="mt-0.5 size-4 shrink-0 text-cocoa-400" aria-hidden />
                <div className="min-w-0">
                  <dt className="text-xs font-bold text-cocoa-400">{t('admin.users.cartsSent')}</dt>
                  <dd className="mt-0.5 text-sm font-bold tabular-nums text-cocoa-900">{user.carts_sent}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-2xl border border-cream-200 bg-cream-50/70 px-3.5 py-3">
                <CalendarDays className="mt-0.5 size-4 shrink-0 text-cocoa-400" aria-hidden />
                <div className="min-w-0">
                  <dt className="text-xs font-bold text-cocoa-400">{t('admin.users.joined')}</dt>
                  <dd className="mt-0.5 text-sm font-bold text-cocoa-900">
                    {formatDate(user.created_at, lang, true)}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-2xl border border-cream-200 bg-cream-50/70 px-3.5 py-3">
                <Clock className="mt-0.5 size-4 shrink-0 text-cocoa-400" aria-hidden />
                <div className="min-w-0">
                  <dt className="text-xs font-bold text-cocoa-400">{t('admin.users.lastSeen')}</dt>
                  <dd className="mt-0.5 text-sm font-bold text-cocoa-900">
                    {user.last_sign_in_at
                      ? `${formatDate(user.last_sign_in_at, lang, true)} · ${timeAgo(user.last_sign_in_at, lang)}`
                      : t('admin.users.never')}
                  </dd>
                </div>
              </div>
            </dl>
            <p className="mt-3 flex items-start gap-2 rounded-2xl bg-cream-100/80 px-3.5 py-2.5 text-[13px] leading-relaxed text-cocoa-500">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-cocoa-400" aria-hidden />
              <span>{t('admin.users.roleNote')}</span>
            </p>
          </section>

          {isSelf ? (
            <p
              role="note"
              className="flex items-start gap-2.5 rounded-2xl border border-tangerine-300/50 bg-tangerine-50/70 px-3.5 py-3 text-sm font-semibold leading-relaxed text-tangerine-800"
            >
              <AlertCircle className="mt-0.5 size-[18px] shrink-0" aria-hidden />
              <span>{t('admin.users.cannotManageSelf')}</span>
            </p>
          ) : (
            <>
              {/* ── Status ── */}
              <section className="rounded-3xl border border-cream-200 bg-white/80 p-4">
                <h3 className="mb-3 text-sm font-bold text-cocoa-700">{t('admin.users.statusSection')}</h3>
                <div className="space-y-4">
                  <Toggle
                    id="manage-restrict"
                    checked={restricted}
                    onChange={(next) => setRestricted(next)}
                    disabled={statusSaving || disabled}
                    label={t('admin.users.restrictLabel')}
                    description={t('admin.users.restrictHint')}
                  />
                  <div className="h-px bg-cream-200" />
                  <Toggle
                    id="manage-disable"
                    checked={disabled}
                    onChange={(next) => {
                      setDisabled(next);
                      // A disabled account is already blocked; restriction is redundant.
                      if (next) setRestricted(false);
                    }}
                    disabled={statusSaving}
                    label={t('admin.users.disableLabel')}
                    description={t('admin.users.disableHint')}
                  />
                </div>
                <div className="mt-4 flex justify-end">
                  <Button
                    size="sm"
                    loading={statusSaving}
                    disabled={!statusDirty || statusSaving}
                    startIcon={<ShieldAlert />}
                    onClick={() => void handleSaveStatus()}
                  >
                    {t('admin.users.applyStatus')}
                  </Button>
                </div>
              </section>

              {/* ── Warning ── */}
              <section className="rounded-3xl border border-cream-200 bg-white/80 p-4">
                <h3 className="text-sm font-bold text-cocoa-700">{t('admin.users.warningSection')}</h3>
                <p className="mt-0.5 text-[13px] leading-relaxed text-cocoa-500">{t('admin.users.warningHint')}</p>
                <form onSubmit={(e) => void handleSendWarning(e)} className="mt-3 space-y-3" noValidate>
                  <Textarea
                    label={t('admin.users.warningEn')}
                    placeholder={t('admin.users.warningEnPlaceholder')}
                    rows={2}
                    value={warningEn}
                    maxLength={LIMITS.WARNING_MAX}
                    disabled={warningSending}
                    onChange={(e) => {
                      setWarningEn(e.target.value);
                      if (warningErrors.en) setWarningErrors((prev) => ({ ...prev, en: undefined }));
                    }}
                    error={warningErrors.en}
                    labelExtra={
                      <span className="font-bold tabular-nums text-cocoa-400">
                        {t('profile.bioCounter', { count: warningEn.trim().length, max: LIMITS.WARNING_MAX })}
                      </span>
                    }
                  />
                  <Textarea
                    label={t('admin.users.warningAr')}
                    placeholder={t('admin.users.warningArPlaceholder')}
                    rows={2}
                    dir="rtl"
                    value={warningAr}
                    maxLength={LIMITS.WARNING_MAX}
                    disabled={warningSending}
                    onChange={(e) => {
                      setWarningAr(e.target.value);
                      if (warningErrors.ar) setWarningErrors((prev) => ({ ...prev, ar: undefined }));
                    }}
                    error={warningErrors.ar}
                    labelExtra={
                      <span className="font-bold tabular-nums text-cocoa-400">
                        {t('profile.bioCounter', { count: warningAr.trim().length, max: LIMITS.WARNING_MAX })}
                      </span>
                    }
                  />
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" variant="outline" loading={warningSending} startIcon={<Send />}>
                      {t('admin.users.sendWarning')}
                    </Button>
                  </div>
                </form>
              </section>

              {/* ── Danger zone ── */}
              <section className="rounded-3xl border border-berry-400/30 bg-berry-100/30 p-4">
                <h3 className="text-sm font-bold text-berry-600">{t('admin.users.dangerSection')}</h3>
                <div className="mt-3 flex justify-end">
                  <Button size="sm" variant="danger" startIcon={<Trash2 />} onClick={() => setConfirmDelete(true)}>
                    {t('admin.users.deleteUser')}
                  </Button>
                </div>
              </section>
            </>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        title={t('admin.users.deleteTitle', { username: user.username })}
        body={t('admin.users.deleteBody')}
        confirmLabel={t('admin.users.deleteConfirm')}
        variant="danger"
        icon={Trash2}
      />
    </>
  );
}
