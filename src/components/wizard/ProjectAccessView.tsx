import React, { useEffect, useState } from 'react';
import { useAuth } from '../../firebase/authContext';
import { useI18n } from '../../i18n';
import { userRepository } from '../../repositories/user.repository';
import { executeAdminAccountCommand, adminErrorKey } from '../../services/adminAccountClient.service';
import { validateAccountProfile } from '../../utils/principal';
import { hasProjectScope } from '../../utils/projectScope';
import type { UserEntity } from '../../types/entities';

export function hasEffectiveProjectAccess(user: UserEntity, projectId: string): boolean {
  try {
    const account = validateAccountProfile(user, user.userId);
    return account.status === 'ACTIVE' && account.isActive !== false && hasProjectScope(account, projectId);
  } catch { return false; }
}

export function ProjectAccessView({ projectId }: { projectId: string }) {
  const { user, userProfile } = useAuth();
  const { t } = useI18n();
  const [users, setUsers] = useState<UserEntity[]>([]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [targetId, setTargetId] = useState('');
  const eligible = userProfile && hasEffectiveProjectAccess(userProfile, projectId);
  const canRead = Boolean(eligible && ['SUPER_ADMIN', 'PROJECT_ADMIN'].includes(userProfile!.role));
  const canManage = Boolean(canRead && userProfile?.role === 'SUPER_ADMIN');
  useEffect(() => {
    setUsers([]); setError(''); setTargetId('');
    if (!canRead) return;
    return userRepository.subscribeToProjectUsers(projectId, setUsers, () => setError('project_access.read_failed'), canManage);
  }, [projectId, user?.uid, canRead, canManage]);
  // Gate old snapshot state synchronously while a project/authority change settles.
  const members = canRead ? users.filter(member => member.assignedProjectIds.includes(projectId)) : [];
  const candidates = canManage ? users.filter(member => member.userId !== user?.uid && !member.assignedProjectIds.includes(projectId)) : [];
  const replace = async (userId: string, add: boolean) => {
    if (!canManage || pending || userId === user?.uid) return;
    setPending(true); setError('');
    try {
      const current = await userRepository.findById(userId);
      if (!current) throw { code: 'TARGET_USER_NOT_FOUND' };
      const ids = new Set(current.assignedProjectIds);
      if (add) ids.add(projectId); else ids.delete(projectId);
      await executeAdminAccountCommand(userId, { command: 'replaceAssignedProjects', assignedProjectIds: [...ids].sort() });
      // Both views receive the canonical users snapshot; no local membership write.
    } catch (error) { setError(adminErrorKey(error)); }
    finally { setPending(false); }
  };
  if (!canRead) return <p className="m-0 rounded-2xl border border-stone-800 bg-stone-950 p-4 text-sm text-stone-300">{t('project_access.read_only_admin')}</p>;
  return <section className="space-y-4 rounded-2xl border border-stone-800 bg-stone-950 p-4 text-sm text-stone-300 sm:p-5">
    <div className="space-y-1"><h3 className="m-0 text-base font-bold text-stone-50">{t('projects.batch4.project_user_access')}</h3>
    <p className="m-0 text-sm text-stone-400">{t('project_access.description')}</p></div>
    {error && <p role="alert" className="m-0 text-sm text-rose-300">{t(error)}</p>}
    <div className="overflow-hidden rounded-2xl border border-stone-800">
    <table className="block w-full text-start"><thead className="sr-only"><tr>
      <th>{t('other.labels.user_4')}</th><th>{t('admin_console.col_email')}</th>
      <th>{t('projects.batch4.system_role')}</th><th>{t('project_access.account_status')}</th>
      <th>{t('project_access.assignment')}</th><th>{t('project_access.effective_access')}</th>{canManage && <th />}
    </tr></thead><tbody className="block">{members.map(member => {
      const statusKey = `admin_console.status_${(member.status === 'PENDING_APPROVAL' || (!member.status && !member.isActive) ? 'pending' : (member.status || 'ACTIVE').toLowerCase())}`;
      const effective = hasEffectiveProjectAccess(member, projectId);
      return <tr key={member.userId} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-stone-800 px-3 py-2.5 last:border-b-0">
      <td className="min-w-0 flex-1 basis-56"><div className="truncate font-bold text-stone-50">{member.fullName}</div><div className="truncate text-xs text-stone-400"><span dir="ltr">{member.email}</span> · {t(`navigation.roles.${member.role.toLowerCase()}`)}</div></td>
      <td className="sr-only">{member.email}</td><td className="sr-only">{t(`navigation.roles.${member.role.toLowerCase()}`)}</td>
      <td className={effective ? 'sr-only' : 'text-xs font-semibold text-amber-300'}>{t(statusKey)}</td>
      <td className="sr-only">{t('project_access.assigned')}</td>
      <td className="shrink-0"><span className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${effective ? 'border-emerald-700 text-emerald-300' : 'border-stone-500 text-stone-300'}`}>{t(effective ? 'project_access.effective' : 'project_access.inactive')}</span></td>
      {canManage && member.userId !== user?.uid && <td className="shrink-0"><button className="inline-flex h-11 items-center whitespace-nowrap rounded-xl border border-stone-700 px-4 text-sm font-bold text-rose-300 hover:bg-stone-800 disabled:opacity-40" disabled={pending} onClick={() => void replace(member.userId, false)}>{t('project_access.remove')}</button></td>}
    </tr>;})}</tbody></table></div>
    {!members.length && <p className="m-0 rounded-xl border border-dashed border-stone-800 p-6 text-center text-sm text-stone-400">{t('project_access.empty')}</p>}
    {canManage && <div className="flex flex-col gap-2 sm:flex-row">
      <select className="h-12 w-full min-w-0 rounded-xl border border-stone-700 bg-stone-900 px-3 text-base text-stone-100 focus:border-amber-500 focus:outline-none sm:flex-1" aria-label={t('project_access.add')} value={targetId} onChange={event => setTargetId(event.target.value)} disabled={pending}>
        <option value="">{t('project_access.choose_user')}</option>
        {candidates.map(member => <option key={member.userId} value={member.userId}>{member.fullName} — {member.email}</option>)}
      </select>
      <button className="h-12 shrink-0 rounded-xl bg-amber-500 px-5 text-sm font-extrabold text-stone-950 hover:bg-amber-400 disabled:opacity-40" disabled={!targetId || pending} onClick={() => void replace(targetId, true)}>{t('project_access.add')}</button>
    </div>}
  </section>;
}
