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
  const cell = 'md:px-3 md:py-3';
  const lbl = (key: string) => <span className="block text-xs text-stone-500 md:hidden">{t(key)}</span>;
  return <section className="space-y-4 rounded-2xl border border-stone-800 bg-stone-950 p-4 text-sm text-stone-300 sm:p-5">
    <div className="space-y-1"><h3 className="m-0 text-base font-bold text-stone-50">{t('projects.batch4.project_user_access')}</h3>
    <p className="m-0 text-sm text-stone-400">{t('project_access.description')}</p></div>
    {error && <p role="alert" className="m-0 text-sm text-rose-300">{t(error)}</p>}
    <div className="md:overflow-x-auto md:rounded-2xl md:border md:border-stone-800">
    <table className="block w-full text-start md:table"><thead className="hidden bg-stone-900 text-xs text-stone-400 md:table-header-group"><tr className="[&>th]:px-3 [&>th]:py-2.5 [&>th]:text-start [&>th]:font-semibold">
      <th>{t('other.labels.user_4')}</th><th>{t('admin_console.col_email')}</th>
      <th>{t('projects.batch4.system_role')}</th><th>{t('project_access.account_status')}</th>
      <th>{t('project_access.assignment')}</th><th>{t('project_access.effective_access')}</th>{canManage && <th />}
    </tr></thead><tbody className="flex flex-col gap-3 md:table-row-group">{members.map(member => <tr key={member.userId} className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-2xl border border-stone-800 bg-stone-900 p-3 md:table-row md:rounded-none md:border-x-0 md:border-b-0 md:bg-transparent md:p-0">
      <td className={`col-span-2 text-base font-bold text-stone-50 md:text-sm ${cell}`}>{member.fullName}</td><td dir="ltr" className={`col-span-2 truncate text-start text-stone-300 ${cell}`}>{member.email}</td><td className={cell}>{lbl('projects.batch4.system_role')}{t(`navigation.roles.${member.role.toLowerCase()}`)}</td>
      <td className={cell}>{lbl('project_access.account_status')}{t(`admin_console.status_${(member.status === 'PENDING_APPROVAL' || (!member.status && !member.isActive) ? 'pending' : (member.status || 'ACTIVE').toLowerCase())}`)}</td>
      <td className={cell}>{lbl('project_access.assignment')}{t('project_access.assigned')}</td>
      <td className={cell}>{lbl('project_access.effective_access')}{t(hasEffectiveProjectAccess(member, projectId) ? 'project_access.effective' : 'project_access.inactive')}</td>
      {canManage && member.userId !== user?.uid && <td className={`col-span-2 ${cell}`}><button className="inline-flex h-11 items-center rounded-xl border border-stone-700 px-4 text-sm font-bold text-rose-300 hover:bg-stone-800 disabled:opacity-40" disabled={pending} onClick={() => void replace(member.userId, false)}>{t('project_access.remove')}</button></td>}
    </tr>)}</tbody></table></div>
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
