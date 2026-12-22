import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { UserManageModal } from '@/components/admin/UserManageModal';
import { PageHeader } from '@/components/layout/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { getErrorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { formatDate, timeAgo } from '@/lib/utils';
import type { AdminUserRow } from '@/types/database';

const PAGE_SIZE = 10;

function StatusBadges({ row }: { row: AdminUserRow }) {
  const { t } = useTranslation();
  if (!row.is_restricted && !row.is_disabled) {
    return <Badge tone="sage">{t('admin.users.statusActive')}</Badge>;
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {row.is_restricted ? <Badge tone="honey">{t('admin.users.statusRestricted')}</Badge> : null}
      {row.is_disabled ? <Badge tone="berry">{t('admin.users.statusDisabled')}</Badge> : null}
    </span>
  );
}

function RoleBadge({ row }: { row: AdminUserRow }) {
  const { t } = useTranslation();
  return (
    <Badge tone={row.role === 'admin' ? 'orange' : 'neutral'}>
      {row.role === 'admin' ? <ShieldCheck aria-hidden /> : <UserRound aria-hidden />}
      {row.role === 'admin' ? t('admin.users.roleAdmin') : t('admin.users.roleUser')}
    </Badge>
  );
}

export function AdminUsersPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { user: me } = useAuth();

  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [offset, setOffset] = useState(0);

  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const totalRef = useRef(0);
  const requestRef = useRef(0);

  // Debounce the search box and jump back to the first page on a new query.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(search.trim());
      setOffset(0);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [search]);

  const load = useCallback(
    async (silent = false) => {
      const requestId = ++requestRef.current;
      if (!silent) setLoading(true);
      const { data, error: err } = await supabase.rpc('admin_list_users', {
        p_search: debounced,
        p_limit: PAGE_SIZE,
        p_offset: offset,
      });
      if (requestId !== requestRef.current) return;

      if (err || !data) {
        setError(getErrorMessage(err, t));
        setLoading(false);
        return;
      }
      setError(null);

      // The page became empty (e.g. the last row on it was deleted): step back.
      if (data.length === 0 && offset > 0) {
        setOffset(Math.max(0, offset - PAGE_SIZE));
        return;
      }

      setRows(data);
      const nextTotal = data.length > 0 ? Number(data[0].total_count) : offset === 0 ? 0 : totalRef.current;
      totalRef.current = nextTotal;
      setTotal(nextTotal);
      setLoading(false);
    },
    [debounced, offset, t],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const handleChanged = useCallback(async () => {
    await load(true);
  }, [load]);

  const hasSearch = search.trim() !== '';
  const firstRow = rows.length > 0 ? offset + 1 : 0;
  const lastRow = offset + rows.length;
  const canPrev = offset > 0;
  const canNext = offset + PAGE_SIZE < total;

  // Keep the manage modal bound to the freshest row data after a refresh.
  const selectedUser = selectedId ? (rows.find((row) => row.id === selectedId) ?? null) : null;

  return (
    <div>
      <PageHeader
        title={t('admin.users.title')}
        subtitle={t('admin.users.subtitle')}
        icon={Users}
        actions={
          <Button
            variant="outline"
            size="icon"
            aria-label={t('common.refresh')}
            title={t('common.refresh')}
            loading={loading}
            onClick={() => void load()}
          >
            {loading ? null : <RefreshCw className="size-4" aria-hidden />}
          </Button>
        }
      />

      {/* ── Search ── */}
      <div className="mb-5 rounded-4xl border border-cream-200 bg-white/80 p-4 shadow-soft">
        <Input
          placeholder={t('admin.users.searchPlaceholder')}
          aria-label={t('admin.users.searchPlaceholder')}
          startIcon={<Search />}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          endAdornment={
            hasSearch ? (
              <button
                type="button"
                aria-label={t('common.clear')}
                onClick={() => setSearch('')}
                className="grid size-9 place-items-center rounded-xl text-cocoa-400 transition hover:bg-cream-100 hover:text-cocoa-700"
              >
                <X className="size-4" aria-hidden />
              </button>
            ) : undefined
          }
        />
      </div>

      {/* ── Content ── */}
      {loading && rows.length === 0 ? (
        <div className="space-y-3" aria-busy="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-[68px] rounded-3xl" />
          ))}
        </div>
      ) : error && rows.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          tone="berry"
          title={t('common.error')}
          body={error}
          action={
            <Button variant="outline" startIcon={<RefreshCw />} onClick={() => void load()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Users}
          tone="cream"
          title={t('admin.users.emptyTitle')}
          body={t('admin.users.emptyBody')}
          action={
            hasSearch ? (
              <Button variant="outline" onClick={() => setSearch('')}>
                {t('common.clear')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className={`hidden overflow-hidden rounded-4xl border border-cream-200 bg-white/85 shadow-soft lg:block ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-start text-sm">
              <thead className="border-b border-cream-200 bg-cream-100/70 text-[12px] font-extrabold uppercase tracking-wide text-cocoa-400">
                <tr>
                  <th className="px-5 py-3.5 text-start">{t('admin.users.colUser')}</th>
                  <th className="px-3 py-3.5 text-start">{t('admin.users.colEmail')}</th>
                  <th className="px-3 py-3.5 text-start">{t('admin.users.colRole')}</th>
                  <th className="px-3 py-3.5 text-start">{t('admin.users.colStatus')}</th>
                  <th className="px-3 py-3.5 text-start">{t('admin.users.colJoined')}</th>
                  <th className="px-3 py-3.5 text-start">{t('admin.users.colLastSeen')}</th>
                  <th className="px-5 py-3.5 text-end">{t('admin.users.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {rows.map((row) => {
                  const isSelf = row.id === me?.id;
                  return (
                    <tr key={row.id} className="align-middle transition hover:bg-cream-50/70">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar src={row.avatar_url} name={row.username} size="sm" />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate font-extrabold text-cocoa-900" dir="ltr">
                              @{row.username}
                              {isSelf ? <Badge tone="cocoa">{t('admin.users.you')}</Badge> : null}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-[220px] truncate px-3 py-3 text-cocoa-600" dir="ltr" title={row.email}>
                        {row.email || t('common.notProvided')}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <RoleBadge row={row} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <StatusBadges row={row} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-[13px] font-semibold text-cocoa-500">
                        {formatDate(row.created_at, lang)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-[13px] font-semibold text-cocoa-500">
                        {row.last_sign_in_at ? timeAgo(row.last_sign_in_at, lang) : t('admin.users.never')}
                      </td>
                      <td className="px-5 py-3 text-end">
                        <Button
                          size="sm"
                          variant="outline"
                          startIcon={<Settings2 />}
                          disabled={isSelf}
                          title={isSelf ? t('admin.users.cannotManageSelf') : undefined}
                          onClick={() => setSelectedId(row.id)}
                        >
                          {t('admin.users.manage')}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile / tablet cards */}
          <ul className={`space-y-3 lg:hidden ${loading ? 'opacity-60' : ''}`}>
            {rows.map((row) => {
              const isSelf = row.id === me?.id;
              return (
                <li key={row.id} className="rounded-3xl border border-cream-200 bg-white/85 p-4 shadow-soft">
                  <div className="flex items-start gap-3">
                    <Avatar src={row.avatar_url} name={row.username} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-1.5 font-extrabold text-cocoa-900" dir="ltr">
                        <span className="break-all">@{row.username}</span>
                        {isSelf ? <Badge tone="cocoa">{t('admin.users.you')}</Badge> : null}
                      </p>
                      <p className="mt-0.5 truncate text-xs font-semibold text-cocoa-500" dir="ltr">
                        {row.email || t('common.notProvided')}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <RoleBadge row={row} />
                        <StatusBadges row={row} />
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-cream-200 pt-3">
                    <p className="text-xs font-semibold text-cocoa-500">
                      {t('admin.users.joined')}: {formatDate(row.created_at, lang)}
                      <span className="mx-1.5 text-cocoa-300">·</span>
                      {t('admin.users.lastSeen')}: {row.last_sign_in_at ? timeAgo(row.last_sign_in_at, lang) : t('admin.users.never')}
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      startIcon={<Settings2 />}
                      disabled={isSelf}
                      title={isSelf ? t('admin.users.cannotManageSelf') : undefined}
                      onClick={() => setSelectedId(row.id)}
                    >
                      {t('admin.users.manage')}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Pagination */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] font-bold tabular-nums text-cocoa-500">
              {t('admin.users.range', { from: firstRow, to: lastRow, total })}
            </p>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                startIcon={<ChevronLeft className="rtl:rotate-180" />}
                disabled={!canPrev || loading}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
              >
                {t('admin.users.prev')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                endIcon={<ChevronRight className="rtl:rotate-180" />}
                disabled={!canNext || loading}
                onClick={() => setOffset(offset + PAGE_SIZE)}
              >
                {t('admin.users.next')}
              </Button>
            </div>
          </div>
        </>
      )}

      <UserManageModal
        open={selectedUser !== null}
        user={selectedUser}
        currentUserId={me?.id ?? null}
        onClose={() => setSelectedId(null)}
        onChanged={handleChanged}
      />
    </div>
  );
}
