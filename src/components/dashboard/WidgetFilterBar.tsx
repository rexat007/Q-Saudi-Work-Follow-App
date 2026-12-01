import React from 'react';
import { Filter, RotateCcw, Building2, Calendar, Truck, Layers, Calculator } from 'lucide-react';
import { DashboardFilterParams, UserSecurityProfile } from '../../types/dashboard';
import { ProjectEntity } from '../../types/entities';
import { useI18n } from '../../i18n';

interface WidgetFilterBarProps {
  filters: DashboardFilterParams;
  onFilterChange: (newFilters: DashboardFilterParams) => void;
  authorizedProjects: ProjectEntity[];
  userProfile: UserSecurityProfile;
  carriersList?: Array<{ carrierId: string; companyNameAr?: string; name?: string; projectId?: string }>;
  materialsList?: Array<{ materialId: string; nameAr?: string; name?: string; code?: string; projectId?: string }>;
  isCustomized?: boolean;
  onResetToGlobal?: () => void;
  compact?: boolean;
}

export const WidgetFilterBar: React.FC<WidgetFilterBarProps> = ({
  filters,
  onFilterChange,
  authorizedProjects,
  userProfile,
  carriersList = [],
  materialsList = [],
  isCustomized = false,
  onResetToGlobal,
  compact = true,
}) => {
  const { t: translate } = useI18n();

  const filteredCarriers = React.useMemo(() => {
    if (filters.projectId === 'ALL') return carriersList;
    return carriersList.filter(c => c.projectId === filters.projectId || !c.projectId);
  }, [carriersList, filters.projectId]);

  const filteredMaterials = React.useMemo(() => {
    if (filters.projectId === 'ALL') return materialsList;
    return materialsList.filter(m => m.projectId === filters.projectId || !m.projectId);
  }, [materialsList, filters.projectId]);

  const handleChange = (key: keyof DashboardFilterParams, value: any) => {
    onFilterChange({
      ...filters,
      [key]: value,
    });
  };

  return (
    <div className={`rounded-xl border p-3 transition-all ${
      isCustomized 
        ? 'bg-amber-500/5 border-amber-500/40' 
        : 'bg-stone-950/60 border-stone-800'
    }`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-2 border-b border-stone-800 text-xs">
        <div className="flex items-center gap-1.5 font-bold text-stone-200">
          <Filter className="w-3.5 h-3.5 text-stone-400" />
          <span>{translate("dashboard.labels.txt_19e345")}</span>
          {isCustomized && (
            <span className="text-[10px] bg-amber-500/20 text-amber-300 px-1.5 py-0.2 rounded font-mono font-bold">
              {translate("dashboard.labels.txt_5b4092")}</span>
          )}
        </div>

        {isCustomized && onResetToGlobal && (
          <button
            onClick={onResetToGlobal}
            className="flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-300 font-bold underline cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{translate("dashboard.labels.txt_3563c6")}</span>
          </button>
        )}
      </div>

      <div className={`grid gap-2 text-xs ${compact ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5' : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-5'}`}>
        {/* 1. Project Filter (Strictly limited to authorized projects) */}
        <div>
          <label className="block text-[10px] font-bold text-stone-400 mb-0.5 flex items-center gap-1">
            <Building2 className="w-2.5 h-2.5" />
            <span>{translate("dashboard.labels.project")}</span>
          </label>
          <select
            value={filters.projectId}
            onChange={(e) => handleChange('projectId', e.target.value)}
            className="w-full bg-stone-900 border border-stone-800 rounded-lg px-2 py-1 text-xs text-stone-100 focus:border-amber-500 outline-none"
          >
            {!userProfile.isRestricted && (
              <option value="ALL">{translate("dashboard.labels.projects_7")}</option>
            )}
            {authorizedProjects.map((p) => (
              <option key={p.projectId} value={p.projectId}>
                {p.nameAr}
              </option>
            ))}
          </select>
        </div>

        {/* 2. Date Filter */}
        <div>
          <label className="block text-[10px] font-bold text-stone-400 mb-0.5 flex items-center gap-1">
            <Calendar className="w-2.5 h-2.5" />
            <span>{translate("dashboard.labels.shift_date")}</span>
          </label>
          <input
            type="date"
            value={filters.shiftDateFrom}
            onChange={(e) => handleChange('shiftDateFrom', e.target.value)}
            className="w-full bg-stone-900 border border-stone-800 rounded-lg px-2 py-1 text-xs text-stone-100 focus:border-amber-500 outline-none"
          />
        </div>

        {/* 3. Carrier Filter */}
        <div>
          <label className="block text-[10px] font-bold text-stone-400 mb-0.5 flex items-center gap-1">
            <Truck className="w-2.5 h-2.5" />
            <span>{translate("entityResolution.labels.carrier_3")}</span>
          </label>
          <select
            value={filters.carrierId}
            onChange={(e) => handleChange('carrierId', e.target.value)}
            className="w-full bg-stone-900 border border-stone-800 rounded-lg px-2 py-1 text-xs text-stone-100 focus:border-amber-500 outline-none"
          >
            <option value="ALL">{translate("dashboard.labels.txt_553cd5")}</option>
            {filteredCarriers.map((c) => (
              <option key={c.carrierId} value={c.carrierId}>
                {c.companyNameAr || c.name}
              </option>
            ))}
          </select>
        </div>

        {/* 4. Material Filter */}
        <div>
          <label className="block text-[10px] font-bold text-stone-400 mb-0.5 flex items-center gap-1">
            <Layers className="w-2.5 h-2.5" />
            <span>{translate("legacyMigration.labels.material_2")}</span>
          </label>
          <select
            value={filters.materialId}
            onChange={(e) => handleChange('materialId', e.target.value)}
            className="w-full bg-stone-900 border border-stone-800 rounded-lg px-2 py-1 text-xs text-stone-100 focus:border-amber-500 outline-none"
          >
            <option value="ALL">{translate("dashboard.labels.materials_2")}</option>
            {filteredMaterials.map((m) => (
              <option key={m.materialId} value={m.materialId}>
                {m.nameAr || m.name}
              </option>
            ))}
          </select>
        </div>

        {/* 5. Pricing Type Filter */}
        <div>
          <label className="block text-[10px] font-bold text-stone-400 mb-0.5 flex items-center gap-1">
            <Calculator className="w-2.5 h-2.5" />
            <span>{translate("dashboard.labels.pricing_2")}</span>
          </label>
          <select
            value={filters.pricingType}
            onChange={(e) => handleChange('pricingType', e.target.value)}
            className="w-full bg-stone-900 border border-stone-800 rounded-lg px-2 py-1 text-xs text-stone-100 focus:border-amber-500 outline-none"
          >
            <option value="ALL">{translate("dashboard.labels.txt_6f8552")}</option>
            <option value="PER_TRIP">{translate("dashboard.labels.txt_176fe6")}</option>
            <option value="PER_TON">{translate("dashboard.labels.per_metric_ton")}</option>
          </select>
        </div>
      </div>
    </div>
  );
};
