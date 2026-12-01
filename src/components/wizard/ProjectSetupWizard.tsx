import {OpenProjectOperations} from './OpenProjectOperations';
import {GlobalRegistryEnrollment} from '../import/GlobalRegistryEnrollment';
import {RosterBulkApproval} from '../import/RosterBulkApproval';
import {ImportMaterialSelection} from '../import/ImportMaterialSelection';
import {rosterBulkItems,fenceBulkDisplacements,executeBulkRoster,type BulkRosterItem} from '../../services/import/rosterBulkResolution';
import {discoverRosterIdentities} from '../../services/import/rosterBulkClient';
import {bindRosterMaterial,needsBatchMaterial,materialRowsReady} from '../../services/import/rosterMaterialBinding';
import {ImportOverlay} from '../import/ImportOverlay';
import {useImportConfirmation} from '../import/ImportConfirmation';
import {RosterInteractionAuthority} from '../../services/import/rosterInteractionAuthority';
import {readWorkspaceContinuation} from '../../runtime/workspaceProvisioningResume';
import {WorkspaceEnsurePanel} from './WorkspaceEnsurePanel';
import {workspaceAutomationNeedsScope,authorizeBoundWorkspaceExecution,workspaceNeedsReauthorization,workspaceAuthorizationMessageKey} from '../../utils/workspaceAuthorization';
import {OperationalConfigurationForm} from './OperationalConfigurationForm';
import {WorkspaceAutomationRecovery} from './WorkspaceAutomationRecovery';
import {workspaceFailureCode,visiblePreviousWorkspaceError} from '../../utils/workspaceGenerationErrors';
import { beginWorkspaceIntent, workspaceIntentCurrent, type WorkspaceAuthorizationIntent } from '../../utils/workspaceAuthorizationIntent';
import { continuityStateLabel,workspaceDestinationMessageKey } from '../../utils/googleWorkspaceErrors';
import {workspaceScopeDiagnosticCode} from '../../utils/googleWorkspaceScopes';
import {workspaceGenerationDiagnosticCode} from '../../utils/workspaceGenerationDiagnostics';
import type { ProjectGoogleStatus } from '../../types/projectGoogleWorkspace';
import {canPresentProjectAction} from '../../utils/permissions';
import {PricingCleanupAction} from './PricingCleanupAction';
import {ProjectMaintenancePanel} from './ProjectMaintenancePanel';
import { pricingResolutionWindow, canonicalPricingRule } from '../../services/pricing.service';
import { PricingRuleValidator } from '../../validators/pricingRule.validator';
import { WORKSPACE_TABS } from '../../types/workspace';
import { reconcileRosterResumeStage, rosterResumeJourney, RosterJourneyLifetime, verifyRosterRemoteSource } from '../../services/import/rosterResumeJourney';
import type { ImportExecutionStatus } from '../../types/importExecution';
import type { CreateImportSessionPayload, ImportSessionRecord } from '../../types/importSession';
import { acceptedSourceRevision, prepareDurableBatch, sourceFingerprint, verifySourceReattach } from '../../services/import/durableSessionContract';
import { ContextualCanonicalCreation } from '../import/ContextualCanonicalCreation';
import { ContextualPrerequisiteReceipts } from '../../services/import/contextualCanonicalCreation.service';
import { RosterSemanticReview, intentIssueKey } from '../import/RosterSemanticReview';
import { buildRosterCanonicalIntent, attachReviewedRosterIntent } from '../../services/import/rosterCanonicalIntent.service';
import type { GlobalKind } from '../../utils/globalIdentityPolicy';
import { resolutionErrorKey } from '../../i18n/importResolution';
import { validateRosterFile, RosterSourceError, rosterErrorKey } from '../../services/import/rosterSourceContract';
import { SetupReadinessPanel } from './SetupReadinessPanel';
import {SetupJourneySummary} from './SetupJourneySummary';
import {RosterJourneyStatus} from '../import/RosterJourneyStatus';
import { isEvaluatedReadiness, type EvaluatedReadinessView } from '../../i18n/readinessPresentation';
import { FleetSetupWorkspace } from './FleetSetupWorkspace';
import { SetupMutationSession, setupCommand, postSetupJson } from '../../services/setupOrchestration.service';
import { setupErrorKey } from '../../i18n/setupErrors';
import { ProjectContextLifetime, type ProjectContextToken } from '../../utils/projectContextLifetime';
import { ProjectAccessView } from './ProjectAccessView';
import { presentBatch4Message } from '../../i18n/batch4Messages';
import { batch4FieldLabel, batch4LayerLabel, batch4RosterStageLabel } from '../../i18n/batch4Presentation';
import {formatDay} from '../../ui/format';
import {IMPORT_STEPS, importStepIndex} from '../import/importSteps';
import React, { useState, useEffect, useMemo, useCallback, useRef, useLayoutEffect } from 'react';
import { ProjectSetupCard, projectFilterOf, type ProjectFilter } from './ProjectSetupCard';
import { 
  Building2, 
  Boxes, 
  Truck, 
  CircleDollarSign, 
  Users, 
  FolderSync, 
  ShieldCheck, 
  ArrowRight, 
  ArrowLeft, 
  Sparkles, 
  Plus, 
  Edit3, 
  Trash2, 
  Check, 
  X, 
  UploadCloud, 
  RefreshCw, 
  FileSpreadsheet, 
  Lock, 
  Unlock, 
  AlertTriangle,
  ChevronDown,
  CheckCircle2,
  HelpCircle,
  FileText,
  UserCheck,
  LayoutDashboard,
  RotateCcw,
  Clock,
  AlertCircle,
  Loader2
} from 'lucide-react';
import { useI18n } from '../../i18n';
import { ProjectEntity, MaterialEntity, CarrierEntity, PricingRuleEntity } from '../../types/entities';
import { AuthUserContext } from '../../types/common';
import { projectService } from '../../services/project.service';
import { projectRepository } from '../../repositories/project.repository';
import { materialRepository } from '../../repositories/material.repository';
import { carrierRepository } from '../../repositories/carrier.repository';
import { pricingRuleRepository, type PricingRuleSummary } from '../../repositories/pricingRule.repository';
import { clientWorkspaceService } from '../../services/workspace.service';
import { DriverTruckPipelineService } from '../../services/import/driverTruckPipeline.service';
import { entityResolutionCommandService } from '../../services/import/entityResolutionCommand.service';
import { RosterBatchReviewService, ReviewGroupEntityType } from '../../services/import/rosterBatchReview.service';
import { canonicalRelationshipContextService } from '../../services/canonicalRelationshipContext.service';
import { ImportProjectContextAdapter } from '../../services/import/importProjectContext.adapter';
import { smartSourceDiscoveryService, DiscoveryResult } from '../../services/import/smartSourceDiscovery.service';
import { 
  DriverTruckCanonicalMappingTarget, 
  ROSTER_CANONICAL_FIELD_OPTIONS, 
  translateDiscoveryToRosterTarget,
  validateRosterMapping
} from '../../services/import/driverTruckImport';
import { ExcelCsvColumnMapper } from '../../services/import/columnMapper.service';
import { ImportSource, ImportResult, UnifiedImportBatch } from '../../types/unifiedImport';
import * as XLSX from 'xlsx';
import { auth } from '../../firebase/config';
import { CarrierEditorModal } from '../masterData/CarrierEditorModal';
import { MaterialEditorModal } from '../masterData/MaterialEditorModal';
import { RosterCarrierResolutionLayer, checkCarrierResolutionReadiness } from '../import/RosterCarrierResolutionLayer';
import { RosterMaterialResolutionLayer, checkMaterialResolutionReadiness } from '../import/RosterMaterialResolutionLayer';
import { RosterDriverTruckResolutionLayer, extractGroupCarrierContext } from '../import/RosterDriverTruckResolutionLayer';
import { RosterFinalReviewLayer, classifyFinalReviewBlocker } from '../import/RosterFinalReviewLayer';
import { RosterCommitResultLayer } from '../import/RosterCommitResultLayer';
import { RelationshipContext } from '../../types/dataQuality';
import { CarrierCreationResult } from '../../services/carrierManagementClient.service';
import { MaterialCreationResult } from '../../services/materialManagementClient.service';
import { 
  RosterSmartImportStage, 
  ROSTER_STAGE_DEFINITIONS, 
  RosterSmartImportWorkflowService,
  RosterWorkflowContext
} from '../../services/import/rosterSmartImportWorkflow.service';
import { RosterEntityReviewGroup } from '../../services/import/rosterBatchReview.service';
import { importSessionClientService, ImportSessionVersionConflictError } from '../../services/importSessionClient.service';
import { 
  SafeDiscoveryMetadata, 
  ImportSessionLifecycleState,
  LIFECYCLE_TO_ROSTER_STAGE_MAP,
  ROSTER_STAGE_TO_LIFECYCLE_MAP,
  UpdateImportSessionPayload
} from '../../types/importSession';
import { projectCanonicalRefreshService, ProjectCanonicalRefreshSnapshot } from '../../services/projectCanonicalRefresh.service';
import { 
  isProjectOperationallyMutable, 
  canPerformOperationalMutation, 
  ACTIVE_PROJECT_OPERATIONAL_NOTICE_AR 
} from '../../services/projectMutability.policy';
import {
  ProjectSetupLayer,
  PROJECT_SETUP_LAYERS,
  canEnterProjectSetupLayer,
  NavigationGateContext
} from '../../services/projectSetupWorkflow.service';

const PROJECT_STATUS_KEYS: Record<ProjectEntity['status'], string> = {
  SETUP: 'setup.closure.status.SETUP', READY_FOR_REVIEW: 'setup.closure.status.READY_FOR_REVIEW',
  APPROVED: 'analytics.column.approved', ACTIVE: 'setup.status.ACTIVE', SUSPENDED: 'setup.status.SUSPENDED',
  ARCHIVED: 'setup.closure.status.ARCHIVED', PLANNING: 'setup.closure.status.PLANNING', DRAFT: 'operations.draft',
};

const LAYER_ICONS: Record<ProjectSetupLayer, React.ComponentType<any>> = {
  FOUNDATION: Building2,
  WORKSPACE: FolderSync,
  MATERIALS: Boxes,
  CARRIERS: Truck,
  ROSTER: FileSpreadsheet,
  PRICING: CircleDollarSign,
  ACCESS: Users,
  REVIEW_ACTIVATION: ShieldCheck
};


const setupAddButtonClass='inline-flex h-11 items-center gap-1.5 rounded-xl border border-dashed border-stone-600 px-3 text-sm font-bold text-amber-400 hover:bg-stone-800';
const setupEditButtonClass='inline-flex h-11 items-center justify-center gap-1.5 self-start rounded-xl border border-stone-700 px-4 text-sm font-bold text-stone-200 hover:bg-stone-800 hover:text-amber-400';
const materialUnitLabelKey=(unit?:string)=>unit==='M3'?'materials.labels.txt_6688ac':unit==='TRIP'?'entityResolution.labels.unit_trip_load':'entityResolution.labels.unit_ton_weight';

export interface ServerReadinessBlocker {
  code: string;
  message: string;
}

export interface ServerReadinessDTO extends EvaluatedReadinessView {
  projectId: string;
  ready: boolean;
  evaluatedAt: string;
  blockers: ServerReadinessBlocker[];
  candidatePath?: {
    driverId: string;
    truckId: string;
    carrierId: string;
    materialId: string;
  } | null;
}

export interface ProjectSetupWizardProps {
  projects: ProjectEntity[];
  authContext: AuthUserContext;
  selectedProjectId?: string;
  onSelectProject?: (projectId: string | null) => void;
  onProjectChanged?: (project: ProjectEntity) => void;
  onOpenProjectOperations?: (projectId:string)=>void;
  entryIntent?: {projectId:string;actorId:string;layer:'ROSTER'};
  onEntryIntentConsumed?: (intent:NonNullable<ProjectSetupWizardProps['entryIntent']>)=>void;
}

export interface ProjectWorkspaceSyncParams {
  project: {
    projectId: string;
    projectCode?: string;
    nameAr?: string;
    nameEn?: string;
    clientName?: string;
    settings?: {
      googleDriveFolderId?: string;
      googleSpreadsheetId?: string;
    };
    [key: string]: any;
  } | null;
  isSyncingGoogle: boolean;
  setIsSyncingGoogle: (val: boolean) => void;
  setSyncNotice: (notice: { type: 'success' | 'error'; text: string } | null) => void;
  workspaceService?: typeof clientWorkspaceService;
  isCurrent?: () => boolean;
  onWorkspaceStatus?: (status: ProjectGoogleStatus) => void;
  workspaceStatus?: ProjectGoogleStatus | null; // Presentation only; never execution authority.
  requestAutomationScope?:boolean;
}

export async function executeProjectWorkspaceSyncOrchestration(
  params: ProjectWorkspaceSyncParams
): Promise<void> {
  const {
    project,
    isSyncingGoogle,
    setIsSyncingGoogle: updateBusy,
    setSyncNotice: updateNotice,
    isCurrent = () => true,
    workspaceService = clientWorkspaceService,
  } = params;

  const setIsSyncingGoogle = (value: boolean) => { if (isCurrent()) updateBusy(value); };
  const setSyncNotice = (notice: { type: 'success' | 'error'; text: string } | null) => { if (isCurrent()) updateNotice(notice); };
  if (!project || isSyncingGoogle || !isCurrent()) return;

  setIsSyncingGoogle(true);
  setSyncNotice(null);
  let provisionSucceeded = false;
  let existingWorkspace = false;
  try {
    // Canonical server continuity precedes any authorization routing. Read failure is never absence.
    const status=await workspaceService.getGoogleWorkspaceStatus(project.projectId);
    if(!isCurrent())return;
    if(!status)throw Error('WORKSPACE_STATUS_UNAVAILABLE');
    if (status) params.onWorkspaceStatus?.(status);
    let spreadsheetId = status.binding?.spreadsheetId;
    existingWorkspace = Boolean(spreadsheetId);
    if (!spreadsheetId) {
      if(project.operationalConfiguration)await workspaceService.requestGoogleScopes(true);else await workspaceService.requestGoogleScopes();
      if(!isCurrent())return;
      let result;
      if(status?.recoveryAvailable)result=await workspaceService.resumeProjectWorkspace(project.projectId);
      else {
        const destinationRootFolderId = await workspaceService.selectProjectWorkspaceDestination(project.projectId);
        if (!isCurrent()) return;
        result = await workspaceService.provisionProjectDrive(project as any, destinationRootFolderId);
      }
      if (!isCurrent()) return;
      if (!result?.spreadsheetId || !result?.projectFolderId) throw new Error('WORKSPACE_BINDING_INCOMPLETE');
      spreadsheetId = result.spreadsheetId;
      provisionSucceeded = true;
      const bound=await workspaceService.getGoogleWorkspaceStatus(project.projectId);if(!isCurrent())return;params.onWorkspaceStatus?.(bound);
      // A second, explicit durable consent is separate from Picker/provisioning; no hidden retry or sync.
      setSyncNotice({type:'error',text:'DURABLE_AUTHORIZATION_REQUIRED'});return;
    }
    const authorized=await authorizeBoundWorkspaceExecution(project.projectId,workspaceService,isCurrent,params.requestAutomationScope);
    if(!isCurrent())return;params.onWorkspaceStatus?.(authorized);
    spreadsheetId=authorized.binding!.spreadsheetId;
    const maintenance=authorized.automationMaintenanceRequired===true;
    const scriptId=authorized.binding!.scriptProjectId;
    if(maintenance){
      if(!scriptId||status.binding?.scriptProjectId&&status.binding.scriptProjectId!==scriptId)throw Error('SCRIPT_IDENTITY_CONFLICT');
      if(workspaceAutomationNeedsScope(authorized)&&!params.requestAutomationScope)throw Error('AUTOMATION_SCOPE_REQUIRED');
    }
    if(maintenance&&authorized.workbookHealth==='HEALTHY')await workspaceService.initializeWorkspace(project.projectId,scriptId);
    else if((params.requestAutomationScope||status.backgroundAuthorization!=='CONNECTED'||authorized.workbookHealth&&authorized.workbookHealth!=='HEALTHY'||maintenance)&&workspaceService.initializeWorkspace)await workspaceService.initializeWorkspace(project.projectId);
    else await workspaceService.syncInitialProjectWorkspace(project.projectId, spreadsheetId);
    if (!isCurrent()) return;
    const latest=await workspaceService.getGoogleWorkspaceStatus(project.projectId);if(!isCurrent())return;params.onWorkspaceStatus?.(latest);
    if(maintenance){
      if(latest.binding?.scriptProjectId!==scriptId)throw Error('SCRIPT_IDENTITY_CONFLICT');
      if(latest.automationState!=='READY'||latest.automationMaintenanceRequired)throw Error(workspaceAutomationNeedsScope(latest)?'AUTOMATION_SCOPE_REQUIRED':'AUTOMATION_MAINTENANCE_REQUIRED');
      setSyncNotice({type:'success',text:'AUTOMATION_MAINTENANCE_COMPLETE'});return;
    }
    setSyncNotice({type:'success',text:provisionSucceeded
      ? 'تمت تهيئة مساحة العمل في Google بنجاح وإسقاط بيانات المشروع الأولية في جدول البيانات'
      : 'تم تحديث وإسقاط بيانات المشروع في جدول البيانات بنجاح دون إعادة تهيئة مساحة العمل'});
  } catch (error: any) {
    if((provisionSucceeded||existingWorkspace)&&isCurrent()&&workspaceService.getGoogleWorkspaceStatus) {
      try {const latest=await workspaceService.getGoogleWorkspaceStatus(project.projectId);if(isCurrent())params.onWorkspaceStatus?.(latest);}catch { /* Keep the original attempt error; failed status read never means absence. */ }
    }
    if(workspaceFailureCode(error.message||'')==='APP_UPDATE_REQUIRED'){setSyncNotice({type:'error',text:'APP_UPDATE_REQUIRED'});return;}
    setSyncNotice({type:'error',text: provisionSucceeded
      ? `تمت تهيئة مساحة العمل في Google Drive بنجاح، ولكن تعذر إكمال إسقاط البيانات الأولية: ${error.message || 'PROVISIONING_FAILED'}`
      : existingWorkspace ? `فشل تحديث وإسقاط البيانات في جدول البيانات: ${error.message || 'PROVISIONING_FAILED'}`
      : error.message || 'PROVISIONING_FAILED'});
  } finally {
    setIsSyncingGoogle(false);
  }

}

export const ProjectSetupWizard: React.FC<ProjectSetupWizardProps> = ({
  projects: globalProjects,
  authContext,
  selectedProjectId,
  onSelectProject,
  onProjectChanged,
  onOpenProjectOperations,
  entryIntent,
  onEntryIntentConsumed
}) => {
  const { t, isRTL, locale } = useI18n();
  // Keep presentation current without changing canonical-read callback identities or effects.
  const presentationTranslator = useRef(t);
  presentationTranslator.current = t;
  const projectChanged = useRef(onProjectChanged);
  projectChanged.current = onProjectChanged;
  const entryConsumed = useRef(onEntryIntentConsumed);
  entryConsumed.current = onEntryIntentConsumed;
  const [editingProjectId, updateEditingProjectId] = useState<string | null>(null);
  const projectContext = useRef(new ProjectContextLifetime()).current;
  const renderedContext = projectContext.capture();
  const projectScopeKey = JSON.stringify([authContext.userId, authContext.role, [...new Set(authContext.assignedProjectIds || [])].sort()]);
  const setEditingProjectId = (id: string | null) => {
    projectContext.enter(id, projectScopeKey);
    updateEditingProjectId(id || null);
  };
  useLayoutEffect(() => {
    projectContext.enter(editingProjectId, projectScopeKey);
  }, [editingProjectId, projectScopeKey, projectContext]);
  useLayoutEffect(() => () => projectContext.dispose(), [projectContext]);

  // Unit 3A.2: Project Data Freshness, Race-Safe Loading & Authoritative Snapshot
  const bridgeContextRef = useRef<ProjectContextToken | null>(null);
  const bridgeOriginRef = useRef<'CREATION' | 'FOUNDATION'>('CREATION');
  const currentProjectsRef = useRef(globalProjects);
  currentProjectsRef.current = globalProjects;
  const canonicalProjectsSeen = useRef(new Set<string>());
  globalProjects.forEach(item => canonicalProjectsSeen.current.add(item.projectId));
  const [isProjectDataLoading, setIsProjectDataLoading] = useState<boolean>(false);
  const [projectDataLoadError, setProjectDataLoadError] = useState<string | null>(null);
  const [loadedProjectId, setLoadedProjectId] = useState<string | null>(null);
  const [localProjectOverride, setLocalProjectOverride] = useState<ProjectEntity | null>(null);

  // Active Project Sub-collection States
  const [activeSetupLayer, setActiveSetupLayer] = useState<ProjectSetupLayer>('FOUNDATION');
  const [navigationError, setNavigationError] = useState<string | null>(null);
  const loadedProjectContext = useRef<ProjectContextToken | null>(null);
  const pendingLayerEntry = useRef<{key:string;scope:string;token:ProjectContextToken|null;intent:NonNullable<ProjectSetupWizardProps['entryIntent']>} | null>(null);
  const retiredLayerEntries = useRef(new Set<string>());
  const [materials, setMaterials] = useState<MaterialEntity[]>([]);
  const [carriers, setCarriers] = useState<CarrierEntity[]>([]);
  const [pricingRules, setPricingRules] = useState<PricingRuleSummary[]>([]);
  const [fleetRows, setFleetRows] = useState<any[]>([]);
  const [canonicalRevision, setCanonicalRevision] = useState(0);
  const manualSession = useMemo(() => new SetupMutationSession(), [editingProjectId, projectScopeKey]);
  const manualLock = useRef(false);
  const [manualBusy, setManualBusy] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualPreview, setManualPreview] = useState<any>(null);
  const [manualConfirmed, setManualConfirmed] = useState(false);

  const [projectRelationshipContext, setProjectRelationshipContext] = useState<RelationshipContext | null>(null);
  const [cachedSuccessfulDriverResult, setCachedSuccessfulDriverResult] = useState<{
    groupKey: string;
    carrierId: string;
    result: { matchedId: string; matchedName: string; sourceValue: string };
  } | null>(null);
  const [cachedSuccessfulTruckResult, setCachedSuccessfulTruckResult] = useState<{
    groupKey: string;
    carrierId: string;
    result: { matchedId: string; matchedName: string; sourceValue: string };
  } | null>(null);
  const [driverConvergenceError, setDriverConvergenceError] = useState<string | null>(null);
  const [truckConvergenceError, setTruckConvergenceError] = useState<string | null>(null);

  // C5 Smart Import Final Review & Commit Result State
  const [smartImportCommitResult, setSmartImportCommitResult] = useState<ImportResult | null>(null);
  const [smartImportCommitError, setSmartImportCommitError] = useState<string | null>(null);

  // Invalidate external selection changes before passive loads/completions.
  useLayoutEffect(() => {
    if (selectedProjectId) {
      setEditingProjectId(selectedProjectId);
      setActiveSetupLayer('FOUNDATION');
      setNavigationError(null);
    } else {
      setEditingProjectId(null);
      setActiveSetupLayer('FOUNDATION');
      setNavigationError(null);
    }
  }, [selectedProjectId]);

  const attemptProjectSetupLayerNavigation = useCallback((targetLayer: ProjectSetupLayer) => {
    if(targetLayer==='ACCESS'&&!canPresentProjectAction(authContext,editingProjectId||'')){setNavigationError(presentationTranslator.current('setup.errors.denied'));return false;}
    const t = (key: string, params?: Record<string, string | number>) => presentationTranslator.current(key, params);
    // Unit 3A.2: Block data-dependent layers while project data is loading or project ID not yet loaded
    if (editingProjectId && (isProjectDataLoading || loadedProjectId !== editingProjectId)) {
      if (['ROSTER', 'PRICING', 'REVIEW_ACTIVATION'].includes(targetLayer)) {
        setNavigationError(t('projects.messages.canonical_data_loading'));
        return false;
      }
    }

    const context: NavigationGateContext = {
      projectId: editingProjectId,
      materialsCount: materials.length,
      carriersCount: carriers.length,
    };
    const gate = canEnterProjectSetupLayer(targetLayer, context);
    if (gate.allowed) {
      setActiveSetupLayer(targetLayer);
      setNavigationError(null);
      return true;
    } else {
      setNavigationError(gate.reason || t('projects.batch4.navigation_failed'));
      return false;
    }
  }, [editingProjectId, isProjectDataLoading, loadedProjectId, materials.length, carriers.length, projectScopeKey]);


  // Dashboard view search & filtering
  const [searchTerm, setSearchTerm] = useState('');

  // Project Creation State
  const [isCreatingNew, updateCreatingNew] = useState(false);
  const creatingRef = useRef(false);
  const setIsCreatingNew = (value: boolean) => {
    if (creatingRef.current !== value) projectContext.invalidate();
    creatingRef.current = value;
    updateCreatingNew(value);
    setIsSubmittingCreation(false);
    setCreationError(null);
  };
  const [newProjNameAr, setNewProjNameAr] = useState('');
  const [newProjClient, setNewProjClient] = useState('');
  const [newProjDesc, setNewProjDesc] = useState('');
  const [newProjVatRate, setNewProjVatRate] = useState(15);
  const [newProjZatca, setNewProjZatca] = useState('');
  const [newProjLocation, setNewProjLocation] = useState('');
  const [newProjStartDate, setNewProjStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [creationError, setCreationError] = useState<string | null>(null);
  const [isSubmittingCreation, setIsSubmittingCreation] = useState(false);

  // Editing Forms and Modals
  const [isAddingMaterial, setIsAddingMaterial] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<MaterialEntity | null>(null);

  const [isCarrierEditorOpen, setIsCarrierEditorOpen] = useState(false);
  const [editingCarrier, setEditingCarrier] = useState<CarrierEntity | null>(null);

  const [isAddingPricing, setIsAddingPricing] = useState(false);
  const [editingPricingRule, setEditingPricingRule] = useState<PricingRuleSummary | null>(null);
  const [priceCarrierId, setPriceCarrierId] = useState('');
  const [priceMaterialId, setPriceMaterialId] = useState('ALL_MATERIALS');
  const [priceModel, setPriceModel] = useState<'PER_TRIP' | 'PER_TON'>('PER_TRIP');
  const [priceStatus,setPriceStatus]=useState<'ACTIVE'|'INACTIVE'>('ACTIVE');
  const [priceRate, setPriceRate] = useState(0);
  const [priceFrom, setPriceFrom] = useState(new Date().toISOString().split('T')[0]);
  const [priceTo, setPriceTo] = useState('');
  const [priceNotes, setPriceNotes] = useState('');

  // Roster Management States
  const [isAddingRosterRow, setIsAddingRosterRow] = useState(false);
  const [rostDriverName, setRostDriverName] = useState('');
  const [rostPlate, setRostPlate] = useState('');
  const [rostPhone, setRostPhone] = useState('');
  const [rostResidency, setRostResidency] = useState('');
  const [rostCarrier, setRostCarrier] = useState('');
  const [rostMaterial, setRostMaterial] = useState('');

  // Roster CSV/Excel Import Pipeline State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isImportingFile, setIsImportingFile] = useState(false);
  const [importBatch, setImportBatch] = useState<UnifiedImportBatch | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [isCommittingImport, setIsCommittingImport] = useState(false);
  const reviewedCommitInFlight = useRef(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const rosterImportSessionGenerationRef = useRef(0);
  const rosterJourneyLifetime = useRef(new RosterJourneyLifetime()).current;

  const [bulkRosterReview,setBulkRosterReview]=useState<BulkRosterItem[]|null>(null);
  const bulkReviewBatch=useRef<UnifiedImportBatch|null>(null);
  const [rosterReconnectNeeded,setRosterReconnectNeeded]=useState(false);
  const continuityInterrupted=useRef(false);
  const rosterOperations = useRef(new RosterInteractionAuthority()).current;
  const renderedRosterGeneration = rosterImportSessionGenerationRef.current;
  const captureRosterContext = () => ({...renderedContext, importGeneration: rosterImportSessionGenerationRef.current});
  const isRosterCurrent = (request: ProjectContextToken & {importGeneration?:number}, id: string | null = request.projectId) =>
    (request.importGeneration ?? renderedRosterGeneration) === rosterImportSessionGenerationRef.current && projectContext.isCurrent(request,id);
  const rosterConfirmation = useImportConfirmation(`${editingProjectId}:${renderedRosterGeneration}`);
  const rosterCancelInFlight = useRef(false);

  // Unit 3A.1 Persistent Import Session & Checkpoint State
  const [importSessionId, setImportSessionId] = useState<string | null>(null);
  const [importSessionVersion, setImportSessionVersion] = useState<number>(1);
  const [importSessionOperationId, setImportSessionOperationId] = useState<string | null>(null);
  const [importSessionRecoveryError, setImportSessionRecoveryError] = useState<string | null>(null);
  const [isRestoringImportSession, setIsRestoringImportSession] = useState<boolean>(false);
  const pendingSessionCreation = useRef<CreateImportSessionPayload | null>(null);
  const durableSessionRef = useRef<ImportSessionRecord | null>(null);
  const [rosterExecution, setRosterExecution] = useState<ImportExecutionStatus | null>(null);
  const [rosterRecoveryVisible, setRosterRecoveryVisible] = useState(false);
  const pendingRosterRestore = useRef<ImportSessionRecord | null>(null);
  const pendingRosterCheckpoint = useRef<Parameters<typeof importSessionClientService.updateCheckpoint> | null>(null);
  const saveRosterCheckpoint = async (...args: Parameters<typeof importSessionClientService.updateCheckpoint>) => {
    try {
      const saved = await importSessionClientService.updateCheckpoint(...args);
      if (isRosterCurrent(renderedContext, editingProjectId)) pendingRosterCheckpoint.current = null;
      return saved;
    } catch (error: any) {
      if (isRosterCurrent(renderedContext, editingProjectId)) {
        pendingRosterCheckpoint.current = error.code === 'VERSION_CONFLICT' ? null : args;
        if (error.code === 'VERSION_CONFLICT') { importSessionVersionRef.current=-1; setImportSessionVersion(-1); }
        setImportSessionRecoveryError(t(error.code === 'VERSION_CONFLICT' ? 'projects.batch4.import_version_conflict' : 'projects.batch4.checkpoint_persistence_failed'));
      }
      throw error;
    }
  };

  const [requiresRosterSourceReattach, setRequiresRosterSourceReattach] = useState(false);
  const importSessionVersionRef = useRef<number>(1);
  importSessionVersionRef.current = importSessionVersion;

  // DT-01 Roster Smart Import Discovery & Mapping Approval State
  const [rosterSelectedFile, setRosterSelectedFile] = useState<File | null>(null);
  const [rosterBuffer, setRosterBuffer] = useState<ArrayBuffer | null>(null);
  const [rosterSheetValues, setRosterSheetValues] = useState<any[][] | null>(null);
  const [rosterDiscoveryResult, setRosterDiscoveryResult] = useState<DiscoveryResult | null>(null);
  const [rosterSelectedSheet, setRosterSelectedSheet] = useState<string>('');
  const [rosterHeaderRowIndex, setRosterHeaderRowIndex] = useState<number>(0);
  const [rosterCustomMappings, setRosterCustomMappings] = useState<Record<string, DriverTruckCanonicalMappingTarget | 'unmapped'>>({});
  const [isRosterMappingApproved, setIsRosterMappingApproved] = useState<boolean>(false);
  const rosterMappingIssue = validateRosterMapping(rosterDiscoveryResult?.detectedHeaders || [], rosterCustomMappings);
  const [isDiscoveringRoster, setIsDiscoveringRoster] = useState<boolean>(false);
  const [rosterDiscoveryError, setRosterDiscoveryError] = useState<string | null>(null);

  // C1 Layered Smart Import Stage Controller
  const [isSmartImportOpen, setIsSmartImportOpen] = useState<boolean>(false);
  const [rosterImportStage, setRosterImportStage] = useState<RosterSmartImportStage>('SOURCE_DISCOVERY');
  const [rosterTransitionError, setRosterTransitionError] = useState<string | null>(null);

  // C2 Smart Import Carrier Resolution State
  const [smartImportPendingCarrierGroup, setSmartImportPendingCarrierGroup] = useState<RosterEntityReviewGroup | null>(null);
  const [isSmartImportCarrierModalOpen, setIsSmartImportCarrierModalOpen] = useState<boolean>(false);

  // C3 Smart Import Material Resolution State
  const [smartImportPendingMaterialGroup, setSmartImportPendingMaterialGroup] = useState<RosterEntityReviewGroup | null>(null);
  const [isSmartImportMaterialModalOpen, setIsSmartImportMaterialModalOpen] = useState<boolean>(false);

  const rosterWorkflowContext: RosterWorkflowContext = useMemo(() => ({
    hasSource: Boolean(rosterSheetValues || (rosterSelectedFile && rosterBuffer)),
    hasDiscovery: Boolean(rosterDiscoveryResult),
    hasDetectedHeaders: Boolean(rosterDiscoveryResult?.detectedHeaders && rosterDiscoveryResult.detectedHeaders.length > 0),
    isMappingApproved: Boolean(isRosterMappingApproved),
    hasImportBatch: Boolean(importBatch),
    isCommitAttemptedOrCompleted: Boolean(
      smartImportCommitResult !== null ||
      isCommittingImport ||
      (importBatch && (importBatch.commitStatus === 'COMMITTED' || importBatch.commitStatus === 'FAILED' || importBatch.committedRows > 0))
    ),
  }), [rosterSheetValues, rosterSelectedFile, rosterBuffer, rosterDiscoveryResult, isRosterMappingApproved, importBatch, smartImportCommitResult, isCommittingImport]);

  // Guarded workflow transition helper with explicit effective next context support
  const transitionToRosterStage = (
    targetStage: RosterSmartImportStage,
    nextContextOverrides?: Partial<RosterWorkflowContext>
  ): boolean => {
    if (targetStage === 'SOURCE_DISCOVERY' && rosterImportStage !== 'COMMIT_RESULT') {
      setRosterTransitionError(null);
      setRosterImportStage('SOURCE_DISCOVERY');
      return true;
    }

    const effectiveContext: RosterWorkflowContext = {
      ...rosterWorkflowContext,
      ...nextContextOverrides,
    };

    const canEnter = RosterSmartImportWorkflowService.canEnterStage(
      targetStage,
      effectiveContext,
      rosterImportStage
    );

    if (!canEnter) {
      console.warn(`Blocked transition to ${targetStage} from ${rosterImportStage}`, {
        effectiveContext,
        currentStage: rosterImportStage,
      });
      try {
        RosterSmartImportWorkflowService.assertStagePrerequisites(
          targetStage,
          effectiveContext,
          rosterImportStage
        );
      } catch (err: any) {
        const msg = t('projects.batch4.stage_navigation_failed', { stage: batch4RosterStageLabel(t,targetStage,targetStage) });
        setRosterTransitionError(msg);
        setImportError(msg);
      }
      return false;
    }

    setRosterTransitionError(null);
    setRosterImportStage(targetStage);
    return true;
  };

  useLayoutEffect(() => {
    setBulkRosterReview(null);setSmartImportPendingCarrierGroup(null); setIsSmartImportCarrierModalOpen(false);
    setSmartImportPendingMaterialGroup(null); setIsSmartImportMaterialModalOpen(false);
  }, [rosterImportStage, isSmartImportOpen, importBatch?.importBatchId]);

  // Google Sync Action state
  const [isSyncingGoogle, setIsSyncingGoogle] = useState(false);
  const workspaceIntent = useRef<WorkspaceAuthorizationIntent | null>(null);
  useEffect(()=>{if(editingProjectId&&readWorkspaceContinuation(authContext.userId)?.projectId===editingProjectId)setActiveSetupLayer('WORKSPACE');},[editingProjectId,authContext.userId]);
  const workspaceContext = useRef({userId:authContext.userId,projectId:editingProjectId,scope:projectScopeKey,layer:activeSetupLayer});
  workspaceContext.current = {userId:authContext.userId,projectId:editingProjectId,scope:projectScopeKey,layer:activeSetupLayer};
  const [googleAuthorizationReady, setGoogleAuthorizationReady] = useState(false);
  const [googleContinuity, setGoogleContinuity] = useState<ProjectGoogleStatus | null>(null);
  const [syncNotice, setSyncNotice] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  useEffect(() => {
    workspaceIntent.current = null;
    setIsSyncingGoogle(false);
    setSyncNotice(null);
  }, [editingProjectId, projectScopeKey]);

  useEffect(() => {
    if (activeSetupLayer !== 'WORKSPACE') {
      workspaceIntent.current = null;
      setIsSyncingGoogle(false);
    }
  }, [activeSetupLayer]);

  useEffect(() => {
    let disposed = false;
    setGoogleAuthorizationReady(false);
    if (activeSetupLayer !== 'WORKSPACE') return;
    if (!clientWorkspaceService.prepareGoogleAuthorization) { setGoogleAuthorizationReady(true); return; }
    const prepare=()=>{clientWorkspaceService.prepareGoogleAuthorization().then(() => {
      if (!disposed) {setGoogleAuthorizationReady(true);setSyncNotice(previous=>previous?.type==='error' && ['APP_UPDATE_REQUIRED','APP_VERSION_UNAVAILABLE'].includes(workspaceFailureCode(previous.text))?null:previous);}
    }).catch((error: unknown) => {
      if (!disposed) {setGoogleAuthorizationReady(false);setSyncNotice({type:'error',text:workspaceFailureCode(error instanceof Error ? error.message : 'NETWORK_ERROR')});}
    });};
    prepare();window.addEventListener('online',prepare);window.addEventListener('focus',prepare);
    return () => { disposed = true;window.removeEventListener('online',prepare);window.removeEventListener('focus',prepare); };
  }, [activeSetupLayer, editingProjectId, projectScopeKey]);

  // Active project lookup helper with temporary local bridge override
  const project = useMemo(() => {
    if (!editingProjectId) return null;
    const fromGlobal = globalProjects.find(p => p.projectId === editingProjectId);
    if (bridgeOriginRef.current === 'CREATION') {
      if (fromGlobal) return fromGlobal;
    }
    // This bridge contains only a successful canonical read/command result, never a draft merge.
    if (localProjectOverride && localProjectOverride.projectId === editingProjectId && bridgeContextRef.current && projectContext.isCurrent(bridgeContextRef.current, editingProjectId)) {
      return localProjectOverride;
    }
    return fromGlobal || null;
  }, [globalProjects, editingProjectId, localProjectOverride]);

  useEffect(() => {
    let disposed = false;
    setGoogleContinuity(null);
    if (editingProjectId && ['PROJECT_ADMIN','SUPER_ADMIN'].includes(authContext.role)) {
      void (async () => {
        try {
          const value = await clientWorkspaceService.getGoogleWorkspaceStatus(editingProjectId);
          if (!disposed) setGoogleContinuity(value);
        } catch { /* Do not present an unavailable status as READY. */ }
      })();
    }
    return () => { disposed = true; };
  }, [editingProjectId, activeSetupLayer, authContext.role, projectScopeKey]);

  const setCurrentProjectOverride = (value: ProjectEntity, token: ProjectContextToken, origin: 'CREATION' | 'FOUNDATION' = 'CREATION') => {
    if (!projectContext.isCurrent(token, value.projectId)) return;
    bridgeContextRef.current = token;
    bridgeOriginRef.current = origin;
    setLocalProjectOverride(value);
    projectChanged.current?.(value);
  };

  // Convergence rule: Clear temporary local override once canonical project arrives in globalProjects
  useEffect(() => {
    if (!editingProjectId || !localProjectOverride) return;

    const canonicalExists = globalProjects.some(p => p.projectId === editingProjectId);
    const canonical = globalProjects.find(p => p.projectId === editingProjectId);
    if (!canonicalExists || !canonical) return;
    const stamp = (value: any): number => {
      const date = value?.toDate ? value.toDate() : new Date(value);
      return Number.isFinite(date?.getTime()) ? date.getTime() : 0;
    };
    const stable = (value: any): any => value instanceof Date ? value.toISOString() : Array.isArray(value) ? value.map(stable) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
    if (localProjectOverride.projectId === editingProjectId &&
      (bridgeOriginRef.current === 'CREATION' || stamp(canonical.updatedAt) > stamp(localProjectOverride.updatedAt) || JSON.stringify(stable(canonical)) === JSON.stringify(stable(localProjectOverride)))) {
      bridgeContextRef.current = null;
      setLocalProjectOverride(null);
    }
  }, [editingProjectId, globalProjects, localProjectOverride]);

  // Core foundation setup lock for Active Projects (primary identifiers & metadata)
  const isCoreSetupLocked = useMemo(() => {
    return !project || !['SETUP','READY_FOR_REVIEW','APPROVED'].includes(project.status) || !canPresentProjectAction(authContext,project.projectId);
  }, [project,authContext]);

  // Operational Mutability check (Active projects allow operational additions/mutations under governance)
  const isOperationallyMutable = useMemo(() => {
    return isProjectOperationallyMutable(project?.status) && canPresentProjectAction(authContext,project?.projectId||'');
  }, [project,authContext]);

  // Unit 2 — Foundation Edit / Save / Cancel Boundary State
  const [isEditingFoundation, setIsEditingFoundation] = useState<boolean>(false);
  const [foundationDraft, setFoundationDraft] = useState<{
    nameAr: string;
    clientName: string;
    addressAr: string;
    zatcaTaxNumber: string;
    startDate: string;
  } | null>(null);
  const [foundationSaveError, setFoundationSaveError] = useState<string | null>(null);
  const [foundationSaveSuccess, setFoundationSaveSuccess] = useState<string | null>(null);
  const [isSavingFoundation, setIsSavingFoundation] = useState<boolean>(false);
  const foundationReceipt = useRef<ProjectContextToken | null>(null);
  const [foundationNeedsRefresh, setFoundationNeedsRefresh] = useState(false);

  // Reset foundation edit state before a changed project can paint.
  useLayoutEffect(() => {
    foundationReceipt.current = null; setFoundationNeedsRefresh(false);
    setIsEditingFoundation(false);
    setFoundationDraft(null);
    setFoundationSaveError(null);
    setFoundationSaveSuccess(null);
    if (localProjectOverride && localProjectOverride.projectId !== editingProjectId) {
      setLocalProjectOverride(null);
    }
  }, [editingProjectId, projectScopeKey]);

  useLayoutEffect(() => {
    creatingRef.current = false;
    updateCreatingNew(false);
    setMaterials([]); setCarriers([]); setPricingRules([]); setFleetRows([]);
    setProjectRelationshipContext(null); setLoadedProjectId(null);
    setProjectDataLoadError(null); setIsProjectDataLoading(Boolean(editingProjectId));
    setServerReadiness(null); setReadinessError(null);
    setIsSavingFoundation(false);
    setIsLoadingReadiness(false);
    setIsActivating(false);
    setIsTransitioning(false);
    setIsSyncingGoogle(false);
    setSyncNotice(null);
    setIsSubmittingCreation(false);
    setCreationError(null);
    setIsAddingMaterial(false);
    setEditingMaterial(null);
    setIsCarrierEditorOpen(false);
    setEditingCarrier(null);
    setIsAddingPricing(false); setEditingPricingRule(null);
    setIsAddingRosterRow(false);
    manualLock.current = false; setManualBusy(false); setManualError(null); setManualPreview(null); setManualConfirmed(false);
    setPriceCarrierId(''); setPriceMaterialId('ALL_MATERIALS');
    setPriceModel('PER_TRIP'); setPriceFrom(new Date().toISOString().split('T')[0]); setPriceTo('');
    setPriceRate(0); setPriceNotes('');
    setActiveSetupLayer('FOUNDATION'); setNavigationError(null);
    setRosterTransitionError(null); setIsDragOver(false);
    setRostDriverName(''); setRostPlate(''); setRostPhone('');
    setRostResidency(''); setRostCarrier(''); setRostMaterial('');
    setIsRestoringImportSession(false);
    handleResetRosterImport();
    if (!bridgeContextRef.current || !projectContext.isCurrent(bridgeContextRef.current, editingProjectId)) {
      bridgeContextRef.current = null;
      setLocalProjectOverride(null);
    }
  }, [editingProjectId, projectScopeKey]);

  // Canonical scope loss must retire even a local bridge before it can resurrect a project.
  useLayoutEffect(() => {
    if (!editingProjectId) return;
    const assigned = authContext.role === 'SUPER_ADMIN' || (authContext.assignedProjectIds || []).includes(editingProjectId);
    const disappeared = canonicalProjectsSeen.current.has(editingProjectId) && !globalProjects.some(item => item.projectId === editingProjectId);
    if (!assigned || disappeared) {
      const fallback = globalProjects.find(item => authContext.role === 'SUPER_ADMIN' || (authContext.assignedProjectIds || []).includes(item.projectId))?.projectId || null;
      setEditingProjectId(fallback);
      onSelectProject?.(fallback);
    }
  }, [editingProjectId, globalProjects, projectScopeKey]);

  const isFoundationDirty = useMemo(() => {
    if (!isEditingFoundation || !foundationDraft || !project) return false;
    return (
      foundationDraft.nameAr !== (project.nameAr || '') ||
      foundationDraft.clientName !== (project.clientName || '') ||
      foundationDraft.addressAr !== (project.location?.addressAr || '') ||
      foundationDraft.zatcaTaxNumber !== (project.settings?.zatcaTaxNumber || '') ||
      foundationDraft.startDate !== (project.startDate || '')
    );
  }, [isEditingFoundation, foundationDraft, project]);

  const foundationDraftVersion=useRef(0);
  const handleEnterFoundationEdit = useCallback(() => {
    if (isCoreSetupLocked || !project) return;
    foundationDraftVersion.current=(project as any).version||0;
    setFoundationDraft({
      nameAr: project.nameAr || '',
      clientName: project.clientName || '',
      addressAr: project.location?.addressAr || '',
      zatcaTaxNumber: project.settings?.zatcaTaxNumber || '',
      startDate: project.startDate || '',
    });
    setIsEditingFoundation(true);
    setFoundationSaveError(null);
    setFoundationSaveSuccess(null);
  }, [isCoreSetupLocked, project]);

  const handleCancelFoundationEdit = useCallback(() => {
    setIsEditingFoundation(false);
    setFoundationDraft(null);
    setFoundationSaveError(null);
  }, []);

  const handleSaveFoundation = useCallback(async () => {
    const requestContext = renderedContext;
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    const t = (key: string, params?: Record<string, string | number>) => presentationTranslator.current(key, params);
    if (!project || !foundationDraft || (!isFoundationDirty && !foundationNeedsRefresh) || isSavingFoundation) return;

    if (!foundationDraft.nameAr.trim() || foundationDraft.nameAr.trim().length < 3) {
      setFoundationSaveError(t('projects.batch4.project_name_minimum'));
      return;
    }
    if (foundationDraft.zatcaTaxNumber && !/^[0-9]{15}$/.test(foundationDraft.zatcaTaxNumber)) {
      setFoundationSaveError(t('projects.batch4.zatca_fifteen_digits'));
      return;
    }

    setIsSavingFoundation(true);
    setFoundationSaveError(null);
    setFoundationSaveSuccess(null);

    try {
      const updates: Partial<ProjectEntity> = {
        nameAr: foundationDraft.nameAr.trim(),
        clientName: foundationDraft.clientName.trim(),
        location: {
          lat: project.location?.lat || 24.7136,
          lng: project.location?.lng || 46.6753,
          geoFenceRadiusMeters: project.location?.geoFenceRadiusMeters || 1000,
          addressAr: foundationDraft.addressAr.trim(),
        },
        settings: {
          zatcaTaxNumber: foundationDraft.zatcaTaxNumber.trim(),
        } as ProjectEntity['settings'],
        startDate: foundationDraft.startDate || undefined,
      };

      if (!foundationReceipt.current || !projectContext.isCurrent(foundationReceipt.current, project.projectId)) {
        await projectService.updateProject(project.projectId, updates, authContext, foundationDraftVersion.current);
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
        foundationReceipt.current = requestContext;
        setFoundationNeedsRefresh(true);
      }
      const refreshed = await projectCanonicalRefreshService.refresh(project.projectId,{isCurrent:()=>projectContext.isCurrent(requestContext,editingProjectId)});
      const updatedProject=refreshed.project;
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      if (!updatedProject) throw new Error('FOUNDATION_REFRESH_FAILED');
      foundationReceipt.current = null; setFoundationNeedsRefresh(false);

      applyCanonicalSnapshot(project.projectId,refreshed,requestContext.generation);
      setCurrentProjectOverride(updatedProject, requestContext, 'FOUNDATION');
      setIsEditingFoundation(false);
      setFoundationDraft(null);
      setFoundationSaveSuccess(t('projects.messages.changes_saved'));
    } catch (err: any) {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      setFoundationSaveError(t(foundationReceipt.current ? 'setup.errors.refresh' : setupErrorKey(err)));
    } finally {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      setIsSavingFoundation(false);
    }
  }, [project, foundationDraft, isFoundationDirty, isSavingFoundation, foundationNeedsRefresh, authContext, renderedContext.generation]);

  // Canonical Server Readiness States (Phase 5)
  const [serverReadiness, setServerReadiness] = useState<ServerReadinessDTO | null>(null);
  const [isLoadingReadiness, setIsLoadingReadiness] = useState<boolean>(false);
  const [readinessError, setReadinessError] = useState<string | null>(null);
  const [isActivating, setIsActivating] = useState<boolean>(false);
  const [isTransitioning, setIsTransitioning] = useState<boolean>(false);

  const readinessRequestRef = useRef<symbol | null>(null);
  const inFlightReadinessRef = useRef<{
    projectId: string;
    generation: number;
    canonicalRevision: number;
    promise: Promise<ProjectCanonicalRefreshSnapshot>;
  } | null>(null);
  const fetchServerReadiness = useCallback(async (targetProjectId: string) => {
    const requestContext = projectContext.capture();
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    const t = (key: string, params?: Record<string, string | number>) => presentationTranslator.current(key, params);
    const callerSymbol = Symbol('readiness');
    readinessRequestRef.current = callerSymbol;

    const isCurrentCaller = () =>
      projectContext.isCurrent(requestContext, targetProjectId) &&
      readinessRequestRef.current === callerSymbol;

    const isCurrentProjectContext = () =>
      projectContext.isCurrent(requestContext, targetProjectId);

    setIsLoadingReadiness(true);
    setServerReadiness(null);
    setReadinessError(null);

    try {
      let snapshotPromise: Promise<ProjectCanonicalRefreshSnapshot>;
      if (
        inFlightReadinessRef.current &&
        inFlightReadinessRef.current.projectId === targetProjectId &&
        inFlightReadinessRef.current.generation === requestContext.generation &&
        inFlightReadinessRef.current.canonicalRevision === canonicalRevision
      ) {
        snapshotPromise = inFlightReadinessRef.current.promise;
      } else {
        snapshotPromise = projectCanonicalRefreshService.refresh(targetProjectId, {
          isCurrent: isCurrentProjectContext
        });
        inFlightReadinessRef.current = {
          projectId: targetProjectId,
          generation: requestContext.generation,
          canonicalRevision,
          promise: snapshotPromise,
        };
        snapshotPromise.then(
          () => {
            if (inFlightReadinessRef.current?.promise === snapshotPromise) {
              inFlightReadinessRef.current = null;
            }
          },
          () => {
            if (inFlightReadinessRef.current?.promise === snapshotPromise) {
              inFlightReadinessRef.current = null;
            }
          }
        );
      }

      const snapshot = await snapshotPromise;
      if (!isCurrentCaller()) return;
      const data = snapshot.readiness;
      if (!isEvaluatedReadiness(data, targetProjectId)) throw Error('READINESS_UNAVAILABLE');
      applyCanonicalSnapshot(targetProjectId, snapshot, requestContext.generation, false);
      setServerReadiness(snapshot.readiness as ServerReadinessDTO);
    } catch (err: any) {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      if (isCurrentCaller()) {
        setServerReadiness(null);
        setReadinessError(t('readiness.unavailable'));
      }
    } finally {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      if (isCurrentCaller()) {
        setIsLoadingReadiness(false);
      }
    }
  }, [editingProjectId, projectScopeKey, projectContext, canonicalRevision]);

  const [canonicalSetupSnapshot,setCanonicalSetupSnapshot]=useState<import('../../types/setupFleet').SetupFleetContext|null>(null);
  const applyCanonicalSnapshot = useCallback((
    arg1: string | ProjectCanonicalRefreshSnapshot,
    arg2?: ProjectCanonicalRefreshSnapshot,
    generation?: number,
    advanceRevision=true
  ) => {
    let targetProjectId: string | undefined;
    let snapshot: ProjectCanonicalRefreshSnapshot;
    if (typeof arg1 === 'string') {
      targetProjectId = arg1;
      snapshot = arg2!;
    } else {
      snapshot = arg1;
    }

    if (!targetProjectId || generation === undefined || !projectContext.isCurrent({ projectId: targetProjectId, generation }, targetProjectId)) return;

    loadedProjectContext.current = {projectId:targetProjectId,generation};
    if(snapshot.project)setCurrentProjectOverride(snapshot.project,{projectId:targetProjectId,generation},'FOUNDATION');
    if(snapshot.readiness)setServerReadiness(snapshot.readiness);
    if(snapshot.pricingRules)setPricingRules(snapshot.pricingRules);
    setCanonicalSetupSnapshot(snapshot.setup||null);
    setProjectDataLoadError(null);
    if(advanceRevision) {
      inFlightReadinessRef.current = null;
      setCanonicalRevision(value => value + 1);
    }
    setMaterials(snapshot.materials || []);
    setCarriers(snapshot.carriers || []);
    setFleetRows(snapshot.fleetRows || []);
    if (snapshot.relationshipContext) {
      setProjectRelationshipContext(snapshot.relationshipContext);
    }
    if (targetProjectId || editingProjectId) {
      setLoadedProjectId(targetProjectId || editingProjectId);
    }
  }, [editingProjectId, projectContext]);

  // Real-time Subscriptions & Authoritative Canonical Data Loading (depends only on editingProjectId)
  useEffect(() => {
    if (!editingProjectId) {
      setMaterials([]);
      setCarriers([]);
      setPricingRules([]);
      setFleetRows([]);
      setProjectRelationshipContext(null);
      setServerReadiness(null);
      setReadinessError(null);
      setDriverConvergenceError(null);
      setTruckConvergenceError(null);
      setCachedSuccessfulDriverResult(null);
      setCachedSuccessfulTruckResult(null);
      setSmartImportCommitResult(null);
      setSmartImportCommitError(null);
      durableSessionRef.current = null;
      rosterJourneyLifetime.invalidate(); setRosterExecution(null); setRosterRecoveryVisible(false); setRosterSheetValues(null);
      pendingSessionCreation.current = null;
      pendingRosterCheckpoint.current = null;
    pendingRosterRestore.current = null;
    setRequiresRosterSourceReattach(false);
    setImportSessionId(null);
      setImportSessionOperationId(null);
      setImportSessionRecoveryError(null);
      setImportBatch(null);
      setIsRosterMappingApproved(false);
      setRosterDiscoveryResult(null);
      setRosterSelectedFile(null);
      setRosterBuffer(null);
      setIsSmartImportOpen(false);
      setRosterImportStage('SOURCE_DISCOVERY');
      setLoadedProjectId(null);
      setIsProjectDataLoading(false);
      setProjectDataLoadError(null);
      return;
    }

    const currentGen = projectContext.capture().generation;
    const targetProjectId = editingProjectId;

    // Immediately clear previous project-scoped state before loading target project
    setMaterials([]);
    setCarriers([]);
    setFleetRows([]);
    setPricingRules([]);
    setProjectRelationshipContext(null);
    setServerReadiness(null);
    setReadinessError(null);
    setDriverConvergenceError(null);
    setTruckConvergenceError(null);
    setCachedSuccessfulDriverResult(null);
    setCachedSuccessfulTruckResult(null);
    setSmartImportCommitResult(null);
    setSmartImportCommitError(null);
    durableSessionRef.current = null;
    inFlightReadinessRef.current = null;
    rosterJourneyLifetime.invalidate(); setRosterExecution(null); setRosterRecoveryVisible(false); setRosterSheetValues(null);
    pendingSessionCreation.current = null;
    pendingRosterCheckpoint.current = null;
    pendingRosterRestore.current = null;
    setRequiresRosterSourceReattach(false);
    setImportSessionId(null);
    setImportSessionOperationId(null);
    setImportSessionRecoveryError(null);
    setImportBatch(null);
    setIsRosterMappingApproved(false);
    setRosterDiscoveryResult(null);
    setRosterSelectedFile(null);
    setRosterBuffer(null);
    setIsSmartImportOpen(false);
    setRosterImportStage('SOURCE_DISCOVERY');
    setLoadedProjectId(null);
    setIsProjectDataLoading(true);
    setProjectDataLoadError(null);

    // Fetch canonical lists and fleet rows via canonical refresh barrier
    const fetchCanonicalData = async () => {
      const requestContext = projectContext.capture();
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      try {
        const snapshot = await projectCanonicalRefreshService.refresh(targetProjectId);
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
        if (!projectContext.isCurrent(requestContext, targetProjectId)) {
          return;
        }
        applyCanonicalSnapshot(targetProjectId, snapshot, currentGen);
        setLoadedProjectId(targetProjectId);
        setIsProjectDataLoading(false);
      } catch (err: any) {
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

        if (projectContext.isCurrent(requestContext, targetProjectId)) {
          console.error('Failed to load canonical data', err);
          setProjectDataLoadError(err?.message || t('projects.batch4.project_load_failed'));
          setIsProjectDataLoading(false);
        }
      }
    };

    fetchCanonicalData();
  }, [editingProjectId, applyCanonicalSnapshot, projectScopeKey]);

  // External entry is one-shot presentation intent, never an alternative layer gate.
  useEffect(() => {
    const key = entryIntent ? JSON.stringify([entryIntent.projectId, entryIntent.actorId, entryIntent.layer]) : null;
    let pending = pendingLayerEntry.current;
    if (pending && (pending.key !== key || pending.scope !== projectScopeKey ||
        entryIntent?.projectId !== selectedProjectId ||
        pending.token && !projectContext.isCurrent(pending.token, entryIntent?.projectId))) {
      const obsolete = pending;
      retiredLayerEntries.current.add(obsolete.key);
      pendingLayerEntry.current = pending = null;
      entryConsumed.current?.(obsolete.intent);
    }
    if (!entryIntent || !key || retiredLayerEntries.current.has(key)) return;
    const retire = () => { retiredLayerEntries.current.add(key); pendingLayerEntry.current = null; entryConsumed.current?.(entryIntent); };
    if (entryIntent.projectId !== selectedProjectId) { retire(); return; }
    if (!pending) pendingLayerEntry.current = pending = {key, scope:projectScopeKey, token:null, intent:entryIntent};
    // Let initial selection and its layout resets settle before publishing an error or entering a layer.
    if (editingProjectId !== entryIntent.projectId) return;
    if (entryIntent.actorId !== authContext.userId || !canPresentProjectAction(authContext, entryIntent.projectId)) {
      retire();
      setActiveSetupLayer('FOUNDATION');
      setNavigationError(presentationTranslator.current('setup.errors.denied'));
      return;
    }
    if (!pending.token) {
      const token = projectContext.capture();
      if (!projectContext.isCurrent(token, entryIntent.projectId)) return;
      pending.token = token;
    }
    if (projectDataLoadError) {
      retire();
      setActiveSetupLayer('FOUNDATION');
      setNavigationError(presentationTranslator.current('setup.errors.read'));
      return;
    }
    if (isProjectDataLoading || loadedProjectId !== entryIntent.projectId ||
        !loadedProjectContext.current || !projectContext.isCurrent(loadedProjectContext.current, entryIntent.projectId)) {
      setNavigationError(presentationTranslator.current('projects.messages.canonical_data_loading'));
      return;
    }
    // Consume before calling the shared gate: refreshes and parent rerenders cannot reopen it.
    retire();
    if (!attemptProjectSetupLayerNavigation(entryIntent.layer)) setActiveSetupLayer('FOUNDATION');
  }, [entryIntent, selectedProjectId, editingProjectId, projectScopeKey, isProjectDataLoading,
      projectDataLoadError, loadedProjectId, attemptProjectSetupLayerNavigation, projectContext]);

  // Pricing changes use the same coherent foundation read; no independently applied list generation.
  useEffect(()=>{const refresh=()=>{if(editingProjectId)void fetchServerReadiness(editingProjectId);};window.addEventListener('pricing-rules-updated',refresh);return()=>window.removeEventListener('pricing-rules-updated',refresh);},[editingProjectId,projectScopeKey,fetchServerReadiness]);

  useEffect(() => {
    if (editingProjectId && !foundationNeedsRefresh && !isSavingFoundation) {
      fetchServerReadiness(editingProjectId);
    } else {
      setServerReadiness(null);
    }
  }, [editingProjectId, fetchServerReadiness, canonicalRevision, foundationNeedsRefresh, isSavingFoundation]);

  useEffect(() => {
    if (activeSetupLayer === 'REVIEW_ACTIVATION' && editingProjectId) {
      fetchServerReadiness(editingProjectId);
    }
  }, [activeSetupLayer, editingProjectId, fetchServerReadiness]);

  // Unit 3A.1 / 3A.2: Restore Resumable Smart Import Session when entering ROSTER layer
  useEffect(() => {
    if (!editingProjectId || activeSetupLayer !== 'ROSTER') return;

    const restoreResumableSession = async () => {
      const requestContext = projectContext.capture();
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      const targetProjectId = editingProjectId;
      const currentGen = rosterImportSessionGenerationRef.current;
      try {
        setIsRestoringImportSession(true);
        const sessions = await importSessionClientService.listResumableSessions(targetProjectId);
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
        if (!projectContext.isCurrent(requestContext, targetProjectId) || currentGen !== rosterImportSessionGenerationRef.current) {
          return;
        }
        if (!sessions || sessions.length === 0) {
          setIsRestoringImportSession(false);
          return;
        }

        // Multiple sessions: take newest by updatedAt (already sorted DESC) and fail closed if corrupted
        const candidate = sessions.find(session => session.domain === 'ROSTER' || (!session.schemaVersion && session.rosterStage));
        if (!candidate || !candidate.importSessionId) {
          setIsRestoringImportSession(false);
          return;
        }

        // Validate checkpoint structural integrity
        if (candidate.importBatch && (!Array.isArray(candidate.importBatch.rows) || typeof candidate.importBatch.importBatchId !== 'string')) {
          setImportSessionRecoveryError(t('projects.batch4.import_restore_invalid'));
          setIsRestoringImportSession(false);
          return;
        }

        if (!projectContext.isCurrent(requestContext, targetProjectId) || currentGen !== rosterImportSessionGenerationRef.current) {
          return;
        }

        const authoritative = await importSessionClientService.getSession(targetProjectId, candidate.importSessionId);
        if (!projectContext.isCurrent(requestContext, targetProjectId) || currentGen !== rosterImportSessionGenerationRef.current) return;
        const execution = (authoritative as any).executionOperationId
          ? await importSessionClientService.getExecutionStatus(targetProjectId, authoritative.importSessionId) : null;
        if (!projectContext.isCurrent(requestContext, targetProjectId) || currentGen !== rosterImportSessionGenerationRef.current) return;
        const journey = rosterResumeJourney(authoritative, targetProjectId, execution);
        if (!journey.facts) {
          durableSessionRef.current = authoritative;
          setImportSessionId(authoritative.importSessionId); setImportSessionVersion(authoritative.version);
          importSessionVersionRef.current = authoritative.version;
          setImportSessionOperationId(authoritative.operationId);
          setImportBatch(authoritative.importBatch || null);
          setRosterExecution(execution); setRosterRecoveryVisible(true);
          setRequiresRosterSourceReattach(false); setRosterSelectedFile(null); setRosterBuffer(null);
          setRosterImportStage('COMMIT_RESULT'); setIsSmartImportOpen(true); setImportSessionRecoveryError(null);
          return;
        }
        const facts = journey.facts;
        let working = facts.reviewSnapshot;
        let effectiveStage = (facts.durableStage || 'SOURCE_DISCOVERY') as RosterSmartImportStage;
        if (working) {
          const fresh = await loadImportResolutionContext(targetProjectId);
          if (!projectContext.isCurrent(requestContext, targetProjectId) || currentGen !== rosterImportSessionGenerationRef.current) return;
          const ctx = ImportProjectContextAdapter.createPipelineContext({ relContext: fresh, projectId: targetProjectId, userId: authContext.userId, role: authContext.role, operationId: authoritative.operationId });
          working = DriverTruckPipelineService.revalidateRosterBatch(working, ctx);
          effectiveStage = reconcileRosterResumeStage(effectiveStage, working);
          const currentIntent = facts.reviewedIntent ? buildRosterCanonicalIntent(working, ctx) : null;
          if (facts.reviewedIntent && currentIntent && facts.reviewedIntent.acceptedSignature === currentIntent.signature && facts.reviewedIntent.sourceRevisionId === facts.sourceRevision?.sourceRevisionId && facts.reviewedIntent.mappingRevisionId === facts.mappingRevision?.mappingRevisionId) working = { ...working, metadata: { ...working.metadata, reviewedCanonicalIntent: facts.reviewedIntent } };
          else if (facts.reviewedIntent) setSmartImportCommitError('RELATIONSHIP_CONTEXT_STALE');
          setProjectRelationshipContext(fresh);
        }
        if (authoritative) durableSessionRef.current = authoritative;
        setImportSessionId(authoritative.importSessionId);
        setImportSessionVersion(authoritative.version);
        importSessionVersionRef.current = authoritative.version;
        setImportSessionOperationId(authoritative.operationId);
        setImportBatch(working);
        setRosterSelectedFile(null); setRosterBuffer(null);
        setRequiresRosterSourceReattach(journey.requiresSourceReattach);
        setIsRosterMappingApproved(facts.mappingRevision?.approved === true);
        const discovery = facts.sourceRevision?.discovery;
        if (discovery) { setRosterDiscoveryResult(discovery as unknown as DiscoveryResult); setRosterSelectedSheet((discovery as any).selectedSheet || ''); setRosterHeaderRowIndex((discovery as any).detectedHeaderRowIndex ?? 0); }
        if (facts.mappingRevision) setRosterCustomMappings(facts.mappingRevision.mappings as any);
        else if (discovery) setRosterCustomMappings(Object.fromEntries((discovery as any).detectedHeaders.map((h:string) => [h, translateDiscoveryToRosterTarget(String((discovery as any).mappingDiagnostics?.[h]?.canonicalField || ''))])));
        setRosterImportStage(effectiveStage);
        setIsSmartImportOpen(true);
        setImportSessionRecoveryError(null);
      } catch (err: any) {
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

        setImportSessionRecoveryError(t('projects.batch4.import_restore_invalid'));
        setIsSmartImportOpen(true);
      } finally {
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

        if (projectContext.isCurrent(requestContext, targetProjectId)) {
          setIsRestoringImportSession(false);
        }
      }
    };

    restoreResumableSession();
  }, [editingProjectId, activeSetupLayer, projectScopeKey]);

  const [statusFilter, setStatusFilter] = useState<ProjectFilter>('all');
  const stageMenuRef = useRef<HTMLDetailsElement>(null);
  const stageContentRef = useRef<HTMLDivElement>(null);
  // After choosing a stage: fold the phone menu and bring the stage content into view.
  const revealStageContent = useCallback(() => {
    if (stageMenuRef.current && typeof window !== 'undefined' && typeof window.matchMedia === 'function' && !window.matchMedia('(min-width: 1024px)').matches) stageMenuRef.current.open = false;
    stageContentRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }, []);
  const [isLargeScreen, setIsLargeScreen] = useState(() => typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia('(min-width: 1024px)').matches);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsLargeScreen(query.matches);
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);

  // Filtered setup projects
  const setupProjects = useMemo(() => {
    return globalProjects.filter(p => {
      const matchSearch = p.nameAr.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          p.clientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.projectCode.toLowerCase().includes(searchTerm.toLowerCase());
      return matchSearch;
    });
  }, [globalProjects, searchTerm]);
  const filterCounts = useMemo(() => {
    const counts: Record<Exclude<ProjectFilter, 'all'>, number> = { setup: 0, review: 0, active: 0, closed: 0 };
    setupProjects.forEach(p => { counts[projectFilterOf(p.status)] += 1; });
    return counts;
  }, [setupProjects]);
  const visibleProjects = useMemo(
    () => statusFilter === 'all' ? setupProjects : setupProjects.filter(p => projectFilterOf(p.status) === statusFilter),
    [setupProjects, statusFilter],
  );

  // Presentation warnings use the same overlap policy as server writes.
  const pricingConflicts = useMemo(() => {
    const rules=pricingRules.map(canonicalPricingRule).map(pricingResolutionWindow).filter(r=>r.status==='ACTIVE');
    return rules.flatMap((rule,index)=>PricingRuleValidator.checkOverlap(rule,rules.slice(index+1)).conflictingRules.map(other=>t('projects.batch4.pricing_overlap',{first:rule.name || rule.pricingRuleId,second:other.name || other.pricingRuleId})));
  }, [pricingRules, t]);

  const creationCommandRef = useRef<{ fingerprint: string; operationId: string } | null>(null);

  // Phase 1: Initialize New Project (Atomic transaction with sequential custom numbering)
  const handleCreateProject = async (e: React.FormEvent) => {
    const requestContext = renderedContext;
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    e.preventDefault();
    setCreationError(null);
    setIsSubmittingCreation(true);

    try {
      const payload: Omit<ProjectEntity, 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'> = {
        projectId: 'TEMP_GENERATE', // To be overridden server-side
        projectCode: 'TEMP_GENERATE',
        projectNumber: 0,
        nameAr: newProjNameAr.trim(),
        nameEn: newProjNameAr.trim(),
        clientName: newProjClient.trim(),
        description: newProjDesc.trim(),
        status: 'SETUP' as any,
        startDate: newProjStartDate,
        endDate: '',
        authorizedCarrierIds: [],
        authorizedMaterialIds: [],
        location: {
          lat: 24.7136,
          lng: 46.6753,
          geoFenceRadiusMeters: 1000,
          addressAr: newProjLocation.trim()
        },
        settings: {
          currency: 'SAR',
          vatRatePercent: Number(newProjVatRate),
          zatcaTaxNumber: newProjZatca.trim(),
          requireTareOnExit: true,
          maxToleranceKg: 500,
          allowDriverSelfDispatch: false,
          googleDriveProvisioning: {
            enabled: true,
            rootFolderName: `مجلد مشروع - ${newProjNameAr.trim()}`,
            spreadsheetTitle: `شيت تشغيل - ${newProjNameAr.trim()}`,
            status: 'PENDING' as any
          }
        }
      };

      const fingerprint = JSON.stringify(payload);
      if (!creationCommandRef.current || creationCommandRef.current.fingerprint !== fingerprint) {
        creationCommandRef.current = { fingerprint, operationId: crypto.randomUUID() };
      }
      const createdProject = await projectService.createProject({ ...payload, operationId: creationCommandRef.current.operationId }, authContext);
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      creationCommandRef.current = null;
      creatingRef.current = false;
      updateCreatingNew(false);
      setEditingProjectId(createdProject.projectId);
      setCurrentProjectOverride(createdProject, projectContext.capture());
      onSelectProject?.(createdProject.projectId);
      setActiveSetupLayer('FOUNDATION');
      setNavigationError(null);

      // Clean creation fields
      setNewProjNameAr('');
      setNewProjClient('');
      setNewProjDesc('');
      setNewProjLocation('');
      setNewProjZatca('');
    } catch (err: any) {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      setCreationError(err.message || t('projects.batch4.project_creation_failed'));
    } finally {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      setIsSubmittingCreation(false);
    }
  };

  // Trigger Google Workspace Sync & Initial Projection asynchronously
  const handleSyncGoogleWorkspace = async (requestAutomationScope=false) => {
    const requestContext = renderedContext;
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    if (!editingProjectId || activeSetupLayer !== 'WORKSPACE') return;
    const intent = beginWorkspaceIntent(authContext.userId, editingProjectId, projectScopeKey);
    workspaceIntent.current = intent;
    await executeProjectWorkspaceSyncOrchestration({
      project,
      isSyncingGoogle,
      setIsSyncingGoogle,
      setSyncNotice,
      workspaceService: clientWorkspaceService,
      onWorkspaceStatus: setGoogleContinuity,
      workspaceStatus: googleContinuity,
      requestAutomationScope,
      isCurrent: () => workspaceIntent.current === intent && workspaceIntentCurrent(intent, workspaceContext.current) && projectContext.isCurrent(requestContext, editingProjectId),
    });
    if (workspaceIntent.current === intent) {
      if (projectContext.isCurrent(requestContext, editingProjectId)) setIsSyncingGoogle(false);
      workspaceIntent.current = null;
    }
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
    if (editingProjectId) {
      try {
        const value = await clientWorkspaceService.getGoogleWorkspaceStatus(editingProjectId);
        if (projectContext.isCurrent(requestContext, editingProjectId)) setGoogleContinuity(value);
      } catch { /* Existing notice preserves the actual command failure. */ }
    }
  };




  // Convenience composite intake: explicit read-only preview, then retained receipt + common refresh.
  const handleAddRosterManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const requestContext = renderedContext;
    const current = () => projectContext.isCurrent(requestContext, editingProjectId);
    if (!current() || !project || manualLock.current || !canPerformOperationalMutation('INTAKE_DRIVER_TRUCK', project.status)) return;
    if (!manualSession.committed && (!rostDriverName.trim() || !rostPlate.trim() || !rostCarrier || !rostMaterial || !rostResidency.trim())) return;
    manualLock.current = true; setManualBusy(true); setManualError(null);
    const payload = { projectId: project.projectId, carrierId: rostCarrier, materialId: rostMaterial, driverName: rostDriverName.trim(), plateNumber: rostPlate.trim(), residencyId: rostResidency.trim(), phone: rostPhone.trim() || undefined };
    try {
      if (!manualSession.committed) {
        const preview = await setupCommand(project.projectId, 'intake-preview', { residencyId: payload.residencyId, plateNumber: payload.plateNumber });
        if (!current()) return;
        const displacesAssignment = preview.assignments.some((r: any) => r.driverId !== preview.driverId || r.truckId !== preview.truckId);
        const displacesMaterial = preview.allocation && preview.allocation.materialId !== payload.materialId;
        const signature = JSON.stringify({ payload, preview });
        if ((displacesAssignment || displacesMaterial) && (!manualConfirmed || manualPreview?.signature !== signature)) {
          setManualPreview({ ...preview, signature }); setManualConfirmed(false); return;
        }
      }
      const ok = await manualSession.run(project.projectId, () => postSetupJson('/api/intake/canonical', payload), current,
        snapshot => applyCanonicalSnapshot(project.projectId, snapshot, requestContext.generation));
      if (!ok || !current()) return;
      setIsAddingRosterRow(false);
      setRostDriverName(''); setRostPlate(''); setRostPhone(''); setRostResidency(''); setRostCarrier(''); setRostMaterial('');
      setManualPreview(null); setManualConfirmed(false);
    } catch (err: any) { if (current()) setManualError(manualSession.committed ? 'setup.errors.refresh' : setupErrorKey(err)); }
    finally { if (current()) { manualLock.current = false; setManualBusy(false); } }
  };

  // Phase 2: Roster Unified Import File Input Change
  const handleRosterFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const requestContext = renderedContext;
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    const file = e.target.files?.[0];
    if (!file || !project) return;
    await processRosterFile(file);
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
  };

  // Drag and drop events
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    const requestContext = renderedContext;
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file || !project) return;
    await processRosterFile(file);
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
  };

  // =========================================================================
  // Unit 3A.1 Persistent Import Session & Checkpoint Orchestration Helpers
  // =========================================================================

  const buildSafeDiscoveryMetadata = (
    disc: DiscoveryResult | null,
    fileName?: string,
    fileSize?: number
  ): SafeDiscoveryMetadata | null => {
    if (!disc && !fileName) return null;

    let detectedColumns: Record<string, string> | undefined = undefined;
    if (disc?.mappingDiagnostics) {
      const cols: Record<string, string> = {};
      for (const [header, match] of Object.entries(disc.mappingDiagnostics)) {
        if (match && match.canonicalField) {
          cols[header] = String(match.canonicalField);
        }
      }
      if (Object.keys(cols).length > 0) {
        detectedColumns = cols;
      }
    }

    return {
      fileName: fileName || undefined,
      fileSize: fileSize || undefined,
      sheetNames: disc?.availableSheets && disc.availableSheets.length > 0 ? disc.availableSheets : undefined,
      selectedSheet: disc?.selectedSheet || rosterSelectedSheet || undefined,
      headers: disc?.detectedHeaders && disc.detectedHeaders.length > 0 ? disc.detectedHeaders : undefined,
      detectedColumns,
      sampleRowCount: undefined,
    };
  };

  const buildSmartImportCheckpointPayload = (params: {
    stage?: RosterSmartImportStage;
    batch?: UnifiedImportBatch | null;
    commitResult?: ImportResult | null;
    warningConfirmation?: boolean;
    isMappingApproved?: boolean;
    discoveryMetadata?: SafeDiscoveryMetadata | null;
    lifecycleState?: ImportSessionLifecycleState;
  }): UpdateImportSessionPayload => {
    const targetStage = params.stage || rosterImportStage;
    const targetBatch = params.batch !== undefined ? params.batch : importBatch;
    const targetCommitResult = params.commitResult !== undefined ? params.commitResult : smartImportCommitResult;
    const targetMappingApproved = params.isMappingApproved !== undefined ? params.isMappingApproved : isRosterMappingApproved;
    const targetDiscovery = params.discoveryMetadata !== undefined ? params.discoveryMetadata : buildSafeDiscoveryMetadata(rosterDiscoveryResult, rosterSelectedFile?.name, rosterSelectedFile?.size);

    let targetLifecycle: ImportSessionLifecycleState = params.lifecycleState || ROSTER_STAGE_TO_LIFECYCLE_MAP[targetStage] || 'RESOLUTION';

    if (targetStage === 'COMMIT_RESULT' && targetCommitResult) {
      if (targetCommitResult.success && (targetCommitResult.failedRows || 0) === 0) {
        targetLifecycle = 'COMMITTED';
      } else {
        targetLifecycle = 'FAILED'; // Retryable partial failure
      }
    }

    return {
      lifecycleState: targetLifecycle,
      invalidateReview: true,
      currentStage: targetStage,
      rosterStage: targetStage,
      importBatch: targetBatch ? prepareDurableBatch(targetBatch) : undefined,
      smartImportCommitResult: targetCommitResult,
      isRosterMappingApproved: targetMappingApproved,
      sourceMetadata: targetDiscovery || undefined,
      rosterDiscoveryResult: targetDiscovery || undefined,
      warningConfirmation: params.warningConfirmation !== undefined ? params.warningConfirmation : (targetBatch?.warningConfirmation?.confirmed ?? false),
    };
  };

  const persistSmartImportCheckpoint = async (params: {
    stage?: RosterSmartImportStage;
    batch?: UnifiedImportBatch | null;
    commitResult?: ImportResult | null;
    warningConfirmation?: boolean;
    isMappingApproved?: boolean;
    discoveryMetadata?: SafeDiscoveryMetadata | null;
    lifecycleState?: ImportSessionLifecycleState;
  }): Promise<boolean> => {
    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return false;

    if (!project || !importSessionId) {
      setImportSessionRecoveryError(t('projects.batch4.checkpoint_identifiers_missing'));
      return false;
    }

    try {
      const payload = buildSmartImportCheckpointPayload(params);
      const expectedVer = importSessionVersionRef.current;

      const updated = await saveRosterCheckpoint(
        project.projectId,
        importSessionId,
        payload,
        expectedVer
      );
      if (!isRosterCurrent(requestContext, editingProjectId)) return false;

      durableSessionRef.current = updated;
      if (updated && typeof updated.version === 'number') {
        importSessionVersionRef.current = updated.version;
        setImportSessionVersion(updated.version);
      }
      setImportSessionRecoveryError(null);
      return true;
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return false;

      console.error('Import session checkpoint failed:', err);
      if (err instanceof ImportSessionVersionConflictError || err?.code === 'VERSION_CONFLICT') {
        const authoritative = err.authoritativeSession;
        if (!isRosterCurrent(requestContext, editingProjectId)) return false;
        if (authoritative) durableSessionRef.current = authoritative;
        // Keep working edits; fence further saves until the owner reloads the authoritative checkpoint.
        importSessionVersionRef.current = -1;
        setImportSessionVersion(-1);
        setImportSessionRecoveryError(t('projects.batch4.import_version_conflict'));
      } else {
        setImportSessionRecoveryError(t('projects.batch4.checkpoint_persistence_failed'));
      }
      return false;
    }
  };

  const handleResetRosterImport = () => {
    // LOCAL_TERMINAL_CLEAR / LOCAL_CLEANUP
    rosterImportSessionGenerationRef.current += 1;
    rosterOperations.invalidate(); contextualReceipts.clear();setBulkRosterReview(null);setRosterReconnectNeeded(false);
    reviewedCommitInFlight.current = false;
    setIsProcessing(false);
    setIsImportingFile(false);
    setIsDiscoveringRoster(false);
    setIsCommittingImport(false);
    setRosterSelectedFile(null);
    setRosterBuffer(null);
    setRosterDiscoveryResult(null);
    setRosterSelectedSheet('');
    setRosterHeaderRowIndex(0);
    setRosterCustomMappings({});
    setIsRosterMappingApproved(false);
    setImportBatch(null);
    setImportError(null);
    setRosterDiscoveryError(null);
    setSmartImportCommitResult(null);
    setSmartImportCommitError(null);
    setRosterImportStage('SOURCE_DISCOVERY');
    setSmartImportPendingCarrierGroup(null);
    setIsSmartImportCarrierModalOpen(false);
    setSmartImportPendingMaterialGroup(null);
    setIsSmartImportMaterialModalOpen(false);
    setCachedSuccessfulDriverResult(null);
    setCachedSuccessfulTruckResult(null);
    setDriverConvergenceError(null);
    setTruckConvergenceError(null);
    durableSessionRef.current = null;
    rosterJourneyLifetime.invalidate(); setRosterExecution(null); setRosterRecoveryVisible(false); setRosterSheetValues(null);
    pendingSessionCreation.current = null;
    pendingRosterCheckpoint.current = null;
    pendingRosterRestore.current = null;
    setRequiresRosterSourceReattach(false);
    setImportSessionId(null);
    setImportSessionVersion(1);
    importSessionVersionRef.current = 1;
    setImportSessionOperationId(null);
    setImportSessionRecoveryError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const recoverRosterExecution = async (action: 'status' | 'retry' | 'cancel' | 'refresh' = 'status') => {
    const request = captureRosterContext(), session = durableSessionRef.current;
    const generation = rosterImportSessionGenerationRef.current, token = rosterJourneyLifetime.enter();
    const current = () => rosterJourneyLifetime.current(token) && !!session && projectContext.isCurrent(request, session.projectId) && generation === rosterImportSessionGenerationRef.current && durableSessionRef.current?.importSessionId === session.importSessionId;
    if (!session || !current()) return;
    setIsProcessing(true); setSmartImportCommitError(null);
    try {
      const status = action === 'retry' && rosterExecution
        ? await importSessionClientService.retryExecution(session.projectId, session.importSessionId, rosterExecution.operation.version)
        : action === 'cancel' && rosterExecution
          ? await importSessionClientService.cancelExecution(session.projectId, session.importSessionId, rosterExecution.operation.version)
          : await importSessionClientService.getExecutionStatus(session.projectId, session.importSessionId);
      if (!current()) return;
      rosterResumeJourney(session, session.projectId, status);
      setRosterExecution(status); setRosterRecoveryVisible(true); setRequiresRosterSourceReattach(false);
      setRosterImportStage('COMMIT_RESULT');
      if (status.operation.state === 'COMPLETED' || action === 'refresh') {
        try {
          const snapshot = await projectCanonicalRefreshService.refresh(session.projectId);
          if (!current()) return;
          applyCanonicalSnapshot(session.projectId, snapshot, request.generation); setProjectDataLoadError(null);
        } catch { if (current()) setProjectDataLoadError(t('setup.errors.refresh')); }
      }
      return status;
    } catch {
      if (current()) setSmartImportCommitError(t('projects.batch4.commit_execution_failed'));
    } finally { if (current()) setIsProcessing(false); }
  };

  const requestRosterExecution = async (action: 'status'|'retry'|'cancel'|'refresh') => {
    const command=rosterOperations.begin(); if(!command)return;
    setIsProcessing(true);
    try {return await recoverRosterExecution(action);}
    finally {if(rosterOperations.finish(command))setIsProcessing(false);}
  };

  const handleCancelRosterImport = async (): Promise<boolean> => {
    const requestContext = captureRosterContext();
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return false;

    if (rosterCancelInFlight.current) return false;
    rosterCancelInFlight.current = true;
    rosterImportSessionGenerationRef.current += 1;
    rosterOperations.invalidate();
    setIsProcessing(true);
    try {
    if (rosterExecution && !['COMPLETED','CANCELLED'].includes(rosterExecution.operation.state)) { await recoverRosterExecution('cancel'); return false; }
    // EXPLICIT_CANCEL: Persist CANCELLED lifecycle on server, then clear local state
    if (importSessionId && project && !rosterExecution && !['COMMITTED','CANCELLED'].includes(durableSessionRef.current?.lifecycleState || '')) {
      try {
        setIsProcessing(true);
        const expectedVer = importSessionVersionRef.current;
        await importSessionClientService.updateCheckpoint(
          project.projectId,
          importSessionId,
          {
            lifecycleState: 'CANCELLED',
            rosterStage: 'SOURCE_DISCOVERY',
          },
          expectedVer
        );
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return false;
      } catch (err: any) {
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return false;

        console.error('Failed to cancel import session on server:', err);
        if(err.code==='VERSION_CONFLICT'){importSessionVersionRef.current=-1;setImportSessionVersion(-1);}
        else if(project && importSessionId)pendingRosterCheckpoint.current=[project.projectId,importSessionId,{lifecycleState:'CANCELLED',rosterStage:'SOURCE_DISCOVERY'},importSessionVersionRef.current];
        setImportError(t(resolutionErrorKey(err)));
        setImportSessionRecoveryError(t(resolutionErrorKey(err)));
        setIsProcessing(false);
        return false;
      }
    }

    handleResetRosterImport();
    setIsSmartImportOpen(false);
    return true;
    } finally { rosterCancelInFlight.current=false; if(projectContext.isCurrent(requestContext,editingProjectId))setIsProcessing(false); }
  };

  const requestRosterCancellation = async () => {
    if (await rosterConfirmation.ask(t('entityResolution.messages.confirm_cancel_import'))) await handleCancelRosterImport();
  };

  const contextualReceipts = useRef(new ContextualPrerequisiteReceipts()).current;
  const loadImportResolutionContext = async (projectId: string, expectedId?: string) => {
    const request = captureRosterContext();
    let value: RelationshipContext;
    try { value = await canonicalRelationshipContextService.getProjectRelationshipContext(projectId, { resolution: true }); }
    catch (error) {
      if (isRosterCurrent(request, projectId) && resolutionErrorKey(error) === 'import.resolution.access') { setProjectRelationshipContext(null); setImportBatch(null); setIsSmartImportOpen(false); }
      throw new Error(t(resolutionErrorKey(error)));
    }
    if (!isRosterCurrent(request, projectId)) throw Error('PROJECT_CONTEXT_STALE');
    if (value.importResolution?.projectId !== projectId || (expectedId && !value.importResolution.entities.some(e => e.id === expectedId && e.membershipStatus === 'ACTIVE' && e.globalStatus === 'ACTIVE'))) throw Error('CONTEXT_UNAVAILABLE');
    setProjectRelationshipContext(value);
    return value;
  };
  const applyCanonicalImportChoiceNow = async (group: RosterEntityReviewGroup, context: RelationshipContext, id: string, prerequisite?: string) => {
    const request = captureRosterContext();
    if (!project || !importBatch || !isRosterCurrent(request, project.projectId)) return;
    const pipeline = ImportProjectContextAdapter.createPipelineContext({ relContext: context, projectId:project.projectId, userId:authContext.userId, role:authContext.role, operationId:importBatch.operationId });
    const updated=DriverTruckPipelineService.applyGroupedEntityResolutionDecision(importBatch,group.entityType,group.normalizedSourceKey,'SELECT_ALTERNATE',{selectedEntityId:id},pipeline,authContext.userId);
    if (prerequisite) updated.metadata = { ...updated.metadata, canonicalPrerequisites:[...(updated.metadata?.canonicalPrerequisites || []), {projectId:project.projectId, key:`${group.entityType.toUpperCase()}:${id}`, action:prerequisite, completed:true, rowNumbers:group.rowNumbers}] };
    setProjectRelationshipContext(context); setImportBatch(updated);
    if(!await persistSmartImportCheckpoint({batch:updated}))throw Error('CHECKPOINT_PERSISTENCE_FAILED');
  };
  const applyCanonicalImportChoice: typeof applyCanonicalImportChoiceNow = async (...args) => {
    const command=rosterOperations.begin(); if(!command)throw Error('IMPORT_COMMAND_IN_PROGRESS');
    setIsProcessing(true);
    try {await applyCanonicalImportChoiceNow(...args);}
    finally {if(rosterOperations.finish(command))setIsProcessing(false);}
  };
  const beginRosterInteraction = () => {
    const token=rosterOperations.begin(); if(!token)return null;
    setIsProcessing(true);
    return () => {if(rosterOperations.finish(token))setIsProcessing(false);};
  };
  const selectCanonicalImportChoice = async (group:RosterEntityReviewGroup, id:string) => {
    const request=captureRosterContext();
    if(!project||!isRosterCurrent(request,project.projectId))throw Error('PROJECT_CONTEXT_STALE');
    const fresh=await loadImportResolutionContext(project.projectId);
    if(!isRosterCurrent(request,project.projectId))throw Error('PROJECT_CONTEXT_STALE');
    await applyCanonicalImportChoiceNow(group,fresh,id);
  };
  const inspectCanonicalBeforeCreate = async (kind: GlobalKind, group: RosterEntityReviewGroup, naturalKey: string) => {
    const request=captureRosterContext();
    if(!project||!isRosterCurrent(request,project.projectId))return false;
    if(group.currentResolution?.ambiguous)throw Error('IDENTITY_AMBIGUITY');
    const context=await canonicalRelationshipContextService.getProjectRelationshipContext(project.projectId,{resolution:true,kind,naturalKey});
    if(!isRosterCurrent(request,project.projectId))return false;
    const lookup=context.importResolution?.lookup;
    if(!lookup||lookup.kind!==kind||lookup.naturalKey!==naturalKey)throw Error('CONTEXT_UNAVAILABLE');
    setProjectRelationshipContext(context);
    if(lookup.matchedId){
      await applyCanonicalImportChoiceNow(group,context,lookup.matchedId);
      if(!isRosterCurrent(request,project.projectId))return false;
      if(kind==='CARRIER')setIsSmartImportCarrierModalOpen(false);
      if(kind==='MATERIAL')setIsSmartImportMaterialModalOpen(false);
      return false;
    }
    return true;
  };

  const rememberDurableSession = (record: ImportSessionRecord) => {
    durableSessionRef.current = record;
    setImportSessionId(record.importSessionId); setImportSessionOperationId(record.operationId);
    importSessionVersionRef.current = record.version; setImportSessionVersion(record.version);
  };
  const acceptRosterSource = async (file: File, buffer: ArrayBuffer, discovery: DiscoveryResult) => {
    const request = captureRosterContext();
    let record = durableSessionRef.current;
    if (!record) {
      if(!pendingSessionCreation.current) pendingSessionCreation.current = {
        domain:'ROSTER', sourceType:discovery.sourceType, lifecycleState:'SOURCE',
        rosterStage:'SOURCE_DISCOVERY', currentStage:'SOURCE_DISCOVERY', importSessionId:`SESSION-${crypto.randomUUID()}`,
        importBatchId:`BAT-ROSTER-${crypto.randomUUID()}`, operationId:`OP-ROSTER-${crypto.randomUUID()}`,
      };
      const identity=pendingSessionCreation.current;
      try { record=await importSessionClientService.createSession(project!.projectId,identity); }
      catch(error:any) {
        if(error.code!=='SESSION_ALREADY_EXISTS') throw error;
        record=await importSessionClientService.getSession(project!.projectId,identity.importSessionId!);
        if(record.operationId!==identity.operationId || record.importBatchId!==identity.importBatchId || record.createdBy!==authContext.userId) throw Error('IMMUTABLE_IDENTITY_VIOLATION');
      }
      if (!isRosterCurrent(request, editingProjectId)) throw Error('PROJECT_CONTEXT_STALE');
      rememberDurableSession(record);
    }
    const fingerprint=await sourceFingerprint(buffer);
    if(!isRosterCurrent(request,editingProjectId))throw Error('PROJECT_CONTEXT_STALE');
    if(record.source && record.source.fingerprint===fingerprint && record.source.fileName===file.name && record.source.fileSize===file.size && JSON.stringify(record.source.discovery)===JSON.stringify(discovery)) return record;
    const source = acceptedSourceRevision(discovery.sourceType, {sourceFileName:file.name,fileSize:file.size,sourceMimeType:file.type,fingerprint,discovery});
    const updated = await saveRosterCheckpoint(project!.projectId, record.importSessionId, {
      lifecycleState:'DISCOVERED', rosterStage:'MAPPING_APPROVAL', currentStage:'MAPPING_APPROVAL', source,
      ...(record.source ? {replaceSource:true} : {}),
    }, importSessionVersionRef.current);
    if (!isRosterCurrent(request, editingProjectId)) throw Error('PROJECT_CONTEXT_STALE');
    rememberDurableSession(updated); setImportSessionRecoveryError(null);
    return updated;
  };

  const retryRosterCheckpoint = async () => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const request=captureRosterContext(), checkpoint=pendingRosterCheckpoint.current, restore=pendingRosterRestore.current;
    if((!checkpoint && !restore) || !isRosterCurrent(request,editingProjectId)) return;
    setIsProcessing(true);
    try {
      const saved=restore || await saveRosterCheckpoint(...checkpoint!);
      pendingRosterRestore.current=saved;
      if(!isRosterCurrent(request,editingProjectId)) return;
      if(saved.lifecycleState==='CANCELLED') { handleResetRosterImport(); setIsSmartImportOpen(false); return; }
      rememberDurableSession(saved);
      let working=saved.importBatch;
      let effectiveStage=saved.rosterStage;
      if(working) {
        const fresh=await loadImportResolutionContext(saved.projectId);
        if(!isRosterCurrent(request,editingProjectId)) return;
        const ctx=ImportProjectContextAdapter.createPipelineContext({relContext:fresh,projectId:saved.projectId,userId:authContext.userId,role:authContext.role,operationId:saved.operationId});
        working=DriverTruckPipelineService.revalidateRosterBatch(working,ctx);
        if(effectiveStage)effectiveStage=reconcileRosterResumeStage(effectiveStage,working);
        setProjectRelationshipContext(fresh);
        if(saved.reviewedCanonicalIntent && buildRosterCanonicalIntent(working,ctx).signature===saved.reviewedCanonicalIntent.acceptedSignature) working={...working,metadata:{...working.metadata,reviewedCanonicalIntent:saved.reviewedCanonicalIntent}};
        else if(saved.reviewedCanonicalIntent) setSmartImportCommitError('RELATIONSHIP_CONTEXT_STALE');
        setImportBatch(working);
      }
      if(effectiveStage) setRosterImportStage(effectiveStage);
      setIsRosterMappingApproved(saved.mapping?.approved===true);setImportSessionRecoveryError(restore&&pendingRosterCheckpoint.current?t('projects.batch4.checkpoint_persistence_failed'):null);pendingRosterRestore.current=null;
    } catch (error) { if(isRosterCurrent(request,editingProjectId))setImportSessionRecoveryError(t(resolutionErrorKey(error))); }
    finally { if(isRosterCurrent(request,editingProjectId)) setIsProcessing(false); }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  const confirmBatchMaterial = async (id:string) => {
    const command=rosterOperations.begin();if(!command)throw Error('IMPORT_COMMAND_IN_PROGRESS');
    const request=captureRosterContext();setIsProcessing(true);
    try{
      if(!project||!importBatch||!isRosterCurrent(request,project.projectId))throw Error('PROJECT_CONTEXT_STALE');
      const fresh=await loadImportResolutionContext(project.projectId,id);
      if(!isRosterCurrent(request,project.projectId))throw Error('PROJECT_CONTEXT_STALE');
      const material=fresh.importResolution!.entities.find(e=>e.kind==='MATERIAL'&&e.id===id);if(!material)throw Error('UNRESOLVED_MATERIAL');
      const ctx=ImportProjectContextAdapter.createPipelineContext({relContext:fresh,projectId:project.projectId,userId:authContext.userId,role:authContext.role,operationId:importBatch.operationId});
      const bound=DriverTruckPipelineService.revalidateRosterBatch(bindRosterMaterial(importBatch,material),ctx);
      if(!await persistSmartImportCheckpoint({batch:bound}))throw Error('CHECKPOINT_PERSISTENCE_FAILED');
      if(isRosterCurrent(request,project.projectId))setImportBatch(bound);
    }finally{if(rosterOperations.finish(command))setIsProcessing(false);}
  };
  const discoverBulkRoster = async () => {
    const command=rosterOperations.begin();if(!command)return;const request=captureRosterContext();setIsProcessing(true);setImportError(null);
    try{
      if(!project||!importBatch)return;
      const kinds=rosterImportStage==='CARRIER_RESOLUTION'?['carrier'] as const:rosterImportStage==='MATERIAL_RESOLUTION'?['material'] as const:['driver','truck'] as const;
      const items=rosterBulkItems(importBatch,[...kinds]);
      const found=await discoverRosterIdentities(project.projectId,items.filter(i=>!i.conflict).map(i=>i.query));
      if(!isRosterCurrent(request,project.projectId))return;
      bulkReviewBatch.current=importBatch;const map=new Map(found.map(r=>[r.key,r]));setBulkRosterReview(fenceBulkDisplacements(importBatch,items.map(i=>({...i,result:map.get(i.query.key)}))));
    }catch(error){if(isRosterCurrent(request,editingProjectId))setImportError(t(resolutionErrorKey(error)));}
    finally{if(rosterOperations.finish(command))setIsProcessing(false);}
  };
  const approveBulkRoster = async () => {
    const command=rosterOperations.begin();if(!command)return;const request=captureRosterContext();setIsProcessing(true);setImportError(null);
    try{
      if(!project||!importBatch||!bulkRosterReview)return;
      if(bulkReviewBatch.current!==importBatch){setBulkRosterReview(null);throw Error('PROJECT_CONTEXT_STALE');}
      const current=()=>isRosterCurrent(request,project.projectId);
      const working=await executeBulkRoster(importBatch,bulkRosterReview,{
        discover:queries=>discoverRosterIdentities(project.projectId,queries),current,
        membership:(kind,id,action)=>entityResolutionCommandService.membership(project.projectId,kind,id,action),
        affiliation:(kind,id,carrierId,action)=>entityResolutionCommandService.affiliation(project.projectId,kind,id,carrierId,action),
        checkpoint:async batch=>{if(!current())throw Error('PROJECT_CONTEXT_STALE');if(!await persistSmartImportCheckpoint({batch}))throw Error('CHECKPOINT_PERSISTENCE_FAILED');if(current())setImportBatch(batch);}
      });
      if(!current())return;
      const fresh=await loadImportResolutionContext(project.projectId);if(!current())return;
      const ctx=ImportProjectContextAdapter.createPipelineContext({relContext:fresh,projectId:project.projectId,userId:authContext.userId,role:authContext.role,operationId:working.operationId});
      const final=DriverTruckPipelineService.revalidateRosterBatch(working,ctx);
      if(!await persistSmartImportCheckpoint({batch:final}))throw Error('CHECKPOINT_PERSISTENCE_FAILED');
      if(current()){setImportBatch(final);setBulkRosterReview(null);}
    }catch(error){if(isRosterCurrent(request,editingProjectId))setImportError(t(resolutionErrorKey(error)));}
    finally{if(rosterOperations.finish(command))setIsProcessing(false);}
  };
  const restoreRosterAfterReconnect=async()=>{
    const command=rosterOperations.begin();if(!command)return;
    const request=captureRosterContext(),record=durableSessionRef.current;let restore=false;
    setIsProcessing(true);
    try{
      if(!record||!isRosterCurrent(request,record.projectId))return;
      const saved=await importSessionClientService.getSession(record.projectId,record.importSessionId);
      if(!isRosterCurrent(request,record.projectId))return;
      const pending=pendingRosterCheckpoint.current;
      if(pending&&pending[0]===saved.projectId&&pending[1]===saved.importSessionId&&saved.version>pending[3])pendingRosterCheckpoint.current=null;
      if((saved as any).executionOperationId){rememberDurableSession(saved);await recoverRosterExecution('status');}
      else{pendingRosterRestore.current=saved;restore=true;}
      setRosterReconnectNeeded(false);
    }catch(error){if(isRosterCurrent(request,editingProjectId)){setRosterReconnectNeeded(true);setImportSessionRecoveryError(t(resolutionErrorKey(error)));}}
    finally{if(rosterOperations.finish(command))setIsProcessing(false);}
    if(restore&&isRosterCurrent(request,editingProjectId))await retryRosterCheckpoint();
  };
  useEffect(()=>{
    const changed=(event:Event)=>{
      const state=(event as CustomEvent<string>).detail;
      if(state!=='AVAILABLE'){
        continuityInterrupted.current=true;rosterImportSessionGenerationRef.current++;rosterOperations.invalidate();setIsProcessing(false);setIsCommittingImport(false);reviewedCommitInFlight.current=false;setIsImportingFile(false);setIsDiscoveringRoster(false);setIsRestoringImportSession(false);setBulkRosterReview(null);setIsSmartImportCarrierModalOpen(false);setSmartImportPendingCarrierGroup(null);setIsSmartImportMaterialModalOpen(false);setSmartImportPendingMaterialGroup(null);
        return;
      }
      if(!continuityInterrupted.current)return;continuityInterrupted.current=false;
      void restoreRosterAfterReconnect();
    };
    window.addEventListener('auth-authority-change',changed);return()=>window.removeEventListener('auth-authority-change',changed);
  },[editingProjectId,importSessionId,rosterImportStage]);

  const processRosterFile = async (file: File) => {
    let sourceCommand=rosterOperations.begin();if(!sourceCommand)return;setIsProcessing(true);
    try {

    let requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId) || isRestoringImportSession || isImportingFile) return;

    if (durableSessionRef.current && durableSessionRef.current.schemaVersion !== 2) { setImportSessionRecoveryError(t('projects.batch4.import_restore_invalid')); return; }

    if (requiresRosterSourceReattach && durableSessionRef.current?.source) {
      const reattachGeneration = rosterImportSessionGenerationRef.current, reattachSession = durableSessionRef.current.importSessionId;
      const source = durableSessionRef.current.source;
      try {
        const buffer = await file.arrayBuffer();
        if (!await verifySourceReattach(source, file, buffer)) {
          if (!isRosterCurrent(requestContext, editingProjectId) || reattachGeneration !== rosterImportSessionGenerationRef.current || durableSessionRef.current?.importSessionId !== reattachSession) return;
          setImportSessionRecoveryError(t('projects.batch4.import_restore_invalid')); return;
        }
        if (!isRosterCurrent(requestContext, editingProjectId)) return;
        if (!isRosterCurrent(requestContext, editingProjectId) || reattachGeneration !== rosterImportSessionGenerationRef.current || durableSessionRef.current?.importSessionId !== reattachSession) return;
        setRosterSelectedFile(file); setRosterBuffer(buffer); setRequiresRosterSourceReattach(false); setImportSessionRecoveryError(null); return;
      } catch {
        if (isRosterCurrent(requestContext, editingProjectId) && reattachGeneration === rosterImportSessionGenerationRef.current && durableSessionRef.current?.importSessionId === reattachSession) setImportSessionRecoveryError(t('projects.batch4.import_restore_invalid'));
        return;
      }
    }
    if (durableSessionRef.current?.lifecycleState !== 'SOURCE') {
      if (durableSessionRef.current && !await handleCancelRosterImport()) return;
      if(durableSessionRef.current) handleResetRosterImport();
      requestContext = captureRosterContext();
      if(!rosterOperations.owns(sourceCommand)){sourceCommand=rosterOperations.begin();if(!sourceCommand)return;setIsProcessing(true);}
    }
    const currentGen = rosterImportSessionGenerationRef.current;
    setRosterDiscoveryError(null);setImportError(null);setImportSessionRecoveryError(null);
    setRosterSelectedFile(file);
    setIsImportingFile(true);
    setIsDiscoveringRoster(true);

    try {
      validateRosterFile(file);
      const data = await new Promise<ArrayBuffer>((resolve,reject) => {
        const reader=new FileReader();
        reader.onload=event=>{const value=event.target?.result; if(value instanceof ArrayBuffer)resolve(value);else reject(new RosterSourceError('FILE_READ_ERROR'));};
        reader.onerror=reader.onabort=()=>reject(new RosterSourceError('FILE_READ_ERROR'));
        reader.readAsArrayBuffer(file);
      });
      {
        if (!isRosterCurrent(requestContext, editingProjectId)) return;

        try {
          if (!data) throw new Error(t('projects.batch4.file_read_failed'));
          if (currentGen !== rosterImportSessionGenerationRef.current) return;
          setRosterBuffer(data);

          const ext = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));
          const sourceType = (ext === '.xlsx' || ext === '.xls') ? 'EXCEL' : 'CSV';
          const discSource: ImportSource = {
            sourceType,
            importBatchId: `BAT-DISC-ROSTER-${Date.now()}`,
            sourceFileName: file.name,
          };

          const discovery = await smartSourceDiscoveryService.discover(discSource, data, { roster: true });
          if (!isRosterCurrent(requestContext, editingProjectId)) return;
          if (currentGen !== rosterImportSessionGenerationRef.current) return;
          setRosterDiscoveryResult(discovery);
          const defaultSheet = discovery.selectedSheet || (discovery.availableSheets && discovery.availableSheets[0]) || '';
          setRosterSelectedSheet(defaultSheet);
          const headerIdx = discovery.detectedHeaderRowIndex ?? 0;
          setRosterHeaderRowIndex(headerIdx);

          const initialMappings: Record<string, DriverTruckCanonicalMappingTarget | 'unmapped'> = {};
          (discovery.detectedHeaders || []).forEach((h) => {
            const diag = discovery.mappingDiagnostics?.[h];
            initialMappings[h] = translateDiscoveryToRosterTarget(diag?.canonicalField ? String(diag.canonicalField) : undefined);
          });
          setRosterCustomMappings(initialMappings);
          await acceptRosterSource(file, data, discovery);
          if (!isRosterCurrent(requestContext, editingProjectId) || currentGen !== rosterImportSessionGenerationRef.current) return;
          setIsSmartImportOpen(true);
          transitionToRosterStage('MAPPING_APPROVAL', {
            hasSource: true,
            hasDiscovery: true,
            hasDetectedHeaders: (discovery.detectedHeaders?.length || 0) > 0,
          });
        } catch (innerErr: any) {
          if (!isRosterCurrent(requestContext, editingProjectId)) return;

          if (currentGen !== rosterImportSessionGenerationRef.current) return;
          setRosterDiscoveryError(innerErr instanceof RosterSourceError ? t(rosterErrorKey(innerErr)) : t('projects.batch4.import_session_save_failed'));
          setImportSessionRecoveryError(innerErr instanceof RosterSourceError ? null : t('projects.batch4.import_session_save_failed'));
          setIsSmartImportOpen(true);
        } finally {
          if (!isRosterCurrent(requestContext, editingProjectId)) return;

          if (currentGen === rosterImportSessionGenerationRef.current) {
            setIsImportingFile(false);
            setIsDiscoveringRoster(false);
          }
        }
      }
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;
      setRosterDiscoveryError(t(rosterErrorKey(err)));
      setIsImportingFile(false);
      setIsDiscoveringRoster(false);
    }

    } finally {if(rosterOperations.finish(sourceCommand))setIsProcessing(false);}
  };

  const handleRosterSheetChange = async (sheet: string) => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    setRosterSelectedSheet(sheet); setRosterDiscoveryError(null);
    if (rosterSelectedFile && rosterBuffer) {
      const currentGen = rosterImportSessionGenerationRef.current;
      try {
        setIsDiscoveringRoster(true);
        const ext = rosterSelectedFile.name.toLowerCase().slice(rosterSelectedFile.name.lastIndexOf('.'));
        const sourceType = (ext === '.xlsx' || ext === '.xls') ? 'EXCEL' : 'CSV';
        const discSource: ImportSource = {
          sourceType,
          importBatchId: `BAT-DISC-ROSTER-${Date.now()}`,
          sourceFileName: rosterSelectedFile.name,
          sourceSheetName: sheet,
        };

        const updatedDiscovery = await smartSourceDiscoveryService.discover(discSource, rosterBuffer, { roster: true });
        if (!isRosterCurrent(requestContext, editingProjectId)) return;
        if (currentGen !== rosterImportSessionGenerationRef.current) return;
        setRosterDiscoveryResult(updatedDiscovery);
        const detectedIdx = updatedDiscovery.detectedHeaderRowIndex ?? 0;
        setRosterHeaderRowIndex(detectedIdx);

        const updatedMappings: Record<string, DriverTruckCanonicalMappingTarget | 'unmapped'> = {};
        (updatedDiscovery.detectedHeaders || []).forEach((h) => {
          const diag = updatedDiscovery.mappingDiagnostics?.[h];
          updatedMappings[h] = translateDiscoveryToRosterTarget(diag?.canonicalField ? String(diag.canonicalField) : undefined);
        });
        setRosterCustomMappings(updatedMappings);
        await acceptRosterSource(rosterSelectedFile, rosterBuffer, updatedDiscovery);
      } catch (err: any) {
        if (!isRosterCurrent(requestContext, editingProjectId)) return;

        if (currentGen !== rosterImportSessionGenerationRef.current) return;
        console.error('Roster sheet change discovery error:', err);
        setRosterDiscoveryResult(prev => prev ? { ...prev, detectedHeaders: [] } : null); setRosterCustomMappings({});
        setRosterDiscoveryError(t(rosterErrorKey(err)));
      } finally {
        if (!isRosterCurrent(requestContext, editingProjectId)) return;

        if (currentGen === rosterImportSessionGenerationRef.current) {
          setIsDiscoveringRoster(false);
        }
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  const handleRosterHeaderRowIndexChange = async (index: number) => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = renderedContext, currentGen = rosterImportSessionGenerationRef.current;
    if (!isRosterCurrent(requestContext, editingProjectId) || !rosterBuffer || !rosterSelectedFile) return;
    setRosterHeaderRowIndex(index); setIsDiscoveringRoster(true); setRosterDiscoveryError(null);
    try {
      const intake = validateRosterFile(rosterSelectedFile);
      const discovery = await smartSourceDiscoveryService.discover({ sourceType: intake.fileType === 'CSV' ? 'CSV' : 'EXCEL', importBatchId: 'ROSTER-HEADER', sourceSheetName: rosterSelectedSheet || undefined }, rosterBuffer, { roster: true, headerRowIndex: index });
      if (!isRosterCurrent(requestContext, editingProjectId) || currentGen !== rosterImportSessionGenerationRef.current) return;
      setRosterDiscoveryResult(discovery);
      setRosterCustomMappings(Object.fromEntries(discovery.detectedHeaders.map(h => [h, translateDiscoveryToRosterTarget(String(discovery.mappingDiagnostics[h]?.canonicalField || ''))])));
      await acceptRosterSource(rosterSelectedFile, rosterBuffer, discovery);
    } catch (error) {
      if (!isRosterCurrent(requestContext, editingProjectId) || currentGen !== rosterImportSessionGenerationRef.current) return;
      setRosterDiscoveryResult(prev => prev ? { ...prev, detectedHeaders: [] } : null); setRosterCustomMappings({});
      setRosterDiscoveryError(t(rosterErrorKey(error)));
    } finally {
      if (isRosterCurrent(requestContext, editingProjectId) && currentGen === rosterImportSessionGenerationRef.current) setIsDiscoveringRoster(false);
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  const handleRosterMappingChange = (header: string, target: DriverTruckCanonicalMappingTarget | 'unmapped') => {
    if(rosterOperations.busy)return;
    setRosterCustomMappings((prev) => ({
      ...prev,
      [header]: target,
    }));
  };

  const handleApproveRosterMappingAndStartPipeline = async () => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (importSessionVersionRef.current < 0 || isProcessing || isImportingFile || (!rosterSheetValues && (!rosterSelectedFile || !rosterBuffer)) || !project) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    setIsProcessing(true);
    setIsImportingFile(true);
    setImportError(null);

    try {
      const approvedCustomMappings: Record<string, DriverTruckCanonicalMappingTarget> = {};
      for (const [header, target] of Object.entries(rosterCustomMappings)) {
        if (target && target !== 'unmapped') {
          approvedCustomMappings[header] = target;
        }
      }

      const mappingIssue = validateRosterMapping(rosterDiscoveryResult?.detectedHeaders || [], approvedCustomMappings);
      if (mappingIssue) {
        setImportError(t(rosterErrorKey(new RosterSourceError(mappingIssue))));
        setIsImportingFile(false); setIsProcessing(false);
        return;
      }

      let session = durableSessionRef.current;
      if (!session?.source || JSON.stringify(session.source.discovery) !== JSON.stringify(rosterDiscoveryResult)) {
        session = await acceptRosterSource(rosterSelectedFile!, rosterBuffer!, rosterDiscoveryResult!);
      }
      if (session.lifecycleState !== 'MAPPING' || JSON.stringify(session.mapping?.mappings) !== JSON.stringify(approvedCustomMappings)) {
        session = await saveRosterCheckpoint(project.projectId, session.importSessionId, {
          lifecycleState:'MAPPING', rosterStage:'MAPPING_APPROVAL', currentStage:'MAPPING_APPROVAL',
          mapping:{mappingRevisionId:crypto.randomUUID(),sourceRevisionId:session.source!.sourceRevisionId,mappings:approvedCustomMappings,approved:true},
          invalidateReview:true,
        }, importSessionVersionRef.current);
        if (!isRosterCurrent(requestContext, editingProjectId)) return;
        rememberDurableSession(session);
      }

      let relContext = null;
      try {
        relContext = await loadImportResolutionContext(project.projectId);
        if (!isRosterCurrent(requestContext, editingProjectId)) return;
      } catch (relErr) {
        if (!isRosterCurrent(requestContext, editingProjectId)) return;

        throw new Error('CONTEXT_UNAVAILABLE');
      }
      if (currentGen !== rosterImportSessionGenerationRef.current) return;

      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: session.operationId
      });

      const batch = rosterSheetValues && session.source?.sourceType === 'GOOGLE_SHEETS'
        ? await DriverTruckPipelineService.processSheetsToReview(rosterSheetValues, { sourceType:'GOOGLE_SHEETS',importBatchId:session.importBatchId,sourceFileId:session.source.remote!.spreadsheetId,sourceFileName:session.source.fileName,sourceSheetName:session.source.remote!.sheetTitle }, pipelineCtx, {customMappings:approvedCustomMappings,sheetName:session.source.remote!.sheetTitle,headerRowIndex:rosterHeaderRowIndex,importBatchId:session.importBatchId})
        : await DriverTruckPipelineService.processFileToReview(
        rosterBuffer!,
        rosterSelectedFile!.name,
        rosterSelectedFile!.size,
        rosterSelectedFile!.type || undefined,
        pipelineCtx,
        {
          sheetName: rosterSelectedSheet || undefined,
          headerRowIndex: rosterHeaderRowIndex,
          customMappings: approvedCustomMappings,
          importBatchId: session.importBatchId,
        }
      );
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;

      // Analysis produced its review snapshot: publish it once before resolution becomes resumable.
      const saved = await saveRosterCheckpoint(project.projectId, session.importSessionId, {
        lifecycleState:'RESOLUTION', rosterStage:'CARRIER_RESOLUTION', currentStage:'CARRIER_RESOLUTION',
        importBatch:prepareDurableBatch(batch), isRosterMappingApproved:true,
      }, importSessionVersionRef.current);
      if (!isRosterCurrent(requestContext, editingProjectId) || currentGen !== rosterImportSessionGenerationRef.current) return;
      rememberDurableSession(saved); setImportSessionRecoveryError(null);

      setImportBatch(batch);
      setIsRosterMappingApproved(true);
      setIsSmartImportOpen(true);
      transitionToRosterStage('CARRIER_RESOLUTION', {
        hasSource: true,
        hasDiscovery: true,
        hasDetectedHeaders: true,
        isMappingApproved: true,
        hasImportBatch: true,
      });
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;
      console.error('Mapping approval & session initialization error:', err);
      setImportError(err instanceof RosterSourceError ? t(rosterErrorKey(err)) : t(resolutionErrorKey(err)));
      setImportSessionRecoveryError(err instanceof RosterSourceError ? null : t(resolutionErrorKey(err)));
    } finally {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsImportingFile(false);
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C3 Smart Import: Progression Gate from CARRIER_RESOLUTION to MATERIAL_RESOLUTION (D10, D14)
  const handleSmartImportContinueToMaterials = async () => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (!importBatch) return;
    const reviewGroups = RosterBatchReviewService.getBatchReviewGroups(importBatch);
    const carrierGroups = reviewGroups.carrier || [];
    if (carrierGroups.length === 0 && !projectRelationshipContext?.importResolution) {
      setImportError(presentBatch4Message(t('projects.batch4.carrier_groups_missing'), t));
      return;
    }
    const hasUnresolvedCarriers = carrierGroups.some(
      (g) => g.status === 'REVIEW_REQUIRED' || g.status === 'UNRESOLVED' || g.status === 'CONFLICT'
    );
    if (hasUnresolvedCarriers) {
      setImportError(presentBatch4Message(t('projects.batch4.carrier_groups_pending'), t));
      return;
    }

    // D10: Carrier row-level required gate
    const activeRows = importBatch.rows.filter((r) => r.status !== 'REJECTED');
    const hasUnresolvedCarrierRow = activeRows.some((r) => {
      if (projectRelationshipContext?.importResolution && !r.canonical?.carrierName && !r.canonical?.carrierId && !r.canonical?.driverName && !r.canonical?.driverIdentity && !r.canonical?.truckPlate) return false;
      const carrierRes = r.entityResolutions?.carrier;
      return !carrierRes?.matchedId || carrierRes.relationshipStatus === 'RELATIONSHIP_CONFLICT';
    });
    if (hasUnresolvedCarrierRow) {
      setImportError(presentBatch4Message(t('projects.batch4.carrier_rows_pending'), t));
      return;
    }

    const persisted = await persistSmartImportCheckpoint({ stage: 'MATERIAL_RESOLUTION' });
    if (!isRosterCurrent(requestContext, editingProjectId)) return;
    if (!persisted) return;
    transitionToRosterStage('MATERIAL_RESOLUTION');

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C4 Smart Import: Progression Gate from MATERIAL_RESOLUTION to DRIVER_TRUCK_RESOLUTION (D11, D14)
  const handleSmartImportContinueToDriverTruck = async () => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (!importBatch) return;
    const reviewGroups = RosterBatchReviewService.getBatchReviewGroups(importBatch);
    const materialGroups = reviewGroups.material || [];
    if (materialGroups.length === 0 && !projectRelationshipContext?.importResolution) {
      setImportError(presentBatch4Message(t('projects.batch4.material_groups_missing'), t));
      return;
    }
    const hasUnresolvedMaterials = materialGroups.some(
      (g) => g.status === 'REVIEW_REQUIRED' || g.status === 'UNRESOLVED' || g.status === 'CONFLICT'
    );
    if (hasUnresolvedMaterials) {
      setImportError(presentBatch4Message(t('projects.batch4.material_groups_pending'), t));
      return;
    }

    // D11: Material row-level required gate
    const activeRows = importBatch.rows.filter((r) => r.status !== 'REJECTED');
    const hasUnresolvedMaterialRow = activeRows.some((r) => {
      const materialRes = r.entityResolutions?.material;
      if (!materialRowsReady(importBatch)) return true;
      return !materialRes?.matchedId || materialRes.relationshipStatus === 'RELATIONSHIP_CONFLICT';
    });
    if (hasUnresolvedMaterialRow) {
      setImportError(presentBatch4Message(t('projects.batch4.material_rows_pending'), t));
      return;
    }

    const persisted = await persistSmartImportCheckpoint({ stage: 'DRIVER_TRUCK_RESOLUTION' });
    if (!isRosterCurrent(requestContext, editingProjectId)) return;
    if (!persisted) return;
    transitionToRosterStage('DRIVER_TRUCK_RESOLUTION');

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C4 Smart Import: Accept Driver Candidate
  const handleSmartImportDriverAcceptCandidate = async (
    group: RosterEntityReviewGroup,
    candidateEntityId: string
  ) => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (isProcessing || !importBatch || !project) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    const currentBatchId = importBatch.importBatchId;
    setIsProcessing(true);
    try {
      const relContext = await loadImportResolutionContext(project.projectId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;

      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-DRIVER-RES-${Date.now()}`
      });

      const updated = DriverTruckPipelineService.applyGroupedEntityResolutionDecision(
        importBatch,
        'driver',
        group.normalizedSourceKey,
        'ACCEPT_CANDIDATE',
        { selectedEntityId: candidateEntityId },
        pipelineCtx,
        authContext.userId
      );

      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;
      setImportBatch({ ...updated });
      await persistSmartImportCheckpoint({ batch: updated });
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;
      setImportError(t(resolutionErrorKey(err)));
    } finally {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C4 Smart Import: Select Alternate Driver
  const handleSmartImportDriverSelectAlternate = async (
    group: RosterEntityReviewGroup,
    driverId: string
  ) => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (isProcessing || !importBatch || !project) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    const currentBatchId = importBatch.importBatchId;
    setIsProcessing(true);
    try {
      const relContext = await loadImportResolutionContext(project.projectId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;

      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-DRIVER-ALT-${Date.now()}`
      });

      const updated = DriverTruckPipelineService.applyGroupedEntityResolutionDecision(
        importBatch,
        'driver',
        group.normalizedSourceKey,
        'SELECT_ALTERNATE',
        { selectedEntityId: driverId },
        pipelineCtx,
        authContext.userId
      );

      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;
      setImportBatch({ ...updated });
      await persistSmartImportCheckpoint({ batch: updated });
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;
      setImportError(t(resolutionErrorKey(err)));
    } finally {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // Unit 3A: Plan Driver Creation with Non-persisted PREPARED_NEW plan (Zero Server Mutations)
  const handleSmartImportDriverCreate = async (
    group: RosterEntityReviewGroup,
    data: { driverName: string; residencyId: string; phone?: string }
  ) => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (isProcessing || !project || !importBatch) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    const currentBatchId = importBatch.importBatchId;
    setIsProcessing(true);

    try {
      const carrierId = extractGroupCarrierContext(group);
      if (!carrierId) {
        throw new Error(t('projects.batch4.driver_carrier_missing'));
      }

      if (!data.driverName.trim()) {
        throw new Error(t('entityResolution.messages.driver_name_required'));
      }
      if (!data.residencyId.trim()) {
        throw new Error(t('projects.batch4.driver_identity_required'));
      }

      if (!(await inspectCanonicalBeforeCreate('DRIVER', group, data.residencyId.trim()))) return;
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext: await loadImportResolutionContext(project.projectId),
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-DRIVER-PREPARE-${Date.now()}`
      });

      const updated = DriverTruckPipelineService.applyPreparedNewDriverPlan(
        importBatch,
        group.normalizedSourceKey,
        {
          driverName: data.driverName.trim(),
          residencyId: data.residencyId.trim(),
          phone: data.phone?.trim() || undefined,
          carrierId,
        },
        pipelineCtx
      );

      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;

      setImportBatch({ ...updated });
      setDriverConvergenceError(null);
      await persistSmartImportCheckpoint({ batch: updated });
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      throw err;
    } finally {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C4 Smart Import: Accept Truck Candidate
  const handleSmartImportTruckAcceptCandidate = async (
    group: RosterEntityReviewGroup,
    candidateEntityId: string
  ) => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (isProcessing || !importBatch || !project) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    const currentBatchId = importBatch.importBatchId;
    setIsProcessing(true);
    try {
      const relContext = await loadImportResolutionContext(project.projectId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;

      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-TRUCK-RES-${Date.now()}`
      });

      const updated = DriverTruckPipelineService.applyGroupedEntityResolutionDecision(
        importBatch,
        'truck',
        group.normalizedSourceKey,
        'ACCEPT_CANDIDATE',
        { selectedEntityId: candidateEntityId },
        pipelineCtx,
        authContext.userId
      );

      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;
      setImportBatch({ ...updated });
      await persistSmartImportCheckpoint({ batch: updated });
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;
      setImportError(t(resolutionErrorKey(err)));
    } finally {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C4 Smart Import: Select Alternate Truck
  const handleSmartImportTruckSelectAlternate = async (
    group: RosterEntityReviewGroup,
    truckId: string
  ) => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (isProcessing || !importBatch || !project) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    const currentBatchId = importBatch.importBatchId;
    setIsProcessing(true);
    try {
      const relContext = await loadImportResolutionContext(project.projectId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;

      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-TRUCK-ALT-${Date.now()}`
      });

      const updated = DriverTruckPipelineService.applyGroupedEntityResolutionDecision(
        importBatch,
        'truck',
        group.normalizedSourceKey,
        'SELECT_ALTERNATE',
        { selectedEntityId: truckId },
        pipelineCtx,
        authContext.userId
      );

      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;
      setImportBatch({ ...updated });
      await persistSmartImportCheckpoint({ batch: updated });
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;
      setImportError(t(resolutionErrorKey(err)));
    } finally {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // Unit 3A: Plan Truck Creation with Non-persisted PREPARED_NEW plan (Zero Server Mutations)
  const handleSmartImportTruckCreate = async (
    group: RosterEntityReviewGroup,
    data: { plateNumber: string; truckType?: string; tareWeightKg?: number; maxGrossWeightKg?: number }
  ) => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (isProcessing || !project || !importBatch) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    const currentBatchId = importBatch.importBatchId;
    setIsProcessing(true);

    try {
      const carrierId = extractGroupCarrierContext(group);
      if (!carrierId) {
        throw new Error(t('projects.batch4.truck_carrier_missing'));
      }

      if (!data.plateNumber.trim()) {
        throw new Error(t('entityResolution.messages.truck_plate_required'));
      }

      if (!(await inspectCanonicalBeforeCreate('TRUCK', group, data.plateNumber.trim()))) return;
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext: await loadImportResolutionContext(project.projectId),
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-TRUCK-PREPARE-${Date.now()}`
      });

      const updated = DriverTruckPipelineService.applyPreparedNewTruckPlan(
        importBatch,
        group.normalizedSourceKey,
        {
          plateNumber: data.plateNumber.trim().toUpperCase(),
          truckType: data.truckType?.trim() || undefined,
          tareWeightKg: data.tareWeightKg,
          maxGrossWeightKg: data.maxGrossWeightKg,
          carrierId,
        },
        pipelineCtx
      );

      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;

      setImportBatch({ ...updated });
      setTruckConvergenceError(null);
      await persistSmartImportCheckpoint({ batch: updated });
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      throw err;
    } finally {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C4 Smart Import: Joint Driver/Truck Accept & Alternate Handlers
  const handleSmartImportDriverTruckAcceptCandidate = async (
    group: RosterEntityReviewGroup,
    candidateEntityId: string
  ) => {
    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (group.entityType === 'truck') {
      await handleSmartImportTruckAcceptCandidate(group, candidateEntityId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      return;
    }
    if (group.entityType === 'driver') {
      await handleSmartImportDriverAcceptCandidate(group, candidateEntityId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      return;
    }
    throw new Error('INVALID_DRIVER_TRUCK_GROUP_TYPE');
  };

  const handleSmartImportDriverTruckSelectAlternate = async (
    group: RosterEntityReviewGroup,
    entityId: string
  ) => {
    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (group.entityType === 'truck') {
      await handleSmartImportTruckSelectAlternate(group, entityId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      return;
    }
    if (group.entityType === 'driver') {
      await handleSmartImportDriverSelectAlternate(group, entityId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      return;
    }
    throw new Error('INVALID_DRIVER_TRUCK_GROUP_TYPE');
  };

  const handleRetryDriverConvergence = async () => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (isProcessing || !project || !importBatch || !cachedSuccessfulDriverResult) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    const currentBatchId = importBatch.importBatchId;
    setIsProcessing(true);
    try {
      setDriverConvergenceError(null);
      const snapshot = await projectCanonicalRefreshService.refresh(project.projectId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;

      const foundDriver = snapshot.relationshipContext?.knownDrivers?.some(
        (d) => d.driverId === cachedSuccessfulDriverResult.result.matchedId && d.carrierId === cachedSuccessfulDriverResult.carrierId
      );
      if (!foundDriver) {
        setDriverConvergenceError(`DRIVER_CANONICAL_CONVERGENCE_NOT_PROVEN: ${t('entityResolution.messages.created_refresh_failed')}`);
        throw new Error('DRIVER_CANONICAL_CONVERGENCE_NOT_PROVEN');
      }
      setDriverConvergenceError(null);
      applyCanonicalSnapshot(project.projectId, snapshot, requestContext.generation);
      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext: await loadImportResolutionContext(project.projectId),
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-DRIVER-RETRY-${Date.now()}`
      });
      const updated = DriverTruckPipelineService.applyGroupedCreatedEntityResolution(
        importBatch,
        'driver',
        cachedSuccessfulDriverResult.groupKey,
        cachedSuccessfulDriverResult.result,
        pipelineCtx
      );
      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;
      setImportBatch({ ...updated });
      setCachedSuccessfulDriverResult(null);
      await persistSmartImportCheckpoint({ batch: updated });
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;
      setDriverConvergenceError(err.message || t('projects.batch4.refresh_retry_failed'));
    } finally {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  const handleRetryTruckConvergence = async () => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (isProcessing || !project || !importBatch || !cachedSuccessfulTruckResult) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    const currentBatchId = importBatch.importBatchId;
    setIsProcessing(true);
    try {
      setTruckConvergenceError(null);
      const snapshot = await projectCanonicalRefreshService.refresh(project.projectId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;

      const foundTruck = snapshot.relationshipContext?.knownTrucks?.some(
        (t) => t.truckId === cachedSuccessfulTruckResult.result.matchedId && t.carrierId === cachedSuccessfulTruckResult.carrierId
      );
      if (!foundTruck) {
        setTruckConvergenceError(`TRUCK_CANONICAL_CONVERGENCE_NOT_PROVEN: ${t('entityResolution.messages.created_refresh_failed')}`);
        throw new Error('TRUCK_CANONICAL_CONVERGENCE_NOT_PROVEN');
      }
      setTruckConvergenceError(null);
      applyCanonicalSnapshot(project.projectId, snapshot, requestContext.generation);
      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext: await loadImportResolutionContext(project.projectId),
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-TRUCK-RETRY-${Date.now()}`
      });
      const updated = DriverTruckPipelineService.applyGroupedCreatedEntityResolution(
        importBatch,
        'truck',
        cachedSuccessfulTruckResult.groupKey,
        cachedSuccessfulTruckResult.result,
        pipelineCtx
      );
      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;
      setImportBatch({ ...updated });
      setCachedSuccessfulTruckResult(null);
      await persistSmartImportCheckpoint({ batch: updated });
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;
      setTruckConvergenceError(err.message || t('projects.batch4.refresh_retry_failed'));
    } finally {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  const semanticRosterIntent = useMemo(() => {
    if (!['DRIVER_TRUCK_RESOLUTION','FINAL_REVIEW'].includes(rosterImportStage)) return null;
    if (!importBatch || !projectRelationshipContext?.importResolution || !project || importBatch.projectId !== project.projectId || projectRelationshipContext.projectId !== project.projectId) return null;
    const context = ImportProjectContextAdapter.createPipelineContext({ relContext:projectRelationshipContext, projectId:project.projectId, userId:authContext.userId, role:authContext.role, operationId:importBatch.operationId });
    return buildRosterCanonicalIntent(importBatch, context);
  }, [importBatch, projectRelationshipContext, project, authContext.userId, authContext.role, rosterImportStage]);

  // Accept only the exact review displayed. Refresh can change its semantic signature.
  const handleAcceptCanonicalIntent = async (signature: string, displacementSignature?: string) => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!project || !importBatch || isProcessing || !isRosterCurrent(requestContext, editingProjectId)) return;
    const generation = rosterImportSessionGenerationRef.current;
    setIsProcessing(true);
    setSmartImportCommitError(null);
    try {
      const fresh = await loadImportResolutionContext(project.projectId);
      if (!isRosterCurrent(requestContext, editingProjectId) || generation !== rosterImportSessionGenerationRef.current) return;
      const ctx = ImportProjectContextAdapter.createPipelineContext({relContext:fresh, projectId:project.projectId, userId:authContext.userId, role:authContext.role, operationId:importBatch.operationId});
      const revalidated = DriverTruckPipelineService.revalidateRosterBatch(importBatch,ctx);
      const intent = buildRosterCanonicalIntent(revalidated,ctx);
      setProjectRelationshipContext(fresh);
      setImportBatch(revalidated);
      if (intent.signature !== signature) { setSmartImportCommitError('RELATIONSHIP_CONTEXT_STALE'); return; }
      const reviewed = attachReviewedRosterIntent(revalidated,intent,displacementSignature);
      const session = durableSessionRef.current;
      if (!session?.source || !session.mapping || !importSessionId) throw new Error('SOURCE_REVISION_REQUIRED');
      const artifact = { ...reviewed.metadata!.reviewedCanonicalIntent!, projectId: project.projectId, importSessionId, operationId: session.operationId, importBatchId: session.importBatchId, sourceRevisionId: session.source.sourceRevisionId, mappingRevisionId: session.mapping.mappingRevisionId };
      const saved = await saveRosterCheckpoint(project.projectId, importSessionId, { lifecycleState: 'INTENT_REVIEWED', rosterStage: 'FINAL_REVIEW', currentStage: 'FINAL_REVIEW', importBatch: prepareDurableBatch(reviewed), reviewedCanonicalIntent: artifact }, importSessionVersionRef.current);
      if (!isRosterCurrent(requestContext, editingProjectId) || generation !== rosterImportSessionGenerationRef.current) return;
      durableSessionRef.current = saved; importSessionVersionRef.current = saved.version; setImportSessionVersion(saved.version);
      setImportBatch(reviewed);
      // Phase 8 consumes this explicit handoff. Do not send it to the raw-row intake committer.
    } catch (e: any) {
      if (isRosterCurrent(requestContext, editingProjectId)) setSmartImportCommitError(e.message || 'RELATIONSHIP_CONTEXT_UNAVAILABLE');
    } finally {
      if (isRosterCurrent(requestContext, editingProjectId)) setIsProcessing(false);
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C5 Smart Import: Progression from Driver/Truck Resolution to Final Review
  const handleSmartImportContinueToFinalReview = async () => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (isProcessing || !project || !importBatch) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    const currentBatchId = importBatch.importBatchId;

    // 1. Independent Re-check of CURRENT importBatch using RosterBatchReviewService
    const batchGroups = RosterBatchReviewService.getBatchReviewGroups(importBatch);
    const driverGroups = batchGroups.driver || [];
    const truckGroups = batchGroups.truck || [];
    const driverTruckGroups = [...driverGroups, ...truckGroups];

    if (driverTruckGroups.length === 0 && !projectRelationshipContext?.importResolution) {
      setImportError(presentBatch4Message(t('projects.batch4.final_review_groups_missing'), t));
      return;
    }

    const hasUnresolvedDrivers = driverGroups.some(
      (g) => g.status === 'REVIEW_REQUIRED' || g.status === 'UNRESOLVED' || g.status === 'CONFLICT'
    );
    const hasUnresolvedTrucks = truckGroups.some(
      (g) => g.status === 'REVIEW_REQUIRED' || g.status === 'UNRESOLVED' || g.status === 'CONFLICT'
    );

    const driverTruckBlockingIssues = (importBatch.issues || []).filter(
      (iss) =>
        iss.severity === 'BLOCKING' &&
        iss.blocking &&
        (iss.field === 'driverName' ||
          iss.field === 'truckPlate' ||
          iss.code === 'DRIVER_CANONICAL_CONVERGENCE_NOT_PROVEN' ||
          iss.code === 'TRUCK_CANONICAL_CONVERGENCE_NOT_PROVEN')
    );

    if (
      hasUnresolvedDrivers ||
      hasUnresolvedTrucks ||
      driverTruckBlockingIssues.length > 0 ||
      driverConvergenceError !== null ||
      truckConvergenceError !== null
    ) {
      setImportError(presentBatch4Message(t('projects.batch4.final_review_pending'), t));
      return;
    }

    // 2. Fresh Revalidation before entering FINAL_REVIEW
    setIsProcessing(true);
    try {
      const freshContext = await loadImportResolutionContext(project.projectId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;

      setProjectRelationshipContext(freshContext);

      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext: freshContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-FINAL-REVIEW-INIT-${Date.now()}`
      });

      const revalidated = await DriverTruckPipelineService.revalidateRosterBatch(importBatch, pipelineCtx);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;

      const intent = buildRosterCanonicalIntent(revalidated, pipelineCtx);
      setImportBatch({ ...revalidated });
      if (intent.blockers.length > 0) {
        const effectiveStage = reconcileRosterResumeStage('FINAL_REVIEW', revalidated, intent);
        if (effectiveStage !== 'FINAL_REVIEW') setRosterImportStage(effectiveStage);
        setSmartImportCommitError('CANONICAL_INTENT_BLOCKED');
        return;
      }
      const persisted = await persistSmartImportCheckpoint({ batch: revalidated, stage: 'FINAL_REVIEW' });
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      if (!persisted) {
        if (currentGen === rosterImportSessionGenerationRef.current) {
          setIsProcessing(false);
        }
        return;
      }

      setImportBatch({ ...revalidated });
      transitionToRosterStage('FINAL_REVIEW');
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;
      console.error('Final review revalidation error:', err);
      setImportError(t(resolutionErrorKey(err)));
    } finally {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C5 Smart Import: Pre-flight Recheck & Guarded Commit Execution
  const handleSmartImportCommit = async () => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (reviewedCommitInFlight.current || isProcessing || isCommittingImport || !project || !importBatch) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    const currentBatchId = importBatch.importBatchId;

    if (smartImportCommitResult !== null && smartImportCommitResult.success) {
      setSmartImportCommitError(
        t('entityResolution.messages.already_committed')
      );
      return;
    }

    reviewedCommitInFlight.current = true;
    setIsCommittingImport(true);
    setIsProcessing(true);
    setSmartImportCommitError(null);

    try {
      const session = durableSessionRef.current;
      if (!session || session.lifecycleState !== 'INTENT_REVIEWED' || pendingRosterCheckpoint.current || session.version !== importSessionVersionRef.current || session.importBatchId !== currentBatchId) {
        setSmartImportCommitError(t('projects.batch4.commit_preflight_pending'));
        return;
      }
      const committed = await importSessionClientService.commitReviewedIntent(project.projectId, session.importSessionId, session.version);
      if (!isRosterCurrent(requestContext, editingProjectId) || currentGen !== rosterImportSessionGenerationRef.current) return;
      // The response may be partial. Completion is recovered only from the B3 journal.
      if ('execution' in committed && committed.execution) {
        rosterResumeJourney(session, session.projectId, committed.execution);
        setRosterExecution(committed.execution); setRosterRecoveryVisible(true); setRequiresRosterSourceReattach(false);
        setRosterImportStage('COMMIT_RESULT');
      }
      await recoverRosterExecution();

    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;
      const recovered = await recoverRosterExecution();
      if (recovered) return;
      if (!isRosterCurrent(requestContext, editingProjectId) || currentGen !== rosterImportSessionGenerationRef.current) return;
      console.error('Commit execution error:', err);
      setSmartImportCommitError(t(err.code === 'VERSION_CONFLICT' ? 'projects.batch4.import_version_conflict' : 'projects.batch4.commit_execution_failed'));
      if (err.code === 'VERSION_CONFLICT') { importSessionVersionRef.current = -1; setImportSessionVersion(-1); }
    } finally {
      if (currentGen === rosterImportSessionGenerationRef.current) reviewedCommitInFlight.current = false;
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsCommittingImport(false);
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C5 Smart Import: Final Review Blocker / Back Navigation Strategy (D14, D17)
  const handleFinalReviewBack = async () => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (!importBatch) {
      transitionToRosterStage('DRIVER_TRUCK_RESOLUTION');
      return;
    }

    const returningBatch = {...importBatch, commitStatus:'AWAITING_REVIEW' as const, metadata:{...importBatch.metadata, reviewedCanonicalIntent:undefined}};
    const blockerType = classifyFinalReviewBlocker(importBatch);

    if (blockerType === 'CARRIER') {
      const confirmed = await rosterConfirmation.ask(
        t('projects.batch4.carrier_reanalysis_confirmation')
      );
      if (confirmed) {
        const cancelled = await handleCancelRosterImport();
        if (!isRosterCurrent(requestContext, editingProjectId)) return;
        if (!cancelled) {
          return;
        }
      }
      return;
    }

    if (blockerType === 'MATERIAL') {
      const persisted = await persistSmartImportCheckpoint({ batch:returningBatch, stage: 'MATERIAL_RESOLUTION' });
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      if (!persisted) return;
      setImportBatch(returningBatch);
      transitionToRosterStage('MATERIAL_RESOLUTION');
      return;
    }

    // DRIVER/TRUCK OWNED BLOCKER OR NORMAL BACK
    const persisted = await persistSmartImportCheckpoint({ batch:returningBatch, stage: 'DRIVER_TRUCK_RESOLUTION' });
    if (!isRosterCurrent(requestContext, editingProjectId)) return;
    if (!persisted) return;
    setImportBatch(returningBatch);
    transitionToRosterStage('DRIVER_TRUCK_RESOLUTION');

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C2 Smart Import: Accept Carrier Candidate
  const handleSmartImportCarrierAcceptCandidate = async (
    group: RosterEntityReviewGroup,
    candidateEntityId: string
  ) => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (isProcessing || !importBatch || !project) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    const currentBatchId = importBatch.importBatchId;
    setIsProcessing(true);
    try {
      const relContext = await loadImportResolutionContext(project.projectId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;

      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-CARRIER-RES-${Date.now()}`
      });

      const updated = DriverTruckPipelineService.applyGroupedEntityResolutionDecision(
        importBatch,
        'carrier',
        group.normalizedSourceKey,
        'ACCEPT_CANDIDATE',
        { selectedEntityId: candidateEntityId },
        pipelineCtx,
        authContext.userId
      );

      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;
      setImportBatch({ ...updated });
      await persistSmartImportCheckpoint({ batch: updated });
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;
      setImportError(t(resolutionErrorKey(err)));
    } finally {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C2 Smart Import: Select Alternate Carrier
  const handleSmartImportCarrierSelectAlternate = async (
    group: RosterEntityReviewGroup,
    carrierId: string
  ) => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (isProcessing || !importBatch || !project) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    const currentBatchId = importBatch.importBatchId;
    setIsProcessing(true);
    try {
      const relContext = await loadImportResolutionContext(project.projectId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;

      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-CARRIER-ALT-${Date.now()}`
      });

      const updated = DriverTruckPipelineService.applyGroupedEntityResolutionDecision(
        importBatch,
        'carrier',
        group.normalizedSourceKey,
        'SELECT_ALTERNATE',
        { selectedEntityId: carrierId },
        pipelineCtx,
        authContext.userId
      );

      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;
      setImportBatch({ ...updated });
      await persistSmartImportCheckpoint({ batch: updated });
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;
      setImportError(t(resolutionErrorKey(err)));
    } finally {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C2 Smart Import: Carrier Creation via Authoritative CarrierEditorModal


  // C3 Smart Import: Accept Material Candidate
  const handleSmartImportMaterialAcceptCandidate = async (
    group: RosterEntityReviewGroup,
    candidateEntityId: string
  ) => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (isProcessing || !importBatch || !project) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    const currentBatchId = importBatch.importBatchId;
    setIsProcessing(true);
    try {
      const relContext = await loadImportResolutionContext(project.projectId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;

      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-MATERIAL-RES-${Date.now()}`
      });

      const updated = DriverTruckPipelineService.applyGroupedEntityResolutionDecision(
        importBatch,
        'material',
        group.normalizedSourceKey,
        'ACCEPT_CANDIDATE',
        { selectedEntityId: candidateEntityId },
        pipelineCtx,
        authContext.userId
      );

      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;
      setImportBatch({ ...updated });
      await persistSmartImportCheckpoint({ batch: updated });
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;
      setImportError(t(resolutionErrorKey(err)));
    } finally {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C3 Smart Import: Select Alternate Material
  const handleSmartImportMaterialSelectAlternate = async (
    group: RosterEntityReviewGroup,
    materialId: string
  ) => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (isProcessing || !importBatch || !project) return;
    const currentGen = rosterImportSessionGenerationRef.current;
    const currentBatchId = importBatch.importBatchId;
    setIsProcessing(true);
    try {
      const relContext = await loadImportResolutionContext(project.projectId);
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;

      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-MATERIAL-ALT-${Date.now()}`
      });

      const updated = DriverTruckPipelineService.applyGroupedEntityResolutionDecision(
        importBatch,
        'material',
        group.normalizedSourceKey,
        'SELECT_ALTERNATE',
        { selectedEntityId: materialId },
        pipelineCtx,
        authContext.userId
      );

      if (currentGen !== rosterImportSessionGenerationRef.current || importBatch?.importBatchId !== currentBatchId) return;
      setImportBatch({ ...updated });
      await persistSmartImportCheckpoint({ batch: updated });
      if (!isRosterCurrent(requestContext, editingProjectId)) return;
    } catch (err: any) {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen !== rosterImportSessionGenerationRef.current) return;
      setImportError(t(resolutionErrorKey(err)));
    } finally {
      if (!isRosterCurrent(requestContext, editingProjectId)) return;

      if (currentGen === rosterImportSessionGenerationRef.current) {
        setIsProcessing(false);
      }
    }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // C3 Smart Import: Material Creation via Authoritative MaterialEditorModal


  const handleApplyResolutionDecision = async (
    rowNumber: number,
    entityTypeKey: 'carrier' | 'truck' | 'driver' | 'material',
    decision: 'ACCEPT_CANDIDATE' | 'SELECT_ALTERNATE' | 'LEAVE_UNRESOLVED',
    candidateId?: string
  ) => {
    const requestContext = renderedContext;
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    if (!importBatch || !project) return;
    try {
      const relContext = await loadImportResolutionContext(project.projectId);
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      if (!relContext || !relContext.knownCarriers) {
        alert('عفواً، تعذر تحميل سياق العلاقات المصرح به للمشروع');
        return;
      }
      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-RES-${Date.now()}`
      });
      const updated = DriverTruckPipelineService.applyEntityResolutionDecision(
        importBatch,
        rowNumber,
        entityTypeKey,
        decision,
        { selectedEntityId: candidateId },
        pipelineCtx,
        authContext.userId
      );
      setImportBatch({ ...updated });
    } catch (err: any) {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      alert(err.message || 'فشل تطبيق قرار المطابقة');
    }
  };

  const handleApplyGroupedResolutionDecision = async (
    entityTypeKey: ReviewGroupEntityType,
    normalizedSourceKey: string,
    decision: 'ACCEPT_CANDIDATE' | 'SELECT_ALTERNATE' | 'LEAVE_UNRESOLVED',
    candidateId?: string
  ) => {
    const requestContext = renderedContext;
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    if (!importBatch || !project) return;
    try {
      const relContext = await loadImportResolutionContext(project.projectId);
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      if (!relContext || !relContext.knownCarriers) {
        alert('عفواً، تعذر تحميل سياق العلاقات المصرح به للمشروع');
        return;
      }
      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-RES-${Date.now()}`
      });
      const updated = DriverTruckPipelineService.applyGroupedEntityResolutionDecision(
        importBatch,
        entityTypeKey,
        normalizedSourceKey,
        decision,
        { selectedEntityId: candidateId },
        pipelineCtx,
        authContext.userId
      );
      setImportBatch({ ...updated });
    } catch (err: any) {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      alert(err.message || 'فشل تطبيق قرار المطابقة الجماعي');
    }
  };

  const handleGroupedCreateMissingEntity = async (
    group: any
  ) => {
    const requestContext = renderedContext;
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    if (!importBatch || !project) return;
    const { entityType, normalizedSourceKey, sourceValue } = group;
    try {
      // 1. Fetch & validate canonical relationship context FIRST before prompt or create
      const relContext = await loadImportResolutionContext(project.projectId);
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      if (
        !relContext ||
        !Array.isArray(relContext.knownCarriers) ||
        !Array.isArray(relContext.knownMaterials) ||
        !Array.isArray(relContext.knownDrivers) ||
        !Array.isArray(relContext.knownTrucks)
      ) {
        alert('عفواً، تعذر تحميل سياق العلاقات المصرح به للمشروع');
        return;
      }

      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-CREATE-${Date.now()}`
      });

      let result: any;
      if (entityType === 'carrier') {
        const crNo = prompt('أدخل رقم السجل التجاري للناقل (إلزامي):');
        if (!crNo || !crNo.trim()) {
          alert('رقم السجل التجاري إلزامي لإنشاء الناقل');
          return;
        }
        result = await entityResolutionCommandService.createCarrier({
          projectId: project.projectId,
          sourceValue: sourceValue,
          carrierData: {
            nameAr: sourceValue,
            commercialRegistrationNo: crNo.trim(),
          },
        });
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      } else if (entityType === 'material') {
        const matCode = prompt('أدخل رمز المادة (Code) (إلزامي):');
        if (!matCode || !matCode.trim()) {
          alert('رمز المادة إلزامي لإنشاء المادة');
          return;
        }
        result = await entityResolutionCommandService.createMaterial({
          projectId: project.projectId,
          sourceValue: sourceValue,
          materialData: {
            code: matCode.trim(),
            nameAr: sourceValue,
          },
        });
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      } else if (entityType === 'driver') {
        const sampleRow = importBatch.rows.find((r: any) => group.rowNumbers?.includes(r.rowNumber));
        const carrierId = sampleRow?.resolvedValues?.carrierId || sampleRow?.entityResolutions?.carrier?.matchedId;
        if (!carrierId) {
          alert('يجب حسم الناقل أولاً قبل إنشاء السائق');
          return;
        }
        const residency = prompt('أدخل رقم الهوية الوطنية أو الإقامة للسائق (إلزامي):');
        if (!residency || !residency.trim()) {
          alert('رقم الهوية/الإقامة إلزامي لإنشاء السائق');
          return;
        }
        result = await entityResolutionCommandService.createDriver({
          projectId: project.projectId,
          sourceValue: sourceValue,
          driverData: {
            carrierId,
            driverName: sourceValue,
            residencyId: residency.trim(),
          },
        });
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      } else if (entityType === 'truck') {
        const sampleRow = importBatch.rows.find((r: any) => group.rowNumbers?.includes(r.rowNumber));
        const carrierId = sampleRow?.resolvedValues?.carrierId || sampleRow?.entityResolutions?.carrier?.matchedId;
        if (!carrierId) {
          alert('يجب حسم الناقل أولاً قبل إنشاء الشاحنة');
          return;
        }
        const plate = prompt('أدخل رقم لوحة الشاحنة (إلزامي):');
        if (!plate || !plate.trim()) {
          alert('رقم اللوحة إلزامي لإنشاء الشاحنة');
          return;
        }
        result = await entityResolutionCommandService.createTruck({
          projectId: project.projectId,
          sourceValue: sourceValue,
          truckData: {
            carrierId,
            plateNumber: plate.trim().toUpperCase(),
          },
        });
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      }

      if (!result || !result.matchedId) {
        alert('فشل إنشاء الكيان على الخادم');
        return;
      }

      const updated = DriverTruckPipelineService.applyGroupedCreatedEntityResolution(
        importBatch,
        entityType,
        normalizedSourceKey,
        result,
        pipelineCtx
      );
      setImportBatch({ ...updated });
    } catch (err: any) {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      alert(err.message || 'فشل إنشاء الكيان المفقود للجماعة');
    }
  };

  const getSourceVal = (row: any, entityType: string) => {
    const res = row.entityResolutions?.[entityType];
    if (res?.sourceValue) return res.sourceValue;
    if (res?.originalValue) return res.originalValue;
    if (entityType === 'carrier') return row.canonical?.carrierName || row.mapped?.carrier || row.raw?.carrier || row.raw?.['الناقل'] || 'غير متوفر في المصدر';
    if (entityType === 'material') return row.canonical?.materialName || row.canonical?.materialCode || row.mapped?.materialType || row.mapped?.materialName || row.raw?.material || row.raw?.['المادة'] || 'غير متوفر في المصدر';
    if (entityType === 'driver') return row.canonical?.driverName || row.mapped?.driverName || row.raw?.driverName || row.raw?.['اسم السائق'] || 'غير متوفر في المصدر';
    if (entityType === 'truck') return row.canonical?.truckPlate || row.mapped?.truckNo || row.mapped?.truckPlate || row.raw?.plate || row.raw?.['رقم اللوحة'] || 'غير متوفر في المصدر';
    return 'غير متوفر في المصدر';
  };

  const getLocalizedEntityLabel = (entityType: string) => {
    switch (entityType) {
      case 'carrier': return 'الناقل';
      case 'material': return 'المادة';
      case 'driver': return 'السائق';
      case 'truck': return 'الشاحنة';
      default: return entityType;
    }
  };

  const reloadProjectCanonicalData = async () => {
    const requestContext = renderedContext;
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    if (!project) return;
    try {
      const snapshot = await projectCanonicalRefreshService.refresh(project.projectId);
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      applyCanonicalSnapshot(project.projectId, snapshot, requestContext.generation);
    } catch (err) {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      console.warn('Failed reloading project canonical data:', err);
    }
  };

  const handleCreateMissingEntity = async (
    rowNumber: number,
    entityTypeKey: 'carrier' | 'truck' | 'driver' | 'material'
  ) => {
    const requestContext = renderedContext;
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    if (!importBatch || !project) return;
    try {
      const row = importBatch.rows.find((r: any) => r.rowNumber === rowNumber);
      if (!row) return;

      const sourceVal = getSourceVal(row, entityTypeKey);
      if (!sourceVal || sourceVal === 'غير متوفر في المصدر') {
        alert('القيمة الأصلية من المصدر غير متوفرة لإنشاء الكيان');
        return;
      }

      let result: any;
      if (entityTypeKey === 'carrier') {
        const crNo = prompt('أدخل رقم السجل التجاري للناقل (إلزامي):');
        if (!crNo || !crNo.trim()) {
          alert('رقم السجل التجاري إلزامي لإنشاء الناقل');
          return;
        }
        result = await entityResolutionCommandService.createCarrier({
          projectId: project.projectId,
          sourceValue: sourceVal,
          carrierData: {
            nameAr: sourceVal,
            commercialRegistrationNo: crNo.trim(),
          },
        });
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      } else if (entityTypeKey === 'material') {
        const matCode = prompt('أدخل رمز المادة (Code) (إلزامي):');
        if (!matCode || !matCode.trim()) {
          alert('رمز المادة إلزامي لإنشاء المادة');
          return;
        }
        result = await entityResolutionCommandService.createMaterial({
          projectId: project.projectId,
          sourceValue: sourceVal,
          materialData: {
            code: matCode.trim(),
            nameAr: sourceVal,
          },
        });
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      } else if (entityTypeKey === 'driver') {
        const carrierId = row.resolvedValues?.carrierId || row.entityResolutions?.carrier?.matchedId;
        if (!carrierId) {
          alert('يجب حسم الناقل أولاً قبل إنشاء السائق');
          return;
        }
        const residency = prompt('أدخل رقم الهوية الوطنية أو الإقامة للسائق (إلزامي):');
        if (!residency || !residency.trim()) {
          alert('رقم الهوية/الإقامة إلزامي لإنشاء السائق');
          return;
        }
        result = await entityResolutionCommandService.createDriver({
          projectId: project.projectId,
          sourceValue: sourceVal,
          driverData: {
            carrierId,
            driverName: sourceVal,
            residencyId: residency.trim(),
          },
        });
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      } else if (entityTypeKey === 'truck') {
        const carrierId = row.resolvedValues?.carrierId || row.entityResolutions?.carrier?.matchedId;
        if (!carrierId) {
          alert('يجب حسم الناقل أولاً قبل إنشاء الشاحنة');
          return;
        }
        const plate = prompt('أدخل رقم لوحة الشاحنة (إلزامي):');
        if (!plate || !plate.trim()) {
          alert('رقم اللوحة إلزامي لإنشاء الشاحنة');
          return;
        }
        result = await entityResolutionCommandService.createTruck({
          projectId: project.projectId,
          sourceValue: sourceVal,
          truckData: {
            carrierId,
            plateNumber: plate.trim().toUpperCase(),
          },
        });
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      }

      let relContext = null;
      const pipelineCtx = ImportProjectContextAdapter.createPipelineContext({
        relContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-CREATE-${Date.now()}`
      });

      const updated = DriverTruckPipelineService.applyCreatedEntityResolution(
        importBatch,
        rowNumber,
        entityTypeKey,
        result,
        pipelineCtx
      );
      setImportBatch({ ...updated });
    } catch (err: any) {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      alert(err.message || 'فشل إنشاء الكيان المفقود');
    }
  };

  // Confirm and Commit the Import Roster Batch
  const handleCommitRosterImport = async () => {
    const requestContext = renderedContext;
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    if (!project || !importBatch || !canPerformOperationalMutation('COMMIT_ROSTER_BATCH', project.status)) return;
    if ((importBatch.requiresReviewRows || 0) > 0 || importBatch.rows.some((r: any) => r.reviewStatus === 'requires_review' || r.reviewStatus === 'error')) {
      alert(isRTL ? 'لا يمكن اعتماد الاستيراد: توجد صفوف تتطلب مراجعة أو حل كيانات معلقة' : 'Cannot commit: import batch contains unresolved review rows');
      return;
    }
    setIsCommittingImport(true);

    try {
      let relContext = null;
      try {
        relContext = await loadImportResolutionContext(project.projectId);
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      } catch (relErr) {
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

        console.warn('Could not load canonical relationship context for roster commit:', relErr);
      }

      const commitContext = ImportProjectContextAdapter.createPipelineContext({
        relContext,
        projectId: project.projectId,
        userId: authContext.userId,
        role: authContext.role,
        operationId: `OP-${Date.now()}`
      });

      const { batch: committedBatch, result } = await DriverTruckPipelineService.commitBatch(importBatch, commitContext);
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      if (result.success && result.failedRows === 0) {
        alert(isRTL ? `تم تأكيد واستيراد سجل التشغيل بنجاح (${result.committedRows} صفوف)` : `Successfully committed batch (${result.committedRows} rows)`);
        setImportBatch(null);
        await reloadProjectCanonicalData();
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      } else {
        alert(isRTL ? `فشل جزئي أو كلي في اعتماد الاستيراد. تم اعتماد: ${result.committedRows}, فشل: ${result.failedRows}` : `Partial or failed commit. Committed: ${result.committedRows}, Failed: ${result.failedRows}`);
        setImportBatch({ ...committedBatch });
      }
    } catch (err: any) {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      alert(err.message || 'خطأ في اعتماد واستيراد السجل');
    } finally {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      setIsCommittingImport(false);
    }
  };

  // Sync Roster from Project's Google Sheets (Non-destructive pending convergence message)
  const handleSyncRosterFromSheet = async () => {
    const command = rosterOperations.begin();
    if (!command) return;
    setIsProcessing(true);
    try {

    const requestContext = captureRosterContext();
    if (!isRosterCurrent(requestContext, editingProjectId)) return;

    if (!project?.settings?.googleSpreadsheetId || isProcessing) return;
    const generation = rosterImportSessionGenerationRef.current;
    const oldSession = durableSessionRef.current;
    const current = () => isRosterCurrent(requestContext, editingProjectId) && generation === rosterImportSessionGenerationRef.current;
    setIsProcessing(true); setImportSessionRecoveryError(null);
    try {
      if (oldSession && (oldSession.sourceType !== 'GOOGLE_SHEETS' || oldSession.importBatch || (oldSession as any).executionOperationId)) throw Error('SOURCE_REVISION_REQUIRED');
      await clientWorkspaceService.requestGoogleScopes();
      if (!current()) return;
      const spreadsheetId = oldSession?.source?.remote?.spreadsheetId || project.settings.googleSpreadsheetId;
      const sheetTitle = oldSession?.source?.remote?.sheetTitle || WORKSPACE_TABS.FLEET_ROSTER.tabTitleAr;
      const remote = await clientWorkspaceService.getSpreadsheetValues(spreadsheetId, sheetTitle);
      if (!current()) return;
      const fingerprint = await verifyRosterRemoteSource(spreadsheetId, sheetTitle, remote, oldSession?.source);
      if (!current()) return;
      const source = {sourceType:'GOOGLE_SHEETS' as const,importBatchId:oldSession?.importBatchId || `BAT-ROSTER-${crypto.randomUUID()}`,sourceFileId:spreadsheetId,sourceFileName:remote.spreadsheetTitle,sourceSheetName:sheetTitle};
      const discovery = oldSession?.source?.discovery || await smartSourceDiscoveryService.discover(source, remote.values, {roster:true});
      if (!current()) return;
      let session = oldSession;
      if (!session) {
        if (!pendingSessionCreation.current) pendingSessionCreation.current = {domain:'ROSTER',sourceType:'GOOGLE_SHEETS',lifecycleState:'SOURCE',rosterStage:'SOURCE_DISCOVERY',currentStage:'SOURCE_DISCOVERY',importSessionId:`SESSION-${crypto.randomUUID()}`,importBatchId:source.importBatchId,operationId:`OP-ROSTER-${crypto.randomUUID()}`};
        const identity = pendingSessionCreation.current;
        try { session = await importSessionClientService.createSession(project.projectId,identity); }
        catch (error:any) {
          if (error.code !== 'SESSION_ALREADY_EXISTS') throw error;
          session = await importSessionClientService.getSession(project.projectId,identity.importSessionId!);
          if (session.operationId !== identity.operationId || session.importBatchId !== identity.importBatchId || session.createdBy !== authContext.userId) throw Error('IMMUTABLE_IDENTITY_VIOLATION');
        }
        if (!current()) return;
        rememberDurableSession(session);
      }
      if (!session.source) {
        session = await saveRosterCheckpoint(project.projectId,session.importSessionId,{lifecycleState:'DISCOVERED',rosterStage:'MAPPING_APPROVAL',currentStage:'MAPPING_APPROVAL',source:acceptedSourceRevision('GOOGLE_SHEETS',{spreadsheetId,sheetTitle,sourceFileName:remote.spreadsheetTitle,fingerprint,discovery})},session.version);
        if (!current()) return;
        rememberDurableSession(session);
      }
      setRosterSheetValues(remote.values); setRosterDiscoveryResult(discovery as unknown as DiscoveryResult);
      setRosterSelectedSheet(sheetTitle); setRosterHeaderRowIndex((discovery as any).detectedHeaderRowIndex ?? 0);
      setRosterCustomMappings(session.mapping?.mappings as any || Object.fromEntries((discovery as any).detectedHeaders.map((h:string)=>[h,translateDiscoveryToRosterTarget(String((discovery as any).mappingDiagnostics?.[h]?.canonicalField || ''))])));
      setIsSmartImportOpen(true); setRosterImportStage('MAPPING_APPROVAL');
    } catch { if (current()) setImportSessionRecoveryError(t('projects.batch4.import_restore_invalid')); }
    finally { if (current()) setIsProcessing(false); }

    } finally { if (rosterOperations.finish(command)) setIsProcessing(false); }
  };

  // Phase 3: Add Pricing Rule
  const handleAddPricingRule = async (e: React.FormEvent) => {
    const requestContext = renderedContext;
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    e.preventDefault();
    if (!project || !canPerformOperationalMutation('CREATE_PRICING_RULE', project.status)) return;

    try {
      const pricingRuleId = editingPricingRule?.pricingRuleId || `PR-${crypto.randomUUID()}`;
      const carrierName = priceCarrierId === 'ALL' ? 'عام' : carriers.find(c => c.carrierId === priceCarrierId)?.name || priceCarrierId;
      const modelLabel = priceModel === 'PER_TRIP' ? 'بالرد' : 'بالطن';

      const payload: Omit<PricingRuleEntity, 'createdAt' | 'updatedAt'> & { createdBy: string; updatedBy: string } = {
        pricingRuleId,
        projectId: project.projectId,
        carrierId: priceCarrierId === 'ALL' ? undefined : priceCarrierId,
        materialId: priceMaterialId === 'ALL_MATERIALS' ? undefined : priceMaterialId,
        name: `تعرفة ${carrierName} - ${modelLabel} (${priceRate} ريال)`,
        pricingModel: priceModel,
        baseRateSAR: Number(priceRate),
        currency: editingPricingRule?.currency || 'SAR',
        effectiveFrom: priceFrom,
        effectiveTo: priceTo || '',
        notes: priceNotes.trim(),
        demurrageRatePerHourSAR: editingPricingRule?.demurrageRatePerHourSAR ?? 50,
        freeTimeHours: editingPricingRule?.freeTimeHours ?? 2,
        vatApplicable: editingPricingRule?.vatApplicable ?? true,
        ...(editingPricingRule?.vatRatePercent!==undefined ? {vatRatePercent:editingPricingRule.vatRatePercent}:{}),
        ...(editingPricingRule?.minimumBillableWeightKg!==undefined ? {minimumBillableWeightKg:editingPricingRule.minimumBillableWeightKg}:{}),
        status:priceStatus,
        isActive: priceStatus==='ACTIVE',
        createdBy: authContext.userId,
        updatedBy: authContext.userId
      };

      const token = await auth.currentUser?.getIdToken();
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      const response = await fetch(`/api/projects/${project.projectId}/pricing-rules${editingPricingRule ? `/${encodeURIComponent(editingPricingRule.pricingRuleId)}/save` : ''}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({...payload,...(editingPricingRule ? {expectedVersion:editingPricingRule.version || 1}: {})})
      });
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      if (!response.ok) {
        const errorData = await response.json();
        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
        throw new Error(errorData.code || errorData.error || t('projects.batch4.pricing_add_failed'));
      }
      window.dispatchEvent(new Event('pricing-rules-updated'));
      setEditingPricingRule(null); setIsAddingPricing(false);
      setPriceRate(0);
      setPriceNotes('');
    } catch (err: any) {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      alert(t(err.message==='PRICING_VERSION_CONFLICT' ? 'pricing.version_conflict':'projects.batch4.pricing_add_failed'));
    }
  };

  // Phase 5: Transition Project Setup Status (Canonical governance rules)
  const handleTransitionStatus = async (nextStatus: ProjectEntity['status']) => {
    const requestContext = renderedContext;
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    if (!project) return;
    setIsTransitioning(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      const res = await fetch(`/api/projects/${project.projectId}/lifecycle-transition`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ targetStatus: nextStatus }),
      });
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      const data = await res.json();
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      if (!res.ok) {
        throw Object.assign(new Error('PROJECT_TRANSITION_FAILED'), { code: data.code });
      }
      alert(presentBatch4Message(t('projects.batch4.project_status_success', { status: nextStatus }), t));
      await fetchServerReadiness(project.projectId);
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
    } catch (err: any) {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      alert(t(err.code === 'PROJECT_SETUP_NOT_READY' ? 'readiness.reviewBlocked' : 'setup.errors.failed'));
      await fetchServerReadiness(project.projectId);
    } finally {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      setIsTransitioning(false);
    }
  };

  const handleActivateProject = async () => {
    const requestContext = renderedContext;
    if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

    if (!project) return;
    setIsActivating(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      const response = await fetch(`/api/projects/${project.projectId}/activate`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      const data = await response.json();
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
      if (!response.ok) {
        throw new Error(data.error || t('projects.batch4.activation_failed'));
      }
      alert(presentBatch4Message(t('projects.batch4.activation_success'), t));
      await fetchServerReadiness(project.projectId);
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
    } catch (error: any) {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      alert(presentBatch4Message(t('projects.batch4.activation_error', { error: presentBatch4Message(String(error.message), t) }), t));
    } finally {
      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

      setIsActivating(false);
    }
  };

  // One numbering everywhere: the layers this user can actually see.
  const visibleSetupLayers = PROJECT_SETUP_LAYERS.filter(layer => layer.id !== 'ACCESS' || canPresentProjectAction(authContext, project?.projectId || ''));
  const visibleLayerIndex = Math.max(0, visibleSetupLayers.findIndex(l => l.id === activeSetupLayer));

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-6 space-y-6" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* 1. Welcoming Dashboard & Staged List */}
      {!editingProjectId ? (
        <div className="space-y-6">
          {/* Dashboard Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-xl md:text-2xl font-extrabold text-stone-50 m-0">
                {t('projects.batch4.setup_dashboard_title')}
              </h1>
              <p className="text-xs text-stone-400">
                {t('projects.batch4.setup_dashboard_description')}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <input 
                type="search" 
                aria-label={t('projects.batch4.search_projects')}
                placeholder={t('projects.batch4.search_projects')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-11 min-w-0 flex-1 md:w-64 bg-stone-900 border border-stone-700 px-3 rounded-xl text-sm text-stone-100 focus:outline-hidden focus:border-amber-500"
              />
              {canPresentProjectAction(authContext,'',['SUPER_ADMIN'])&&<button
                onClick={() => setIsCreatingNew(true)}
                aria-label={t('navigation.labels.provision_new_project')}
                className="h-11 shrink-0 bg-amber-500 hover:bg-amber-400 text-stone-950 font-extrabold text-sm px-3 md:px-4 rounded-xl flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">{t('navigation.labels.provision_new_project')}</span>
              </button>}
            </div>
          </div>

          {/* New Project Dialog */}
          {isCreatingNew && (
            <div className="fixed inset-0 bg-stone-950/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
              <form onSubmit={handleCreateProject} className="bg-stone-900 border border-stone-800 rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl">
                <div className="p-5 border-b border-stone-800 bg-stone-950 flex items-center justify-between">
                  <h3 className="text-sm font-black text-white">{t('projects.batch4.create_project_stage_one')}</h3>
                  <button type="button" onClick={() => setIsCreatingNew(false)} className="p-1 text-stone-400 hover:text-white rounded-lg">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto text-xs text-stone-300">
                  {creationError && (
                    <div className="p-3 bg-rose-950/40 border border-rose-800 text-rose-200 rounded-xl flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                      <span>{presentBatch4Message(creationError, t)}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="block text-stone-400 font-bold">{t('projects.batch4.project_full_arabic_name')}</label>
                      <input 
                        type="text" required value={newProjNameAr} onChange={(e) => setNewProjNameAr(e.target.value)}
                        className="w-full bg-stone-950 border border-stone-800 text-white rounded-xl px-3 py-2.5 focus:border-amber-500 focus:outline-hidden"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-stone-400 font-bold">{t('projects.batch4.beneficiary_company')}</label>
                      <input 
                        type="text" required value={newProjClient} onChange={(e) => setNewProjClient(e.target.value)}
                        className="w-full bg-stone-950 border border-stone-800 text-white rounded-xl px-3 py-2.5 focus:border-amber-500 focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="block text-stone-400 font-bold">{t('projects.batch4.field_location')}</label>
                      <input 
                        type="text" required value={newProjLocation} onChange={(e) => setNewProjLocation(e.target.value)}
                        className="w-full bg-stone-950 border border-stone-800 text-white rounded-xl px-3 py-2.5 focus:border-amber-500 focus:outline-hidden"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-stone-400 font-bold">{t('projects.batch4.operational_start_date')}</label>
                      <input 
                        type="date" required value={newProjStartDate} onChange={(e) => setNewProjStartDate(e.target.value)}
                        className="w-full bg-stone-950 border border-stone-800 text-white rounded-xl px-3 py-2.5 focus:border-amber-500 focus:outline-hidden font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="block text-stone-400 font-bold">{t('projects.batch4.project_zatca_number')}</label>
                      <input 
                        type="text" maxLength={15} value={newProjZatca} onChange={(e) => setNewProjZatca(e.target.value.replace(/\D/g, ''))}
                        className="w-full bg-stone-950 border border-stone-800 text-white rounded-xl px-3 py-2.5 focus:border-amber-500 focus:outline-hidden font-mono font-bold"
                        placeholder={t('projects.batch4.fifteen_tax_digits')}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-stone-400 font-bold">{t('projects.batch4.vat_percent')}</label>
                      <input 
                        type="number" min={0} max={100} value={newProjVatRate} onChange={(e) => setNewProjVatRate(Number(e.target.value))}
                        className="w-full bg-stone-950 border border-stone-800 text-white rounded-xl px-3 py-2.5 focus:border-amber-500 focus:outline-hidden font-mono"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-stone-400 font-bold">{t('projects.batch4.scope_and_details')}</label>
                    <textarea 
                      value={newProjDesc} onChange={(e) => setNewProjDesc(e.target.value)}
                      className="w-full h-24 bg-stone-950 border border-stone-800 text-white rounded-xl px-3 py-2 focus:border-amber-500 focus:outline-hidden"
                    />
                  </div>

                  <div className="p-4 bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] rounded-xl font-medium leading-relaxed">
                    {t('projects.batch4.server_generated_identifiers_note')}
                  </div>
                </div>

                <div className="p-5 border-t border-stone-800 bg-stone-950 flex justify-end gap-3">
                  <button type="button" onClick={() => setIsCreatingNew(false)} className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 font-bold rounded-xl text-xs transition-colors">
                    {t('shared.actions.cancel')}
                  </button>
                  <button type="submit" disabled={isSubmittingCreation} className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-black rounded-xl text-xs flex items-center gap-2">
                    {isSubmittingCreation ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-4 h-4" />}
                    <span>{t('projects.batch4.create_project')}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Status filters (counts come from the already-loaded list, no extra reads) */}
          {setupProjects.length > 0 && (
            <div role="group" aria-label={t('projects.filter.label')} className="flex flex-wrap gap-2">
              {(['all', 'setup', 'review', 'active', 'closed'] as const).filter(f => f === 'all' || filterCounts[f] > 0).map(f => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={statusFilter === f}
                  onClick={() => setStatusFilter(f)}
                  className={`h-9 px-3.5 rounded-full text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${statusFilter === f ? 'bg-stone-100 text-stone-950' : 'border border-stone-700 text-stone-300 hover:bg-stone-800'}`}
                >
                  {t(`projects.filter.${f}`)} {f === 'all' ? setupProjects.length : filterCounts[f]}
                </button>
              ))}
            </div>
          )}

          {/* Setup Projects List Grid */}
          {visibleProjects.length === 0 ? (
            <div className="bg-stone-950 border border-stone-800 rounded-3xl p-16 text-center max-w-xl mx-auto space-y-6">
              <div className="w-16 h-16 bg-stone-900 border border-stone-800 text-stone-500 rounded-full flex items-center justify-center mx-auto">
                <LayoutDashboard className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-white">{t('projects.batch4.no_setup_projects')}</h3>
                <p className="text-xs text-stone-400">{t('projects.batch4.create_first_project_hint')}</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {visibleProjects.map((p) => (
                <ProjectSetupCard
                  key={p.projectId}
                  project={p}
                  onOpen={() => {
                    setEditingProjectId(p.projectId);
                    onSelectProject?.(p.projectId);
                    setActiveSetupLayer('FOUNDATION');
                    setNavigationError(null);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        // 2. Active Staged Workspace View (phases 1 to 5)
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main workspace Sidebar (Phases Indicator) */}
          <nav aria-label={t('projects.batch4.stage_navigation')} className="lg:col-span-3 lg:sticky lg:top-0 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto bg-stone-900 border border-stone-800 p-4 rounded-2xl space-y-4">
            <div className="p-3 border-b border-stone-800 space-y-1 text-center lg:text-start">
              <button
                onClick={() => {
                  setEditingProjectId(null);
                  onSelectProject?.(null);
                }}
                className="text-[10px] font-bold text-amber-500 hover:underline flex items-center gap-1 mx-auto lg:mx-0"
              >
                <ArrowRight className="w-3.5 h-3.5 text-amber-500" />
                <span>{t('projects.batch4.back_to_projects')}</span>
              </button>
              <h2 className="text-sm font-black text-white mt-1">{project?.nameAr}</h2>
              <span className="text-[10px] font-mono text-stone-500 block">
                {project?.projectCode} • #{project?.projectNumber}
              </span>
            </div>

            {project&&<OpenProjectOperations project={project} actor={authContext} ready={!isLoadingReadiness&&!readinessError&&!projectDataLoadError&&loadedProjectId===project.projectId} onOpen={id=>{if(projectContext.isCurrent(renderedContext,id))onOpenProjectOperations?.(id);}}/>}

            {/* Layer Selector Stack: a one-line summary on phones that opens the full list. */}
            <details ref={stageMenuRef} open={isLargeScreen || undefined} className="group">
            <summary className="lg:hidden flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-xl border border-stone-800 bg-stone-950 px-3 text-sm font-bold text-stone-100">
              <span>{t('ui3.position',{current:visibleLayerIndex+1,total:visibleSetupLayers.length})} · {batch4LayerLabel(t, activeSetupLayer, '')}</span>
              <ChevronDown className="h-4 w-4 text-stone-400 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="space-y-1 mt-2 lg:mt-0">
              {visibleSetupLayers.map((layer, layerIndex) => {
                const isActive = activeSetupLayer === layer.id;
                const Icon = LAYER_ICONS[layer.id];
                const waiting=Boolean(editingProjectId&&(isProjectDataLoading||loadedProjectId!==editingProjectId)&&['ROSTER','PRICING','REVIEW_ACTIVATION'].includes(layer.id));
                const stepState=isActive?'current':waiting?'pending':!editingProjectId&&layer.id!=='FOUNDATION'?'blocked':'available';
                return (
                  <button
                    key={layer.id}
                    aria-current={isActive?'step':undefined}
                    aria-label={batch4LayerLabel(t,layer.id,layer.labelAr)}
                    aria-describedby={`ui3-layer-${layer.id}`}
                    data-setup-state={stepState}
                    onClick={() => { if (attemptProjectSetupLayerNavigation(layer.id) !== false) revealStageContent(); }}
                    className={`w-full min-h-12 px-3 py-2 rounded-xl text-start flex items-center gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      isActive 
                        ? 'bg-stone-800 text-stone-50 font-bold' 
                        : 'hover:bg-stone-800/60 text-stone-300'
                    }`}
                  >
                    <span aria-hidden="true" className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${isActive ? 'bg-amber-500 text-stone-950' : stepState==='blocked' ? 'border border-stone-700 text-stone-500' : 'bg-stone-800 text-stone-300'}`}>{layerIndex + 1}</span>
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-amber-400' : 'text-stone-500'}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="text-sm block">{batch4LayerLabel(t, layer.id, layer.labelAr)}</span>
                      {/* State text stays for screen readers; shown only when it tells the user something (loading / blocked). */}
                      <span id={`ui3-layer-${layer.id}`} className={stepState==='pending'||stepState==='blocked' ? 'block text-xs text-amber-300' : 'sr-only'}>{t(`ui3.nav.${stepState}`)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            </details>

            {navigationError && (
              <div className="p-3 bg-amber-950/40 border border-amber-800 rounded-xl text-amber-400 text-[10px] font-bold flex items-center gap-2 mt-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
                <span>{presentBatch4Message(navigationError, t)}</span>
              </div>
            )}
          </nav>

          {/* Staged Panel Content */}
          <div ref={stageContentRef} className="lg:col-span-9 min-w-0 scroll-mt-4 bg-stone-900 border border-stone-800 rounded-3xl p-4 sm:p-6 shadow-xl space-y-6 min-h-[500px]">
            {/* Panel Phase Header */}
            <div className="border-b border-stone-800 pb-4 flex justify-between items-center">
              <div>
                <h2 className="m-0 text-lg font-extrabold text-stone-50 flex items-center gap-2.5">
                  <span className="w-8 h-8 bg-amber-500 text-stone-950 text-sm font-extrabold rounded-full flex items-center justify-center">
                    {visibleLayerIndex + 1}
                  </span>
                  <span>
                    {activeSetupLayer === 'FOUNDATION' && t('projects.batch4.layer_foundation')}
                    {activeSetupLayer === 'WORKSPACE' && t('projects.batch4.layer_workspace')}
                    {activeSetupLayer === 'MATERIALS' && t('projects.batch4.layer_materials')}
                    {activeSetupLayer === 'CARRIERS' && t('projects.batch4.layer_carriers')}
                    {activeSetupLayer === 'ROSTER' && t('projects.batch4.layer_roster')}
                    {activeSetupLayer === 'PRICING' && t('projects.batch4.layer_pricing')}
                    {activeSetupLayer === 'ACCESS' && t('projects.batch4.layer_access')}
                    {activeSetupLayer === 'REVIEW_ACTIVATION' && t('projects.batch4.layer_activation')}
                  </span>
                </h2>
              </div>

              {isCoreSetupLocked && (
                <span className="px-2.5 py-1 bg-stone-950 border border-stone-800 text-[10px] text-stone-500 rounded-xl font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  <span>{t('projects.batch4.editing_locked')}</span>
                </span>
              )}
            </div>

            {/* Operational info lives here, folded, so the stage menu stays short and always reachable. */}
            {project&&<details className="group rounded-2xl border border-stone-800 bg-stone-950" data-testid="project-status-strip">
              <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 text-sm">
                <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-stone-300">
                  <span>{t('rb2.project_status')}: <strong className="text-stone-50">{t(PROJECT_STATUS_KEYS[project.status])}</strong></span>
                  <span>{t('rb2.operational_readiness')}: <strong className={serverReadiness?.operational?.ready?'text-emerald-300':'text-amber-300'}>{t(!serverReadiness?'readiness.unavailable':serverReadiness.operational?.ready?'readiness.ready':'readiness.notReady')}</strong></span>
                </span>
                <span className="flex items-center gap-1 text-xs font-bold text-amber-400">{t('projects.batch4.status_details')}<ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" /></span>
              </summary>
              <div className="grid gap-3 border-t border-stone-800 p-3 md:grid-cols-2">
                {project&&<ProjectMaintenancePanel key={`${project.projectId}:${renderedContext.generation}`} project={project} readiness={serverReadiness} canManage={canPresentProjectAction(authContext,project.projectId)} isCurrent={()=>projectContext.isCurrent(renderedContext,project.projectId)} apply={snapshot=>applyCanonicalSnapshot(project.projectId,snapshot,renderedContext.generation)}/>}
                <SetupJourneySummary current={activeSetupLayer} projectId={project?.projectId} statusLabel={project?t(PROJECT_STATUS_KEYS[project.status]):t('ui3.pending')} result={serverReadiness} pending={isProjectDataLoading||isLoadingReadiness||foundationNeedsRefresh||isSavingFoundation||loadedProjectId!==project?.projectId} unavailable={Boolean(projectDataLoadError||readinessError)} accessVisible={canPresentProjectAction(authContext,project?.projectId||'')}/>
                {/* Locked setup alert */}
            {isCoreSetupLocked && (
              <div className="p-3 bg-emerald-950/40 border border-emerald-800 rounded-xl text-emerald-400 text-[10px] font-bold flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>{ACTIVE_PROJECT_OPERATIONAL_NOTICE_AR}</span>
              </div>
            )}
              </div>
            </details>}

            {/* Lightweight loading state for project data */}
            {isProjectDataLoading && activeSetupLayer !== 'FOUNDATION' && (
              <div className="p-8 bg-stone-950/60 border border-stone-800 rounded-2xl flex flex-col items-center justify-center text-center space-y-3">
                <RefreshCw className="w-6 h-6 text-amber-500 animate-spin" />
                <span className="text-stone-400 font-bold text-xs">{t('projects.batch4.loading_canonical_project')}</span>
              </div>
            )}

            {projectDataLoadError && project && <div role="alert" className="rounded-xl border border-amber-800 p-3">
              <p>{t('setup.errors.read')}</p>
              <button onClick={async () => {
                const request = renderedContext;
                if (!projectContext.isCurrent(request, project.projectId)) return;
                try {
                  const snapshot = await projectCanonicalRefreshService.refresh(project.projectId);
                  if (!projectContext.isCurrent(request, project.projectId)) return;
                  applyCanonicalSnapshot(project.projectId, snapshot, request.generation);
                  setProjectDataLoadError(null);
                } catch { if (projectContext.isCurrent(request, project.projectId)) setProjectDataLoadError(t('setup.errors.read')); }
              }}>{t('setup.retry')}</button>
            </div>}

            {/* ================= LAYER 1: FOUNDATION ================= */}
            {activeSetupLayer === 'FOUNDATION' && project && (
              <div className="space-y-6 text-xs text-stone-300">
                <OperationalConfigurationForm key={project.projectId} project={project} onSaved={updated=>{if(projectContext.isCurrent(renderedContext,editingProjectId))setCurrentProjectOverride(updated,renderedContext,'FOUNDATION');}} canEdit={isOperationallyMutable && ['PROJECT_ADMIN','SUPER_ADMIN'].includes(authContext.role)}/>
                {/* Project details card */}
                <div className="bg-stone-950 border border-stone-850 p-5 rounded-2xl space-y-4">
                  <div className="flex justify-between items-center border-b border-stone-800 pb-2">
                    <h3 className="font-black text-white text-[13px]">{t('projects.batch4.project_details')}</h3>
                    {!isCoreSetupLocked && (
                      <div>
                        {!isEditingFoundation ? (
                          <button
                            type="button"
                            onClick={handleEnterFoundationEdit}
                            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{t('projects.batch4.edit_data')}</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleSaveFoundation}
                              disabled={(!isFoundationDirty && !foundationNeedsRefresh) || isSavingFoundation}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors"
                            >
                              {isSavingFoundation ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                              <span>{t(foundationNeedsRefresh ? 'setup.retry' : 'shared.actions.save')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelFoundationEdit}
                              disabled={isSavingFoundation || foundationNeedsRefresh}
                              className="px-3 py-1.5 bg-stone-800 hover:bg-stone-700 disabled:opacity-50 text-stone-300 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>{t('shared.actions.cancel')}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {foundationSaveSuccess && (
                    <div className="p-3 bg-emerald-950/40 border border-emerald-800 text-emerald-300 rounded-xl flex items-center gap-2 text-xs">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{foundationSaveSuccess}</span>
                    </div>
                  )}

                  {foundationSaveError && (
                    <div className="p-3 bg-rose-950/40 border border-rose-800 text-rose-300 rounded-xl flex items-center gap-2 text-xs">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{presentBatch4Message(foundationSaveError, t)}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-stone-500 font-bold block">{t('dashboard.labels.project')}</label>
                      <input 
                        type="text" 
                        value={isEditingFoundation ? (foundationDraft?.nameAr ?? '') : (project.nameAr || '')} 
                        disabled={foundationNeedsRefresh || !isEditingFoundation || isCoreSetupLocked || isSavingFoundation}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFoundationDraft(prev => prev ? ({ ...prev, nameAr: val }) : null);
                        }}
                        className="w-full bg-stone-900 border border-stone-800 text-white px-3 py-2 rounded-xl focus:outline-hidden disabled:opacity-60"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-stone-500 font-bold block">{t('projects.batch4.beneficiary_client')}</label>
                      <input 
                        type="text" 
                        value={isEditingFoundation ? (foundationDraft?.clientName ?? '') : (project.clientName || '')} 
                        disabled={foundationNeedsRefresh || !isEditingFoundation || isCoreSetupLocked || isSavingFoundation}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFoundationDraft(prev => prev ? ({ ...prev, clientName: val }) : null);
                        }}
                        className="w-full bg-stone-900 border border-stone-800 text-white px-3 py-2 rounded-xl focus:outline-hidden disabled:opacity-60"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                    <div className="space-y-1">
                      <label className="text-stone-500 font-bold block">{t('projects.batch4.field_site')}</label>
                      <input 
                        type="text" 
                        value={isEditingFoundation ? (foundationDraft?.addressAr ?? '') : (project.location?.addressAr || '')} 
                        disabled={foundationNeedsRefresh || !isEditingFoundation || isCoreSetupLocked || isSavingFoundation}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFoundationDraft(prev => prev ? ({ ...prev, addressAr: val }) : null);
                        }}
                        className="w-full bg-stone-900 border border-stone-800 text-white px-3 py-2 rounded-xl focus:outline-hidden disabled:opacity-60"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-stone-500 font-bold block">{t('analytics.ui.zatca_tax_number')}</label>
                      <input 
                        type="text" 
                        maxLength={15} 
                        value={isEditingFoundation ? (foundationDraft?.zatcaTaxNumber ?? '') : (project.settings?.zatcaTaxNumber || '')} 
                        disabled={foundationNeedsRefresh || !isEditingFoundation || isCoreSetupLocked || isSavingFoundation}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '');
                          setFoundationDraft(prev => prev ? ({ ...prev, zatcaTaxNumber: val }) : null);
                        }}
                        className="w-full bg-stone-900 border border-stone-800 text-white px-3 py-2 rounded-xl focus:outline-hidden font-mono disabled:opacity-60"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-stone-500 font-bold block">{t('projects.batch4.operational_start_date')}</label>
                      <input 
                        type="date" 
                        value={isEditingFoundation ? (foundationDraft?.startDate ?? '') : (project.startDate || '')} 
                        disabled={foundationNeedsRefresh || !isEditingFoundation || isCoreSetupLocked || isSavingFoundation}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFoundationDraft(prev => prev ? ({ ...prev, startDate: val }) : null);
                        }}
                        className="w-full bg-stone-900 border border-stone-800 text-white px-3 py-2 rounded-xl focus:outline-hidden font-mono disabled:opacity-60"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ================= LAYER 2: WORKSPACE ================= */}
            {activeSetupLayer === 'WORKSPACE' && project && (
              <div className="space-y-6 text-xs text-stone-300">
                {isOperationallyMutable && ['SUPER_ADMIN','PROJECT_ADMIN'].includes(authContext.role) && <WorkspaceEnsurePanel key={`${project.projectId}:${renderedContext.generation}`} projectId={project.projectId} actorId={authContext.userId} t={t} onReady={()=>{void clientWorkspaceService.getGoogleWorkspaceStatus(project.projectId).then(value=>{if(projectContext.isCurrent(renderedContext,editingProjectId))setGoogleContinuity(value);});}} />}
                {['SUPER_ADMIN','PROJECT_ADMIN'].includes(authContext.role) && <details><summary>{t('gws.one.diagnostics')}</summary>
                  {/* Google Workspace Setup card */}
                <div className="bg-stone-950 border border-stone-850 p-5 rounded-2xl space-y-4">
                  <div className="flex justify-between items-center border-b border-stone-800 pb-2">
                    <h3 className="font-black text-white text-[13px]">{t('projects.batch4.workspace_sync_status')}</h3>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                      googleContinuity?.binding ? 'bg-emerald-950 text-emerald-400' : 'bg-rose-950 text-rose-400'
                    }`}>
                      {googleContinuity ? continuityStateLabel(syncNotice?.type==='error' && workspaceFailureCode(syncNotice.text)==='APP_UPDATE_REQUIRED'?'APP_UPDATE_REQUIRED':googleContinuity.state, t) : t('gws.status_unavailable')}
                    </span>
                  </div>

                  {syncNotice && (
                    <div className={`p-3 rounded-xl border flex items-center gap-2 ${
                      syncNotice.type === 'success' ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300' : 'bg-rose-950/40 border-rose-800 text-rose-300'
                    }`}>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span><span className="font-bold">{t('gws.current_attempt')}: </span>{workspaceFailureCode(syncNotice.text)==='APP_UPDATE_REQUIRED' ? t('gws.app_update_required') : syncNotice.text.includes('APP_VERSION_UNAVAILABLE') ? t('gws.version_unavailable') : syncNotice.text.includes('OAUTH_APP_CONFIGURATION_BLOCK') ? t('gws.oauth_configuration') : syncNotice.text.includes('AUTHORIZATION_DENIED') ? t('gws.authorization_denied') : syncNotice.text.includes('POPUP_CLOSED') ? t('gws.popup_closed') : syncNotice.text.includes('TOKEN_EXPIRED') ? t('gws.token_expired') : syncNotice.text.includes('SCOPE_DENIED') ? t('gws.scope_denied') : workspaceDestinationMessageKey(syncNotice.text) ? t(workspaceDestinationMessageKey(syncNotice.text)!) : syncNotice.text.includes('NETWORK_ERROR') ? t('gws.network_error') : /DESTINATION_|SCRIPT_|BLUEPRINT_|TEMPLATE_|WORKSPACE_|SHEET_|GOOGLE_PICKER_|GOOGLE_OAUTH_/.test(syncNotice.text) ? t('gws.action_required') : presentBatch4Message(syncNotice.text, t)}</span>
                    </div>
                  )}

                  {syncNotice?.type === 'error' && /[A-Z][A-Z_]{3,}/.test(syncNotice.text) && <code role="status">{workspaceGenerationDiagnosticCode(syncNotice.text) || workspaceScopeDiagnosticCode(syncNotice.text) || syncNotice.text.match(/[A-Z][A-Z_]{3,}/)?.[0]}</code>}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[11px] text-stone-400">
                    <div>
                      <span className="block text-stone-500 font-bold">{t('projects.batch4.trip_spreadsheet_id')}</span>
                      <span className="font-mono text-stone-200 block truncate">{googleContinuity?.binding?.spreadsheetId || project.settings?.googleSpreadsheetId || t('projects.batch4.not_configured')}</span>
                    </div>
                    <div>
                      <span className="block text-stone-500 font-bold">{t('projects.batch4.project_root_folder_id')}</span>
                      <span className="font-mono text-stone-200 block truncate">{googleContinuity?.binding?.projectFolderId || project.settings?.googleDriveFolderId || t('projects.batch4.not_configured')}</span>
                    </div>
                  </div>

                  <p>{t('gws.purpose')}</p>
                  {googleContinuity && <div className="space-y-1" aria-live="polite">
                    <p>{t('gws.state')}: {googleContinuity.binding?t('gws.sheet_connected'):continuityStateLabel(syncNotice?.type==='error' && workspaceFailureCode(syncNotice.text)==='APP_UPDATE_REQUIRED'?'APP_UPDATE_REQUIRED':googleContinuity.state, t)}</p>
                    {googleContinuity.binding&&<p>{t(googleContinuity.state==='AUTHORIZATION_REQUIRED'?'gws.bound_authorization_required':googleContinuity.state==='BOUND_FILE_UNAVAILABLE'?'gws.bound_file_unavailable':googleContinuity.state==='SYNC_DEGRADED'?'gws.bound_sync_degraded':googleContinuity.pendingSyncCount||!googleContinuity.lastSuccessfulSyncAt?'gws.sync_pending':'gws.sync_healthy')}</p>}
                    {googleContinuity.binding?.spreadsheetTitle&&<p>{googleContinuity.binding.spreadsheetTitle}</p>}
                    {googleContinuity.binding&&googleContinuity.workbookHealth&&<p>{t(googleContinuity.workbookHealth==='HEALTHY'?'gws.workbook_healthy':googleContinuity.workbookHealth==='REPAIR_REQUIRED'?'gws.workbook_repair_required':'gws.workbook_degraded')}</p>}
                    {googleContinuity.binding&&googleContinuity.automationState&&googleContinuity.automationState!=='NOT_REQUIRED'&&<p>{t(googleContinuity.automationMaintenanceRequired?'gws.automation_maintenance_required':googleContinuity.automationState==='READY'?'gws.automation_ready':googleContinuity.automationState==='INSTALLING'?'gws.automation_installing':googleContinuity.automationState==='DEGRADED'?'gws.automation_degraded':'gws.automation_not_installed')}</p>}
                    {googleContinuity.recoveryAvailable&&<p>{t('gws.partial_resume')}</p>}
                    {googleContinuity.binding&&googleContinuity.authorizationDiagnostic?.reason==='AUTH_GRANT_MISSING'?<p role="status">{t('gws.durable_authorization_required')}</p>:workspaceAuthorizationMessageKey(googleContinuity.authorizationDiagnostic)&&<p role="status">{t(workspaceAuthorizationMessageKey(googleContinuity.authorizationDiagnostic)!)}</p>}
                    <p>{t('gws.destination')}: {googleContinuity.binding?.destinationRootFolderId || t('projects.batch4.not_configured')}</p>
                    <p>{t('gws.account')}: {googleContinuity.binding?.googleAccountLabel || t('projects.batch4.not_configured')}</p>
                    <p>{t('gws.last_sync')}: {googleContinuity.lastSuccessfulSyncAt || t('projects.batch4.not_configured')}</p>
                    <p>{t('gws.pending')}: {googleContinuity.pendingSyncCount}</p>
                    {visiblePreviousWorkspaceError(googleContinuity.lastSyncError,syncNotice?.text) && <p>{t('gws.previous_issue')}: {t(workspaceDestinationMessageKey(googleContinuity.lastSyncError)||'gws.action_required')} ({googleContinuity.lastSyncError})</p>}
                    {googleContinuity.binding && <a className="text-amber-400 underline" target="_blank" rel="noopener noreferrer" href={googleContinuity.binding.spreadsheetUrl}>{t('gws.open')}</a>}
                  </div>}
                  {googleContinuity?.automationRecoveryRequired && isOperationallyMutable && ['PROJECT_ADMIN','SUPER_ADMIN'].includes(authContext.role) && <WorkspaceAutomationRecovery key={project.projectId} projectId={project.projectId} onRecovered={()=>{if(projectContext.isCurrent(renderedContext,editingProjectId))void clientWorkspaceService.getGoogleWorkspaceStatus(project.projectId).then(value=>{if(projectContext.isCurrent(renderedContext,editingProjectId))setGoogleContinuity(value);});}}/>}
                  {!workspaceNeedsReauthorization(googleContinuity)&&workspaceAutomationNeedsScope(googleContinuity)&&isOperationallyMutable&&['PROJECT_ADMIN','SUPER_ADMIN'].includes(authContext.role)&&<button type="button" disabled={isSyncingGoogle} onClick={()=>void handleSyncGoogleWorkspace(true)}>{t('gws.grant_automation_permission')}</button>}
                  <div className="pt-2 flex justify-end">
                    {isOperationallyMutable && ['PROJECT_ADMIN','SUPER_ADMIN'].includes(authContext.role) && (!googleContinuity?.automationMaintenanceRequired||!workspaceAutomationNeedsScope(googleContinuity)||workspaceNeedsReauthorization(googleContinuity)) && (!googleContinuity?.binding||googleContinuity.automationMaintenanceRequired||workspaceNeedsReauthorization(googleContinuity)||googleContinuity.syncTrigger!=='USER_ACTIVE'&&['NOT_CONNECTED','AUTHORIZATION_REQUIRED'].includes(googleContinuity.backgroundAuthorization||'')||googleContinuity.workbookHealth&&googleContinuity.workbookHealth!=='HEALTHY'||googleContinuity.pendingSyncCount>0||!googleContinuity.lastSuccessfulSyncAt||['SYNC_DEGRADED','AUTHORIZATION_REQUIRED'].includes(googleContinuity.state)) && <button
                      onClick={()=>void handleSyncGoogleWorkspace()}
                      disabled={isSyncingGoogle || ['GRANT_BINDING_STALE','ACCOUNT_MISMATCH'].includes(googleContinuity?.authorizationDiagnostic?.result||'') || (!googleContinuity?.binding&&!googleAuthorizationReady)}
                      className="bg-amber-600 hover:bg-amber-700 text-white font-black text-xs px-4 py-2 rounded-xl flex items-center gap-2 transition-all disabled:opacity-50"
                    >
                      {isSyncingGoogle ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FolderSync className="w-4 h-4" />}
                      <span>{googleContinuity?.binding?workspaceNeedsReauthorization(googleContinuity)?t('gws.connect_durable_authorization'):googleContinuity.syncTrigger!=='USER_ACTIVE'&&googleContinuity.backgroundAuthorization==='NOT_CONNECTED'?t('gws.enable_background'):googleContinuity.workbookHealth&&googleContinuity.workbookHealth!=='HEALTHY'?t('gws.repair_workbook'):googleContinuity.automationMaintenanceRequired?t('gws.repair_automation'):t('gws.retry_sync'):googleContinuity?.recoveryAvailable?t('gws.resume_setup'): (project.settings?.googleSpreadsheetId && project.settings?.googleDriveFolderId) ? t('projects.labels.update_workspace_sync') : t('projects.labels.initialize_workspace_sync')}</span>
                    </button>}
                  </div>
                </div>
                </details>}
              </div>
            )}

            {/* ================= LAYER 3: MATERIALS ================= */}
            {activeSetupLayer === 'MATERIALS' && project && (
              <div className="space-y-6 text-xs text-stone-300">
                {isOperationallyMutable&&<GlobalRegistryEnrollment key={`${project.projectId}:MATERIAL:${renderedContext.generation}`} projectId={project.projectId} kind="MATERIAL" isCurrent={()=>projectContext.isCurrent(renderedContext,project.projectId)} onChanged={async()=>{const snapshot=await projectCanonicalRefreshService.refresh(project.projectId);if(projectContext.isCurrent(renderedContext,project.projectId))applyCanonicalSnapshot(project.projectId,snapshot,renderedContext.generation);}}/>}
                {/* Materials list management card */}
                <div className="bg-stone-950 border border-stone-800 p-4 sm:p-5 rounded-2xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="m-0 text-base font-bold text-stone-50">{t('projects.batch4.layer_materials')}</h3>
                    {isOperationallyMutable && (
                      <button
                        onClick={() => setIsAddingMaterial(true)}
                        className={setupAddButtonClass}
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>{t('projects.batch4.add_material')}</span>
                      </button>
                    )}
                  </div>

                  {/* Reusable Material Creation Modal */}
                  <MaterialEditorModal
                    key={`1:${project.projectId}:${renderedContext.generation}`}
                    isCurrent={() => projectContext.isCurrent(renderedContext, project.projectId)}
                    open={isAddingMaterial}
                    projectId={project.projectId}
                    onClose={() => setIsAddingMaterial(false)}
                    onCreated={async (result) => {
                      const requestContext = renderedContext;
                      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

                      const snapshot = await projectCanonicalRefreshService.refresh(
                        project.projectId,
                        { expect: { materialId: result.materialId } }
                      );
                      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
                      applyCanonicalSnapshot(project.projectId, snapshot, requestContext.generation);
                    }}
                  />

                  {/* Smart Import Dedicated Material Creation Modal */}

                  {editingMaterial && isOperationallyMutable && authContext.role === 'SUPER_ADMIN' && (
                    <MaterialEditorModal
                    key={`3:${project.projectId}:${renderedContext.generation}:${editingMaterial?.materialId}`}
                    isCurrent={() => projectContext.isCurrent(renderedContext, project.projectId)}
                      open={!!editingMaterial}
                      mode="EDIT"
                      projectId={project.projectId}
                      initialMaterial={{
                        materialId: editingMaterial.materialId,
                        name: editingMaterial.nameAr || (editingMaterial as any).name || '',
                        code: editingMaterial.code || '',
                        unitOfMeasure: editingMaterial.unitOfMeasure,
                        standardDensityTonPerM3: editingMaterial.standardDensityTonPerM3,
                      }}
                      onClose={() => setEditingMaterial(null)}
                      onUpdated={async (result) => {
                        const requestContext = renderedContext;
                        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

                        const snapshot = await projectCanonicalRefreshService.refresh(
                          project.projectId,
                          {
                            expect: {
                              materialProfile: {
                                materialId: result.materialId,
                                name: result.material.name,
                                code: result.material.code,
                                unitOfMeasure: result.material.unitOfMeasure,
                                standardDensityTonPerM3: result.material.standardDensityTonPerM3,
                              },
                            },
                          }
                        );
                        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
                        applyCanonicalSnapshot(project.projectId, snapshot, requestContext.generation);
                        setEditingMaterial(null);
                      }}
                    />
                  )}

                  {materials.length === 0 ? (
                    <p className="m-0 rounded-xl border border-dashed border-stone-800 p-6 text-center text-sm text-stone-400">{t('projects.batch4.no_project_materials')}</p>
                  ) : (
                    <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
                      {materials.map((m) => (
                        <li key={m.materialId} className="flex flex-col gap-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <p className="m-0 min-w-0 text-base font-bold text-stone-50">{m.nameAr || (m as any).name}</p>
                            {m.code && <span dir="ltr" className="shrink-0 rounded-full bg-stone-800 px-2.5 py-0.5 text-xs font-semibold text-stone-300">{m.code}</span>}
                          </div>
                          <dl className="m-0 grid grid-cols-2 gap-2 text-sm">
                            <div><dt className="text-xs text-stone-400">{t('materials.labels.txt_252118')}</dt><dd className="m-0 font-semibold text-stone-200">{t(materialUnitLabelKey(m.unitOfMeasure))}</dd></div>
                            <div><dt className="text-xs text-stone-400">{t('projects.batch4.default_density')}</dt><dd className="m-0 font-semibold text-stone-200">{m.standardDensityTonPerM3 || 1.6} {t('projects.batch4.ton_per_cubic_meter')}</dd></div>
                          </dl>
                          {isOperationallyMutable && authContext.role === 'SUPER_ADMIN' && (
                            <button
                              type="button"
                              onClick={() => setEditingMaterial(m)}
                              className={setupEditButtonClass}
                              title={t('materials.labels.editMaterial')}
                            >
                              <Edit3 className="w-4 h-4" aria-hidden="true" />
                              <span>{t('shared.actions.edit')}</span>
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {/* ================= LAYER 4: CARRIERS ================= */}
            {activeSetupLayer === 'CARRIERS' && project && (
              <div className="space-y-6 text-xs text-stone-300">
                {isOperationallyMutable&&<GlobalRegistryEnrollment key={`${project.projectId}:CARRIER:${renderedContext.generation}`} projectId={project.projectId} kind="CARRIER" isCurrent={()=>projectContext.isCurrent(renderedContext,project.projectId)} onChanged={async()=>{const snapshot=await projectCanonicalRefreshService.refresh(project.projectId);if(projectContext.isCurrent(renderedContext,project.projectId))applyCanonicalSnapshot(project.projectId,snapshot,renderedContext.generation);}}/>}
                {/* Carriers checklist */}
                <div className="bg-stone-950 border border-stone-800 p-4 sm:p-5 rounded-2xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="m-0 text-base font-bold text-stone-50">{t('projects.batch4.project_approved_carriers')}</h3>
                    {isOperationallyMutable && (
                      <button
                        onClick={() => setIsCarrierEditorOpen(true)}
                        className={setupAddButtonClass}
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>{t('projects.labels.add_carrier')}</span>
                      </button>
                    )}
                  </div>

                  <CarrierEditorModal
                    key={`4:${project.projectId}:${renderedContext.generation}`}
                    isCurrent={() => projectContext.isCurrent(renderedContext, project.projectId)}
                    open={isCarrierEditorOpen}
                    mode="CREATE"
                    projectId={project.projectId}
                    onClose={() => setIsCarrierEditorOpen(false)}
                    onCreated={async (result) => {
                      const requestContext = renderedContext;
                      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

                      const snapshot = await projectCanonicalRefreshService.refresh(
                        project.projectId,
                        { expect: { carrierId: result.carrierId } }
                      );
                      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
                      applyCanonicalSnapshot(project.projectId, snapshot, requestContext.generation);
                      setIsCarrierEditorOpen(false);
                    }}
                  />

                  {/* Smart Import Dedicated Carrier Creation Modal */}

                  {/* Smart Import Dedicated Material Creation Modal (D02: Reachable in Phase 2) */}

                  {editingCarrier && isOperationallyMutable && authContext.role === 'SUPER_ADMIN' && (
                    <CarrierEditorModal
                    key={`7:${project.projectId}:${renderedContext.generation}:${editingCarrier?.carrierId}`}
                    isCurrent={() => projectContext.isCurrent(renderedContext, project.projectId)}
                      open={!!editingCarrier}
                      mode="EDIT"
                      projectId={project.projectId}
                      initialCarrier={editingCarrier}
                      onClose={() => setEditingCarrier(null)}
                      onUpdated={async (result) => {
                        const requestContext = renderedContext;
                        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

                        const snapshot = await projectCanonicalRefreshService.refresh(
                          project.projectId,
                          {
                            expect: {
                              carrierId: result.carrierId,
                              carrierProfile: {
                                carrierId: result.carrierId,
                                name: result.carrier.name,
                                transportLicenseNo: result.carrier.transportLicenseNo,
                                contactPersonName: result.carrier.contactPerson?.name || null,
                                contactPhone: result.carrier.contactPerson?.phone || null,
                                contactEmail: result.carrier.contactPerson?.email || null,
                              },
                            },
                          }
                        );
                        if (!projectContext.isCurrent(requestContext, editingProjectId)) return;
                        applyCanonicalSnapshot(project.projectId, snapshot, requestContext.generation);
                        setEditingCarrier(null);
                      }}
                    />
                  )}

                  {carriers.length === 0 ? (
                    <p className="m-0 rounded-xl border border-dashed border-stone-800 p-6 text-center text-sm text-stone-400">{t('projects.batch4.no_project_carriers')}</p>
                  ) : (
                    <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
                      {carriers.map((c) => (
                        <li key={c.carrierId} className="flex flex-col gap-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
                          <p className="m-0 text-base font-bold text-stone-50">{c.name}</p>
                          <dl className="m-0 grid grid-cols-2 gap-2 text-sm">
                            <div><dt className="text-xs text-stone-400">{t('projects.batch4.commercial_registration')}</dt><dd dir="ltr" className="m-0 text-start font-semibold text-stone-200">{c.commercialRegistrationNo || '—'}</dd></div>
                            <div><dt className="text-xs text-stone-400">{t('projects.batch4.tga_permit_number')}</dt><dd dir="ltr" className="m-0 text-start font-semibold text-stone-200">{c.transportLicenseNo || '—'}</dd></div>
                            <div className="col-span-2 min-w-0"><dt className="text-xs text-stone-400">{t('admin_console.col_email')}</dt><dd dir="ltr" className="m-0 truncate text-start text-stone-300">{c.contactPerson?.email || '—'}</dd></div>
                          </dl>
                          {isOperationallyMutable && authContext.role === 'SUPER_ADMIN' && (
                            <button
                              type="button"
                              onClick={() => setEditingCarrier(c)}
                              className={setupEditButtonClass}
                            >
                              <Edit3 className="w-4 h-4" aria-hidden="true" />
                              <span>{t('shared.actions.edit')}</span>
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {/* ================= LAYER 5: OPERATIONAL ROSTER ================= */}
            {activeSetupLayer === 'ROSTER' && project && (
              <div className="space-y-6 text-xs text-stone-300">
                {isRestoringImportSession && <p role="status">{t('projects.batch4.loading_canonical_project')}</p>}
                <FleetSetupWorkspace key={`${project.projectId}:${renderedContext.generation}`} projectId={project.projectId}
                  canonicalContext={canonicalSetupSnapshot} revision={canonicalRevision} mutable={isOperationallyMutable} cleanupAllowed={canPresentProjectAction(authContext,project.projectId)}
                  isCurrent={() => projectContext.isCurrent(renderedContext, project.projectId)}
                  apply={snapshot => applyCanonicalSnapshot(project.projectId, snapshot, renderedContext.generation)} />
                {/* Unified Import Pipeline Roster section */}
                <div className="bg-stone-950 border border-stone-850 p-5 rounded-2xl space-y-4">
                  <div className="flex flex-col sm:flex-row justify-between sm:items-center border-b border-stone-800 pb-2 gap-3">
                    <div className="space-y-0.5">
                      <h3 className="font-black text-white text-[13px]">{t('projects.batch4.unified_roster')}</h3>
                      <p className="text-[10px] text-stone-500">{t('projects.batch4.roster_description')}</p>
                    </div>

                    {isOperationallyMutable && (
                      <div className="flex items-center gap-2 self-start sm:self-auto">
                        <button
                          onClick={() => { manualSession.resetCompleted(); setIsAddingRosterRow(true); setManualPreview(null); setManualConfirmed(false); }}
                          className="px-3 py-1.5 bg-stone-900 border border-stone-850 text-stone-300 hover:text-white rounded-lg text-[10px] font-bold flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{t('projects.batch4.manual_add')}</span>
                        </button>
                        <button
                          disabled={isRestoringImportSession}
                          onClick={() => {
                            setIsSmartImportOpen(true);
                            if (durableSessionRef.current) return;
                            transitionToRosterStage('SOURCE_DISCOVERY');
                          }}
                          className="px-3 py-1.5 bg-stone-900 border border-stone-850 text-amber-500 hover:text-amber-400 rounded-lg text-[10px] font-bold flex items-center gap-1"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>{t('projects.batch4.import_file')}</span>
                        </button>

                        <button
                          onClick={handleSyncRosterFromSheet}
                          className="px-3 py-1.5 bg-stone-900 border border-stone-850 text-blue-400 hover:text-blue-300 rounded-lg text-[10px] font-bold flex items-center gap-1"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>{t('projects.batch4.sync_google_sheet')}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Manual Add Roster Row form */}
                  {isAddingRosterRow && (
                    <form onSubmit={handleAddRosterManual} className="p-4 bg-stone-900 border border-stone-800 rounded-xl space-y-3">
                      <fieldset disabled={manualBusy || manualSession.committed} className="space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                        <div className="space-y-1">
                          <label className="text-stone-400 font-bold">{t('projects.batch4.driver_two_part_name')}</label>
                          <input type="text" required value={rostDriverName} onChange={(e) => setRostDriverName(e.target.value)}
                            className="w-full bg-stone-950 border border-stone-800 text-white px-2 py-1.5 rounded-lg focus:outline-hidden"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-stone-400 font-bold">{t('projects.batch4.mobile_saudi_prefix')}</label>
                          <input type="text" required value={rostPhone} onChange={(e) => setRostPhone(e.target.value)}
                            className="w-full bg-stone-950 border border-stone-800 text-white px-2 py-1.5 rounded-lg focus:outline-hidden font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-stone-400 font-bold">{t('projects.batch4.truck_plate')}</label>
                          <input type="text" required value={rostPlate} onChange={(e) => setRostPlate(e.target.value)}
                            className="w-full bg-stone-950 border border-stone-800 text-white px-2 py-1.5 rounded-lg focus:outline-hidden font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-stone-400 font-bold">{t('entityResolution.labels.residency_identifier')}</label>
                          <input type="text" value={rostResidency} onChange={(e) => setRostResidency(e.target.value)}
                            className="w-full bg-stone-950 border border-stone-800 text-white px-2 py-1.5 rounded-lg focus:outline-hidden font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-stone-400 font-bold">{t('projects.batch4.assigned_carrier')}</label>
                          <select required value={rostCarrier} onChange={(e) => setRostCarrier(e.target.value)}
                            className="w-full bg-stone-950 border border-stone-800 text-white px-2 py-1.5 rounded-lg focus:outline-hidden font-bold"
                          >
                            <option value="">{t('projects.batch4.choose_carrier')}</option>
                            {carriers.filter(c => (c as any).isActive).map(c => <option key={c.carrierId} value={c.carrierId}>{c.name}</option>)}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-stone-400 font-bold">{t('projects.batch4.usual_material')}</label>
                          <select required value={rostMaterial} onChange={(e) => setRostMaterial(e.target.value)}
                            className="w-full bg-stone-950 border border-stone-800 text-white px-2 py-1.5 rounded-lg focus:outline-hidden font-bold"
                          >
                            <option value="">{t('projects.batch4.choose_material')}</option>
                            {materials.filter(m => (m as any).isActive).map(m => <option key={m.materialId} value={m.materialId}>{(m as any).name}</option>)}
                          </select>
                        </div>
                      </div>

                      </fieldset>
                      {manualPreview && <div className="rounded-lg border border-amber-700 p-3 space-y-2">
                        <p>{t('setup.displacement')}</p>
                        {manualPreview.assignments.map((r: any) => <p key={r.assignmentId}>{r.driverId} → {r.truckId}</p>)}
                        {manualPreview.allocation && <p>{manualPreview.allocation.materialId} → {rostMaterial}</p>}
                        <p>{t('setup.requested')}: {rostDriverName} → {rostPlate}</p>
                        <label><input type="checkbox" checked={manualConfirmed} onChange={e => setManualConfirmed(e.target.checked)} disabled={manualBusy || manualSession.committed} />{t('setup.confirmDisplacement')}</label>
                      </div>}
                      {manualError && <p role="alert">{t(manualError)} {t('setup.useExplicit')}</p>}
                      <div className="flex justify-end gap-2 pt-2">
                        <button type="button" onClick={() => setIsAddingRosterRow(false)} className="px-3 py-1 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-lg">{t('shared.actions.cancel')}</button>
                        <button type="submit" disabled={manualBusy} className="px-4 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg">{t(manualSession.committed ? 'setup.retry' : manualBusy ? 'shared.status.loading' : 'projects.batch4.register_and_save')}</button>
                      </div>
                    </form>
                  )}


                </div>
              </div>
            )}

            {/* ================= LAYER 6: PRICING ================= */}
            {activeSetupLayer === 'PRICING' && project && (
              <div className="space-y-6 text-sm text-stone-300">
                {/* Overlap warnings alert */}
                {pricingConflicts.length > 0 && (
                  <div className="p-4 bg-amber-950/40 border border-amber-800 text-amber-300 rounded-2xl space-y-2">
                    <div className="flex items-center gap-2 font-black">
                      <AlertTriangle className="w-5 h-5 text-amber-500" />
                      <span>{t('projects.batch4.active_tariff_overlap')}</span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-xs leading-relaxed">
                      {pricingConflicts.map((c, i) => <li key={i}>{c}</li>)}
                    </ul>
                  </div>
                )}

                <div className="bg-stone-950 border border-stone-800 p-4 sm:p-5 rounded-2xl space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="m-0 text-base font-bold text-stone-50">{t('projects.batch4.pricing_agreements')}</h3>
                      <p className="m-0 text-sm text-stone-400">{t('projects.batch4.pricing_agreements_description')}</p>
                    </div>

                    {(isOperationallyMutable||canPresentProjectAction(authContext,project?.projectId||'',['FINANCE_AUDITOR'])&&isProjectOperationallyMutable(project?.status)) && (
                      <button
                        onClick={() => { setEditingPricingRule(null); setPriceStatus('ACTIVE'); setPriceCarrierId(''); setPriceRate(0); setPriceFrom(new Date().toISOString().slice(0,10)); setPriceTo(''); setPriceNotes(''); setIsAddingPricing(true); }}
                        className={setupAddButtonClass}
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>{t('projects.batch4.add_tariff')}</span>
                      </button>
                    )}
                  </div>

                  {isAddingPricing && (
                    <form onSubmit={handleAddPricingRule} className="p-4 bg-stone-900 border border-stone-800 rounded-2xl space-y-4 text-sm">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <label className="text-sm font-semibold text-stone-200">{t('analytics.column.concerned_carrier')}</label>
                          <select disabled={!!(editingPricingRule?.hasHistoricalTrips || editingPricingRule?.supersededByRuleId)} required value={priceCarrierId} onChange={(e) => setPriceCarrierId(e.target.value)}
                            className="h-12 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 text-base text-stone-100 focus:border-amber-500 focus:outline-none font-bold"
                          >
                            <option value="" disabled>{t('projects.batch4.choose_carrier')}</option>
                            {carriers.map(c => <option key={c.carrierId} value={c.carrierId}>{c.name}</option>)}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-sm font-semibold text-stone-200">{t('projects.batch4.target_material')}</label>
                          <select disabled={!!(editingPricingRule?.hasHistoricalTrips || editingPricingRule?.supersededByRuleId)} required value={priceMaterialId} onChange={(e) => setPriceMaterialId(e.target.value)}
                            className="h-12 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 text-base text-stone-100 focus:border-amber-500 focus:outline-none font-bold"
                          >
                            <option value="ALL_MATERIALS">{t('projects.batch4.all_authorized_materials')}</option>
                            {materials.map(m => <option key={m.materialId} value={m.materialId}>{m.nameAr}</option>)}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-sm font-semibold text-stone-200">{t('analytics.column.pricing_model')}</label>
                          <select disabled={!!editingPricingRule?.supersededByRuleId} required value={priceModel} onChange={(e) => setPriceModel(e.target.value as any)}
                            className="h-12 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 text-base text-stone-100 focus:border-amber-500 focus:outline-none font-bold"
                          >
                            <option value="PER_TRIP">{t('operations.per_trip_per_trip')}</option>
                            <option value="PER_TON">{t('operations.per_ton_per_ton')}</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <label className="text-sm font-semibold text-stone-200">{t('projects.batch4.base_rate_sar')}</label>
                          <input disabled={!!editingPricingRule?.supersededByRuleId} type="number" min={0} step={0.01} required value={priceRate} onChange={(e) => setPriceRate(Number(e.target.value))}
                            className="h-12 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 text-base text-stone-100 focus:border-amber-500 focus:outline-none font-mono font-bold"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-sm font-semibold text-stone-200">{t('projects.batch4.effective_from')}</label>
                          <input disabled={!!editingPricingRule?.supersededByRuleId} type="date" required value={priceFrom} onChange={(e) => setPriceFrom(e.target.value)}
                            className="h-12 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 text-base text-stone-100 focus:border-amber-500 focus:outline-none font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-sm font-semibold text-stone-200">{t('projects.batch4.expires_optional')}</label>
                          <input disabled={!!editingPricingRule?.supersededByRuleId} type="date" value={priceTo} onChange={(e) => setPriceTo(e.target.value)}
                            className="h-12 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 text-base text-stone-100 focus:border-amber-500 focus:outline-none font-mono"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-stone-200">{t('projects.batch4.contract_notes')}</label>
                        <input type="text" value={priceNotes} onChange={(e) => setPriceNotes(e.target.value)}
                          className="h-12 w-full rounded-xl border border-stone-700 bg-stone-950 px-3 text-base text-stone-100 focus:border-amber-500 focus:outline-none"
                        />
                      </div>

                      <p className="text-xs text-stone-400">{t(editingPricingRule?.supersededByRuleId ? 'pricing.predecessor_hint':editingPricingRule?.hasHistoricalTrips ? 'pricing.replace_hint':'pricing.edit_hint')}</p>
                      <label className="text-stone-400 text-xs">{t('pricing.lifecycle')}
                        <select aria-label={t('pricing.lifecycle')} value={priceStatus} onChange={e=>setPriceStatus(e.target.value as 'ACTIVE'|'INACTIVE')} className="ms-2 h-11 rounded-xl border border-stone-700 bg-stone-950 px-3 text-stone-100">
                          <option value="ACTIVE">{t('pricing.active')}</option><option value="INACTIVE">{t('pricing.inactive')}</option>
                        </select>
                      </label>
                      <div className="flex justify-end gap-2 pt-2">
                        <button type="button" onClick={() => setIsAddingPricing(false)} className="h-11 rounded-xl border border-stone-700 px-4 text-sm font-bold text-stone-200 hover:bg-stone-800">{t('shared.actions.cancel')}</button>
                        <button type="submit" className="h-11 rounded-xl bg-amber-500 px-5 text-sm font-extrabold text-stone-950 hover:bg-amber-400">{t('projects.batch4.save_tariff')}</button>
                      </div>
                    </form>
                  )}

                  {pricingRules.length === 0 ? (
                    <p className="m-0 rounded-xl border border-dashed border-stone-800 p-6 text-center text-sm text-stone-400">{t('projects.batch4.no_pricing_agreements')}</p>
                  ) : (
                    <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
                      {pricingRules.map((r) => (
                        <li key={r.pricingRuleId} className="flex flex-col gap-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="m-0 text-base font-bold text-stone-50">{r.carrierId ? (carriers.find(c => c.carrierId === r.carrierId)?.name || t('dashboard.all_carriers')) : t('dashboard.all_carriers')}</p>
                              <p className="m-0 text-sm text-stone-400">{r.materialId ? (materials.find(m => m.materialId === r.materialId)?.nameAr || t('projects.batch4.all_approved_materials')) : t('projects.batch4.all_approved_materials')}</p>
                            </div>
                            <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.status==='INACTIVE'?'bg-stone-800 text-stone-400':'bg-emerald-500/15 text-emerald-300'}`}>{t(r.status==='INACTIVE'?'pricing.inactive':'pricing.active')}</span>
                          </div>
                          <p className="m-0 text-2xl font-extrabold text-emerald-300">{r.baseRateSAR} <span className="text-sm font-semibold text-stone-400">{t('shared.units.sar')} · {r.pricingModel === 'PER_TRIP' ? t('field_operations.pricing_per_trip') : r.pricingModel === 'PER_TON' ? t('field_operations.pricing_per_ton') : r.pricingModel}</span></p>
                          <dl className="m-0 grid grid-cols-2 gap-2 text-sm">
                            <div><dt className="text-xs text-stone-400">{t('operations.valid_from')}</dt><dd className="m-0 font-semibold text-stone-200">{formatDay(r.effectiveFrom)}</dd></div>
                            <div><dt className="text-xs text-stone-400">{t('projects.batch4.valid_until')}</dt><dd className="m-0 font-semibold text-stone-200">{r.effectiveTo ? formatDay(r.effectiveTo) : t('projects.batch4.open_ended')}</dd></div>
                          </dl>
                          <div className="flex flex-wrap gap-2 [&>button]:inline-flex [&>button]:h-11 [&>button]:items-center [&>button]:rounded-xl [&>button]:border [&>button]:border-stone-700 [&>button]:px-4 [&>button]:text-sm [&>button]:font-bold [&>button]:text-stone-200">{['SUSPENDED','ARCHIVED'].includes(project.status)&&r.status!=='INACTIVE'&&canPresentProjectAction(authContext,project.projectId,['SUPER_ADMIN','PROJECT_ADMIN','FINANCE_AUDITOR'])&&<PricingCleanupAction projectId={project.projectId} rule={r} isCurrent={()=>projectContext.isCurrent(renderedContext,project.projectId)} apply={snapshot=>applyCanonicalSnapshot(project.projectId,snapshot,renderedContext.generation)}/>} {r.supersededByRuleId && <span className="block text-xs">{t('pricing.replaced', {date:r.supersededFrom || ''})}</span>}{(isOperationallyMutable||canPresentProjectAction(authContext,project?.projectId||'',['FINANCE_AUDITOR'])&&isProjectOperationallyMutable(project?.status)) && <button type="button" disabled={!['PER_TRIP','PER_TON'].includes(r.pricingModel)} onClick={() => {
                                setEditingPricingRule(r); setPriceStatus(r.status==='INACTIVE'?'INACTIVE':'ACTIVE'); setPriceCarrierId(r.carrierId || ''); setPriceMaterialId(r.materialId || 'ALL_MATERIALS');
                                setPriceModel(r.pricingModel === 'PER_TRIP' ? 'PER_TRIP' : 'PER_TON'); setPriceRate(r.baseRateSAR); setPriceFrom(r.effectiveFrom); setPriceTo(r.effectiveTo || ''); setPriceNotes(r.notes || ''); setIsAddingPricing(true);
                              }}>{t(r.hasHistoricalTrips ? 'pricing.manage_used':'shared.actions.edit')}</button>}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {/* ================= LAYER 7: ACCESS ================= */}
            {activeSetupLayer === 'ACCESS' && project && (
              <ProjectAccessView key={project.projectId} projectId={project.projectId} />
            )}

            {/* ================= LAYER 8: REVIEW_ACTIVATION ================= */}
            {activeSetupLayer === 'REVIEW_ACTIVATION' && project && (
              <div className="space-y-6 text-sm text-stone-300">
                {/* 1. Canonical Server Operational Readiness Authority */}
                <div className="bg-stone-950 border border-stone-800 p-4 sm:p-5 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between border-b border-stone-800 pb-3">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-amber-500" />
                      <div>
                        <h3 className="m-0 text-base font-bold text-stone-50">
                          {t('readiness.title')}
                        </h3>
                        <p className="m-0 text-sm text-stone-400">
                          {t('readiness.separation')}
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => fetchServerReadiness(project.projectId)}
                      disabled={isLoadingReadiness}
                      className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-900 px-4 text-sm font-bold text-stone-200 hover:bg-stone-800 disabled:opacity-50"
                      title={t('projects.batch4.recheck_readiness')}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isLoadingReadiness ? 'animate-spin text-amber-500' : 'text-stone-400'}`} />
                      <span>{isLoadingReadiness ? t('legacyMigration.labels.running_checks') : t('projects.batch4.refresh_readiness')}</span>
                    </button>
                  </div>

                  {isLoadingReadiness ? (
                    <div className="p-6 bg-stone-900/50 border border-stone-800 rounded-xl text-center space-y-2">
                      <RefreshCw className="w-6 h-6 animate-spin text-amber-500 mx-auto" />
                      <p className="text-stone-400">{t('projects.batch4.readiness_checking')}</p>
                    </div>
                  ) : readinessError ? (
                    <div className="p-4 bg-rose-950/40 border border-rose-800 rounded-xl flex items-center gap-3 text-rose-300">
                      <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
                      <div>
                        <span className="font-bold block">{t('projects.batch4.readiness_unavailable')}</span>
                        <span className="text-xs opacity-80">{presentBatch4Message(readinessError, t)}</span>
                      </div>
                    </div>
                  ) : serverReadiness ? (
                    <SetupReadinessPanel result={serverReadiness} canAct={canPresentProjectAction(authContext,project.projectId)} busy={foundationNeedsRefresh||isSavingFoundation||Boolean(projectDataLoadError)} onAction={action => {
                      if (action === 'RETRY_READINESS') { void fetchServerReadiness(project.projectId); return; }
                      const layers = { OPEN_FOUNDATION: 'FOUNDATION', OPEN_CARRIERS: 'CARRIERS', OPEN_MATERIALS: 'MATERIALS', OPEN_ROSTER: 'ROSTER' } as const;
                      attemptProjectSetupLayerNavigation(layers[action]);
                    }} />
                  ) : (
                    <div className="p-4 bg-stone-900 border border-stone-800 rounded-xl text-stone-400 text-center">
                      {t('projects.batch4.readiness_refresh_hint')}
                    </div>
                  )}
                </div>

                {/* 3. Governance and Lifecycle Controller */}
                <div className="bg-stone-950 border border-stone-800 p-6 rounded-2xl text-center space-y-6 max-w-xl mx-auto shadow-lg">
                  <div className="space-y-2">
                    <span className="text-sm text-stone-400 font-semibold block">{t('projects.batch4.project_governance_cycle')}</span>
                    <div className="flex justify-center gap-2 items-center text-xs font-black">
                      <span className={`px-2 py-0.5 rounded-md ${(project.status as any) === 'SETUP' ? 'bg-amber-500 text-stone-950' : 'bg-stone-900 text-stone-400'}`}>{t(PROJECT_STATUS_KEYS['SETUP'])}</span>
                      <span className="text-stone-700">➔</span>
                      <span className={`px-2 py-0.5 rounded-md ${(project.status as any) === 'READY_FOR_REVIEW' ? 'bg-amber-500 text-stone-950' : 'bg-stone-900 text-stone-400'}`}>{t(PROJECT_STATUS_KEYS['READY_FOR_REVIEW'])}</span>
                      <span className="text-stone-700">➔</span>
                      <span className={`px-2 py-0.5 rounded-md ${(project.status as any) === 'APPROVED' ? 'bg-amber-500 text-stone-950' : 'bg-stone-900 text-stone-400'}`}>{t(PROJECT_STATUS_KEYS['APPROVED'])}</span>
                      <span className="text-stone-700">➔</span>
                      <span className={`px-2 py-0.5 rounded-md ${(project.status as any) === 'ACTIVE' ? 'bg-emerald-500 text-stone-950' : 'bg-stone-900 text-stone-400'}`}>{t(PROJECT_STATUS_KEYS['ACTIVE'])}</span>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <p className="text-stone-400 leading-relaxed text-sm max-w-md mx-auto">
                      {t('projects.batch4.activation_requires')} <span className="font-bold text-white">{t(PROJECT_STATUS_KEYS['ACTIVE'])}</span> {t('projects.batch4.activation_governance_requirements')}
                    </p>

                    <div className="flex flex-wrap justify-center gap-3 pt-2">
                      {(project.status as any) === 'SETUP' && (
                        <button
                          onClick={() => handleTransitionStatus('READY_FOR_REVIEW' as any)}
                          disabled={isTransitioning || isLoadingReadiness || !serverReadiness?.setup.ready || foundationNeedsRefresh || isSavingFoundation || Boolean(projectDataLoadError) || !(authContext.role === 'SUPER_ADMIN' || authContext.role === 'PROJECT_ADMIN' && authContext.assignedProjectIds?.includes(project.projectId))}
                          className="h-12 rounded-xl bg-amber-500 px-6 text-base font-extrabold text-stone-950 hover:bg-amber-400 disabled:opacity-50"
                        >
                          {isTransitioning ? t('projects.batch4.submitting_review') : t('projects.batch4.submit_review')}
                        </button>
                      )}

                      {(project.status as any) === 'READY_FOR_REVIEW' && (
                        <>
                          <button
                            onClick={() => handleTransitionStatus('SETUP' as any)}
                            disabled={isTransitioning}
                            className="h-12 rounded-xl border border-rose-800 bg-rose-950/40 px-5 text-sm font-bold text-rose-300 disabled:opacity-50"
                          >
                            {t('projects.batch4.reject_for_revision')}
                          </button>
                          <button
                            onClick={() => handleTransitionStatus('APPROVED' as any)}
                            disabled={isTransitioning}
                            className="h-12 rounded-xl bg-amber-500 px-6 text-base font-extrabold text-stone-950 hover:bg-amber-400 disabled:opacity-50"
                          >
                            {isTransitioning ? t('projects.batch4.approving_setup') : t('projects.batch4.approve_setup')}
                          </button>
                        </>
                      )}

                      {(project.status as any) === 'APPROVED' && (
                        <div className="flex flex-col items-center gap-2">
                          <button type="button" onClick={() => handleTransitionStatus('SETUP' as any)} disabled={isTransitioning || isActivating}
                            className="h-11 rounded-xl border border-stone-700 px-4 text-sm font-bold text-stone-200 disabled:opacity-50">{t('setup.closure.returnToSetup')}</button>
                          <button
                            onClick={handleActivateProject}
                            disabled={!serverReadiness?.ready || !serverReadiness?.lifecycle.ready || !serverReadiness?.setup.ready || !serverReadiness?.operational.ready || isActivating || isLoadingReadiness || foundationNeedsRefresh || isSavingFoundation || Boolean(projectDataLoadError)}
                            className="inline-flex h-14 items-center gap-2 rounded-xl bg-emerald-500 px-6 text-base font-extrabold text-stone-950 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <Unlock className="w-4 h-4" />
                            <span>{isActivating ? t('projects.batch4.activating_project') : t('projects.batch4.activate_operations')}</span>
                          </button>
                          {!serverReadiness?.ready && (
                            <span className="text-xs text-rose-300 font-semibold">
                              {t('projects.batch4.activation_locked_hint')}
                            </span>
                          )}
                        </div>
                      )}

                      {(project.status as any) === 'ACTIVE' && (
                        <div className="p-4 bg-emerald-950/40 border border-emerald-800 rounded-2xl text-emerald-400 font-black flex flex-col items-center gap-3">
                          <CheckCircle2 className="w-10 h-10 text-emerald-400" />
                          <div className="space-y-1">
                            <span className="text-xs block">{t('projects.batch4.project_operational_active')}</span>
                            <span className="text-xs text-stone-400 block">{t('projects.batch4.setup_locked_success')}</span>

                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Previous / next stage: navigation only, each stage keeps its own save buttons. */}
            <nav aria-label={t('projects.wizard.stage_nav')} className="sticky bottom-16 lg:bottom-0 z-10 -mx-6 -mb-6 mt-6 flex items-center justify-between gap-2 rounded-b-3xl border-t border-stone-800 bg-stone-900/95 px-6 py-3 backdrop-blur">
              <button
                type="button"
                disabled={visibleLayerIndex === 0}
                onClick={() => attemptProjectSetupLayerNavigation(visibleSetupLayers[visibleLayerIndex - 1].id)}
                className="h-11 px-4 rounded-xl border border-stone-700 text-sm font-bold text-stone-200 hover:bg-stone-800 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                {t('projects.wizard.previous_stage')}
              </button>
              <span className="text-xs text-stone-400">{t('ui3.position',{current:visibleLayerIndex+1,total:visibleSetupLayers.length})}</span>
              <button
                type="button"
                disabled={visibleLayerIndex >= visibleSetupLayers.length - 1}
                onClick={() => attemptProjectSetupLayerNavigation(visibleSetupLayers[visibleLayerIndex + 1].id)}
                className="h-11 px-4 rounded-xl bg-amber-500 text-sm font-extrabold text-stone-950 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                {t('projects.wizard.next_stage')}
              </button>
            </nav>
          </div>
        </div>
      )}

      {/* Root Layered Smart Import Workflow Host */}
      {isSmartImportOpen && rosterImportStage === 'CARRIER_RESOLUTION' && project && importBatch && smartImportPendingCarrierGroup && projectRelationshipContext && isSmartImportCarrierModalOpen && (<ContextualCanonicalCreation key={`Carrier:${project.projectId}:${renderedContext.generation}:${importBatch?.importBatchId}`} projectId={project.projectId} batch={importBatch!} group={smartImportPendingCarrierGroup!} context={projectRelationshipContext!} receipts={contextualReceipts} canMutate={authContext.role==='PROJECT_ADMIN'||authContext.role==='SUPER_ADMIN'} isCurrent={() => isRosterCurrent(renderedContext, project.projectId)} onClose={()=>{setIsSmartImportCarrierModalOpen(false);setSmartImportPendingCarrierGroup(null);}} onVerified={async(fresh,id,prerequisite,snapshot)=>{if(snapshot)applyCanonicalSnapshot(project.projectId,snapshot,renderedContext.generation);await applyCanonicalImportChoice(smartImportPendingCarrierGroup!,fresh,id,prerequisite);}}/>)}
      {isSmartImportOpen && rosterImportStage === 'MATERIAL_RESOLUTION' && project && importBatch && smartImportPendingMaterialGroup && projectRelationshipContext && isSmartImportMaterialModalOpen && (<ContextualCanonicalCreation key={`Material:${project.projectId}:${renderedContext.generation}:${importBatch?.importBatchId}`} projectId={project.projectId} batch={importBatch!} group={smartImportPendingMaterialGroup!} context={projectRelationshipContext!} receipts={contextualReceipts} canMutate={authContext.role==='PROJECT_ADMIN'||authContext.role==='SUPER_ADMIN'} isCurrent={() => isRosterCurrent(renderedContext, project.projectId)} onClose={()=>{setIsSmartImportMaterialModalOpen(false);setSmartImportPendingMaterialGroup(null);}} onVerified={async(fresh,id,prerequisite,snapshot)=>{if(snapshot)applyCanonicalSnapshot(project.projectId,snapshot,renderedContext.generation);if(smartImportPendingMaterialGroup?.normalizedSourceKey==='BATCH_MATERIAL')await confirmBatchMaterial(id);else await applyCanonicalImportChoice(smartImportPendingMaterialGroup!,fresh,id,prerequisite);}}/>)}
      {isSmartImportOpen && project && (
        <ImportOverlay level="WORKFLOW" label={t('projects.batch4.smart_roster_import')} className="bg-stone-950/90 md:p-8" onDismiss={() => void requestRosterCancellation()}>
          <div className="bg-stone-900 border border-stone-800 rounded-3xl max-w-5xl w-full min-w-0 mx-auto my-auto shadow-2xl p-3 sm:p-6 space-y-4 flex flex-col max-h-[92dvh] overflow-hidden">
            {/* Header & 4-Step Orientation Stepper */}
            <div className="max-h-[45dvh] space-y-3 overflow-y-auto shrink-0 pe-1">
              <div className="flex justify-between items-center border-b border-stone-800 pb-3">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-amber-500" />
                  <div>
                    <h3 className="font-black text-white text-base">{t('projects.batch4.smart_roster_import')}</h3>
                    <p className="text-xs text-stone-400">{t('projects.labels.smart_import_workflow')}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void requestRosterCancellation()}
                  aria-label={t('shared.actions.close')}
                  className="p-1.5 text-stone-400 hover:text-white hover:bg-stone-800 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {rosterConfirmation.dialog}
              {isProcessing && (
                <div role="status" aria-live="polite" className="flex items-center gap-2 p-3 rounded-xl bg-stone-900 border border-stone-800 text-stone-300 text-xs font-mono">
                  <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                  <span>{t('shared.status.loading')}</span>
                </div>
              )}
              {importError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-950/60 border border-rose-800/40 text-rose-300 text-xs break-words flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{importError}</span>
                </div>
              )}
              {smartImportCommitError && rosterImportStage !== 'FINAL_REVIEW' && rosterImportStage !== 'COMMIT_RESULT' && (
                <div role="alert" className="p-3 rounded-xl bg-rose-950/60 border border-rose-800/40 text-rose-300 text-xs break-words flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{/^[A-Z][A-Z0-9_]+$/.test(smartImportCommitError) ? t(intentIssueKey(smartImportCommitError)) : smartImportCommitError}</span>
                </div>
              )}
              {importSessionRecoveryError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-950/60 border border-rose-800/40 text-rose-300 text-xs space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <p className="font-sans text-rose-200">{importSessionRecoveryError}</p>
                  </div>
                  {rosterReconnectNeeded ? (
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={restoreRosterAfterReconnect}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-900/60 hover:bg-rose-800 text-rose-200 border border-rose-700/50 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      {t('shared.error_boundary.retry')}
                    </button>
                  ) : importSessionVersion < 0 ? (
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={restoreRosterAfterReconnect}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-900/60 hover:bg-rose-800 text-rose-200 border border-rose-700/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      {t('shared.error_boundary.retry')}
                    </button>
                  ) : (pendingRosterCheckpoint.current || pendingRosterRestore.current) ? (
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={retryRosterCheckpoint}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-900/60 hover:bg-rose-800 text-rose-200 border border-rose-700/50 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      {t('shared.error_boundary.retry')}
                    </button>
                  ) : rosterSelectedFile && rosterBuffer && rosterDiscoveryResult ? (
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={async () => { try { await acceptRosterSource(rosterSelectedFile,rosterBuffer,rosterDiscoveryResult); setRosterImportStage('MAPPING_APPROVAL'); } catch { /* Retry remains available. */ } }}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-900/60 hover:bg-rose-800 text-rose-200 border border-rose-700/50 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      {t('shared.error_boundary.retry')}
                    </button>
                  ) : null}
                </div>
              )}
              {durableSessionRef.current?.sourceType === 'GOOGLE_SHEETS' && !rosterSheetValues && !importBatch && !rosterRecoveryVisible && (
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={handleSyncRosterFromSheet}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-stone-850 hover:bg-stone-800 text-stone-200 border border-stone-700/60 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  {t('entityResolution.labels.refresh_data')}
                </button>
              )}
              {requiresRosterSourceReattach && (durableSessionRef.current?.schemaVersion !== 2 ? (
                <div role="status" className="p-3 rounded-xl bg-amber-950/60 border border-amber-800/40 text-amber-300 text-xs space-y-2">
                  <p className="font-sans text-amber-200">{t('projects.batch4.import_restore_invalid')}</p>
                  <button
                    type="button"
                    onClick={async () => { if(await handleCancelRosterImport()) {setIsSmartImportOpen(true);setRosterImportStage('SOURCE_DISCOVERY');} }}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-900/60 hover:bg-amber-800 text-amber-200 border border-amber-700/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    {t('entityResolution.labels.reset_new_file')}
                  </button>
                </div>
              ) : (
                <label className="block p-3 rounded-xl bg-amber-950/60 border border-amber-800/40 text-amber-300 text-xs space-y-1 cursor-pointer">
                  <span className="block font-sans text-amber-200 font-semibold">{t('entityResolution.messages.review_session_resumed')}</span>
                  <input
                    aria-label={t('entityResolution.labels.reattach_file')}
                    type="file"
                    accept=".csv,.xls,.xlsx"
                    onChange={e => { const file=e.target.files?.[0]; if(file) void processRosterFile(file); }}
                    className="block w-full text-xs text-stone-300 file:mr-2 file:py-1 file:px-2 file:rounded file:border file:border-stone-700 file:text-xs file:font-mono file:bg-stone-800 file:text-stone-200 hover:file:bg-stone-700 cursor-pointer"
                  />
                </label>
              ))}
              {/* C1 Layered Smart Import Stage Indicator Stepper (Orientation & Progress Indicator) */}
              <ol aria-label={t('ui3.import.steps')} className="grid grid-cols-4 gap-1.5 pb-3 border-b border-stone-800">
                {IMPORT_STEPS.map((step, idx) => {
                  const currentIdx = importStepIndex(rosterImportStage);
                  const isCurrent = idx === currentIdx;
                  const isDone = idx < currentIdx;
                  return (
                    <li
                      key={step.key}
                      aria-current={isCurrent?'step':undefined}
                      data-import-step={step.key}
                      className="flex min-w-0 flex-col items-center gap-1 text-center"
                    >
                      <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-black ${
                        isCurrent ? 'bg-amber-500 text-stone-950' : isDone ? 'bg-emerald-500/20 text-emerald-300' : 'bg-stone-800 text-stone-400'
                      }`}>
                        {isDone ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                      </span>
                      <span className={`text-xs font-bold leading-tight ${isCurrent ? 'text-amber-300' : isDone ? 'text-emerald-300' : 'text-stone-500'}`}>{t(`import.step.${step.key}`)}</span>
                    </li>
                  );
                })}
              </ol>
              <RosterJourneyStatus stage={rosterImportStage} discovering={isDiscoveringRoster||isImportingFile} processing={isProcessing} committing={isCommittingImport} recovering={rosterRecoveryVisible} awaiting={Boolean(pendingRosterCheckpoint.current||pendingRosterRestore.current)} blocked={Boolean(importError||smartImportCommitError||importSessionRecoveryError||rosterDiscoveryError)} receiptConfirmed={rosterExecution?.operation.state==='COMPLETED'||durableSessionRef.current?.lifecycleState==='COMMITTED'} sourceDetached={requiresRosterSourceReattach} sessionId={importSessionId}/>
            </div>

                        <input
                          type="file"
                          ref={fileInputRef}
                          disabled={isProcessing || isImportingFile || isDiscoveringRoster}
                          onChange={handleRosterFileChange}
                          accept=".csv,.xlsx,.xls"
                          className="hidden"
                        />
            {/* Stage Body - Exactly one stage active */}
            <div className="min-h-0 flex-1 overflow-y-auto ps-1 pe-1">
              {/* STAGE 1: SOURCE_DISCOVERY */}
              {rosterImportStage === 'SOURCE_DISCOVERY' && (
                <div className="space-y-6 py-4">
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={`border-2 border-dashed rounded-2xl p-8 text-center transition-all cursor-pointer flex flex-col items-center justify-center space-y-4 ${
                      isDragOver
                        ? 'border-amber-500 bg-amber-950/20'
                        : 'border-stone-750 hover:border-amber-500/50 bg-stone-950/50'
                    }`}
                    onClick={() => {if(!rosterOperations.busy)fileInputRef.current?.click();}}
                  >
                    <div className="w-16 h-16 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-500">
                      <UploadCloud className="w-8 h-8" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-bold text-stone-200 text-sm">{t('projects.batch4.drop_roster_file')}</h4>
                      <p className="text-stone-500 text-xs">{t('projects.batch4.roster_file_formats')}</p>
                    </div>
                    <button
                      type="button"
                      disabled={isDiscoveringRoster || isImportingFile}
                      className="px-5 py-2.5 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg disabled:opacity-50"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>{isDiscoveringRoster ? t('projects.batch4.discovering_file') : t('projects.batch4.choose_device_file')}</span>
                    </button>
                  </div>

                  {isDiscoveringRoster && (
                    <div className="p-4 bg-stone-950 border border-stone-800 rounded-xl text-center space-y-2">
                      <RefreshCw className="w-6 h-6 text-amber-500 animate-spin mx-auto" />
                      <p className="text-stone-300 text-xs font-semibold">{t('projects.batch4.discovering_columns')}</p>
                    </div>
                  )}

                  {rosterDiscoveryError && (
                    <div className="p-4 bg-rose-950/40 border border-rose-800 text-rose-300 rounded-xl text-xs flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
                      <span>{presentBatch4Message(rosterDiscoveryError, t)}</span>
                    </div>
                  )}
                </div>
              )}

              {/* STAGE 2: MAPPING_APPROVAL */}
              {rosterImportStage === 'MAPPING_APPROVAL' && rosterDiscoveryResult && (
                <div className="space-y-6">
                  {/* Sheet selection & Header row selector */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-stone-950 p-4 rounded-xl border border-stone-800 text-xs">
                    {rosterDiscoveryResult.availableSheets && rosterDiscoveryResult.availableSheets.length > 1 && (
                      <div className="space-y-1">
                        <label className="text-stone-400 font-bold block">{t('entityResolution.labels.worksheet')}</label>
                        <select
                          value={rosterSelectedSheet}
                          aria-label={t('entityResolution.labels.worksheet')}
                          disabled={isProcessing || isDiscoveringRoster}
                          onChange={(e) => handleRosterSheetChange(e.target.value)}
                          className="w-full bg-stone-900 border border-stone-800 text-white px-3 py-2 rounded-xl focus:outline-hidden font-bold"
                        >
                          {rosterDiscoveryResult.availableSheets.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="space-y-1">
                      <label className="text-stone-400 font-bold block">{t('projects.batch4.header_row_index')}</label>
                      <input
                        type="number"
                        min={0}
                        value={rosterHeaderRowIndex}
                        disabled={isProcessing || isDiscoveringRoster || durableSessionRef.current?.sourceType === 'GOOGLE_SHEETS'}
                        onChange={(e) => handleRosterHeaderRowIndexChange(parseInt(e.target.value, 10) || 0)}
                        className="w-full bg-stone-900 border border-stone-800 text-white px-3 py-2 rounded-xl focus:outline-hidden font-mono font-bold"
                      />
                    </div>
                  </div>

                  {/* Column mapping table */}
                  <div className="bg-stone-950 border border-stone-800 rounded-xl overflow-hidden">
                    <div className="p-3 border-b border-stone-800 flex justify-between items-center">
                      <span className="font-bold text-stone-300 text-xs">{t('projects.batch4.map_canonical_columns')}</span>
                      <span className="text-[10px] text-stone-500 font-mono">
                        {Object.keys(rosterCustomMappings).length} {t('projects.batch4.discovered_columns')}
                      </span>
                    </div>
                    <div className="overflow-x-auto max-h-[300px]">
                      <table className="w-full text-start text-xs">
                        <thead className="bg-stone-900/80 sticky top-0 border-b border-stone-800 text-stone-400 font-bold">
                          <tr>
                            <th className="p-2.5">{t('projects.batch4.source_column_name')}</th>
                            <th className="p-2.5">{t('projects.batch4.matched_canonical_field')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-850">
                          {(rosterDiscoveryResult.detectedHeaders || []).map((header) => (
                            <tr key={header} className="hover:bg-stone-900/40">
                              <td className="p-2.5 font-semibold text-stone-200">{rosterDiscoveryResult.sourceColumns?.find(c => c.key === header)?.label || header}<small className="block font-mono text-stone-500">{header}</small></td>
                              <td className="p-2.5">
                                <select
                                  value={rosterCustomMappings[header] || 'unmapped'}
                                  aria-label={`${t('projects.batch4.matched_canonical_field')}: ${rosterDiscoveryResult.sourceColumns?.find(c=>c.key===header)?.label||header}`}
                                  disabled={isProcessing || isDiscoveringRoster}
                                  onChange={(e) => handleRosterMappingChange(header, e.target.value as any)}
                                  className="w-full bg-stone-900 border border-stone-800 text-amber-400 px-3 py-1.5 rounded-lg text-xs font-bold focus:outline-hidden"
                                >
                                  {ROSTER_CANONICAL_FIELD_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {batch4FieldLabel(t, opt.value, opt.labelAr)} ({opt.value})
                                    </option>
                                  ))}
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {importError && (
                    <div className="p-3 bg-rose-950/40 border border-rose-800 text-rose-300 rounded-xl text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{presentBatch4Message(importError, t)}</span>
                    </div>
                  )}

                  {(rosterMappingIssue || rosterDiscoveryError) && <p role="alert" className="text-xs text-rose-300">{rosterDiscoveryError || t(rosterErrorKey(new RosterSourceError(rosterMappingIssue!)))}</p>}
                  {/* Mapping Approval Actions */}
                  <div className="flex justify-between items-center pt-2 border-t border-stone-800">
                    <button
                      type="button"
                      onClick={() => void requestRosterCancellation()}
                      className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-xl text-xs font-bold"
                    >
                      {t('projects.batch4.cancel_reset')}
                    </button>
                    <button
                      type="button"
                      onClick={handleApproveRosterMappingAndStartPipeline}
                      disabled={isProcessing || isImportingFile || isDiscoveringRoster || Boolean(rosterMappingIssue)}
                      className="px-6 py-2.5 bg-amber-600 hover:bg-amber-500 text-white font-black rounded-xl text-xs flex items-center gap-2 shadow-lg disabled:opacity-50"
                    >
                      {isProcessing ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>{t('projects.batch4.analyzing_roster')}</span>
                        </>
                      ) : (
                        <>
                          <span>{t('projects.labels.approve_mapping_analyze_log')}</span>
                          <ArrowLeft className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {importBatch&&['DRIVER_TRUCK_RESOLUTION','FINAL_REVIEW'].includes(rosterImportStage)&&!materialRowsReady(importBatch)&&<div role="alert" className="rounded-xl border border-amber-600 p-3"><p>{t(needsBatchMaterial(importBatch)?'import.material.missing':'projects.batch4.material_rows_pending')}</p><button disabled={isProcessing} type="button" onClick={handleSmartImportContinueToMaterials}>{t('entityResolution.labels.continue_material_review')}</button></div>}

              {/* STAGE 3: CARRIER_RESOLUTION */}
              {importBatch && rosterImportStage === 'CARRIER_RESOLUTION' && (
                <div>
                  {/* C2: True Carrier-Only Resolution Layer */}
                  {/* Only Carrier review groups are resolved here before future layers. */}
                  <RosterBulkApproval items={bulkReviewBatch.current===importBatch?bulkRosterReview:null} onDiscover={discoverBulkRoster} onApprove={approveBulkRoster} busy={isProcessing}/>
                  <RosterCarrierResolutionLayer key={`${importBatch.importBatchId}:${renderedRosterGeneration}`} beginCommand={beginRosterInteraction} receipts={contextualReceipts} canonicalContext={projectRelationshipContext?.importResolution ? projectRelationshipContext : undefined}
                    onCanonicalVerified={applyCanonicalImportChoiceNow} onCanonicalSelect={selectCanonicalImportChoice} canManageParticipation={authContext.role==='SUPER_ADMIN'||authContext.role==='PROJECT_ADMIN'} isCurrent={() => isRosterCurrent(renderedContext, project.projectId)}
                    importBatch={importBatch}
                    projectCarriers={carriers}
                    onAcceptCandidate={handleSmartImportCarrierAcceptCandidate}
                    onSelectAlternate={handleSmartImportCarrierSelectAlternate}
                    onCreateCarrier={(group) => {
                      setSmartImportPendingCarrierGroup(group);
                      setIsSmartImportCarrierModalOpen(true);
                    }}
                    onContinueToMaterials={handleSmartImportContinueToMaterials}
                    onCancelImport={handleCancelRosterImport}
                    isProcessing={isProcessing}
                    embeddedInWorkflowHost={true}
                  />
                </div>
              )}

              {/* STAGE 4: MATERIAL_RESOLUTION */}
              {importBatch && rosterImportStage === 'MATERIAL_RESOLUTION' && (
                <div>
                  {needsBatchMaterial(importBatch)&&<ImportMaterialSelection key={`${importBatch.importBatchId}:${renderedRosterGeneration}`} projectId={project.projectId} materials={projectRelationshipContext?.importResolution?.entities||[]} busy={isProcessing} isCurrent={()=>isRosterCurrent(renderedContext,project.projectId)} onConfirm={confirmBatchMaterial} onCreate={()=>{setSmartImportPendingMaterialGroup({entityType:'material',normalizedSourceKey:'BATCH_MATERIAL',sourceValue:'',rowNumbers:importBatch.rows.filter(r=>r.status!=='REJECTED').map(r=>r.rowNumber),sourceRows:[],occurrenceCount:importBatch.rows.length,status:'UNRESOLVED',candidates:[]});setIsSmartImportMaterialModalOpen(true);}}/>}
                  <RosterBulkApproval items={bulkReviewBatch.current===importBatch?bulkRosterReview:null} onDiscover={discoverBulkRoster} onApprove={approveBulkRoster} busy={isProcessing}/>
                  <RosterMaterialResolutionLayer key={`${importBatch.importBatchId}:${renderedRosterGeneration}`} beginCommand={beginRosterInteraction} receipts={contextualReceipts} canonicalContext={projectRelationshipContext?.importResolution ? projectRelationshipContext : undefined}
                    onCanonicalVerified={applyCanonicalImportChoiceNow} onCanonicalSelect={selectCanonicalImportChoice} canManageParticipation={authContext.role==='SUPER_ADMIN'||authContext.role==='PROJECT_ADMIN'} isCurrent={() => isRosterCurrent(renderedContext, project.projectId)}
                    importBatch={importBatch}
                    projectMaterials={materials}
                    onAcceptCandidate={handleSmartImportMaterialAcceptCandidate}
                    onSelectAlternate={handleSmartImportMaterialSelectAlternate}
                    onCreateMaterial={(group) => {
                      setSmartImportPendingMaterialGroup(group);
                      setIsSmartImportMaterialModalOpen(true);
                    }}
                    onContinueToDriverTruck={handleSmartImportContinueToDriverTruck}
                    onCancelImport={handleCancelRosterImport}
                    isProcessing={isProcessing}
                    embeddedInWorkflowHost={true}
                  />
                </div>
              )}

              {/* STAGE 5: DRIVER_TRUCK_RESOLUTION */}
              {importBatch && rosterImportStage === 'DRIVER_TRUCK_RESOLUTION' && (
                <div>
                  <RosterBulkApproval items={bulkReviewBatch.current===importBatch?bulkRosterReview:null} onDiscover={discoverBulkRoster} onApprove={approveBulkRoster} busy={isProcessing}/>
                  <RosterDriverTruckResolutionLayer key={`${importBatch.importBatchId}:${renderedRosterGeneration}`} beginCommand={beginRosterInteraction} receipts={contextualReceipts} canonicalContext={projectRelationshipContext?.importResolution ? projectRelationshipContext : undefined}
                    onCanonicalVerified={applyCanonicalImportChoiceNow} onCanonicalSelect={selectCanonicalImportChoice} canManageParticipation={authContext.role==='SUPER_ADMIN'||authContext.role==='PROJECT_ADMIN'} isCurrent={() => isRosterCurrent(renderedContext, project.projectId)}
                    importBatch={importBatch}
                    projectDrivers={projectRelationshipContext?.knownDrivers || []}
                    projectTrucks={projectRelationshipContext?.knownTrucks || []}
                    onAcceptCandidate={handleSmartImportDriverTruckAcceptCandidate}
                    onSelectAlternate={handleSmartImportDriverTruckSelectAlternate}
                    onCreateDriver={handleSmartImportDriverCreate}
                    onCreateTruck={handleSmartImportTruckCreate}
                    driverConvergenceError={driverConvergenceError ? presentBatch4Message(driverConvergenceError, t) : null}
                    truckConvergenceError={truckConvergenceError ? presentBatch4Message(truckConvergenceError, t) : null}
                    onRetryDriverConvergence={handleRetryDriverConvergence}
                    onRetryTruckConvergence={handleRetryTruckConvergence}
                    onContinueToFinalReview={handleSmartImportContinueToFinalReview}
                    onCancelImport={handleCancelRosterImport}
                    isProcessing={isProcessing}
                    embeddedInWorkflowHost={true}
                  />
                </div>
              )}

              {importBatch && rosterImportStage === 'DRIVER_TRUCK_RESOLUTION' && semanticRosterIntent && semanticRosterIntent.blockers.length > 0 && <div role="alert" className="p-3 text-rose-400">{semanticRosterIntent.blockers.map((b,i) => <p key={i}>{t(intentIssueKey(b.code))} · {t('intent.rows')}: {b.rowNumbers.join(', ')}</p>)}</div>}
              {importBatch && rosterImportStage === 'DRIVER_TRUCK_RESOLUTION' && semanticRosterIntent?.warnings.length ? <label className="flex gap-2 p-3 text-amber-500"><input type="checkbox" checked={Boolean(importBatch.warningConfirmation?.confirmed)} disabled={isProcessing} onChange={e => setImportBatch({...importBatch, warningConfirmation:e.target.checked ? {confirmed:true, confirmedBy:authContext.userId, confirmedAt:new Date().toISOString()} : undefined})}/>{t('entityResolution.labels.accept_warning_records')}</label> : null}
              {/* STAGE 6: FINAL_REVIEW */}
              {!rosterRecoveryVisible && importBatch && importBatch.projectId === project?.projectId && rosterImportStage === 'FINAL_REVIEW' && (
                <div>
                  {semanticRosterIntent ? <>
                    <RosterSemanticReview key={project?.projectId} intent={semanticRosterIntent} onAccept={handleAcceptCanonicalIntent} onBack={handleFinalReviewBack} busy={isProcessing || isCommittingImport} error={smartImportCommitError}/>
                    {importBatch.metadata?.reviewedCanonicalIntent?.acceptedSignature === semanticRosterIntent.signature && <>
                      <p role="status" className="p-3 text-emerald-500">{t('intent.ready')}</p>
                      <button type="button" disabled={isProcessing || isCommittingImport || importSessionVersion < 1} onClick={() => void handleSmartImportCommit()} className="rounded-xl bg-emerald-600 px-4 py-2 disabled:opacity-40">{t(isCommittingImport ? 'entityResolution.labels.committing_import' : 'entityResolution.labels.approve_commit_import')}</button>
                    </>}
                  </> : <RosterFinalReviewLayer
                    importBatch={importBatch}
                    onCommit={handleSmartImportCommit}
                    isCommitting={isCommittingImport}
                    commitError={smartImportCommitError}
                    onClose={handleFinalReviewBack}
                    embeddedInWorkflowHost={true}
                  />}
                </div>
              )}

              {rosterRecoveryVisible && (
                <section aria-label={t('import.recovery.title')} className="space-y-4 rounded-2xl border border-stone-800 bg-stone-900/90 p-5 shadow-2xl backdrop-blur-md">
                  <div className="flex items-center justify-between gap-3 border-b border-stone-800 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                        <RotateCcw className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-bold text-white tracking-wide">{t('import.recovery.title')}</h3>
                    </div>
                    <span role="status" className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-stone-800 text-stone-300 border border-stone-700/60">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                      {t(`import.recovery.${rosterExecution?.operation.state || (durableSessionRef.current?.lifecycleState === 'COMMITTED' ? 'COMPLETED' : 'CANCELLED')}`)}
                    </span>
                  </div>

                  {rosterExecution && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="p-3 rounded-xl bg-stone-950/70 border border-stone-800">
                          <p className="text-[11px] font-mono text-stone-400 uppercase tracking-wider">{t('import.recovery.completed')}</p>
                          <p className="text-lg font-mono font-bold text-emerald-400 mt-1">
                            {rosterExecution.operation.completedConsequences} <span className="text-xs text-stone-500">/ {rosterExecution.operation.consequenceCount}</span>
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-stone-950/70 border border-stone-800">
                          <p className="text-[11px] font-mono text-stone-400 uppercase tracking-wider">{t('import.recovery.remaining')}</p>
                          <p className="text-lg font-mono font-bold text-amber-400 mt-1">
                            {rosterExecution.operation.consequenceCount - rosterExecution.operation.completedConsequences}
                          </p>
                        </div>
                      </div>

                      {rosterExecution.completed.flatMap(r => r.consequences).length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-xs font-semibold text-stone-400">{t('import.recovery.completed')}</p>
                          <ul aria-label={t('import.recovery.completed')} className="max-h-32 overflow-y-auto space-y-1 p-2.5 rounded-xl bg-stone-950/90 border border-stone-850 font-mono text-xs text-stone-300">
                            {rosterExecution.completed.flatMap(r => r.consequences).map(c => (
                              <li key={c.id} className="flex items-center gap-1.5 py-0.5 text-emerald-300/90">
                                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                <span className="truncate">{c.subject}{c.target ? ` → ${c.target}` : ''}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {rosterExecution.remaining.flatMap(r => r.consequences).length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-xs font-semibold text-stone-400">{t('import.recovery.remaining')}</p>
                          <ul aria-label={t('import.recovery.remaining')} className="max-h-32 overflow-y-auto space-y-1 p-2.5 rounded-xl bg-stone-950/90 border border-stone-850 font-mono text-xs text-stone-300">
                            {rosterExecution.remaining.flatMap(r => r.consequences).map(c => (
                              <li key={c.id} className="flex items-center gap-1.5 py-0.5 text-amber-300/90">
                                <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span className="truncate">{c.subject}{c.target ? ` → ${c.target}` : ''}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        {rosterExecution.retryAllowed && !rosterExecution.reviewRequired && (
                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={() => void requestRosterExecution('retry')}
                            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-stone-950 shadow-sm transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                          >
                            {t('shared.error_boundary.retry')}
                          </button>
                        )}
                        {!['COMPLETED','CANCELLED'].includes(rosterExecution.operation.state) && (
                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={() => void requestRosterExecution('cancel')}
                            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-stone-800 hover:bg-stone-750 text-rose-300 border border-rose-900/40 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                          >
                            {t('entityResolution.labels.cancel_import')}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => void requestRosterExecution('status')}
                          className="px-3.5 py-2 rounded-xl text-xs font-bold bg-stone-800 hover:bg-stone-750 text-stone-200 border border-stone-700/60 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                        >
                          {t('entityResolution.labels.refresh_data')}
                        </button>
                        {rosterExecution.operation.state === 'COMPLETED' && (
                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={() => void requestRosterExecution('refresh')}
                            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-stone-800 hover:bg-stone-750 text-stone-200 border border-stone-700/60 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                          >
                            {t('setup.retry')}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {smartImportCommitError && (
                    <div role="alert" className="p-3 rounded-xl bg-rose-950/60 border border-rose-800/40 text-rose-300 text-xs flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{/^[A-Z][A-Z0-9_]+$/.test(smartImportCommitError) ? t(intentIssueKey(smartImportCommitError)) : smartImportCommitError}</span>
                    </div>
                  )}
                  {projectDataLoadError && (
                    <div role="alert" className="p-3 rounded-xl bg-rose-950/60 border border-rose-800/40 text-rose-300 text-xs flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{projectDataLoadError}</span>
                    </div>
                  )}

                  <div className="pt-2 border-t border-stone-800 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        if (['COMPLETED','CANCELLED'].includes(rosterExecution?.operation.state || '') || ['COMMITTED','CANCELLED'].includes(durableSessionRef.current?.lifecycleState || '')) handleResetRosterImport();
                        setIsSmartImportOpen(false);
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-stone-950 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    >
                      {t(['COMPLETED','CANCELLED'].includes(rosterExecution?.operation.state||'')||['COMMITTED','CANCELLED'].includes(durableSessionRef.current?.lifecycleState||'')?'entityResolution.labels.finish_import':'ui3.inspect_original')}
                    </button>
                  </div>
                </section>
              )}
              {/* STAGE 7: COMMIT_RESULT */}
              {importBatch && !rosterRecoveryVisible && rosterImportStage === 'COMMIT_RESULT' && (
                <div>
                  <RosterCommitResultLayer
                    importBatch={importBatch}
                    commitResult={smartImportCommitResult!}
                    onClose={() => { if (durableSessionRef.current?.lifecycleState === 'COMMITTED') setIsSmartImportOpen(false); }}
                    onFinish={async () => {
                      const requestContext = renderedContext;
                      if (!projectContext.isCurrent(requestContext, editingProjectId)) return;

                      if (durableSessionRef.current?.lifecycleState !== 'COMMITTED') { setSmartImportCommitError(t('projects.messages.checkpoint_full_failure')); return; }
                      handleResetRosterImport();
                      setIsSmartImportOpen(false);
                    }}
                    embeddedInWorkflowHost={true}
                  />
                </div>
              )}
            </div>
          </div>
        </ImportOverlay>
      )}
    </div>
  );
};
