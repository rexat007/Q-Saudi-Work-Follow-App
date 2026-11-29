import React, { useState } from 'react';
import { 
  Building2, 
  Boxes, 
  Scale, 
  FileText, 
  LayoutDashboard, 
  Sparkles, 
  ChevronRight, 
  ChevronLeft, 
  Plus, 
  Users, 
  FolderSync, 
  CircleDollarSign, 
  Truck, 
  ChevronDown, 
  Database, 
  Lock, 
  ShieldCheck,
  UserCheck
} from 'lucide-react';
import { NavTabId, navigationService } from '../../services/navigation.service';
import { UserRole } from '../../types/common';
import { ProjectEntity } from '../../types/entities';
import { useI18n } from '../../i18n';
import { useAuth } from '../../firebase/authContext';

interface SidebarProps {
  activeTab: NavTabId;
  onSelectTab: (tabId: NavTabId) => void;
  currentRole: UserRole;
  onChangeRole: (role: UserRole) => void;
  projects: ProjectEntity[];
  selectedProjectId: string;
  setSelectedProjectId: (id: string) => void;
  onOpenSystemTools: () => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  currentRole,
  onChangeRole,
  projects,
  selectedProjectId,
  setSelectedProjectId,
  onOpenSystemTools,
  isCollapsed,
  setIsCollapsed,
}) => {
  const { direction, t } = useI18n();
  const isRtl = direction === 'rtl';
  const { user, userProfile } = useAuth();
  const displayName = userProfile?.fullName || user?.displayName || t('auth.fallback.system_admin');

  const [isProjectsExpanded, setIsProjectsExpanded] = useState(true);

  const roleProfile = navigationService.getRoleProfile(currentRole);
  const authorizedPrimaryTabs = navigationService.getAuthorizedPrimaryTabs(currentRole);
  const authorizedTools = navigationService.getAuthorizedSystemTools(currentRole);

  const getTabIcon = (iconName: string, className = "w-4 h-4") => {
    switch (iconName) {
      case 'Scale': return <Scale className={`${className} text-amber-500`} />;
      case 'Building2': return <Building2 className={`${className} text-indigo-500`} />;
      case 'Boxes': return <Boxes className={`${className} text-amber-500`} />;
      case 'LayoutDashboard': return <LayoutDashboard className={`${className} text-emerald-500`} />;
      case 'FileText': return <FileText className={`${className} text-blue-500`} />;
      default: return <Boxes className={`${className} text-stone-500`} />;
    }
  };



  // Safe navigation switch
  const handleSelectTab = (tabId: NavTabId) => {
    onSelectTab(tabId);
  };

  const selectedProject = projects.find(p => p.projectId === selectedProjectId);

  return (
    <aside 
      id="main-sidebar"
      className={`hidden lg:flex flex-col bg-stone-950 border-white/10 shrink-0 select-none transition-all duration-300 z-20 ${
        isCollapsed ? 'w-20' : 'w-64'
      } ${
        isRtl ? 'border-l' : 'border-r'
      }`}
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Sidebar Header with branding & collapse toggle */}
      <div className="p-4 border-b border-white/10 flex items-center justify-between bg-stone-900">
        <div className={`flex items-center gap-2 overflow-hidden transition-all duration-300 ${isCollapsed ? 'opacity-0 w-0' : 'opacity-100 w-auto'}`}>
          <div className="w-8 h-8 bg-emerald-500 text-stone-950 flex items-center justify-center font-black font-display text-base shadow-md">
            Q
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-black font-display tracking-tight text-white uppercase truncate">Q-Saudi Core</h2>
            <span className="text-[9px] text-emerald-500 font-mono tracking-wider block">INDUSTRIAL_FSM</span>
          </div>
        </div>

        <button
          type="button"
          id="btn-sidebar-collapse"
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="p-1.5 hover:bg-white/5 text-white/50 hover:text-white rounded-lg transition-colors focus:outline-hidden"
          title={isCollapsed ? t('sidebar.expand') : t('sidebar.collapse')}
        >
          {isCollapsed ? (
            isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />
          ) : (
            isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Role Profile Switcher */}
      <div className={`p-3 border-b border-white/10 bg-stone-900 ${isCollapsed ? 'flex justify-center' : ''}`}>
        {isCollapsed ? (
          <div 
            className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shadow-xs ${roleProfile.badgeColor}`}
            title={`${currentRole}: ${displayName}`}
          >
            {currentRole.substring(0, 2)}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-white/40 flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>{t('sidebar.role_profile')}</span>
              </span>
              <span className={`text-[8px] font-mono font-bold px-1.5 py-0.2 rounded ${roleProfile.badgeColor}`}>
                {currentRole}
              </span>
            </div>
            <select
              id="sidebar-role-selector"
              value={currentRole}
              onChange={(e) => {
                const newRole = e.target.value as UserRole;
                onChangeRole(newRole);
              }}
              disabled={Boolean(user)}
              className="w-full bg-stone-950 border border-white/10 rounded px-2 py-1 text-[11px] font-bold font-mono text-white focus:outline-hidden focus:border-emerald-500 disabled:opacity-55 disabled:cursor-not-allowed"
            >
              <option value="SUPER_ADMIN">SUPER_ADMIN ({t('navigation.roles.super_admin_label')})</option>
              <option value="PROJECT_ADMIN">PROJECT_ADMIN ({t('navigation.roles.project_admin_label')})</option>
              <option value="SUPERVISOR">SUPERVISOR ({t('navigation.roles.supervisor_label')})</option>
              <option value="SITE_SUPERVISOR">SITE_SUPERVISOR ({t('navigation.roles.site_supervisor_label')})</option>
              <option value="DISPATCHER">DISPATCHER ({t('navigation.roles.dispatcher_label')})</option>
              <option value="SCALE_OPERATOR">SCALE_OPERATOR ({t('navigation.roles.scale_operator_label')})</option>
              <option value="FINANCE_AUDITOR">FINANCE_AUDITOR ({t('navigation.roles.finance_auditor_label')})</option>
              <option value="DRIVER">DRIVER ({t('navigation.roles.driver_label')})</option>
              <option value="VIEWER">VIEWER ({t('navigation.roles.viewer_label')})</option>
            </select>
            <div className="text-[10px] font-mono text-white/50 leading-snug truncate" title={displayName}>
              {displayName}
            </div>
          </div>
        )}
      </div>

      {/* Sidebar Navigation Items */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4 [scrollbar-width:thin]">
        {/* Navigation Core Tabs */}
        <div className="space-y-1">
          {!isCollapsed && (
            <div className="text-[9px] font-mono font-bold uppercase tracking-wider text-white/30 mb-2 px-2">
              {t('sidebar.operational_suite')}
            </div>
          )}

          {authorizedPrimaryTabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            const tabTitle = t(`navigation.tabs.${tab.id.toLowerCase()}`);
            const badgeText = tab.badgeAr ? t(`navigation.badges.${tab.id.toLowerCase()}`) : undefined;
            return (
              <button
                key={tab.id}
                id={`sidebar-tab-${tab.id.toLowerCase().replace(/_/g, '-')}`}
                onClick={() => handleSelectTab(tab.id)}
                className={`w-full flex items-center rounded-lg transition-all border font-mono group relative ${
                  isCollapsed ? 'justify-center p-2.5' : 'justify-between px-3 py-2 text-xs'
                } ${
                  isSelected
                    ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30 font-bold'
                    : 'bg-transparent text-white/60 hover:text-white border-transparent hover:bg-white/5'
                }`}
                title={isCollapsed ? tabTitle : undefined}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {getTabIcon(tab.icon, "w-4 h-4 shrink-0 transition-transform group-hover:scale-105")}
                  {!isCollapsed && <span className="truncate">{tabTitle}</span>}
                </div>

                {!isCollapsed && badgeText && (
                  <span className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold shrink-0 ${
                    isSelected ? 'bg-emerald-500 text-stone-950' : 'bg-white/10 text-white/60'
                  }`}>
                    {badgeText}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Project Centric Workspace Submenu Section */}
        {(currentRole === 'SUPER_ADMIN' || currentRole === 'PROJECT_ADMIN') && (
          <div className="pt-2 border-t border-white/5 space-y-1">
            {!isCollapsed && (
              <div className="flex items-center justify-between px-2 mb-2">
                <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-white/30">
                  {t('sidebar.project_workspace')}
                </span>
                <button
                  type="button"
                  id="sidebar-btn-project-expand"
                  onClick={() => setIsProjectsExpanded(!isProjectsExpanded)}
                  className="p-0.5 hover:bg-white/5 text-white/30 hover:text-white rounded transition-colors"
                  title={isProjectsExpanded ? t('sidebar.collapse_projects') : t('sidebar.expand_projects')}
                >
                  <ChevronDown className={`w-3.5 h-3.5 transform transition-transform duration-200 ${isProjectsExpanded ? 'rotate-180' : ''}`} />
                </button>
              </div>
            )}

            {isProjectsExpanded && !isCollapsed && (
              <div className="space-y-1 mb-2 px-1">
                {/* Create Project Fast Action */}
                <button
                  type="button"
                  id="sidebar-btn-create-project-wizard"
                  onClick={() => {
                    handleSelectTab('WIZARD');
                    setSelectedProjectId(''); // Reset project selection to trigger dashboard creation mode
                  }}
                  className="w-full flex items-center justify-start gap-2 p-2 rounded-lg bg-amber-600/10 hover:bg-amber-600/20 text-amber-500 text-[11px] font-bold border border-amber-600/20 transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>{t("navigation.labels.provision_new_project")}</span>
                </button>

                {/* Project selector dropdown/list */}
                {projects.length === 0 ? (
                  <div className="p-2 text-[10px] text-white/30 italic text-center">
                    {t('sidebar.no_projects_found')}
                  </div>
                ) : (
                  <div className="space-y-1.5 mt-2">
                    <label className="text-[9px] font-mono text-white/40 block px-1">
                      {t('sidebar.active_logistics_scope')}
                    </label>
                    <select
                      id="sidebar-project-quick-selector"
                      value={selectedProjectId}
                      onChange={(e) => {
                        setSelectedProjectId(e.target.value);
                        handleSelectTab('WIZARD'); // Go to project setup tab to view workspace
                      }}
                      className="w-full bg-stone-950 border border-white/10 rounded px-2 py-1.5 text-xs font-bold font-mono text-white focus:outline-hidden focus:border-emerald-500 mb-2"
                    >
                      <option value="" disabled>{t('sidebar.select_project')}</option>
                      {projects.map((p) => (
                        <option key={p.projectId} value={p.projectId}>
                          {p.nameAr} ({p.status})
                        </option>
                      ))}
                    </select>

                    {/* Active Selected Project Workspace Sub-Tree */}
                    {selectedProject && (
                      <div className="space-y-1 border-l border-white/10 pl-2 ml-1 rtl:border-l-0 rtl:border-r rtl:pl-0 rtl:pr-2 rtl:mr-1 rtl:ml-0 mt-2">
                        <div className="px-1.5 py-1 text-[10px] text-emerald-500 font-mono tracking-widest font-black uppercase truncate bg-emerald-500/5 border border-emerald-500/15 mb-1 text-center">
                          #{selectedProject.projectCode || selectedProject.projectId}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* System & Developer secondary tools section */}
        {authorizedTools.length > 0 && (
          <div className="pt-2 border-t border-white/5">
            <button
              type="button"
              id="sidebar-btn-system-tools"
              onClick={onOpenSystemTools}
              className={`w-full flex items-center rounded-lg bg-stone-900 border border-emerald-500/20 text-emerald-500 font-mono font-bold hover:bg-emerald-500/10 transition-colors ${
                isCollapsed ? 'justify-center p-2.5' : 'justify-between px-3 py-2 text-xs'
              }`}
              title={isCollapsed ? t('navigation.labels.system_tools') : undefined}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span>{t("navigation.labels.system_tools")}</span>}
              </div>
              {!isCollapsed && (
                <span className="px-1.5 py-0.2 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-500">
                  {authorizedTools.length}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Sidebar Footer */}
      {!isCollapsed && (
        <div className="p-3 border-t border-white/5 bg-stone-950 text-[10px] font-mono text-white/30 text-center">
          <div>SSOT_ACTIVE</div>
          <div className="text-[8px] text-white/20 mt-0.5">VITE_PROD_DEPLOYED</div>
        </div>
      )}
    </aside>
  );
};
