import { AlertCircle, CheckCircle2, ImagePlus, Trash2 } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { LIMITS, USERNAME_PATTERN } from '@/lib/constants';
import { getErrorMessage, isUniqueViolation } from '@/lib/errors';
import { emitDataChanged } from '@/lib/events';
import { publicStorageUrl, supabase } from '@/lib/supabase';
import { removeStorageObject, storagePathFromPublicUrl } from '@/lib/storage';
import {
  AVATAR_MAX_MB,
  imageExtension,
  validateImageFile,
} from '@/lib/utils';
import { cn } from '@/lib/utils';

type UsernameStatus = 'idle' | 'invalid' | 'checking' | 'available' | 'taken' | 'error';

export function EditProfileModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { user, profile, refreshProfile } = useAuth();
  const { toast } = useToast();

  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>('idle');

  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [errors, setErrors] = useState<{ username?: string; bio?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const restricted = Boolean(profile?.is_restricted);
  const profileId = profile?.id ?? null;
  const currentUsername = profile?.username ?? '';
  const currentAvatarUrl = profile?.avatar_url ?? null;
  const currentBio = profile?.bio ?? '';

  // Reset the form every time the modal opens.
  useEffect(() => {
    if (!open) return;
    setUsername(currentUsername);
    setBio(currentBio);
    setUsernameStatus('idle');
    setAvatarFile(null);
    setAvatarPreview(null);
    setRemoveAvatar(false);
    setPhotoError(null);
    setErrors({});
    setFormError(null);
    setSaving(false);
    // Only re-initialise on open / account change, not whenever the profile refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, profileId]);

  // Object URLs created for local previews must be released.
  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  // Debounced availability check — skipped while the username is unchanged.
  useEffect(() => {
    if (!open) return;
    const value = username.trim();
    if (!value || value.toLowerCase() === currentUsername.toLowerCase()) {
      setUsernameStatus('idle');
      return;
    }
    if (!USERNAME_PATTERN.test(value)) {
      setUsernameStatus('invalid');
      return;
    }
    setUsernameStatus('checking');
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void supabase
        .rpc('is_username_available', { p_username: value })
        .then(({ data, error }) => {
          if (cancelled) return;
          if (error || data === null) setUsernameStatus('error');
          else setUsernameStatus(data ? 'available' : 'taken');
        });
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, open, currentUsername]);

  const handlePickFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;
    setPhotoError(null);
    if (restricted) {
      setPhotoError(t('errors.codes.ACCOUNT_RESTRICTED'));
      return;
    }
    const validation = validateImageFile(file, AVATAR_MAX_MB);
    if (validation === 'type') {
      setPhotoError(t('validation.imageWrongType'));
      return;
    }
    if (validation === 'size') {
      setPhotoError(t('validation.imageTooLarge', { max: AVATAR_MAX_MB }));
      return;
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    setRemoveAvatar(false);
  };

  const handleRemovePhoto = () => {
    if (restricted) {
      setPhotoError(t('errors.codes.ACCOUNT_RESTRICTED'));
      return;
    }
    setPhotoError(null);
    setAvatarFile(null);
    setAvatarPreview(null);
    setRemoveAvatar(Boolean(currentAvatarUrl));
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || !profile || !user) return;
    setFormError(null);

    const cleanUsername = username.trim();
    const cleanBio = bio.trim();
    const nextErrors: typeof errors = {};

    if (!cleanUsername) nextErrors.username = t('validation.required');
    else if (!USERNAME_PATTERN.test(cleanUsername)) nextErrors.username = t('validation.usernameInvalid');
    else if (
      cleanUsername.toLowerCase() !== currentUsername.toLowerCase() &&
      (usernameStatus === 'taken' || usernameStatus === 'invalid')
    ) {
      nextErrors.username = t('validation.usernameTaken');
    }
    if (cleanBio.length > LIMITS.BIO_MAX) {
      nextErrors.bio = t('validation.bioTooLong', { max: LIMITS.BIO_MAX });
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || photoError) return;

    setSaving(true);
    let uploadedPath: string | null = null;
    try {
      let nextAvatarUrl: string | null = removeAvatar ? null : currentAvatarUrl;
      let photoChanged = removeAvatar && Boolean(currentAvatarUrl);

      if (avatarFile) {
        const path = `${user.id}/${crypto.randomUUID()}.${imageExtension(avatarFile)}`;
        const { error: uploadError } = await supabase.storage.from('avatars').upload(path, avatarFile, {
          cacheControl: '3600',
          upsert: false,
          contentType: avatarFile.type,
        });
        if (uploadError) {
          setPhotoError(t('profile.photoUploadFailed'));
          toast.error(t('profile.photoUploadFailed'));
          return;
        }
        uploadedPath = path;
        nextAvatarUrl = publicStorageUrl('avatars', path);
        photoChanged = true;
      }

      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          username: cleanUsername,
          bio: cleanBio,
          avatar_url: nextAvatarUrl,
        })
        .eq('id', user.id);

      if (updateError) {
        // Don't leave an unreferenced upload behind if the profile update failed.
        if (uploadedPath) void removeStorageObject('avatars', uploadedPath);
        if (isUniqueViolation(updateError)) {
          setErrors((prev) => ({ ...prev, username: t('validation.usernameTaken') }));
          setUsernameStatus('taken');
          return;
        }
        setFormError(getErrorMessage(updateError, t));
        return;
      }

      // Clean up the file we just replaced (only inside this user's own folder).
      const oldPath = storagePathFromPublicUrl(currentAvatarUrl, 'avatars');
      if (photoChanged && oldPath && oldPath !== uploadedPath && oldPath.startsWith(`${user.id}/`)) {
        void removeStorageObject('avatars', oldPath);
      }

      await refreshProfile();
      emitDataChanged('profile');

      if (photoChanged && cleanBio === currentBio.trim() && cleanUsername === currentUsername) {
        toast.success(avatarFile ? t('profile.photoUpdated') : t('profile.photoRemoved'));
      } else if (photoChanged && avatarFile) {
        toast.success(t('profile.photoUpdated'), t('profile.saved'));
      } else {
        toast.success(t('profile.saved'));
      }
      onClose();
    } catch (err) {
      if (uploadedPath) void removeStorageObject('avatars', uploadedPath);
      setFormError(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const previewSrc = avatarPreview ?? (removeAvatar ? null : currentAvatarUrl);
  const hasPhoto = Boolean(avatarPreview || (!removeAvatar && currentAvatarUrl));
  const usernameUnchanged = username.trim().toLowerCase() === currentUsername.toLowerCase();
  const bioLength = bio.length;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={t('profile.editTitle')}
      description={t('profile.editSubtitle')}
      size="xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="edit-profile-form" loading={saving}>
            {saving ? t('common.saving') : t('common.saveChanges')}
          </Button>
        </>
      }
    >
      <form id="edit-profile-form" onSubmit={(e) => void handleSave(e)} className="space-y-6" noValidate>
        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-berry-400/40 bg-berry-100/70 px-3.5 py-3 text-sm font-semibold leading-relaxed text-berry-600"
          >
            <AlertCircle className="mt-0.5 size-[18px] shrink-0" aria-hidden />
            <span>{formError}</span>
          </div>
        ) : null}

        {/* ── Photo ── */}
        <section>
          <p className="mb-2 text-sm font-bold text-cocoa-700">{t('profile.photoLabel')}</p>
          <div className="flex flex-col gap-4 rounded-3xl border border-cream-200 bg-white/70 p-4 sm:flex-row sm:items-center">
            <div className="relative mx-auto shrink-0 sm:mx-0">
              <Avatar
                src={previewSrc}
                name={username.trim() || currentUsername || '?'}
                size="xl"
                className="ring-4 ring-white shadow-soft"
              />
              {avatarPreview ? (
                <span className="absolute -end-1 -top-1 grid size-8 place-items-center rounded-full bg-sage-500 text-white shadow-soft ring-2 ring-white">
                  <CheckCircle2 className="size-4" aria-hidden />
                </span>
              ) : null}
            </div>

            <div className="min-w-0 flex-1 text-center sm:text-start">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={handlePickFile}
                  disabled={restricted || saving}
                  aria-label={t('profile.photoChange')}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  startIcon={<ImagePlus />}
                  disabled={restricted || saving}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {t('profile.photoChange')}
                </Button>
                {hasPhoto ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    startIcon={<Trash2 />}
                    disabled={restricted || saving}
                    onClick={handleRemovePhoto}
                    className="text-berry-600 hover:bg-berry-100 hover:text-berry-600"
                  >
                    {t('profile.photoRemove')}
                  </Button>
                ) : null}
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-cocoa-500">{t('profile.photoHint')}</p>
              {restricted ? (
                <p className="mt-1.5 text-[13px] font-semibold leading-relaxed text-honey-600">
                  {t('errors.codes.ACCOUNT_RESTRICTED')}
                </p>
              ) : null}
              {photoError ? (
                <p className="mt-1.5 text-[13px] font-semibold text-berry-600" role="alert">
                  {photoError}
                </p>
              ) : null}
            </div>
          </div>
        </section>

        {/* ── Username ── */}
        <Input
          label={t('profile.usernameLabel')}
          placeholder={t('auth.usernamePlaceholder')}
          autoComplete="username"
          dir="ltr"
          value={username}
          maxLength={LIMITS.USERNAME_MAX}
          disabled={saving}
          onChange={(event) => {
            setUsername(event.target.value.replace(/\s/g, ''));
            if (errors.username) setErrors((prev) => ({ ...prev, username: undefined }));
          }}
          error={errors.username}
          labelExtra={
            usernameUnchanged ? (
              <span className="font-bold text-cocoa-400">{t('profile.usernameUnchanged')}</span>
            ) : usernameStatus === 'checking' ? (
              <span className="font-bold text-cocoa-400">{t('validation.usernameChecking')}</span>
            ) : usernameStatus === 'available' ? (
              <span className="inline-flex items-center gap-1 font-bold text-sage-700">
                <CheckCircle2 className="size-3.5" aria-hidden />
                {t('validation.usernameAvailable')}
              </span>
            ) : usernameStatus === 'taken' ? (
              <span className="font-bold text-berry-600">{t('validation.usernameTaken')}</span>
            ) : undefined
          }
          hint={t('profile.usernameHint')}
        />

        {/* ── Bio ── */}
        <Textarea
          label={t('profile.bioLabel')}
          placeholder={t('profile.bioPlaceholder')}
          rows={4}
          value={bio}
          maxLength={LIMITS.BIO_MAX}
          disabled={saving}
          onChange={(event) => {
            setBio(event.target.value);
            if (errors.bio) setErrors((prev) => ({ ...prev, bio: undefined }));
          }}
          error={errors.bio}
          labelExtra={
            <span
              className={cn(
                'font-bold tabular-nums',
                bioLength > LIMITS.BIO_MAX ? 'text-berry-600' : 'text-cocoa-400',
              )}
            >
              {t('profile.bioCounter', { count: bioLength, max: LIMITS.BIO_MAX })}
            </span>
          }
        />
      </form>
    </Modal>
  );
}
