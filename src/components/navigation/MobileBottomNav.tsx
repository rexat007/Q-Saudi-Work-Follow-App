import React from 'react';
import { Boxes, Building2, FileText, LayoutDashboard, Menu, Scale } from 'lucide-react';
import { NavTabId, navigationService } from '../../services/navigation.service';
import { UserRole } from '../../types/common';
import { useI18n } from '../../i18n';
import { cx } from '../common/ui';

const ICONS: Record<string, React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }>> = {
  Scale, Building2, Boxes, LayoutDashboard, FileText,
};

interface MobileBottomNavProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  currentRole: UserRole;
  onOpenMore: () => void;
}

/** Phone/tablet bottom bar: the role's primary tabs (max 4) + "More" (opens the drawer). */
export function MobileBottomNav({ activeTab, onSelectTab, currentRole, onOpenMore }: MobileBottomNavProps) {
  const { t } = useI18n();
  const tabs = navigationService.getAuthorizedPrimaryTabs(currentRole).slice(0, 4);
  const item = 'flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500';
  return (
    <nav
      id="mobile-bottom-nav"
      aria-label={t('navigation.bottom.label')}
      className="sticky bottom-0 z-30 grid border-t border-stone-800 bg-stone-900 pb-[env(safe-area-inset-bottom)] lg:hidden"
      style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}
    >
      {tabs.map(tab => {
        const Icon = ICONS[tab.icon] ?? Boxes;
        const selected = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            id={`bottom-tab-${tab.id.toLowerCase().replace(/_/g, '-')}`}
            aria-current={selected ? 'page' : undefined}
            onClick={() => onSelectTab(tab.id)}
            className={cx(item, selected ? 'text-amber-400' : 'text-stone-400 hover:text-stone-200')}
          >
            <Icon size={22} aria-hidden={true} />
            <span className="max-w-full truncate px-1">{t(`navigation.short.${tab.id.toLowerCase()}`)}</span>
          </button>
        );
      })}
      <button type="button" id="bottom-tab-more" onClick={onOpenMore} className={cx(item, 'text-stone-400 hover:text-stone-200')}>
        <Menu size={22} aria-hidden={true} />
        <span>{t('navigation.bottom.more')}</span>
      </button>
    </nav>
  );
}
