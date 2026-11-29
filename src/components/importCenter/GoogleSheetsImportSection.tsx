import { ExcelCsvPipelineService } from '../../services/import/excelCsvPipeline.service';
import { acceptedSourceRevision, prepareDurableBatch, reconstructSmartImportResumeState, sourceFingerprint } from '../../services/import/durableSessionContract';
import { ContextualCanonicalCreation } from '../import/ContextualCanonicalCreation';
import { ContextualPrerequisiteReceipts } from '../../services/import/contextualCanonicalCreation.service';
import { CanonicalResolutionDecision } from '../import/CanonicalResolutionDecision';
import { applyOperationalGroupChoice } from '../../services/import/importResolutionWorkflow';
import { canonicalRelationshipContextService } from '../../services/canonicalRelationshipContext.service';
import { resolutionErrorKey } from '../../i18n/importResolution';
import { CanonicalImportBoundary } from '../import/CanonicalImportBoundary';
import { presentBatch4Message } from '../../i18n/batch4Messages';
import { batch4DiagnosticText } from '../../i18n/batch4Presentation';
import { useI18n } from '../../i18n';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileSpreadsheet,
  RefreshCw,
  Search,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  ArrowRight,
  ShieldCheck,
  ShieldAlert,
  Database,
  Filter,
  Layers,
  Sparkles,
  Info,
  Check,
  X,
  PlayCircle,
  Eye,
  PlusCircle,
} from 'lucide-react';
import { clientWorkspaceService } from '../../services/workspace.service';
import { GoogleSheetsPipelineService } from '../../services/import/googleSheetsPipeline.service';
import { entityResolutionCommandService, NormalizedEntityResolutionResult } from '../../services/import/entityResolutionCommand.service';
import { importSessionClientService } from '../../services/import/importSessionClient.service';
import { RosterBatchReviewService, RosterEntityReviewGroup } from '../../services/import/rosterBatchReview.service';
import { DriverTruckPipelineService } from '../../services/import/driverTruckPipeline.service';
import {
  GoogleSpreadsheetItem,
  GoogleSheetTabItem,
} from '../../types/googleSheetsImport';
import {
  UnifiedImportBatch,
  ImportRow,
  PipelineContext,
  ImportResult,
  UNIFIED_IMPORT_PIPELINE_STAGES,
  ImportSource,
} from '../../types/unifiedImport';
import { runGoogleSheetsImportTests, GoogleSheetsTestReport } from '../../tests/googleSheetsImport.cases';
import { RelationshipContext } from '../../types/dataQuality';
import { ImportProjectContextAdapter } from '../../services/import/importProjectContext.adapter';
import { AuthUserContext } from '../../types/common';
import { smartSourceDiscoveryService } from '../../services/import/smartSourceDiscovery.service';

interface GoogleSheetsImportSectionProps {
  projectId: string;
  authContext?: AuthUserContext;
  userId?: string;
  userName?: string;
  userRole?: string;
  canonicalRelationshipContext?: RelationshipContext | null;
  pipelineContext?: PipelineContext;
  reloadCanonicalContext?: () => Promise<RelationshipContext>;
  isImportCurrent?: () => boolean;
}

const GoogleSheetsImportContent: React.FC<GoogleSheetsImportSectionProps> = ({
  projectId,
  authContext,
  userId,
  userName,
  userRole,
  canonicalRelationshipContext: providedCanonicalContext,
  pipelineContext, reloadCanonicalContext, isImportCurrent = () => true,
}) => {
  const { t, direction, locale } = useI18n();
  const [contextualContext,setContextualContext]=useState<RelationshipContext|null>(null);
  const canonicalRelationshipContext=contextualContext?.projectId===projectId?contextualContext:providedCanonicalContext;
  useEffect(()=>setContextualContext(null),[providedCanonicalContext,projectId]);
  // State for Spreadsheets
  const [spreadsheets, setSpreadsheets] = useState<GoogleSpreadsheetItem[]>([]);
  const [isLoadingSpreadsheets, setIsLoadingSpreadsheets] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selection
  const [selectedSpreadsheet, setSelectedSpreadsheet] = useState<GoogleSpreadsheetItem | null>(null);
  const [selectedSheetTab, setSelectedSheetTab] = useState<string>('');

  // Pipeline & Import Session Active Identity State
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeOperationId, setActiveOperationId] = useState<string | null>(null);
  const [activeImportBatchId, setActiveImportBatchId] = useState<string | null>(null);
  const [sessionVersion, setSessionVersion] = useState<number>(0);
  const [checkpointStatus, setCheckpointStatus] = useState<'SAVED'|'SAVING'|'UNSAVED'|'CONFLICT'>('SAVED');
  const checkpointPending = useRef(0);
  const checkpointFailed = useRef(false);
  const pendingCheckpoint = useRef<Parameters<typeof importSessionClientService.updateCheckpoint> | null>(null);
  const saveSessionCheckpoint = async (...args: Parameters<typeof importSessionClientService.updateCheckpoint>) => {
    checkpointPending.current++; setCheckpointStatus('SAVING');
    try {
      const saved = await importSessionClientService.updateCheckpoint(...args);
      if (isImportCurrent()) { checkpointFailed.current=false; pendingCheckpoint.current=null; setCheckpointStatus('SAVED'); }
      return saved;
    } catch (error: any) {
      if (isImportCurrent()) {
        checkpointFailed.current=true;
        if (error.code === 'VERSION_CONFLICT') { pendingCheckpoint.current=null; setCheckpointStatus('CONFLICT'); setSessionVersion(-1); }
        else { pendingCheckpoint.current=args; setCheckpointStatus('UNSAVED'); }
      }
      throw error;
    } finally { checkpointPending.current--; }
  };

  const [confirmWarnings, setConfirmWarnings] = useState<boolean>(false);

  // Processing & Pipeline
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processError, setProcessError] = useState<string | null>(null);
  const [batch, setBatch] = useState<UnifiedImportBatch | null>(null);
  const [filterTab, setFilterTab] = useState<'ALL' | 'VALID' | 'WARNING' | 'ERROR' | 'REQUIRES_REVIEW' | 'REJECTED'>('ALL');
  const [activeCreateGroupKey, setActiveCreateGroupKey] = useState<string | null>(null);
  const [isCreatingEntity, setIsCreatingEntity] = useState<boolean>(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [showFullBatchTable, setShowFullBatchTable] = useState<boolean>(false);

  const reviewGroups = useMemo(() => {
    if (!batch) return { carrier: [], material: [], driver: [], truck: [] };
    return RosterBatchReviewService.getBatchReviewGroups(batch);
  }, [batch]);

  const unresolvedGroups = useMemo(() => {
    const all = [...reviewGroups.carrier, ...reviewGroups.material, ...reviewGroups.driver, ...reviewGroups.truck];
    return all.filter(g => g.status === 'REVIEW_REQUIRED' || g.status === 'UNRESOLVED' || g.status === 'CONFLICT');
  }, [reviewGroups]);

  const rowExceptions = useMemo(() => {
    if (!batch) return [];
    return RosterBatchReviewService.getRowExceptions(batch);
  }, [batch]);

  const contextualReceipts = useRef(new ContextualPrerequisiteReceipts()).current;
  const requireCurrentContext = async () => {
    if (!isImportCurrent() || !reloadCanonicalContext) throw Error('PROJECT_CONTEXT_STALE');
    const fresh = await reloadCanonicalContext();
    if (!isImportCurrent()) throw Error('PROJECT_CONTEXT_STALE');
    if (!isImportCurrent() || fresh.projectId !== projectId || fresh.importResolution?.projectId !== projectId) throw Error('PROJECT_CONTEXT_STALE');
    return ImportProjectContextAdapter.createPipelineContext({ relContext:fresh, projectId:projectId, userId:effectiveUserId, userName:effectiveUserName, role:effectiveRole, operationId:activeOperationId || batch?.operationId || effectivePipelineContext.operationId });
  };
  const applyVerifiedChoice = async (group: RosterEntityReviewGroup, fresh: RelationshipContext, id: string, prerequisite?: string) => {
    if(!isImportCurrent()||fresh.projectId!==projectId)throw Error('PROJECT_CONTEXT_STALE');
    setContextualContext(fresh);
    await handleGroupResolutionDecision(group.entityType,group.normalizedSourceKey,'SELECT_ALTERNATE',{selectedEntityId:id},fresh,prerequisite);
  };
  const handleGroupResolutionDecision = async (
    entityTypeKey: 'carrier' | 'truck' | 'driver' | 'material',
    normalizedSourceKey: string,
    decision: 'ACCEPT_CANDIDATE' | 'SELECT_ALTERNATE' | 'LEAVE_UNRESOLVED',
    candidate?: { selectedEntityId?: string; selectedDisplayName?: string },
    verifiedContext?: RelationshipContext,
    prerequisite?: string
  ) => {
    if (!isImportCurrent()) return;
    if (!batch) return;

    try {
      setProcessError(null);
      const context = verifiedContext ? ImportProjectContextAdapter.createPipelineContext({relContext:verifiedContext,projectId:projectId,userId:effectiveUserId,role:effectiveRole,operationId:activeOperationId||batch!.operationId}) : await requireCurrentContext();
    if (!isImportCurrent()) return;
      const updated = applyOperationalGroupChoice(batch, {entityType:entityTypeKey,normalizedSourceKey:normalizedSourceKey}, (candidate || {}).selectedEntityId, context, effectiveUserId || 'user', decision);

      if (prerequisite) updated.metadata={...updated.metadata,canonicalPrerequisites:[...(updated.metadata?.canonicalPrerequisites||[]),{projectId:projectId,key:`${entityTypeKey.toUpperCase()}:${candidate?.selectedEntityId}`,action:prerequisite,completed:true,rowNumbers:RosterBatchReviewService.getBatchReviewGroups(batch)[entityTypeKey].find(g=>g.normalizedSourceKey===normalizedSourceKey)?.rowNumbers||[]}]};
      setBatch({ ...updated });

      if (projectId && activeSessionId) {
        const cleanSnapshot = {
          totalRows: updated.totalRows,
          validRows: updated.validRows,
          warningRows: updated.warningRows,
          errorRows: updated.errorRows,
          requiresReviewRows: updated.requiresReviewRows,
          committedRows: updated.committedRows,
          rows: updated.rows.map((r) => {
            const { rawInput, ...rest } = r as any;
            return rest;
          }),
        };

        const updatedSession = await saveSessionCheckpoint(
          projectId,
          activeSessionId,
          {
            lifecycleState: 'REVIEW_REQUIRED',
            currentStage: 'REVIEW',
            reviewSnapshot: cleanSnapshot,
              importBatch: prepareDurableBatch(updated),
            validationIssues: updated.issues || [],
            warningConfirmation: confirmWarnings,
            reviewAction: { normalizedSourceKey, entityType: entityTypeKey, action: decision as any },
          },
          sessionVersion
        );
    if (!isImportCurrent()) return;

        setSessionVersion(updatedSession.version);
      }
    } catch (err: any) {
    if (!isImportCurrent()) return;
      if (err?.code === 'VERSION_CONFLICT') {
        setProcessError('تعارض في إصدار الجلسة (VERSION_CONFLICT): تعذر حفظ قرار المطابقة');
      } else {
        setProcessError(t(resolutionErrorKey(err)));
      }
    }
  };



  // Committing
  const [isCommitting, setIsCommitting] = useState<boolean>(false);
  const [commitResult, setCommitResult] = useState<ImportResult | null>(null);

  // Automated Tests Runner
  const [testReport, setTestReport] = useState<GoogleSheetsTestReport | null>(null);
  const [isRunningTests, setIsRunningTests] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'IMPORT' | 'TESTS'>('IMPORT');

  // Offline detection
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Resume active import session on mount if locator exists
  useEffect(() => {
    let isMounted = true;

    const resumeSession = async () => {
      if (!projectId) return;
      const locatorKey = `qsaudi_import_session_locator_${projectId}`;
      const rawLocator = sessionStorage.getItem(locatorKey);
      if (!rawLocator) return;

      try {
        const locator = JSON.parse(rawLocator);
        if (!locator || locator.projectId !== projectId || !locator.importSessionId) {
          sessionStorage.removeItem(locatorKey);
          return;
        }

        const sessionRecord = await importSessionClientService.getSession(projectId, locator.importSessionId);
    if (!isImportCurrent()) return;
        if (!sessionRecord || sessionRecord.lifecycleState === 'COMMITTED') {
          sessionStorage.removeItem(locatorKey);
          return;
        }

        if (sessionRecord.projectId !== projectId) throw new Error('PROJECT_CONTEXT_STALE');
        const resumedState = importSessionClientService.reconstructResumedBatch(sessionRecord);
        if (!isMounted) return;

        setActiveSessionId(sessionRecord.importSessionId);
        setActiveOperationId(sessionRecord.operationId);
        setActiveImportBatchId(sessionRecord.importBatchId);
        setSessionVersion(sessionRecord.version);
        setConfirmWarnings(Boolean(sessionRecord.warningConfirmation));

        const facts = reconstructSmartImportResumeState(sessionRecord, projectId);
        if (facts.sourceRevision?.remote) {
          const remote = facts.sourceRevision.remote;
          const currentValues = await clientWorkspaceService.getSpreadsheetValues(remote.spreadsheetId, remote.sheetTitle);
          if (!isImportCurrent()) return;
          const fingerprint = await sourceFingerprint(new TextEncoder().encode(JSON.stringify(currentValues.values)).buffer as ArrayBuffer);
          if (!facts.sourceRevision.fingerprint || facts.sourceRevision.fingerprint !== fingerprint) throw Error('CHECKPOINT_STALE');
          const provider = await clientWorkspaceService.listGoogleSpreadsheets(projectId);
          if (!isImportCurrent()) return;
          const selected = provider.spreadsheets.find(item => item.id === remote.spreadsheetId);
          if (!selected) throw Error('CHECKPOINT_STALE');
          setSelectedSpreadsheet(selected); setSelectedSheetTab(remote.sheetTitle);
        }
        if (facts.reviewSnapshot) {
          // Existing canonical provider refresh is mandatory before restored rows become actionable.
          const refreshed = await requireCurrentContext();
          if (!isImportCurrent()) return;
          const stored = facts.reviewSnapshot;
          if (!stored.source || !Array.isArray(stored.rows) || stored.projectId !== projectId) throw Error('INVALID_IMPORT_SESSION_BATCH');
          const restored = ExcelCsvPipelineService.revalidateBatch(stored, refreshed);
          setBatch(restored);
        }

      } catch {
    if (!isImportCurrent()) return;
        setProcessError(t('projects.batch4.import_restore_invalid'));
      }
    };

    resumeSession();

    return () => {
      isMounted = false;
    };
  }, [projectId]);

  const loadSpreadsheets = async () => {
    if (!isOnline) {
      setFetchError(t('entityResolution.messages.offline_sheet_listing'));
      return;
    }

    setIsLoadingSpreadsheets(true);
    setFetchError(null);
    try {
      const res = await clientWorkspaceService.listGoogleSpreadsheets(projectId);
    if (!isImportCurrent()) return;
      setSpreadsheets(res.spreadsheets);
      if (res.spreadsheets.length > 0 && !selectedSpreadsheet && !sessionStorage.getItem(`qsaudi_import_session_locator_${projectId}`)) {
        handleSelectSpreadsheet(res.spreadsheets[0]);
      }
    } catch (err: any) {
    if (!isImportCurrent()) return;
      setFetchError(err.message || t('entityResolution.messages.sheet_listing_failed'));
    } finally {
    if (!isImportCurrent()) return;
      setIsLoadingSpreadsheets(false);
    }
  };

  useEffect(() => {
    loadSpreadsheets();
  }, [projectId]);

  const handleSelectSpreadsheet = async (item: GoogleSpreadsheetItem) => {
    if (activeSessionId) {
      try {
        const current = await importSessionClientService.getSession(projectId, activeSessionId);
        if (!isImportCurrent()) return;
        if (current.lifecycleState !== 'COMMITTED' && current.lifecycleState !== 'CANCELLED') await saveSessionCheckpoint(projectId, activeSessionId, { lifecycleState:'CANCELLED' }, sessionVersion);
        if (!isImportCurrent()) return;
        sessionStorage.removeItem(`qsaudi_import_session_locator_${projectId}`);
        setActiveSessionId(null); setSessionVersion(0); setActiveOperationId(null); setActiveImportBatchId(null);
      } catch { if (isImportCurrent()) setProcessError(t('entityResolution.messages.review_save_failed')); return; }
    }
    setSelectedSpreadsheet(item);
    setBatch(null);
    setCommitResult(null);
    setProcessError(null);

    if (item.sheets && item.sheets.length > 0) {
      setSelectedSheetTab(item.sheets[0].title);
    } else {
      setSelectedSheetTab('Sheet1');
    }
  };

  const effectiveUserId = authContext?.userId || userId || '';
  const effectiveUserName = authContext?.displayName || userName || '';
  const effectiveRole = authContext?.role || userRole || '';

  // Run Pipeline from Google Sheets to REVIEW Gate
  const handleProcessSheet = async () => {
    if (checkpointPending.current || checkpointFailed.current) { setProcessError(t('projects.batch4.checkpoint_persistence_failed')); return; }
    if (!isImportCurrent()) return;
    if (!selectedSpreadsheet) return;
    if (!isOnline) {
      setProcessError(t('entityResolution.messages.offline_sheet_fetch'));
      return;
    }

    if (activeSessionId) {
      const selected = selectedSpreadsheet;
      await handleSelectSpreadsheet(selected);
      if (!isImportCurrent() || checkpointFailed.current) return;
    }
    setIsProcessing(true);
    setProcessError(null);
    setCommitResult(null);

    // Generate stable identities ONCE for brand new import flow
    const stable = importSessionClientService.generateStableIdentities();
    const opId = stable.operationId;
    const batchId = stable.importBatchId;
    setActiveOperationId(opId);
    setActiveImportBatchId(batchId);
    setConfirmWarnings(false);

    let createdSessionId: string | null = null;
    let createdVersion = 0;


    try {
      // 1. Fetch 2D values from server API
      const sheetData = await clientWorkspaceService.getSpreadsheetValues(
        selectedSpreadsheet.id,
        selectedSheetTab || 'Sheet1'
      );
    if (!isImportCurrent()) return;

      // Run Smart Source Discovery to automatically detect headerRowIndex and sheet details
      const importSource: ImportSource = {
        sourceType: 'GOOGLE_SHEETS',
        importBatchId: batchId,
        sourceFileName: selectedSpreadsheet.name,
        sourceSheetName: selectedSheetTab || 'Sheet1',
      };
      const discovery = await smartSourceDiscoveryService.discover(importSource, sheetData.values);
    if (!isImportCurrent()) return;
      const detectedIdx = discovery.detectedHeaderRowIndex || 0;

    // Create server session BEFORE processing source to REVIEW (FAIL CLOSED)
    if (projectId) {
      try {
        const sessionRecord = await importSessionClientService.createSession(projectId, {
          projectId,
          operationId: opId,
          importBatchId: batchId,
          sourceType: 'GOOGLE_SHEETS',
          sourceMetadata: {
            fingerprint: await sourceFingerprint(new TextEncoder().encode(JSON.stringify(sheetData.values)).buffer as ArrayBuffer),
            discovery,
            spreadsheetId: selectedSpreadsheet.id,
            spreadsheetTitle: selectedSpreadsheet.name,
            sheetTitle: selectedSheetTab || 'Sheet1',
            modifiedTime: selectedSpreadsheet.modifiedTime,
            sourceMimeType: 'application/vnd.google-apps.spreadsheet',
            sourceFileName: selectedSpreadsheet.name,
            sourceSheetName: selectedSheetTab || 'Sheet1',
          },
        });
    if (!isImportCurrent()) return;

        createdSessionId = sessionRecord.importSessionId;
        createdVersion = sessionRecord.version;
        setActiveSessionId(createdSessionId);
        setSessionVersion(createdVersion);

        sessionStorage.setItem(
          `qsaudi_import_session_locator_${projectId}`,
          JSON.stringify({
            projectId,
            importSessionId: createdSessionId,
          })
        );
      } catch (err: any) {
    if (!isImportCurrent()) return;
        // FAIL CLOSED: STOP! DO NOT proceed to discovery/pipeline!
        setIsProcessing(false);
        setProcessError(err?.message || t('entityResolution.messages.session_create_stopped'));
        return;
      }
    }

      if (!createdSessionId) throw Error('IMPORT_SESSION_NOT_FOUND');
      const accepted = await saveSessionCheckpoint(projectId, createdSessionId, {
        lifecycleState:'DISCOVERED', currentStage:'DISCOVERY',
        source:acceptedSourceRevision('GOOGLE_SHEETS', { sourceFileName:selectedSpreadsheet.name, sourceMimeType:'application/vnd.google-apps.spreadsheet', spreadsheetId:selectedSpreadsheet.id, sheetTitle:selectedSheetTab || 'Sheet1', modifiedTime:selectedSpreadsheet.modifiedTime, fingerprint:await sourceFingerprint(new TextEncoder().encode(JSON.stringify(sheetData.values)).buffer as ArrayBuffer), discovery }),
      }, createdVersion);
      if (!isImportCurrent()) return;
      createdVersion = accepted.version; setSessionVersion(accepted.version);

      // 2. Build Pipeline Context
      const context: PipelineContext = {...await requireCurrentContext(),operationId:opId};
    if (!isImportCurrent()) return;

      // 3. Process through 8 pipeline stages up to REVIEW (strictly NO writes before COMMIT)
      const reviewedBatch = await GoogleSheetsPipelineService.processSheetsDataToReview(
        sheetData.values,
        selectedSpreadsheet,
        selectedSheetTab || 'Sheet1',
        context,
        { headerRowIndex: detectedIdx, importBatchId: batchId }
      );
    if (!isImportCurrent()) return;

      // Wait for durable review ACK before exposing a resumable review stage;

      // 4. Save initial REVIEW checkpoint to server session
      if (projectId && createdSessionId) {
        try {
          const cleanSnapshot = {
            totalRows: reviewedBatch.totalRows,
            validRows: reviewedBatch.validRows,
            warningRows: reviewedBatch.warningRows,
            errorRows: reviewedBatch.errorRows,
            requiresReviewRows: reviewedBatch.requiresReviewRows,
            committedRows: reviewedBatch.committedRows,
            rows: reviewedBatch.rows.map((r) => {
              const { rawInput, ...rest } = r as any;
              return rest;
            }),
          };

          const updatedSession = await saveSessionCheckpoint(
            projectId,
            createdSessionId,
            {
              lifecycleState: 'REVIEW_REQUIRED',
              currentStage: 'REVIEW',
              reviewSnapshot: cleanSnapshot,
              importBatch: prepareDurableBatch(reviewedBatch),
              validationIssues: reviewedBatch.issues || [],
              warningConfirmation: confirmWarnings,
              sourceMetadata: {
                spreadsheetId: selectedSpreadsheet.id,
                spreadsheetTitle: selectedSpreadsheet.name,
                sheetTitle: selectedSheetTab || 'Sheet1',
                modifiedTime: selectedSpreadsheet.modifiedTime,
                sourceMimeType: 'application/vnd.google-apps.spreadsheet',
                sourceFileName: selectedSpreadsheet.name,
                sourceSheetName: selectedSheetTab || 'Sheet1',
                headerRowIndex: detectedIdx,
                customMappings: Object.fromEntries(Object.entries(discovery.mappingDiagnostics).filter(([, match]) => match.canonicalField && !String(match.canonicalField).startsWith('unmapped_')).map(([header, match]) => [header, String(match.canonicalField)])),
              },
            },
            createdVersion
          );
    if (!isImportCurrent()) return;

          setSessionVersion(updatedSession.version);
          setBatch(reviewedBatch);
        } catch (err: any) {
    if (!isImportCurrent()) return;
          if (err?.code === 'VERSION_CONFLICT') {
            setProcessError(t('entityResolution.messages.version_conflict_refresh'));
          } else {
            setProcessError(t('entityResolution.messages.review_save_failed'));
            return;
          }
        }
      }
    } catch (err: any) {
    if (!isImportCurrent()) return;
      setProcessError(err.message || t('entityResolution.messages.sheet_processing_failed'));
    } finally {
    if (!isImportCurrent()) return;
      setIsProcessing(false);
    }
  };

  const effectivePipelineContext: PipelineContext = useMemo(() => {
    if (pipelineContext) {
      return {
        ...pipelineContext,
        projectId: projectId || pipelineContext.projectId,
        userId: effectiveUserId || pipelineContext.userId,
        userName: effectiveUserName || pipelineContext.userName,
        role: effectiveRole || pipelineContext.role,
      };
    }
    if (canonicalRelationshipContext?.projectId === projectId) return ImportProjectContextAdapter.createPipelineContext({ relContext:canonicalRelationshipContext,projectId,userId:effectiveUserId,role:effectiveRole,operationId:activeOperationId||batch?.operationId||'OP-GSHT' });
    return {
      projectId,
      userId: effectiveUserId || 'user',
      userName: effectiveUserName || 'User',
      role: effectiveRole || 'OPERATOR',
      operationId: `OP-GSHT-${Date.now()}`,
    };
  }, [pipelineContext, canonicalRelationshipContext, projectId, effectiveUserId, effectiveUserName, effectiveRole, activeOperationId]);

  // Row Review Actions
  const handleRowAction = async (rowNumber: number, action: 'ACCEPT_WARNING' | 'REJECT_ROW') => {
    if (!isImportCurrent()) return;
    if (!batch) return;
    const context: PipelineContext = {
      ...effectivePipelineContext,
      operationId: activeOperationId || `OP-REVIEW-${Date.now()}`,
    };
    const updated = GoogleSheetsPipelineService.applyRowReview(
      batch,
      rowNumber,
      action,
      context,
      action === 'ACCEPT_WARNING' ? 'تمت الموافقة اليدوية على التنبيه' : 'تم استبعاد الصف يدوياً'
    );
    setBatch({ ...updated });

    if (projectId && activeSessionId) {
      try {
        const cleanSnapshot = {
          totalRows: updated.totalRows,
          validRows: updated.validRows,
          warningRows: updated.warningRows,
          errorRows: updated.errorRows,
          requiresReviewRows: updated.requiresReviewRows,
          committedRows: updated.committedRows,
          rows: updated.rows.map((r) => {
            const { rawInput, ...rest } = r as any;
            return rest;
          }),
        };

        const updatedSession = await saveSessionCheckpoint(
          projectId,
          activeSessionId,
          {
            lifecycleState: 'REVIEW_REQUIRED',
            currentStage: 'REVIEW',
            reviewSnapshot: cleanSnapshot,
              importBatch: prepareDurableBatch(updated),
            validationIssues: updated.issues || [],
            warningConfirmation: confirmWarnings,
            reviewAction: { rowNumber, action },
          },
          sessionVersion
        );
    if (!isImportCurrent()) return;

        setSessionVersion(updatedSession.version);
      } catch (err: any) {
    if (!isImportCurrent()) return;
        if (err?.code === 'VERSION_CONFLICT') {
          setProcessError(t('entityResolution.messages.version_conflict_review'));
        } else {
          setProcessError(err?.message || t('entityResolution.messages.review_save_failed'));
        }
      }
    }
  };

  const handleConfirmWarningsChange = async (checked: boolean) => {
    if (!isImportCurrent()) return;
    setConfirmWarnings(checked);
    if (projectId && activeSessionId) {
      try {
        const updatedSession = await saveSessionCheckpoint(
          projectId,
          activeSessionId,
          {
            warningConfirmation: checked,
          },
          sessionVersion
        );
    if (!isImportCurrent()) return;
        setSessionVersion(updatedSession.version);
      } catch (err: any) {
    if (!isImportCurrent()) return;
        if (err?.code === 'VERSION_CONFLICT') {
          setProcessError('تعارض في إصدار الجلسة (VERSION_CONFLICT)');
        } else {
          console.warn('Failed to update warning confirmation:', err);
        }
      }
    }
  };

  // Final Commit Gate
  const handleCommit = async () => {
    if (checkpointPending.current || checkpointFailed.current) { setProcessError(t('projects.batch4.checkpoint_persistence_failed')); return; }

    if (!isImportCurrent()) return;
    if (!batch) return;
    if (!isOnline) {
      alert(presentBatch4Message(t('entityResolution.messages.connection_required_commit'), t));
      return;
    }

    if (!effectiveUserId) {
      alert(presentBatch4Message(t('entityResolution.messages.authentication_required_commit'), t));
      return;
    }

    setIsCommitting(true);
    try {
      const context: PipelineContext = {
        projectId,
        userId: effectiveUserId,
        userName: effectiveUserName,
        role: effectiveRole,
        operationId: activeOperationId || `OP-GSHT-COMMIT-${Date.now()}`,
        allowWarningsCommit: confirmWarnings,
      };

      const { batch: committedBatch, result } = await GoogleSheetsPipelineService.commitBatch(batch, context);
    if (!isImportCurrent()) return;
      setBatch(committedBatch);
      setCommitResult(result);

      const isFullSuccess = result.success && (result.failedRows === undefined || result.failedRows === 0);

      if (isFullSuccess) {
        if (projectId && activeSessionId) {
          try {
            const updatedSession = await saveSessionCheckpoint(
              projectId,
              activeSessionId,
              {
                lifecycleState: 'COMMITTED',
                currentStage: 'COMMITTED',
              },
              sessionVersion
            );
    if (!isImportCurrent()) return;
            setSessionVersion(updatedSession.version);
            sessionStorage.removeItem(`qsaudi_import_session_locator_${projectId}`);
          } catch {
    if (!isImportCurrent()) return;
            // Commit succeeded on business domain; ignore session close error
          }
        }
      } else {
        // Partial or failed commit: keep session active as REVIEW_REQUIRED, checkpoint updated batch, keep locator
        if (projectId && activeSessionId) {
          try {
            const cleanSnapshot = {
              totalRows: committedBatch.totalRows,
              validRows: committedBatch.validRows,
              warningRows: committedBatch.warningRows,
              errorRows: committedBatch.errorRows,
              requiresReviewRows: committedBatch.requiresReviewRows,
              committedRows: committedBatch.committedRows,
              rows: committedBatch.rows.map((r) => {
                const { rawInput, ...rest } = r as any;
                return rest;
              }),
            };

            const updatedSession = await saveSessionCheckpoint(
              projectId,
              activeSessionId,
              {
                lifecycleState: 'REVIEW_REQUIRED',
                currentStage: 'REVIEW',
                reviewSnapshot: cleanSnapshot,
              importBatch: prepareDurableBatch(committedBatch),
                validationIssues: committedBatch.issues || [],
                warningConfirmation: confirmWarnings,
                reviewAction: { action: 'PARTIAL_COMMIT_ATTEMPT' },
              },
              sessionVersion
            );
    if (!isImportCurrent()) return;
            setSessionVersion(updatedSession.version);
          } catch (err: any) {
    if (!isImportCurrent()) return;
            if (err?.code === 'VERSION_CONFLICT') {
              setProcessError(t('entityResolution.messages.version_conflict_partial_commit'));
            } else {
              console.warn('Failed to update partial commit checkpoint:', err);
            }
          }
        }
      }
    } catch (err: any) {
    if (!isImportCurrent()) return;
      alert(presentBatch4Message(t('admin_console.approval_failed', { error: presentBatch4Message(String(err.message), t) }), t));
    } finally {
    if (!isImportCurrent()) return;
      setIsCommitting(false);
    }
  };

  // Run Automated Tests
  const handleRunTests = async () => {
    if (!isImportCurrent()) return;
    setIsRunningTests(true);
    try {
      const report = await runGoogleSheetsImportTests();
    if (!isImportCurrent()) return;
      setTestReport(report);
    } catch (err: any) {
    if (!isImportCurrent()) return;
      console.error(err);
    } finally {
    if (!isImportCurrent()) return;
      setIsRunningTests(false);
    }
  };

  // Filtered Rows for Review Table
  const filteredRows = useMemo(() => {
    if (!batch) return [];
    if (filterTab === 'ALL') return batch.rows;
    if (filterTab === 'VALID') return batch.rows.filter((r) => r.status === 'VALID' || r.status === 'COMMITTED');
    if (filterTab === 'WARNING') return batch.rows.filter((r) => r.status === 'WARNING');
    if (filterTab === 'ERROR') return batch.rows.filter((r) => r.status === 'ERROR');
    if (filterTab === 'REJECTED') return batch.rows.filter((r) => r.status === 'REJECTED');
    return batch.rows;
  }, [batch, filterTab]);

  const filteredSpreadsheets = useMemo(() => {
    if (!searchQuery.trim()) return spreadsheets;
    const q = searchQuery.toLowerCase();
    return spreadsheets.filter(
      (s) => s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)
    );
  }, [spreadsheets, searchQuery]);

  return (
    <div className="space-y-6" dir={direction}>
      {checkpointStatus === 'SAVING' && <p role="status">{t('entityResolution.labels.saving')}</p>}
      {(checkpointStatus === 'UNSAVED' || checkpointStatus === 'CONFLICT') && <div role="alert" className="p-3 text-rose-600">
        <p>{t(checkpointStatus === 'CONFLICT' ? 'entityResolution.messages.version_conflict_refresh' : 'projects.batch4.checkpoint_persistence_failed')}</p>
        {checkpointStatus === 'CONFLICT' ? <button onClick={() => window.location.reload()}>{t('shared.error_boundary.reload')}</button> : <button onClick={async () => { const command = pendingCheckpoint.current; if (!command) return; try { const saved=await saveSessionCheckpoint(...command); if(isImportCurrent()) { setSessionVersion(saved.version); window.location.reload(); } } catch { /* Working state and retry remain visible. */ } }}>{t('shared.error_boundary.retry')}</button>}
      </div>}

      {batch&&canonicalRelationshipContext?.importResolution&&<section className="space-y-3">{Object.values(reviewGroups).flat().map(group=><details key={group.normalizedSourceKey} open={group.status!=='AUTO_RESOLVED'}><summary>{group.sourceValue}</summary><CanonicalResolutionDecision receipts={contextualReceipts} receiptScope={batch.importBatchId} canMutate={effectiveRole==='PROJECT_ADMIN'||effectiveRole==='SUPER_ADMIN'} projectId={projectId} context={canonicalRelationshipContext} group={group} carrierId={batch.rows.find(row=>group.rowNumbers.includes(row.rowNumber))?.entityResolutions?.carrier?.matchedId} isCurrent={isImportCurrent} disabled={isProcessing||isCreatingEntity} onSelect={id=>handleGroupResolutionDecision(group.entityType,group.normalizedSourceKey,'SELECT_ALTERNATE',{selectedEntityId:id})} onCreate={()=>setActiveCreateGroupKey(group.normalizedSourceKey)} onVerified={(fresh,id,prerequisite)=>applyVerifiedChoice(group,fresh,id,prerequisite)}/>{activeCreateGroupKey===group.normalizedSourceKey&&<ContextualCanonicalCreation key={`${projectId}:${batch.importBatchId}:${group.normalizedSourceKey}`} projectId={projectId} batch={batch} group={group} context={canonicalRelationshipContext} receipts={contextualReceipts} canMutate={effectiveRole==='PROJECT_ADMIN'||effectiveRole==='SUPER_ADMIN'} isCurrent={isImportCurrent} onClose={()=>setActiveCreateGroupKey(null)} onVerified={(fresh,id,prerequisite)=>applyVerifiedChoice(group,fresh,id,prerequisite)}/>}</details>)}</section>}

      {/* Top Banner: Mode & Title */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-100 flex items-center justify-center">
              <FileSpreadsheet className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-stone-900">{t('entityResolution.labels.sheets_import_title')}</h2>
                <span className="px-2.5 py-0.5 text-xs font-semibold bg-emerald-100 text-emerald-800 rounded-full">
                  BLOCK 33
                </span>
                {!isOnline && (
                  <span className="px-2.5 py-0.5 text-xs font-semibold bg-amber-100 text-amber-800 rounded-full flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    {t('shared.status.offline')}
                  </span>
                )}
              </div>
              <p className="text-sm text-stone-600 mt-1">
                {t('entityResolution.labels.sheets_import_description')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('IMPORT')}
              className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors ${
                activeTab === 'IMPORT'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              {t('entityResolution.labels.import_spreadsheets')}
            </button>
            <button
              onClick={() => {
                setActiveTab('TESTS');
                if (!testReport && !isRunningTests) handleRunTests();
              }}
              className={`px-4 py-2 text-sm font-semibold rounded-lg flex items-center gap-1.5 transition-colors ${
                activeTab === 'TESTS'
                  ? 'bg-stone-900 text-white shadow-sm'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              <PlayCircle className="w-4 h-4" />
              {t('entityResolution.labels.fourteen_test_tab')}
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'TESTS' ? (
        /* Automated Tests View */
        <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-stone-100 pb-4">
            <div>
              <h3 className="text-lg font-bold text-stone-900">{t('entityResolution.labels.block33_test_suite')}</h3>
              <p className="text-sm text-stone-500">
                {t('entityResolution.labels.block33_test_description')}
              </p>
            </div>
            <button
              onClick={handleRunTests}
              disabled={isRunningTests}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg flex items-center gap-2 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isRunningTests ? 'animate-spin' : ''}`} />
              {isRunningTests ? t('entityResolution.labels.running') : t('entityResolution.labels.rerun_tests')}
            </button>
          </div>

          {isRunningTests && (
            <div className="py-12 text-center text-stone-500">
              <RefreshCw className="w-8 h-8 animate-spin mx-auto text-emerald-600 mb-2" />
              <p>{t('entityResolution.labels.running_block33_tests')}</p>
            </div>
          )}

          {testReport && !isRunningTests && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-stone-50 p-4 rounded-xl border border-stone-200">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-white ${
                      testReport.allPassed ? 'bg-emerald-600' : 'bg-rose-600'
                    }`}
                  >
                    {testReport.passed}/{testReport.total}
                  </div>
                  <div>
                    <h4 className="font-bold text-stone-900">
                      {testReport.allPassed ? t('entityResolution.labels.all_checks_passed') : t('entityResolution.labels.some_checks_failed')}
                    </h4>
                    <p className="text-xs text-stone-500">
                      {t('entityResolution.labels.block33_tests_executed', { count: testReport.total })}</p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 text-xs font-bold rounded-full ${
                    testReport.allPassed ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {testReport.allPassed ? t('operations.passed_100') : t('legacyMigration.status.failed_2')}
                </span>
              </div>

              <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden">
                {testReport.results.map((testCase) => (
                  <div key={testCase.id} className="p-4 hover:bg-stone-50 flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold bg-stone-100 text-stone-800 px-2 py-0.5 rounded">
                          {testCase.id}
                        </span>
                        <span className="text-sm font-semibold text-stone-900">{batch4DiagnosticText(t, testCase.id, 'name', testCase.name)}</span>
                      </div>
                      <p className="text-xs text-stone-600">{testCase.notes}</p>
                      <div className="text-xs font-mono text-stone-500 bg-stone-50 p-2 rounded mt-1">
                        <div>{t('legacyMigration.labels.expected')} {testCase.expected}</div>
                        <div>{t('legacyMigration.labels.actual')} {testCase.actual}</div>
                      </div>
                    </div>
                    <div>
                      {testCase.passed ? (
                        <span className="flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t('legacyMigration.status.success_3')}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-xs font-bold text-rose-700 bg-rose-50 px-2.5 py-1 rounded-full border border-rose-200">
                          <XCircle className="w-3.5 h-3.5" />
                          {t('legacyMigration.status.failed_2')}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Main Import View */
        <div className="space-y-6">
          {/* Step 1 & 2: Spreadsheet Selection & Sheet Tabs */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-stone-100 pb-4">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 font-bold text-sm flex items-center justify-center">
                  1
                </span>
                <h3 className="font-bold text-stone-900">{t('entityResolution.labels.select_spreadsheet_tab')}</h3>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 absolute right-3 top-2.5 text-stone-400" />
                  <input
                    type="text"
                    placeholder={t('entityResolution.labels.search_spreadsheets')}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pr-9 pl-3 py-1.5 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 w-48 md:w-64"
                  />
                </div>
                <button
                  onClick={loadSpreadsheets}
                  disabled={isLoadingSpreadsheets || !isOnline}
                  className="p-2 border border-stone-200 text-stone-600 hover:bg-stone-50 rounded-lg transition disabled:opacity-50"
                  title={t('entityResolution.labels.refresh_list')}
                >
                  <RefreshCw className={`w-4 h-4 ${isLoadingSpreadsheets ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {fetchError && (
              <div className="p-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>{presentBatch4Message(fetchError, t)}</span>
              </div>
            )}

            {/* Spreadsheets Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {filteredSpreadsheets.map((s) => {
                const isSelected = selectedSpreadsheet?.id === s.id;
                return (
                  <div
                    key={s.id}
                    onClick={() => handleSelectSpreadsheet(s)}
                    className={`cursor-pointer p-4 rounded-xl border transition-all text-right ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/40 ring-2 ring-emerald-500/20 shadow-sm'
                        : 'border-stone-200 hover:border-stone-300 hover:bg-stone-50/60'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="p-2 bg-emerald-100 text-emerald-700 rounded-lg">
                        <FileSpreadsheet className="w-5 h-5" />
                      </div>
                      {s.webViewLink && (
                        <a
                          href={s.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-stone-400 hover:text-stone-600 p-1 rounded"
                          title={t('entityResolution.labels.open_google_sheets')}
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                    <h4 className="font-bold text-stone-900 text-sm mt-3 line-clamp-1">{s.name}</h4>
                    <p className="text-xs font-mono text-stone-400 mt-0.5 truncate">{t('shared.labels.identifier')} {s.id}</p>

                    <div className="flex items-center justify-between text-xs text-stone-500 mt-3 pt-3 border-t border-stone-100">
                      <span>{s.sheets?.length || 1} {t('entityResolution.labels.worksheet_tabs')}</span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {s.modifiedTime ? new Date(s.modifiedTime).toLocaleDateString(locale, { calendar: 'islamic-umalqura' }) : t('shared.labels.unspecified')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sheet Tabs Selection */}
            {selectedSpreadsheet && selectedSpreadsheet.sheets && selectedSpreadsheet.sheets.length > 0 && (
              <div className="bg-stone-50 p-4 rounded-xl border border-stone-200 space-y-3">
                <label className="block text-xs font-bold text-stone-700">
                  {t('entityResolution.labels.select_worksheet')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {selectedSpreadsheet.sheets.map((tab) => (
                    <button
                      key={tab.sheetId}
                      onClick={async () => { if (activeSessionId && selectedSpreadsheet) { await handleSelectSpreadsheet(selectedSpreadsheet); if (checkpointFailed.current) return; } setSelectedSheetTab(tab.title); }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all ${
                        selectedSheetTab === tab.title
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                      }`}
                    >
                      {tab.title} {tab.rowCount ? t('entityResolution.labels.row_count', { count: tab.rowCount }) : ''}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Action to Process Sheet */}
            <div className="flex items-center justify-between pt-2">
              <div className="text-xs text-stone-500 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>{t('entityResolution.labels.eight_checks_before_commit')}</span>
              </div>

              <button
                onClick={handleProcessSheet}
                disabled={!selectedSpreadsheet || isProcessing || !isOnline}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl flex items-center gap-2 shadow-sm transition disabled:opacity-50"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{t('entityResolution.labels.analyzing_worksheet')}</span>
                  </>
                ) : (
                  <>
                    <span>{t('entityResolution.labels.process_worksheet')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>

            {processError && (
              <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm flex items-center gap-2">
                <XCircle className="w-4 h-4 flex-shrink-0" />
                <span>{presentBatch4Message(processError, t)}</span>
              </div>
            )}
          </div>

          {/* Step 3: Visual Pipeline Stepper & Review Table */}
          {batch && (
            <div className="bg-white border border-stone-200 rounded-xl p-6 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-stone-100 pb-4">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 font-bold text-sm flex items-center justify-center">
                    2
                  </span>
                  <h3 className="font-bold text-stone-900">{t('entityResolution.labels.shipment_human_review')}</h3>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono bg-stone-100 px-2 py-1 rounded text-stone-600">
                    {t('entityResolution.labels.batch_identifier')} {batch.importBatchId}
                  </span>
                  <span className="font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                    {t('entityResolution.labels.import_source')} {batch.source.sourceType}
                  </span>
                </div>
              </div>

              {/* 10-Stage Visual Stepper */}
              <div className="bg-stone-50 p-4 rounded-xl border border-stone-200">
                <div className="text-xs font-bold text-stone-500 mb-3 flex items-center justify-between">
                  <span>{t('entityResolution.labels.ten_stage_pipeline')}</span>
                  <span className="text-emerald-700 font-bold">{t('entityResolution.labels.current_stage')} {batch.currentStage}</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                  {UNIFIED_IMPORT_PIPELINE_STAGES.map((stg, idx) => {
                    const isPassed =
                      UNIFIED_IMPORT_PIPELINE_STAGES.indexOf(batch.currentStage) >= idx;
                    const isCurrent = batch.currentStage === stg;
                    return (
                      <div
                        key={stg}
                        className={`p-2 rounded-lg text-center text-xs font-mono font-bold transition-all border ${
                          isCurrent
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-400/20'
                            : isPassed
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-white text-stone-400 border-stone-200'
                        }`}
                      >
                        <div className="text-[10px] text-stone-400 font-sans">{t('entityResolution.labels.stage_unit')} {idx + 1}</div>
                        <div>{stg}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Stats Counters */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div className="p-3 rounded-xl border border-stone-200 bg-stone-50">
                  <div className="text-xs text-stone-500">{t('legacyMigration.labels.txt_37ac91')}</div>
                  <div className="text-xl font-bold text-stone-900 mt-1">{batch.totalRows}</div>
                </div>
                <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50">
                  <div className="text-xs text-emerald-700 font-semibold">{t('entityResolution.labels.valid_rows')}</div>
                  <div className="text-xl font-bold text-emerald-800 mt-1">{batch.validRows}</div>
                </div>
                <div className="p-3 rounded-xl border border-amber-200 bg-amber-50">
                  <div className="text-xs text-amber-700 font-semibold">{t('entityResolution.labels.nonblocking_warnings')}</div>
                  <div className="text-xl font-bold text-amber-800 mt-1">{batch.warningRows}</div>
                </div>
                <div className="p-3 rounded-xl border border-rose-200 bg-rose-50">
                  <div className="text-xs text-rose-700 font-semibold">{t('entityResolution.labels.blocking_errors')}</div>
                  <div className="text-xl font-bold text-rose-800 mt-1">{batch.errorRows}</div>
                </div>
                <div className="p-3 rounded-xl border border-amber-200 bg-amber-50">
                  <div className="text-xs text-amber-700 font-semibold">{t('entityResolution.labels.duplicate_records')}</div>
                  <div className="text-xl font-bold text-amber-800 mt-1">{batch.rows.filter((r) => r.duplicateInfo?.isDuplicate).length}</div>
                </div>
              </div>

              {/* True Exception Queue Section */}
              <div className="p-5 rounded-2xl bg-amber-50/40 border border-amber-200/80 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-amber-200/60">
                  <div>
                    <h3 className="text-base font-black text-amber-900 flex items-center gap-2">
                      <ShieldAlert className="w-5 h-5 text-amber-600" />
                      <span>{t('entityResolution.labels.exception_queue')}</span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-amber-200 text-amber-900">
                        {rowExceptions.length} {t('analytics.ui.exception')}
                      </span>
                    </h3>
                    <p className="text-xs text-amber-800/80 mt-1">
                      {t('entityResolution.labels.exception_queue_description')}
                    </p>
                  </div>
                </div>

                {rowExceptions.length === 0 ? (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>{t('entityResolution.labels.no_pending_exceptions')}</span>
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-amber-200/80 rounded-xl bg-white">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-amber-100/50 border-b border-amber-200 text-amber-950 font-bold">
                        <tr>
                          <th className="p-3 w-12 text-center">#</th>
                          <th className="p-3">{t('analytics.column.exception_type')}</th>
                          <th className="p-3">{t('entityResolution.labels.shipment_identification')}</th>
                          <th className="p-3">{t('entityResolution.labels.exception_reasons_notes')}</th>
                          <th className="p-3 text-center">{t('entityResolution.labels.available_actions')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-amber-100">
                        {rowExceptions.map((row: ImportRow) => {
                          const canonical = row.canonical || {};
                          const hasBlocking = row.validationIssues?.some((i) => i.severity === 'BLOCKING' || i.blocking);
                          const isError = row.status === 'ERROR' || row.reviewStatus === 'error';
                          const isWarning = row.status === 'WARNING' || row.reviewStatus === 'requires_review';
                          const isDuplicate = Boolean(row.duplicateInfo?.isDuplicate);

                          return (
                            <tr key={row.rowNumber} className="hover:bg-amber-50/50 transition-colors">
                              <td className="p-3 text-center font-mono font-bold text-stone-700">
                                {row.rowNumber}
                              </td>

                              <td className="p-3">
                                <div className="flex flex-col gap-1 items-start">
                                  {hasBlocking || isError ? (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 inline-flex items-center gap-1">
                                      <XCircle className="w-3 h-3 text-rose-600" /> {t('entityResolution.labels.blocking_error')}
                                    </span>
                                  ) : isDuplicate ? (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 inline-flex items-center gap-1">
                                      <AlertTriangle className="w-3 h-3 text-amber-600" /> {t('entityResolution.labels.duplicate_row')}
                                    </span>
                                  ) : isWarning ? (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 inline-flex items-center gap-1">
                                      <AlertTriangle className="w-3 h-3 text-amber-600" /> {t('entityResolution.labels.warning_needs_review')}
                                    </span>
                                  ) : null}
                                </div>
                              </td>

                              <td className="p-3">
                                <div className="font-bold text-stone-900">
                                  {canonical.carrier || `${t('legacyMigration.labels.carrier_2')}: ${t('shared.labels.unspecified')}`} | {canonical.materialType || `${t('legacyMigration.labels.material_2')}: ${t('shared.labels.unspecified')}`}
                                </div>
                                <div className="text-[11px] text-stone-600 mt-0.5 font-mono">
                                  {t('operations.ticket')} {canonical.ticketId || '—'} {`| ${t('operations.truck_plate')}:`} {canonical.truckNo || '—'} {`| ${t('entityResolution.labels.driver_name')}:`} {canonical.driverName || '—'}
                                </div>
                              </td>

                              <td className="p-3 max-w-md">
                                {row.validationIssues && row.validationIssues.length > 0 ? (
                                  <div className="text-rose-800 text-[11px] font-bold space-y-0.5">
                                    {row.validationIssues.map((e, idx) => (
                                      <div key={idx}>• {presentBatch4Message(e.messageAr || e.message, t)}</div>
                                    ))}
                                  </div>
                                ) : isDuplicate ? (
                                  <div className="text-amber-800 text-[11px] font-bold">
                                    {row.duplicateInfo?.reason || t('entityResolution.labels.duplicate_shipment_detected')}
                                  </div>
                                ) : (
                                  <span className="text-stone-500 text-[11px]">{t('entityResolution.labels.review_decision_required')}</span>
                                )}
                              </td>

                              <td className="p-3 text-center">
                                <div className="flex items-center justify-center gap-1.5">
                                  {!hasBlocking && !isError && (
                                    <button
                                      onClick={() => handleRowAction(row.rowNumber, 'ACCEPT_WARNING')}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                                      title={t('entityResolution.labels.accept_warning_approve_row')}
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>{t('entityResolution.labels.accept_warning')}</span>
                                    </button>
                                  )}

                                  <button
                                    onClick={() => handleRowAction(row.rowNumber, 'REJECT_ROW')}
                                    className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-rose-100 text-stone-700 hover:text-rose-800 text-[11px] font-bold transition-colors flex items-center gap-1 cursor-pointer"
                                    title={t('entityResolution.labels.exclude_row')}
                                  >
                                    <X className="w-3.5 h-3.5 text-rose-600" />
                                    <span>{t('legacyMigration.labels.exclude_record')}</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Collapsible Full Batch Reference Table Control */}
              <div className="pt-2 border-t border-stone-200">
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => setShowFullBatchTable(!showFullBatchTable)}
                    className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <Eye className="w-4 h-4 text-stone-600" />
                    <span>
                      {showFullBatchTable
                        ? t('entityResolution.labels.hide_full_batch_table')
                        : t('entityResolution.labels.show_full_batch_table', { count: batch.rows.length })}
                    </span>
                  </button>
                </div>

                {showFullBatchTable && (
                  <div className="mt-4 space-y-4">
                    {/* Filter Tabs */}
              <div className="flex items-center gap-2 border-b border-stone-100 pb-2">
                <button
                  onClick={() => setFilterTab('ALL')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg ${
                    filterTab === 'ALL' ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {t('admin_console.filter_all')} ({batch.rows.length})
                </button>
                <button
                  onClick={() => setFilterTab('VALID')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg ${
                    filterTab === 'VALID' ? 'bg-emerald-600 text-white' : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {t('entityResolution.labels.valid_rows')} ({batch.validRows})
                </button>
                <button
                  onClick={() => setFilterTab('WARNING')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg ${
                    filterTab === 'WARNING' ? 'bg-amber-600 text-white' : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {t('entityResolution.labels.warnings')} ({batch.warningRows})
                </button>
                <button
                  onClick={() => setFilterTab('ERROR')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg ${
                    filterTab === 'ERROR' ? 'bg-rose-600 text-white' : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {t('entityResolution.labels.blocking_errors')} ({batch.errorRows})
                </button>
              </div>

              {/* Review Table */}
              <div className="border border-stone-200 rounded-xl overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold">
                    <tr>
                      <th className="p-3">#</th>
                      <th className="p-3">{t('field_operations.ticket_number_label')}</th>
                      <th className="p-3">{t('operations.truck_plate')}</th>
                      <th className="p-3">{t('entityResolution.labels.carrier_driver')}</th>
                      <th className="p-3">{t('legacyMigration.labels.material_2')}</th>
                      <th className="p-3">{t('entityResolution.labels.weights_tare_gross_net')}</th>
                      <th className="p-3">{t('entityResolution.labels.status_warnings')}</th>
                      <th className="p-3 text-center">{t('entityResolution.labels.review_action')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredRows.map((row) => {
                      const canonical = row.canonical || {};
                      const hasBlocking = row.validationIssues.some((i) => i.blocking);
                      const hasWarnings = row.validationIssues.some((i) => !i.blocking);
                      const isRejected = row.status === 'REJECTED';
                      const needsResolution = GoogleSheetsPipelineService.rowRequiresEntityResolution(row) || row.reviewStatus === 'requires_review';

                      return (
                        <React.Fragment key={row.rowNumber}>
                          <tr className={`hover:bg-stone-50/80 transition-colors ${
                            isRejected ? 'bg-stone-100 opacity-60' : hasBlocking ? 'bg-rose-50/30' : hasWarnings ? 'bg-amber-50/30' : ''
                          }`}>
                            <td className="p-3 font-mono text-stone-400 font-bold">{row.rowNumber}</td>
                            <td className="p-3 font-mono font-bold text-stone-900">{canonical.ticketId || '—'}</td>
                            <td className="p-3 font-semibold text-stone-800">{canonical.truckNo || '—'}</td>
                            <td className="p-3">
                              <div className="font-semibold text-stone-900">{canonical.carrier || t('shared.labels.unspecified')}</div>
                              <div className="text-stone-400 text-[11px]">{canonical.driverName || t('entityResolution.labels.no_driver')}</div>
                            </td>
                            <td className="p-3 font-medium text-stone-700">{canonical.materialType || '—'}</td>
                            <td className="p-3 font-mono">
                              <div className="text-stone-500">
                                {`${t('field_operations.tare_weight_ticket')}:`} {canonical.tareWeight ?? '—'} {`| ${t('operations.gross')}`} {canonical.grossWeight ?? '—'}
                              </div>
                              <div className="font-bold text-stone-900">
                                {t('operations.net_weight')} {canonical.netWeight ?? '—'} {t('shared.units.kg')}
                                {canonical.destNetWeight ? t('entityResolution.labels.destination_weight_suffix', { weight: canonical.destNetWeight }) : ''}
                              </div>
                            </td>
                            <td className="p-3">
                              {row.status === 'COMMITTED' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                                  <CheckCircle2 className="w-3 h-3" /> {t('entityResolution.labels.committed_status')}
                                </span>
                              ) : row.status === 'REJECTED' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-stone-200 text-stone-700">
                                  <X className="w-3 h-3" /> {t('entityResolution.labels.row_excluded')}
                                </span>
                              ) : hasBlocking ? (
                                <div className="space-y-1">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
                                    <XCircle className="w-3 h-3" /> {t('entityResolution.labels.blocking_error')}
                                  </span>
                                  <div className="text-[10px] text-rose-600">
                                    {presentBatch4Message(row.validationIssues.find((i) => i.blocking)?.messageAr || '', t)}
                                  </div>
                                </div>
                              ) : hasWarnings ? (
                                <div className="space-y-1">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                                    <AlertTriangle className="w-3 h-3" /> {t('entityResolution.labels.warning_status')}
                                  </span>
                                  <div className="text-[10px] text-amber-700">
                                    {row.validationIssues.map((i) => presentBatch4Message(i.messageAr || i.message, t)).join(' | ')}
                                  </div>
                                </div>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                                  <CheckCircle2 className="w-3 h-3" /> {t('entityResolution.labels.ready_for_approval')}
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-center">
                              {row.status !== 'COMMITTED' && (
                                <div className="flex items-center justify-center gap-1">
                                  {hasWarnings && row.status !== 'REJECTED' && (
                                    <button
                                      onClick={() => handleRowAction(row.rowNumber, 'ACCEPT_WARNING')}
                                      className="p-1 text-emerald-700 hover:bg-emerald-50 rounded border border-emerald-200 cursor-pointer"
                                      title={t('entityResolution.labels.accept_warning')}
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {row.status !== 'REJECTED' ? (
                                    <button
                                      onClick={() => handleRowAction(row.rowNumber, 'REJECT_ROW')}
                                      className="p-1 text-rose-700 hover:bg-rose-50 rounded border border-rose-200 cursor-pointer"
                                      title={t('entityResolution.labels.exclude_this_row')}
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  ) : (
                                     <span className="text-[10px] text-stone-400 font-bold">{t('entityResolution.labels.row_excluded')}</span>
                                   )}
                                </div>
                              )}
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              </div>
            )}
          </div>

          {/* Final Review & Pre-Commit Summary Section */}
          {(() => {
            const readyValidCount = batch.rows.filter(
              (r) => (r.status === 'VALID' || r.reviewStatus === 'accepted') && r.status !== 'REJECTED' && r.status !== 'COMMITTED'
            ).length;
            const pendingWarningCount = batch.rows.filter(
              (r) => (r.status === 'WARNING' || r.reviewStatus === 'requires_review') && r.status !== 'REJECTED' && r.status !== 'COMMITTED'
            ).length;
            const blockingErrorCount = batch.rows.filter(
              (r) => (r.status === 'ERROR' || r.reviewStatus === 'error' || r.validationIssues?.some((i) => i.blocking)) && r.status !== 'REJECTED' && r.status !== 'COMMITTED'
            ).length;
            const rejectedCount = batch.rows.filter((r) => r.status === 'REJECTED').length;
            const eligibleCommitCount = batch.rows.filter(
              (r) => (r.status === 'VALID' || r.reviewStatus === 'accepted' || (r.status === 'WARNING' && confirmWarnings)) && r.status !== 'REJECTED' && r.status !== 'COMMITTED'
            ).length;

            const cannotCommitReason =
              unresolvedGroups.length > 0
                ? t('entityResolution.messages.unresolved_entities_block_commit', { count: unresolvedGroups.length })
                : blockingErrorCount > 0
                ? t('entityResolution.messages.blocking_rows_need_correction', { count: blockingErrorCount })
                : rowExceptions.length > 0 && !confirmWarnings && pendingWarningCount > 0
                ? t('entityResolution.messages.pending_warnings_need_acceptance', { count: pendingWarningCount })
                : eligibleCommitCount === 0
                ? t('entityResolution.messages.no_eligible_rows')
                : null;

            return (
              <div className="p-5 rounded-2xl bg-stone-50 border border-stone-200 space-y-5">
                <div className="border-b border-stone-200 pb-3">
                  <h4 className="font-black text-stone-900 text-sm flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-600" />
                    <span>{t('entityResolution.labels.precommit_breakdown')}</span>
                  </h4>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {t('entityResolution.labels.precommit_breakdown_description')}
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-center">
                  <div className="p-2.5 rounded-xl bg-white border border-stone-200">
                    <div className="text-[10px] font-bold text-stone-500">{t('entityResolution.labels.batch_total')}</div>
                    <div className="text-sm font-black text-stone-900 font-mono mt-0.5">{batch.totalRows}</div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                    <div className="text-[10px] font-bold text-emerald-800">{t('entityResolution.labels.valid_ready_rows')}</div>
                    <div className="text-sm font-black text-emerald-900 font-mono mt-0.5">{readyValidCount}</div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                    <div className="text-[10px] font-bold text-amber-800">{t('entityResolution.labels.pending_warnings')}</div>
                    <div className="text-sm font-black text-amber-900 font-mono mt-0.5">{pendingWarningCount}</div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                    <div className="text-[10px] font-bold text-rose-800">{t('entityResolution.labels.blocking_errors')}</div>
                    <div className="text-sm font-black text-rose-900 font-mono mt-0.5">{blockingErrorCount}</div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-stone-100 border border-stone-200">
                    <div className="text-[10px] font-bold text-stone-600">{t('entityResolution.labels.excluded_rows')}</div>
                    <div className="text-sm font-black text-stone-700 font-mono mt-0.5">{rejectedCount}</div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                    <div className="text-[10px] font-bold text-amber-800">{t('entityResolution.labels.pending_entities')}</div>
                    <div className="text-sm font-black text-amber-900 font-mono mt-0.5">{unresolvedGroups.length}</div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-amber-100/60 border border-amber-300">
                    <div className="text-[10px] font-bold text-amber-900">{t('entityResolution.labels.pending_exceptions')}</div>
                    <div className="text-sm font-black text-amber-950 font-mono mt-0.5">{rowExceptions.length}</div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-emerald-600 text-white border border-emerald-700 shadow-2xs">
                    <div className="text-[10px] font-bold opacity-90">{t('entityResolution.labels.ready_for_approval')}</div>
                    <div className="text-sm font-black font-mono mt-0.5">{eligibleCommitCount}</div>
                  </div>
                </div>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-3 border-t border-stone-200">
                  <div className="space-y-1.5 max-w-xl">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmWarnings}
                        onChange={(e) => setConfirmWarnings(e.target.checked)}
                        className="w-4 h-4 text-emerald-600 rounded border-stone-300 focus:ring-emerald-500 cursor-pointer"
                      />
                      <span className="text-xs font-black text-stone-900">
                        {t('entityResolution.labels.allow_warnings_commit')}
                      </span>
                    </label>
                    <p className="text-[11px] text-stone-500 pr-6">
                      {t('entityResolution.labels.fatal_excluded_never_committed')}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <button
                      onClick={handleCommit}
                      disabled={isCommitting || Boolean(cannotCommitReason)}
                      className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-sm transition flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      {isCommitting ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>{t('entityResolution.labels.committing_shipments')}</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{t('entityResolution.labels.eligible_shipments_count', { count: eligibleCommitCount })}</span>
                        </>
                      )}
                    </button>

                    {cannotCommitReason && (
                      <span className="text-[11px] text-rose-700 font-bold max-w-xs text-left">
                        {presentBatch4Message(cannotCommitReason, t)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

                {commitResult && (
                  <div
                    className={`p-4 rounded-xl border text-sm flex items-start gap-3 ${
                      commitResult.success
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                  >
                    {commitResult.success ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-bold">
                        {commitResult.success
                          ? t('entityResolution.messages.shipments_committed_count', { count: commitResult.committedRows })
                          : t('entityResolution.messages.shipment_approval_failed')}
                      </div>
                      <div className="text-xs text-stone-600 mt-1 font-mono">
                        {t('weighbridge.labels.txt_24fc12')} {commitResult.operationId} {t('entityResolution.labels.batch_identifier')} {commitResult.importBatchId}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
  );
};

export function GoogleSheetsImportSection(props: GoogleSheetsImportSectionProps) {
  const projectId=props.projectId || '';
  const {t}=useI18n();
  if(props.pipelineContext&&props.pipelineContext.projectId!==projectId)return <p role="alert">{t('import.resolution.stale')}</p>;
  return <CanonicalImportBoundary key={projectId} projectId={projectId} owner={JSON.stringify(props.authContext||props.userId)}>{(context,reload,isCurrent)=><GoogleSheetsImportContent {...props} canonicalRelationshipContext={context} pipelineContext={props.pipelineContext ? { ...props.pipelineContext, projectId, knownEntities: ImportProjectContextAdapter.toPipelineKnownEntities(context), resolutionContext: context.importResolution } : undefined} reloadCanonicalContext={reload} isImportCurrent={isCurrent}/>}</CanonicalImportBoundary>;
}
