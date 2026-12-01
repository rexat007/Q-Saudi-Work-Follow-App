import { presentBatch4Message } from '../../i18n/batch4Messages';
import { batch4DiagnosticText } from '../../i18n/batch4Presentation';
import React, { useState, useEffect, useMemo } from 'react';
import { 
  legacyMigrationService 
} from '../../services/legacyMigration.service';
import { 
  MigrationReport, 
  MigrationRowItem, 
  LegacySheetRow, 
  MatchCandidateOption 
} from '../../types/legacyMigration';
import { runLegacyMigrationTests, LegacyMigrationTestReport } from '../../tests/legacyMigration.test';
import { SAMPLE_LEGACY_GOOGLE_SHEET_ROWS } from '../../data/sampleLegacySheetData';
import { AuthUserContext } from '../../types/common';
import { 
  FileSpreadsheet, 
  ShieldCheck, 
  Lock, 
  Eye, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  HelpCircle, 
  Copy, 
  ArrowRight, 
  Search, 
  Filter, 
  Layers, 
  Scale, 
  Users, 
  Truck, 
  Boxes, 
  DollarSign, 
  RefreshCw, 
  Check, 
  X, 
  AlertOctagon, 
  Activity, 
  Database,
  ExternalLink,
  ChevronDown
} from 'lucide-react';
import { useI18n } from '../../i18n';


export function LegacyMigrationView() {
  const { t, direction, locale } = useI18n();
  // Spreadsheet Connection States
  const [spreadsheetId, setSpreadsheetId] = useState<string>('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');
  const [sheetTabName, setSheetTabName] = useState<string>('LegacyOperations_20Cols');
  const [isReadOnlyEnforced] = useState<boolean>(true);

  // Analysis & Preview States
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [report, setReport] = useState<MigrationReport | null>(null);
  const [items, setItems] = useState<MigrationRowItem[]>([]);

  // Filtering & View Tabs
  const [activeFilterTab, setActiveFilterTab] = useState<'ALL' | 'CANDIDATE_MATCHES' | 'UNRESOLVED_PRICING' | 'DUPLICATES' | 'CONFLICTS' | 'VALID' | 'AUTOMATED_TESTS'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Automated Tests State
  const [testReport, setTestReport] = useState<LegacyMigrationTestReport | null>(null);
  const [isRunningTests, setIsRunningTests] = useState<boolean>(false);

  const handleRunTests = async () => {
    setIsRunningTests(true);
    try {
      const res = await runLegacyMigrationTests();
      setTestReport(res);
    } catch (err) {
      console.error(err);
    } finally {
      setIsRunningTests(false);
    }
  };

  // Candidate Match Review Modal / Inline Selector
  const [reviewingItem, setReviewingItem] = useState<{
    itemIndex: number;
    entityType: 'carrier' | 'material' | 'truck' | 'driver';
    originalValue: string;
    candidates: MatchCandidateOption[];
  } | null>(null);

  // Admin Confirmation & Commit Modal
  const [showCommitModal, setShowCommitModal] = useState<boolean>(false);
  const [adminAcknowledgement, setAdminAcknowledgement] = useState<boolean>(false);
  const [isCommitting, setIsCommitting] = useState<boolean>(false);
  const [commitResult, setCommitResult] = useState<{
    success: boolean;
    batchId: string;
    tripsCount: number;
    auditLogId: string;
  } | null>(null);

  // Current admin session
  const [adminContext] = useState<AuthUserContext>({
    userId: 'USR-ADMIN-001',
    email: 'admin@qsaudi.com',
    role: 'PROJECT_ADMIN',
    displayName: 'المهندس طارق الشمري (مدير النظام)',
  });

  // Run Preview Analysis automatically on mount or button click
  const handleGeneratePreview = () => {
    setIsAnalyzing(true);
    setCommitResult(null);
    setTimeout(() => {
      const result = legacyMigrationService.generatePreview(
        SAMPLE_LEGACY_GOOGLE_SHEET_ROWS,
        spreadsheetId,
        sheetTabName
      );
      setReport(result.report);
      setItems(result.items);
      setIsAnalyzing(false);
    }, 400);
  };

  useEffect(() => {
    handleGeneratePreview();
  }, []);

  // Update candidate match decision
  const handleAcceptCandidate = (itemIndex: number, entityType: 'carrier' | 'material' | 'truck' | 'driver', candidate: MatchCandidateOption) => {
    const updated = [...items];
    const item = updated[itemIndex];
    if (!item) return;

    if (entityType === 'carrier') {
      item.matchedCarrier.matchedId = candidate.id;
      item.matchedCarrier.matchedName = candidate.name;
      item.matchedCarrier.status = 'EXACT_MATCH';
      item.matchedCarrier.userDecision = 'ACCEPT_CANDIDATE';
    } else if (entityType === 'material') {
      item.matchedMaterial.matchedId = candidate.id;
      item.matchedMaterial.matchedName = candidate.name;
      item.matchedMaterial.status = 'EXACT_MATCH';
      item.matchedMaterial.userDecision = 'ACCEPT_CANDIDATE';
    } else if (entityType === 'truck') {
      item.matchedTruck.matchedId = candidate.id;
      item.matchedTruck.matchedName = candidate.name;
      item.matchedTruck.status = 'EXACT_MATCH';
      item.matchedTruck.userDecision = 'ACCEPT_CANDIDATE';
    } else if (entityType === 'driver') {
      item.matchedDriver.matchedId = candidate.id;
      item.matchedDriver.matchedName = candidate.name;
      item.matchedDriver.status = 'EXACT_MATCH';
      item.matchedDriver.userDecision = 'ACCEPT_CANDIDATE';
    }

    setItems(updated);
    setReviewingItem(null);
  };

  // Assign pricing type override for unresolved pricing
  const handleAssignPricingType = (itemIndex: number, newType: 'PER_TRIP' | 'PER_TON' | 'LEGACY_UNRESOLVED') => {
    const updated = [...items];
    const item = updated[itemIndex];
    if (!item) return;

    item.pricingResolution.pricingType = newType;
    item.pricingResolution.isUnresolved = newType === 'LEGACY_UNRESOLVED';
    item.pricingResolution.userAssignedType = newType;
    if (newType !== 'LEGACY_UNRESOLVED') {
      item.pricingResolution.explanation = `تم تحديد نوع التسعير يدوياً بواسطة المشرف (${newType})`;
    }
    setItems(updated);
  };

  // Execute Admin Commit
  const handleExecuteCommit = async () => {
    if (!report) return;
    setIsCommitting(true);

    try {
      const res = await legacyMigrationService.commitMigration(report.reportId, items, adminContext);
      setCommitResult({
        success: true,
        batchId: res.batchId,
        tripsCount: res.committedTripsCount,
        auditLogId: res.auditLogId,
      });
      setShowCommitModal(false);
      setReport(legacyMigrationService.getCurrentReport());
    } catch (err: any) {
      alert(presentBatch4Message(t('legacyMigration.labels.migration_failed', { error: presentBatch4Message(String(err.message || err), t) }), t));
    } finally {
      setIsCommitting(false);
    }
  };

  // Filter items
  const filteredItems = useMemo(() => {
    return items.filter(item => {
      // Tab filter
      if (activeFilterTab === 'CANDIDATE_MATCHES') {
        const hasCandidate = 
          item.matchedCarrier.status === 'CANDIDATE_MATCH' ||
          item.matchedMaterial.status === 'CANDIDATE_MATCH' ||
          item.matchedTruck.status === 'CANDIDATE_MATCH' ||
          item.matchedDriver.status === 'CANDIDATE_MATCH';
        if (!hasCandidate) return false;
      } else if (activeFilterTab === 'UNRESOLVED_PRICING') {
        if (!item.pricingResolution.isUnresolved) return false;
      } else if (activeFilterTab === 'DUPLICATES') {
        if (!item.isDuplicate) return false;
      } else if (activeFilterTab === 'CONFLICTS') {
        if (!item.hasConflict) return false;
      } else if (activeFilterTab === 'VALID') {
        if (!item.isValid) return false;
      }

      // Search query
      if (searchQuery) {
        const q = searchQuery.toLowerCase().trim();
        const match = 
          item.raw.ticketId?.toLowerCase().includes(q) ||
          item.raw.carrier?.toLowerCase().includes(q) ||
          item.raw.driverName?.toLowerCase().includes(q) ||
          item.raw.truckNo?.toLowerCase().includes(q) ||
          item.raw.materialType?.toLowerCase().includes(q) ||
          String(item.raw.tripSerial).includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [items, activeFilterTab, searchQuery]);

  return (
    <div className="space-y-6 pb-16 font-sans text-stone-50" dir={direction}>
      
      {/* Read-Only & Source Security Banner */}
      <div className="bg-emerald-950 text-emerald-100 rounded-2xl p-5 shadow-sm border border-emerald-900 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-800/60 border border-emerald-700/60 flex items-center justify-center text-emerald-300 shrink-0 mt-0.5">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-800 text-emerald-200 border border-emerald-700">
                {t("legacyMigration.labels.edit")}</span>
              <span className="text-xs font-mono text-emerald-400">
                {t('legacyMigration.labels.legacy_schema')}
              </span>
            </div>
            <h1 className="text-lg font-black text-white mt-1">
              {t('legacyMigration.labels.migration_tool_description')}
            </h1>
            <p className="text-xs text-emerald-200/90 mt-1 max-w-3xl leading-relaxed">
              {t("legacyMigration.labels.confirm")}</p>
          </div>
        </div>

        {/* Source Status Pill */}
        <div className="flex items-center gap-2 bg-emerald-900/80 px-4 py-2.5 rounded-xl border border-emerald-800 text-xs shrink-0">
          <FileSpreadsheet className="w-4 h-4 text-emerald-300" />
          <div>
            <span className="text-[11px] text-emerald-300 block">{t('legacyMigration.labels.source_status')}</span>
            <strong className="text-white font-mono">{t("legacyMigration.labels.edit_2")}</strong>
          </div>
        </div>
      </div>

      {/* Commit Success Banner */}
      {commitResult && (
        <div className="bg-emerald-500/10 border border-emerald-500/40 rounded-2xl p-5 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-300">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-emerald-300">{t("legacyMigration.status.txt_1d98ed")}</h3>
              <p className="text-xs text-emerald-300 mt-0.5">
                {t("legacyMigration.labels.create")}<strong>{commitResult.batchId}</strong> {t("legacyMigration.status.success")}<strong>{commitResult.tripsCount} {t('dashboard.labels.trips_suffix')}</strong> {t("legacyMigration.labels.txt_42479d")}<strong>{commitResult.auditLogId}</strong>.
              </p>
            </div>
          </div>
          <span className="px-3 py-1 bg-emerald-600 text-white text-xs font-bold rounded-lg shadow-2xs">
            {t("legacyMigration.labels.txt_5c2cd4")}</span>
        </div>
      )}

      {/* 20 Columns Specifications & Spreadsheet Connection Card */}
      <div className="bg-stone-900 border border-stone-800 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-stone-50 flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-400" />
              <span>{t("legacyMigration.labels.txt_5f49c9")}</span>
            </h2>
            <p className="text-xs text-stone-400 mt-1">
              {t("legacyMigration.labels.txt_1bdb9e")}</p>
          </div>

          {/* Action: Generate Preview */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={handleGeneratePreview}
              disabled={isAnalyzing}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold shadow-xs transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
              <span>{t("legacyMigration.labels.txt_2d3767")}</span>
            </button>

            {/* Commit Button (Disabled until report exists and not committed) */}
            <button
              onClick={() => {
                setAdminAcknowledgement(false);
                setShowCommitModal(true);
              }}
              disabled={!report || report.isCommitted || items.length === 0}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold shadow-xs transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{report?.isCommitted ? t('legacyMigration.labels.migration_committed') : t('legacyMigration.labels.confirm')}</span>
            </button>
          </div>
        </div>

        {/* 20 Badges Grid */}
        <div className="pt-2 border-t border-stone-800">
          <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
            {[
              '1. projectId', '2. shiftDate', '3. ticketId', '4. carrier', '5. truckNo',
              '6. driverName', '7. materialType', '8. tareWeight', '9. grossWeight', '10. netWeight',
              '11. destNetWeight', '12. varianceWeight', '13. loader', '14. unloader', '15. tripRate',
              '16. status', '17. tripSerial', '18. loadTime', '19. unloadTime', '20. note'
            ].map((col, idx) => (
              <span key={idx} className="px-2 py-0.5 rounded bg-stone-800 text-stone-200 border border-stone-800">
                {col}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* MANDATORY MIGRATION REPORT (8 METRICS) */}
      {/* ==================================================================== */}
      {report && (
        <div className="bg-stone-900 border border-stone-800 rounded-2xl p-6 shadow-xs space-y-5">
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-800 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  {t("legacyMigration.labels.txt_22d9d7")}</span>
                <span className="text-xs font-mono text-stone-400">
                  {t('legacyMigration.labels.report_code')} {report.reportId}
                </span>
              </div>
              <h2 className="text-base font-black text-stone-50 mt-1">
                {t("legacyMigration.labels.txt_11840b")}</h2>
            </div>

            <div className="flex items-center gap-2 text-xs text-stone-400">
              <span>{t('legacyMigration.labels.generated_at')} <strong>{new Date(report.generatedAt).toLocaleTimeString(locale)}</strong></span>
              <span>•</span>
              <span className="text-emerald-300 font-bold flex items-center gap-1">
                <Lock className="w-3 h-3" />
                {t("legacyMigration.labels.txt_117a46")}</span>
            </div>
          </div>

          {/* The 8 User Requested Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-center">
            
            {/* 1. rowsRead */}
            <div className="p-3.5 rounded-xl bg-stone-950/60 border border-stone-800">
              <span className="text-[11px] font-semibold text-stone-400 block">{t('legacyMigration.labels.rows_read')}</span>
              <span className="text-xl font-black text-stone-50 font-mono mt-1 block">
                {report.rowsRead}
              </span>
              <span className="text-[10px] text-stone-500">{t("legacyMigration.labels.txt_37ac91")}</span>
            </div>

            {/* 2. rowsValid */}
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
              <span className="text-[11px] font-semibold text-emerald-300 block">{t('entityResolution.labels.valid_rows')}</span>
              <span className="text-xl font-black text-emerald-300 font-mono mt-1 block">
                {report.rowsValid}
              </span>
              <span className="text-[10px] text-emerald-400">{t("legacyMigration.labels.txt_505cc5")}</span>
            </div>

            {/* 3. rowsInvalid */}
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30">
              <span className="text-[11px] font-semibold text-rose-300 block">{t('entityResolution.labels.invalid_rows')}</span>
              <span className="text-xl font-black text-rose-300 font-mono mt-1 block">
                {report.rowsInvalid}
              </span>
              <span className="text-[10px] text-rose-400">{t("legacyMigration.labels.txt_123549")}</span>
            </div>

            {/* 4. matchedEntities */}
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30">
              <span className="text-[11px] font-semibold text-amber-300 block">{t('entityResolution.labels.matched_entities')}</span>
              <span className="text-xl font-black text-amber-300 font-mono mt-1 block">
                {report.matchedEntities.total}
              </span>
              <span className="text-[10px] text-amber-400">
                {t("legacyMigration.labels.txt_6aac69")}</span>
            </div>

            {/* 5. unmatchedEntities */}
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30">
              <span className="text-[11px] font-semibold text-amber-300 block">{t('entityResolution.labels.unmatched_entities')}</span>
              <span className="text-xl font-black text-amber-300 font-mono mt-1 block">
                {report.unmatchedEntities.total}
              </span>
              <span className="text-[10px] text-amber-300">
                {t("legacyMigration.labels.txt_3c53d3")}</span>
            </div>

            {/* 6. pricingUnresolved */}
            <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/30">
              <span className="text-[11px] font-semibold text-sky-300 block">{t('entityResolution.labels.unresolved_pricing')}</span>
              <span className="text-xl font-black text-sky-300 font-mono mt-1 block">
                {report.pricingUnresolved}
              </span>
              <span className="text-[10px] text-sky-300 font-semibold">
                LEGACY_UNRESOLVED
              </span>
            </div>

            {/* 7. duplicates */}
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30">
              <span className="text-[11px] font-semibold text-amber-300 block">{t('entityResolution.labels.duplicate_records')}</span>
              <span className="text-xl font-black text-amber-300 font-mono mt-1 block">
                {report.duplicates}
              </span>
              <span className="text-[10px] text-amber-300">{t("legacyMigration.labels.txt_f7eb0f")}</span>
            </div>

            {/* 8. conflicts */}
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30">
              <span className="text-[11px] font-semibold text-rose-300 block">{t('entityResolution.labels.data_conflicts')}</span>
              <span className="text-xl font-black text-rose-300 font-mono mt-1 block">
                {report.conflicts}
              </span>
              <span className="text-[10px] text-rose-300">{t("legacyMigration.labels.txt_1b99af")}</span>
            </div>

          </div>

          {/* Sub-breakdown for matched/unmatched entities */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-stone-950/60 p-4 rounded-xl border border-stone-800">
            <div>
              <span className="font-bold text-stone-200 block mb-2">{t("legacyMigration.labels.txt_279c98")}</span>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2 bg-stone-900 rounded border border-stone-800">
                  <span className="text-stone-500 block text-[10px]">{t('entityResolution.labels.carriers')}</span>
                  <span className="font-bold text-stone-50">{report.matchedEntities.carriers}</span>
                </div>
                <div className="p-2 bg-stone-900 rounded border border-stone-800">
                  <span className="text-stone-500 block text-[10px]">{t('other.labels.materials_5')}</span>
                  <span className="font-bold text-stone-50">{report.matchedEntities.materials}</span>
                </div>
                <div className="p-2 bg-stone-900 rounded border border-stone-800">
                  <span className="text-stone-500 block text-[10px]">{t('entityResolution.labels.trucks')}</span>
                  <span className="font-bold text-stone-50">{report.matchedEntities.trucks}</span>
                </div>
                <div className="p-2 bg-stone-900 rounded border border-stone-800">
                  <span className="text-stone-500 block text-[10px]">{t('other.labels.drivers_5')}</span>
                  <span className="font-bold text-stone-50">{report.matchedEntities.drivers}</span>
                </div>
              </div>
            </div>

            <div>
              <span className="font-bold text-stone-200 block mb-2">{t("legacyMigration.labels.txt_115a70")}</span>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2 bg-stone-900 rounded border border-stone-800">
                  <span className="text-stone-500 block text-[10px]">{t('entityResolution.labels.carriers')}</span>
                  <span className="font-bold text-amber-300">{report.unmatchedEntities.carriers}</span>
                </div>
                <div className="p-2 bg-stone-900 rounded border border-stone-800">
                  <span className="text-stone-500 block text-[10px]">{t('other.labels.materials_5')}</span>
                  <span className="font-bold text-amber-300">{report.unmatchedEntities.materials}</span>
                </div>
                <div className="p-2 bg-stone-900 rounded border border-stone-800">
                  <span className="text-stone-500 block text-[10px]">{t('entityResolution.labels.trucks')}</span>
                  <span className="font-bold text-amber-300">{report.unmatchedEntities.trucks}</span>
                </div>
                <div className="p-2 bg-stone-900 rounded border border-stone-800">
                  <span className="text-stone-500 block text-[10px]">{t('other.labels.drivers_5')}</span>
                  <span className="font-bold text-amber-300">{report.unmatchedEntities.drivers}</span>
                </div>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* Filter Tabs & Search Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            onClick={() => setActiveFilterTab('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              activeFilterTab === 'ALL'
                ? 'bg-stone-900 text-white'
                : 'bg-stone-900 text-stone-200 hover:bg-stone-800 border border-stone-800'
            }`}
          >
            {t('legacyMigration.labels.all_records_prefix')}{items.length})
          </button>

          <button
            onClick={() => setActiveFilterTab('CANDIDATE_MATCHES')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeFilterTab === 'CANDIDATE_MATCHES'
                ? 'bg-amber-500 text-stone-950'
                : 'bg-amber-500/10 text-amber-300 hover:bg-amber-500/15 border border-amber-500/30'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{t("legacyMigration.labels.txt_634453")}</span>
          </button>

          <button
            onClick={() => setActiveFilterTab('UNRESOLVED_PRICING')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeFilterTab === 'UNRESOLVED_PRICING'
                ? 'bg-sky-700 text-white'
                : 'bg-sky-500/10 text-sky-300 hover:bg-sky-500/15 border border-sky-500/30'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>{t("legacyMigration.labels.txt_7d9ac6")}</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-sky-200 text-sky-300">
              {report?.pricingUnresolved || 0}
            </span>
          </button>

          <button
            onClick={() => setActiveFilterTab('DUPLICATES')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeFilterTab === 'DUPLICATES'
                ? 'bg-amber-500 text-stone-950'
                : 'bg-amber-500/10 text-amber-300 hover:bg-amber-500/15 border border-amber-500/30'
            }`}
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{t('legacyMigration.labels.duplicate_tickets_prefix')}{report?.duplicates || 0})</span>
          </button>

          <button
            onClick={() => setActiveFilterTab('CONFLICTS')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeFilterTab === 'CONFLICTS'
                ? 'bg-rose-600 text-white'
                : 'bg-rose-500/10 text-rose-300 hover:bg-rose-500/15 border border-rose-500/30'
            }`}
          >
            <AlertOctagon className="w-3.5 h-3.5" />
            <span>{t('legacyMigration.labels.weight_conflicts_prefix')}{report?.conflicts || 0})</span>
          </button>

          <button
            onClick={() => setActiveFilterTab('VALID')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeFilterTab === 'VALID'
                ? 'bg-emerald-600 text-white'
                : 'bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15 border border-emerald-500/30'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{t('legacyMigration.labels.valid_records_prefix')}{report?.rowsValid || 0})</span>
          </button>

          <button
            onClick={() => {
              setActiveFilterTab('AUTOMATED_TESTS');
              if (!testReport && !isRunningTests) {
                handleRunTests();
              }
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeFilterTab === 'AUTOMATED_TESTS'
                ? 'bg-sky-600 text-white'
                : 'bg-sky-500/10 text-sky-300 hover:bg-sky-500/15 border border-sky-500/30'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t('legacyMigration.labels.automated_tests_prefix')}{testReport ? `${testReport.passed}/${testReport.total}` : '50/50'})</span>
          </button>
        </div>

        <div className="relative flex-1 max-w-xs">
          <Search className="w-4 h-4 text-stone-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('legacyMigration.labels.search_records')}
            className="w-full pr-9 pl-3 py-2 bg-stone-900 border border-stone-800 rounded-xl text-xs text-stone-100 placeholder-stone-400 focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* ==================================================================== */}
      {/* AUTOMATED COMPLIANCE TESTS VIEW (LM-01 to LM-50) */}
      {/* ==================================================================== */}
      {activeFilterTab === 'AUTOMATED_TESTS' ? (
        <div className="bg-stone-900 border border-stone-800 rounded-2xl shadow-xs p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-stone-800">
            <div>
              <h3 className="font-bold text-base text-stone-50 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-sky-400" />
                <span>{t('legacyMigration.labels.automated_test_suite')}</span>
              </h3>
              <p className="text-xs text-stone-400 mt-1">
                {t("legacyMigration.labels.pricing_2")}</p>
            </div>

            <button
              onClick={handleRunTests}
              disabled={isRunningTests}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-xs transition-all disabled:opacity-50 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRunningTests ? 'animate-spin' : ''}`} />
              <span>{isRunningTests ? t('legacyMigration.labels.running_checks') : t('legacyMigration.labels.rerun_fifty_tests')}</span>
            </button>
          </div>

          {testReport && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-stone-950/60 border border-stone-800">
                <span className="text-[11px] font-semibold text-stone-400 block">{t("legacyMigration.labels.txt_50fd44")}</span>
                <span className="text-2xl font-black text-stone-50 font-mono mt-1 block">{testReport.total}</span>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                <span className="text-[11px] font-semibold text-emerald-300 block">{t("legacyMigration.labels.txt_327227")}</span>
                <span className="text-2xl font-black text-emerald-300 font-mono mt-1 block">{testReport.passed}</span>
              </div>
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30">
                <span className="text-[11px] font-semibold text-rose-300 block">{t("legacyMigration.labels.txt_55a807")}</span>
                <span className="text-2xl font-black text-rose-300 font-mono mt-1 block">{testReport.failed}</span>
              </div>
              <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/30">
                <span className="text-[11px] font-semibold text-sky-300 block">{t("legacyMigration.status.success_2")}</span>
                <span className="text-2xl font-black text-sky-300 font-mono mt-1 block">
                  {Math.round((testReport.passed / testReport.total) * 100)}%
                </span>
              </div>
            </div>
          )}

          {/* Test cases list */}
          <div className="space-y-2">
            {testReport?.results.map((tc) => (
              <div
                key={tc.id}
                className={`p-3.5 rounded-xl border text-xs flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  tc.passed ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-rose-500/10 border-rose-500/30'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-stone-100 px-2 py-0.5 rounded bg-stone-900 border border-stone-800 text-[11px]">
                      {tc.id}
                    </span>
                    <span className="font-bold text-stone-50">{batch4DiagnosticText(t, tc.id, 'name', tc.name)}</span>
                  </div>
                  <p className="text-[11px] text-stone-300">
                    <span className="font-medium text-stone-400">{t('legacyMigration.labels.expected')} </span>{tc.expected} | <span className="font-medium text-stone-400">{t('legacyMigration.labels.actual')} </span>{tc.actual}
                  </p>
                  {tc.notes && <p className="text-[10px] text-stone-400 italic">{tc.notes}</p>}
                </div>

                <div className="shrink-0 flex items-center gap-1.5">
                  {tc.passed ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 font-bold text-[11px]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{t("legacyMigration.status.success_3")}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-300 font-bold text-[11px]">
                      <XCircle className="w-3.5 h-3.5 text-rose-400" />
                      <span>{t("legacyMigration.status.failed_2")}</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
      /* ==================================================================== */
      /* 20 COLUMNS PREVIEW TABLE WITH ENTITY MATCHING BADGES */
      /* ==================================================================== */
      <div className="bg-stone-900 border border-stone-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-stone-950/60 border-b border-stone-800 text-stone-300 font-bold">
                <th className="py-3 px-3">#</th>
                <th className="py-3 px-3">{t('legacyMigration.labels.ticket_shift')}</th>
                <th className="py-3 px-3">{t("legacyMigration.labels.carrier_2")}</th>
                <th className="py-3 px-3">{t("legacyMigration.labels.material_2")}</th>
                <th className="py-3 px-3">{t("legacyMigration.labels.truck_2")}</th>
                <th className="py-3 px-3">{t("legacyMigration.labels.driver_2")}</th>
                <th className="py-3 px-3">{t("legacyMigration.labels.txt_149d03")}</th>
                <th className="py-3 px-3">{t("legacyMigration.labels.pricing_3")}</th>
                <th className="py-3 px-3">{t("legacyMigration.labels.status")}</th>
                <th className="py-3 px-3 text-left">{t('legacyMigration.labels.action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-stone-500 text-xs">
                    {t("legacyMigration.labels.txt_57c825")}</td>
                </tr>
              ) : (
                filteredItems.map((item, idx) => {
                  const actualIdx = items.indexOf(item);
                  return (
                    <tr 
                      key={idx} 
                      className={`hover:bg-amber-500/10 transition-colors ${
                        item.isDuplicate ? 'bg-amber-500/10' :
                        item.hasConflict ? 'bg-rose-500/10' :
                        item.pricingResolution.isUnresolved ? 'bg-sky-500/10' : ''
                      }`}
                    >
                      {/* Row No */}
                      <td className="py-3.5 px-3 font-mono font-bold text-stone-400">
                        {item.rowNumber}
                      </td>

                      {/* Ticket & Shift */}
                      <td className="py-3.5 px-3">
                        <span className="font-mono font-bold text-stone-50 block">{item.raw.ticketId}</span>
                        <span className="text-[10px] text-stone-500 font-mono block">
                          {item.raw.shiftDate} • {item.raw.projectId}
                        </span>
                        {item.isDuplicate && (
                          <span className="inline-block mt-1 px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/40">
                            {t("legacyMigration.labels.txt_51f3d3")}</span>
                        )}
                      </td>

                      {/* Carrier Matching */}
                      <td className="py-3.5 px-3">
                        <span className="font-semibold text-stone-50 block text-[11px]">{item.raw.carrier}</span>
                        {item.matchedCarrier.status === 'EXACT_MATCH' ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-300">
                            <Check className="w-2.5 h-2.5" />
                            <span>{t('legacyMigration.labels.matched_prefix')}{item.matchedCarrier.matchedName})</span>
                          </span>
                        ) : item.matchedCarrier.status === 'CANDIDATE_MATCH' ? (
                          <button
                            onClick={() => setReviewingItem({
                              itemIndex: actualIdx,
                              entityType: 'carrier',
                              originalValue: item.raw.carrier,
                              candidates: item.matchedCarrier.candidates,
                            })}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 hover:bg-amber-200 border border-amber-500/40 cursor-pointer"
                            title={t("legacyMigration.labels.edit_3")}
                          >
                            <AlertTriangle className="w-2.5 h-2.5 text-amber-300" />
                            <span>{t('legacyMigration.labels.suggested')} {item.matchedCarrier.candidates[0]?.name} ({Math.round(item.matchedCarrier.confidenceScore * 100)}%)</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-bold bg-stone-800 text-stone-300 border border-stone-800">
                            {t("legacyMigration.labels.txt_372a1f")}</span>
                        )}
                      </td>

                      {/* Material Matching */}
                      <td className="py-3.5 px-3">
                        <span className="font-medium text-stone-100 block text-[11px]">{item.raw.materialType}</span>
                        {item.matchedMaterial.status === 'EXACT_MATCH' ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-300">
                            <Check className="w-2.5 h-2.5" />
                            <span>{item.matchedMaterial.matchedName}</span>
                          </span>
                        ) : item.matchedMaterial.status === 'CANDIDATE_MATCH' ? (
                          <button
                            onClick={() => setReviewingItem({
                              itemIndex: actualIdx,
                              entityType: 'material',
                              originalValue: item.raw.materialType,
                              candidates: item.matchedMaterial.candidates,
                            })}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 hover:bg-amber-200 border border-amber-500/40 cursor-pointer"
                          >
                            <span>{t('legacyMigration.labels.suggested')} {item.matchedMaterial.candidates[0]?.name}</span>
                          </button>
                        ) : (
                          <span className="text-[10px] text-stone-500">{t("legacyMigration.labels.txt_686b44")}</span>
                        )}
                      </td>

                      {/* Truck Matching */}
                      <td className="py-3.5 px-3">
                        <span className="font-mono font-bold text-stone-100 block text-[11px]">{item.raw.truckNo}</span>
                        {item.matchedTruck.status === 'EXACT_MATCH' ? (
                          <span className="text-[10px] text-emerald-300 font-bold block">{t('legacyMigration.labels.approved_prefix')}{item.matchedTruck.matchedId})</span>
                        ) : item.matchedTruck.status === 'CANDIDATE_MATCH' ? (
                          <button
                            onClick={() => setReviewingItem({
                              itemIndex: actualIdx,
                              entityType: 'truck',
                              originalValue: item.raw.truckNo,
                              candidates: item.matchedTruck.candidates,
                            })}
                            className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/40"
                          >
                            {t('legacyMigration.labels.suggested')} {item.matchedTruck.candidates[0]?.name}
                          </button>
                        ) : (
                          <span className="text-[10px] text-stone-500">{t("legacyMigration.labels.txt_1d9cbd")}</span>
                        )}
                      </td>

                      {/* Driver Matching */}
                      <td className="py-3.5 px-3">
                        <span className="font-medium text-stone-100 block text-[11px]">{item.raw.driverName}</span>
                        {item.matchedDriver.status === 'EXACT_MATCH' ? (
                          <span className="text-[10px] text-emerald-300 font-bold">{t('legacyMigration.labels.approved')}</span>
                        ) : item.matchedDriver.status === 'CANDIDATE_MATCH' ? (
                          <button
                            onClick={() => setReviewingItem({
                              itemIndex: actualIdx,
                              entityType: 'driver',
                              originalValue: item.raw.driverName,
                              candidates: item.matchedDriver.candidates,
                            })}
                            className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/40"
                          >
                            {t('legacyMigration.labels.suggested')} {item.matchedDriver.candidates[0]?.name}
                          </button>
                        ) : (
                          <span className="text-[10px] text-stone-500">{t('legacyMigration.labels.new_driver')}</span>
                        )}
                      </td>

                      {/* Weights */}
                      <td className="py-3.5 px-3 font-mono text-[11px]">
                        <span className="font-bold text-stone-50 block">{item.raw.netWeight} {t('legacyMigration.labels.net_kg')}</span>
                        <span className="text-[10px] text-stone-500 block">
                          {t('operations.gross')} {item.raw.grossWeight} {t('operations.tare_2')} {item.raw.tareWeight}
                        </span>
                        {item.hasConflict && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/40">
                            {t('legacyMigration.labels.weight_arithmetic_conflict')}
                          </span>
                        )}
                      </td>

                      {/* Pricing Resolution */}
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-stone-50 text-xs">
                            {item.pricingResolution.resolvedRate} {t('shared.units.sar')}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                            item.pricingResolution.pricingType === 'PER_TON' ? 'bg-amber-500/15 text-amber-300' :
                            item.pricingResolution.pricingType === 'PER_TRIP' ? 'bg-emerald-500/15 text-emerald-300' :
                            'bg-sky-500/15 text-sky-300 border border-sky-500/40'
                          }`}>
                            {item.pricingResolution.pricingType}
                          </span>
                        </div>

                        {/* Unresolved Pricing Selector Dropdown if ambiguous */}
                        {item.pricingResolution.isUnresolved && (
                          <div className="mt-1 flex items-center gap-1">
                            <span className="text-[10px] text-sky-300 font-semibold">{t("legacyMigration.labels.txt_59cfca")}</span>
                            <select
                              value={item.pricingResolution.pricingType}
                              onChange={(e) => handleAssignPricingType(actualIdx, e.target.value as any)}
                              className="bg-stone-900 border border-sky-500/40 text-[10px] rounded px-1 py-0.5 text-sky-300 font-bold focus:outline-none"
                            >
                              <option value="LEGACY_UNRESOLVED">{t("legacyMigration.labels.txt_52920f")}</option>
                              <option value="PER_TRIP">{t('operations.per_trip_per_trip')}</option>
                              <option value="PER_TON">{t('operations.per_ton_per_ton')}</option>
                            </select>
                          </div>
                        )}
                      </td>

                      {/* Status / Validation */}
                      <td className="py-3.5 px-3">
                        {item.isValid ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            <span>{t("legacyMigration.labels.txt_a00b26")}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-300" title={item.validationErrors.map(message => presentBatch4Message(message, t)).join(' | ')}>
                            <XCircle className="w-3 h-3 text-rose-400" />
                            <span>{t('legacyMigration.labels.rejected_prefix')}{presentBatch4Message(item.validationErrors[0], t)})</span>
                          </span>
                        )}
                      </td>

                      {/* Row Action */}
                      <td className="py-3.5 px-3 text-left">
                        <button
                          onClick={() => {
                            const updated = [...items];
                            updated[actualIdx].reviewDecision = updated[actualIdx].reviewDecision === 'REJECTED' ? 'APPROVED' : 'REJECTED';
                            setItems(updated);
                          }}
                          className={`px-2 py-1 rounded text-[10px] font-bold transition-all ${
                            item.reviewDecision === 'REJECTED'
                              ? 'bg-stone-700 text-stone-200 hover:bg-emerald-500/15 hover:text-emerald-300'
                              : 'bg-rose-500/10 text-rose-300 hover:bg-rose-500/15 border border-rose-500/30'
                          }`}
                        >
                          {item.reviewDecision === 'REJECTED' ? t('legacyMigration.labels.restore_record') : t('legacyMigration.labels.exclude_record')}
                        </button>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: CANDIDATE MATCH REVIEW DIALOG */}
      {/* ==================================================================== */}
      {reviewingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-700/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-stone-900 rounded-2xl border border-stone-800 shadow-2xl max-w-lg w-full p-6 text-xs space-y-4">
            
            <div className="flex items-center justify-between pb-3 border-b border-stone-800">
              <div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  {t("legacyMigration.labels.txt_29633c")}</span>
                <h3 className="text-base font-bold text-stone-50 mt-1">
                  {t('legacyMigration.labels.matching')} {reviewingItem.entityType === 'carrier' ? t('legacyMigration.labels.carrier_2') : reviewingItem.entityType === 'material' ? t('legacyMigration.labels.material_2') : reviewingItem.entityType === 'truck' ? t('legacyMigration.labels.truck_2') : t('legacyMigration.labels.driver_2')}
                </h3>
              </div>
              <button
                onClick={() => setReviewingItem(null)}
                className="text-stone-500 hover:text-stone-200 text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-stone-950/60 rounded-xl border border-stone-800">
              <span className="text-stone-500 block text-[10px]">{t("legacyMigration.labels.txt_26a591")}</span>
              <span className="font-bold text-stone-50 text-sm">{reviewingItem.originalValue}</span>
            </div>

            <div className="space-y-2">
              <span className="font-bold text-stone-200 block">{t("legacyMigration.labels.txt_7c3a05")}</span>
              {reviewingItem.candidates.map((cand, cIdx) => (
                <div key={cIdx} className="p-3 bg-stone-900 border border-stone-800 rounded-xl flex items-center justify-between hover:border-amber-400 transition-all">
                  <div>
                    <span className="font-bold text-stone-50 block text-xs">{cand.name}</span>
                    <span className="text-[10px] text-stone-500 font-mono">{cand.id} • {cand.details || t('legacyMigration.labels.fuzzy_match')}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-300">
                      {Math.round(cand.score * 100)}{t('legacyMigration.labels.confidence_percent')}
                    </span>
                    <button
                      onClick={() => handleAcceptCandidate(reviewingItem.itemIndex, reviewingItem.entityType, cand)}
                      className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-amber-500 text-stone-950 font-bold text-xs shadow-2xs"
                    >
                      {t("legacyMigration.labels.txt_7da94c")}</button>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-stone-800 flex items-center justify-end gap-2">
              <button
                onClick={() => setReviewingItem(null)}
                className="px-4 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 font-bold text-xs"
              >
                {t('shared.actions.cancel')}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: ADMIN CONFIRMATION & COMMIT DIALOG */}
      {/* ==================================================================== */}
      {showCommitModal && report && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-700/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-stone-900 rounded-2xl border border-stone-800 shadow-2xl max-w-xl w-full p-6 text-xs space-y-5">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-stone-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-stone-50">
                    {t('legacyMigration.labels.commit_confirmation')}
                  </h3>
                  <p className="text-[11px] text-stone-400">
                    {t('legacyMigration.labels.acting_as_admin_prefix')}{adminContext.displayName})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCommitModal(false)}
                className="text-stone-500 hover:text-stone-200 text-lg font-bold p-1"
              >
                ✕
              </button>
            </div>

            {/* Impact Summary Checklist */}
            <div className="bg-stone-950/60 rounded-xl p-4 border border-stone-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-stone-300">{t("legacyMigration.labels.txt_73bda7")}</span>
                <strong className="text-emerald-300 font-mono text-sm">{report.rowsValid} {t('dashboard.labels.trips_suffix')}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-300">{t("legacyMigration.labels.txt_34d624")}</span>
                <strong className="text-rose-300 font-mono text-sm">{report.rowsInvalid} {t('analytics.ui.records')}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-300">{t("legacyMigration.labels.tripsPricing")}</span>
                <strong className="text-sky-300 font-mono text-sm">{report.pricingUnresolved} {t('legacyMigration.labels.trips_without_assumption')}</strong>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-stone-800 text-stone-400">
                <span>{t("legacyMigration.labels.txt_3a366d")}</span>
                <strong className="text-emerald-300 flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  {t("legacyMigration.labels.edit_4")}</strong>
              </div>
            </div>

            {/* Admin Sign-Off Checkbox */}
            <label className="flex items-start gap-3 p-3.5 bg-amber-500/10 rounded-xl border border-amber-500/30 cursor-pointer">
              <input
                type="checkbox"
                checked={adminAcknowledgement}
                onChange={(e) => setAdminAcknowledgement(e.target.checked)}
                className="mt-0.5 w-4 h-4 text-amber-400 rounded focus:ring-amber-500"
              />
              <span className="text-amber-300 text-xs leading-relaxed font-semibold">
                {t('legacyMigration.labels.admin_acknowledgement', { count: report.rowsValid })}</span>
            </label>

            {/* Action Buttons */}
            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowCommitModal(false)}
                className="px-4 py-2.5 rounded-xl border border-stone-800 text-stone-200 font-bold hover:bg-stone-800 text-xs"
              >
                {t('shared.actions.cancel')}
              </button>
              <button
                type="button"
                onClick={handleExecuteCommit}
                disabled={!adminAcknowledgement || isCommitting}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs shadow-xs flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isCommitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>{t('legacyMigration.labels.committing_migration')}</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>{t('legacyMigration.labels.confirm_final_commit')}</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
