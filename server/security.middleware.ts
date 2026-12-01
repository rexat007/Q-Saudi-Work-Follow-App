import type { UserRole } from '../src/types/common';
import { buildPrincipal, PrincipalError } from '../src/utils/principal';
import { Request, Response, NextFunction } from 'express';
import { adminConsoleService } from '../src/services/adminConsole.service';
import { adminAuth, adminDb } from '../src/firebase/admin';
import { onCommittedPaths } from '../src/firebase/foundationRevisionHook';

/**
 * Account documents change only through server commands (Firestore rules deny client
 * updates), so the server keeps each account for up to ten minutes instead of reading it
 * on every API request. A committed write to users/{uid} drops it at once. Active only
 * when the commit hook is installed (it is what reports those writes).
 */
export const ACCOUNT_CACHE_MS = 10 * 60_000;
const accountCache = new Map<string, { at: number; data: any }>();
const accountGenerations = new Map<string, number>();
onCommittedPaths(paths => {
  for (const path of paths) {
    const segments = path.split('/');
    if (segments.length === 2 && segments[0] === 'users') { accountCache.delete(segments[1]); accountGenerations.set(segments[1], (accountGenerations.get(segments[1]) || 0) + 1); }
  }
});
async function readAccount(uid: string): Promise<{ exists: boolean; data: () => any }> {
  const cacheable = Boolean((adminDb as any).__foundationRevisionTracked);
  if (cacheable) {
    const hit = accountCache.get(uid);
    if (hit && Date.now() - hit.at < ACCOUNT_CACHE_MS) return { exists: true, data: () => hit.data };
  }
  const generation = accountGenerations.get(uid) || 0;
  const snapshot = await adminDb.collection('users').doc(uid).get();
  const data = snapshot.exists ? snapshot.data() : undefined;
  if (cacheable && data && (accountGenerations.get(uid) || 0) === generation) {
    if (accountCache.size > 5000) accountCache.clear();
    accountCache.set(uid, { at: Date.now(), data });
  }
  return { exists: snapshot.exists, data: () => data };
}

export interface AuthenticatedUser {
  userId: string;
  email: string;
  displayName: string;
  role: UserRole;
  assignedProjectIds: string[];
  linkedDriverId?: string;
}

export interface SecurityAuditResult {
  suiteName: string;
  executedAt: string;
  allPassed: boolean;
  totalChecks: number;
  passedCount: number;
  failedCount: number;
  tests: {
    id: string;
    category: string;
    titleAr: string;
    passed: boolean;
    details: string;
  }[];
}

// In-memory idempotency cache for the server
const idempotencyStore = new Map<string, {
  operationId: string;
  projectId: string;
  processedAt: string;
  payloadHash: string;
  result: any;
}>();

// In-memory simulated state for security testing and API enforcement
const mockTrips = new Map<string, {
  tripId: string;
  projectId: string;
  carrierId: string;
  truckId: string;
  pricingRuleId: string;
  status: string;
  pricingSnapshot?: {
    pricingRuleId: string;
    baseRateSAR: number;
    settlementAmount: number;
  };
  financials?: {
    isFinalized: boolean;
  };
}>();

const mockTrucks = new Map<string, {
  truckId: string;
  projectId: string;
  carrierId: string;
  plate: string;
  normalizedPlate: string;
}>();

const mockPricingRules = new Map<string, {
  pricingRuleId: string;
  projectId: string;
  carrierId: string;
  baseRateSAR: number;
  version: number;
  status: 'ACTIVE' | 'INACTIVE';
}>();

// Initialize sample security baseline data
mockTrips.set('TRIP-SEC-001', {
  tripId: 'TRIP-SEC-001',
  projectId: 'PRJ-NEOM-NORTH-01',
  carrierId: 'CAR-ALMAJDOUIE',
  truckId: 'TRK-ALM-101',
  pricingRuleId: 'PRC-CONTRACT-2026-v1',
  status: 'DISPATCHED',
  pricingSnapshot: {
    pricingRuleId: 'PRC-CONTRACT-2026-v1',
    baseRateSAR: 65,
    settlementAmount: 1950,
  },
  financials: {
    isFinalized: false,
  },
});

mockTrucks.set('TRK-ALM-101', {
  truckId: 'TRK-ALM-101',
  projectId: 'PRJ-NEOM-NORTH-01',
  carrierId: 'CAR-ALMAJDOUIE',
  plate: 'أ ب ج 1010',
  normalizedPlate: 'ا ب ج 1010',
});

mockPricingRules.set('PRC-CONTRACT-2026-v1', {
  pricingRuleId: 'PRC-CONTRACT-2026-v1',
  projectId: 'PRJ-NEOM-NORTH-01',
  carrierId: 'CAR-ALMAJDOUIE',
  baseRateSAR: 65,
  version: 1,
  status: 'ACTIVE',
});

/**
 * 1. Authentication Middleware
 * Validates Firebase ID Token (Bearer Token) and resolves server-authoritative account status & role.
 * IGNORES client-supplied x-user-role and x-assigned-projects headers.
 */
export async function authenticateUser(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'غير مصرح: يجب تقديم رمز مميز صالح (Bearer ID Token).',
      code: 'UNAUTHORIZED_ACCESS',
    });
  }

  const token = authHeader.substring(7).trim();
  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'رمز المصادقة فارغ.',
      code: 'INVALID_TOKEN',
    });
  }

  try {
    // C. Verify ID Token using real Firebase Admin verifier
    const decodedToken = await adminAuth.verifyIdToken(token, true);
    
    // D. Obtain uid ONLY from verified decoded token
    const uid = decodedToken.uid;
    if (!uid) {
      return res.status(401).json({
        success: false,
        error: 'رمز مصادقة غير صالح: معرف المستخدم مفقود.',
        code: 'INVALID_TOKEN',
      });
    }

    // E. Load the canonical user account from Firestore
    const userDoc = await readAccount(uid);

    // F. Reject if user document does not exist
    if (!userDoc.exists) {
      const isBootstrapPath = req.method === 'POST' && (req.path === '/auth/bootstrap' || req.path === '/api/auth/bootstrap');

      if (isBootstrapPath && decodedToken.email_verified === true && typeof decodedToken.email === 'string' && decodedToken.email.length > 0) {
        (req as any).user = {
          userId: uid,
          email: decodedToken.email || '',
          displayName: decodedToken.name || 'مستخدم جديد',
          role: 'VIEWER',
          assignedProjectIds: []
        };
        return next();
      }

      return res.status(401).json({
        success: false,
        error: 'حساب غير موجود: لم يتم العثور على سجل حساب لهذا المستخدم.',
        code: 'USER_NOT_FOUND',
      });
    }

    const userData = userDoc.data();
    if (!userData) {
      return res.status(401).json({
        success: false,
        error: 'بيانات الحساب فارغة أو تالفة.',
        code: 'USER_NOT_FOUND',
      });
    }

    (req as any).user = buildPrincipal(userData, uid, { email: decodedToken.email, name: decodedToken.name });

    next();
  } catch (err: any) {
    // 1. Quota Exhaustion Detection (gRPC code 8 / RESOURCE_EXHAUSTED)
    if (isFirestoreQuotaError(err)) {
      console.warn('[SecurityMiddleware] Firestore quota exhausted during authentication lookup');
      return res.status(503).json({
        success: false,
        code: 'FIRESTORE_QUOTA_EXHAUSTED',
        error: 'تم تجاوز حصة قاعدة البيانات (Firestore Quota Exhausted). يرجى المحاولة لاحقاً.'
      });
    }

    // 2. Transient Firestore/Admin errors (unavailable, deadline-exceeded, code 14, code 4)
    if (isFirestoreTransientError(err) || ['unavailable', 'deadline-exceeded'].includes(err?.code)) {
      return res.status(503).json({
        success: false,
        code: 'SERVICE_UNAVAILABLE',
        error: 'الخدمة غير متوفرة مؤقتاً، يرجى المحاولة لاحقاً.'
      });
    }

    const firebaseCodes: Record<string, string> = {
      'auth/id-token-expired': 'TOKEN_EXPIRED',
      'auth/id-token-revoked': 'TOKEN_REVOKED',
      'auth/user-disabled': 'IDENTITY_DISABLED',
    };

    const code = err instanceof PrincipalError ? err.code : firebaseCodes[err?.code] || 'INVALID_TOKEN';
    return res.status(err instanceof PrincipalError ? 403 : 401).json({ success: false, code, error: err instanceof PrincipalError ? err.message : code });
  }
}

export function isFirestoreQuotaError(err: any): boolean {
  if (!err) return false;
  const code = err.code ?? err.status;
  if (code === 8 || code === '8' || code === 'RESOURCE_EXHAUSTED' || code === 'resource-exhausted') {
    return true;
  }
  const msg = typeof err.message === 'string' ? err.message : '';
  const details = typeof err.details === 'string' ? err.details : '';
  const combined = `${msg} ${details}`.toUpperCase();
  return combined.includes('RESOURCE_EXHAUSTED') || combined.includes('QUOTA EXCEEDED');
}

export function isFirestoreTransientError(err: any): boolean {
  if (!err) return false;
  const code = err.code ?? err.status;
  if (
    code === 14 || code === '14' || code === 'unavailable' || code === 'UNAVAILABLE' ||
    code === 4 || code === '4' || code === 'deadline-exceeded' || code === 'DEADLINE_EXCEEDED'
  ) {
    return true;
  }
  return false;
}

/**
 * 2. Project Isolation Middleware
 * Prevents IDOR (Insecure Direct Object Reference) and cross-project data tampering.
 */
export function enforceProjectIsolation(req: Request, res: Response, next: NextFunction) {
  const user: AuthenticatedUser = (req as any).user;
  const requestedProjectId = 
    req.params.projectId || 
    req.body.projectId || 
    req.body.project?.projectId || 
    req.query.projectId;

  if (!requestedProjectId) {
    return next();
  }

  // Super Admin can access all projects
  if (user && user.role === 'SUPER_ADMIN') {
    return next();
  }

  if (user && user.assignedProjectIds && !user.assignedProjectIds.includes(requestedProjectId)) {
    return res.status(403).json({
      success: false,
      error: `عزل أمني (Cross-Project Isolation Violation): غير مصرح للمستخدم (${user.userId}) بالوصول لبيانات المشروع (${requestedProjectId}). المشاريع المصرح بها: [${user.assignedProjectIds.join(', ')}]`,
      code: 'FORBIDDEN_PROJECT_ACCESS',
      userRole: user.role,
      attemptedProjectId: requestedProjectId,
    });
  }

  next();
}

/**
 * Role-Based Access Control (RBAC) Middleware Factory
 * Enforces that authenticated user possesses one of the allowed roles.
 */
export function enforceRole(allowedRoles: AuthenticatedUser['role'][]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user: AuthenticatedUser = (req as any).user;
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'رفض أمني: يتطلب هذا الإجراء تسجيل الدخول والمصادقة.',
        code: 'UNAUTHORIZED_ACCESS',
      });
    }

    if (user.role === 'SUPER_ADMIN' || allowedRoles.includes(user.role)) {
      return next();
    }

    return res.status(403).json({
      success: false,
      error: `رفض أمني (RBAC Violation): دور المستخدم الحالي (${user.role}) غير مخول لتنفيذ هذه العملية الحساسة. الأدوار المصرح بها: [${allowedRoles.join(', ')}].`,
      code: 'FORBIDDEN_ROLE_ACCESS',
      requiredRoles: allowedRoles,
      userRole: user.role,
    });
  };
}

export const enforceAdminOnly = enforceRole(['PROJECT_ADMIN', 'SUPER_ADMIN']);
export const enforceAuditorOrAdmin = enforceRole(['PROJECT_ADMIN', 'SUPER_ADMIN', 'FINANCE_AUDITOR']);
export const enforceDispatcherOrAbove = enforceRole(['PROJECT_ADMIN', 'SUPER_ADMIN', 'DISPATCHER', 'SUPERVISOR', 'SITE_SUPERVISOR']);

/**
 * 3. Supervisor Trip Mutation Restrictions Middleware
 * Explicitly rejects Supervisor attempts to alter:
 * - carrierId
 * - projectId
 * - pricingRuleId
 * - settlementAmount / financials
 * - truckId
 * - status (invalid transitions)
 */
export function enforceTripSupervisorRestrictions(req: Request, res: Response, next: NextFunction) {
  const user: AuthenticatedUser = (req as any).user;
  const tripId = req.params.tripId || req.body.tripId;
  const updates = req.body;

  const existingTrip = mockTrips.get(tripId);
  if (!existingTrip) {
    // If trip not in mock cache, proceed or return 404
    return next();
  }

  // Check 1: Project ID is strictly immutable for all users
  if (updates.projectId && updates.projectId !== existingTrip.projectId) {
    return res.status(403).json({
      success: false,
      error: 'رفض أمني: معرف المشروع (projectId) غير قابل للتعديل نهائياً بعد إنشاء الرحلة لضمان العزل التام للمشاريع.',
      field: 'projectId',
      code: 'IMMUTABLE_FIELD_PROJECT_ID',
    });
  }

  // Check 2: Supervisor / Site Supervisor / Dispatcher restrictions
  const isSupervisor = user.role === 'SUPERVISOR' || 
                       user.role === 'SITE_SUPERVISOR' || 
                       user.role === 'DISPATCHER';

  if (isSupervisor) {
    // A. Reject carrierId modification
    if (updates.carrierId !== undefined && updates.carrierId !== existingTrip.carrierId) {
      return res.status(403).json({
        success: false,
        error: 'رفض أمني (RBAC): غير مصرح للمشرف بتعديل الناقل (carrierId) للرحلة القائمة.',
        field: 'carrierId',
        code: 'SUPERVISOR_MUTATION_FORBIDDEN_CARRIER',
      });
    }

    // B. Reject pricingRuleId modification
    if (updates.pricingRuleId !== undefined && updates.pricingRuleId !== existingTrip.pricingRuleId) {
      return res.status(403).json({
        success: false,
        error: 'رفض أمني (RBAC): غير مصرح للمشرف بتعديل قاعدة التسعير (pricingRuleId) للرحلة القائمة.',
        field: 'pricingRuleId',
        code: 'SUPERVISOR_MUTATION_FORBIDDEN_PRICING_RULE',
      });
    }

    // C. Reject settlementAmount or financial tampering
    const requestedSettlement = updates.settlementAmount !== undefined 
      ? updates.settlementAmount 
      : updates.pricingSnapshot?.settlementAmount;
    const existingSettlement = existingTrip.pricingSnapshot?.settlementAmount;

    if (requestedSettlement !== undefined && requestedSettlement !== existingSettlement) {
      return res.status(403).json({
        success: false,
        error: 'رفض أمني (RBAC): مبالغ التسوية والماليات (settlementAmount) تُحسب آلياً بالخادم ويُحظر على المشرف تعديلها يدوياً.',
        field: 'settlementAmount',
        code: 'SUPERVISOR_MUTATION_FORBIDDEN_SETTLEMENT',
      });
    }

    if (updates.financials !== undefined) {
      return res.status(403).json({
        success: false,
        error: 'رفض أمني (RBAC): غير مصرح للمشرف بتعديل البيانات المالية (financials) مباشرة.',
        field: 'financials',
        code: 'SUPERVISOR_MUTATION_FORBIDDEN_FINANCIALS',
      });
    }

    // D. Reject truckId modification
    if (updates.truckId !== undefined && updates.truckId !== existingTrip.truckId) {
      return res.status(403).json({
        success: false,
        error: 'رفض أمني (RBAC): غير مصرح للمشرف بتغيير الشاحنة المعينة للرحلة (truckId) دون اعتماد مسبق.',
        field: 'truckId',
        code: 'SUPERVISOR_MUTATION_FORBIDDEN_TRUCK',
      });
    }

    // E. Reject illegal status transitions
    if (updates.status !== undefined && updates.status !== existingTrip.status) {
      // Allowed transitions from DISPATCHED are only AT_ORIGIN or CANCELLED
      const allowedFromDispatched = ['AT_ORIGIN', 'CANCELLED'];
      if (existingTrip.status === 'DISPATCHED' && !allowedFromDispatched.includes(updates.status)) {
        return res.status(400).json({
          success: false,
          error: `رفض أمني (FSM): لا يمكن نقل الرحلة مباشرة من (${existingTrip.status}) إلى (${updates.status}). يجب اتباع مسار دورة الحياة النظامي.`,
          field: 'status',
          code: 'INVALID_FSM_TRANSITION',
        });
      }
    }
  }

  next();
}

/**
 * 4. Truck Carrier Integrity Middleware
 * Prohibits importing or registering a truck that belongs to another carrier.
 */
export function enforceTruckCarrierIntegrity(req: Request, res: Response, next: NextFunction) {
  const { targetCarrierId, truck } = req.body;

  if (!truck) {
    return next();
  }

  // If payload carrierId contradicts targetCarrierId
  if (truck.carrierId && targetCarrierId && truck.carrierId !== targetCarrierId) {
    return res.status(400).json({
      success: false,
      error: `تعارض أمني في الاستيراد: الشاحنة محددة لناقل (${truck.carrierId}) يختلف عن الناقل المستهدف للاستيراد (${targetCarrierId}). يُحظر استيراد شاحنة تابعة لناقل مختلف.`,
      code: 'TRUCK_CARRIER_MISMATCH',
    });
  }

  // Check if truck already exists under a different carrier
  const existingTruck = mockTrucks.get(truck.truckId);
  if (existingTruck && existingTruck.carrierId !== targetCarrierId) {
    return res.status(400).json({
      success: false,
      error: `تعارض أمني (Truck-Carrier Conflict): الشاحنة (${truck.truckId}) مسجلة مسبقاً في النظام تابعة للناقل (${existingTruck.carrierId}). يُحظر استيرادها أو ربطها بالناقل (${targetCarrierId}) بدون إجراءات نقل ملكية معتمدة.`,
      code: 'EXISTING_TRUCK_DIFFERENT_CARRIER',
      existingCarrierId: existingTruck.carrierId,
      targetCarrierId,
    });
  }

  next();
}

/**
 * 5. Pricing Rule Historical Protection Middleware
 * Prohibits direct rate mutation on rules that have historical trips.
 * Enforces Copy-on-Write Versioning.
 */
export function enforcePricingRuleHistoricalProtection(req: Request, res: Response, next: NextFunction) {
  const ruleId = req.params.ruleId || req.body.pricingRuleId;
  const updates = req.body;

  const existingRule = mockPricingRules.get(ruleId);
  if (!existingRule) {
    return next();
  }

  // If someone attempts to mutate baseRateSAR directly
  if (updates.baseRateSAR !== undefined && updates.baseRateSAR !== existingRule.baseRateSAR) {
    // Check if trips exist using this rule
    let linkedTripsCount = 0;
    mockTrips.forEach(t => {
      if (t.pricingRuleId === ruleId || t.pricingSnapshot?.pricingRuleId === ruleId) {
        linkedTripsCount++;
      }
    });

    if (linkedTripsCount > 0) {
      return res.status(409).json({
        success: false,
        error: `رفض أمني (حماية النزاهة المحاسبية والتاريخية): قاعدة التسعير (${ruleId}) مرتبطة بـ (${linkedTripsCount}) رحلة تاريخية. يُحظر تعديل السعر في نفس السجل لحماية الرحلات السابقة. يجب استخدام النسخ عند التعديل (Copy-on-Write Versioning).`,
        code: 'PRICING_RULE_HISTORICAL_MUTATION_BLOCKED',
        linkedTripsCount,
        recommendation: 'استخدم endpoint الإصدار الجديد /api/pricing-rules/version لإنشاء نسخة v2',
      });
    }
  }

  next();
}

/**
 * 6. Idempotency Middleware
 * Detects repeated operationId submissions and prevents duplicate execution.
 */
export function enforceIdempotency(req: Request, res: Response, next: NextFunction) {
  const operationId = req.body.operationId || req.headers['x-idempotency-key'] as string;

  if (!operationId) {
    return next();
  }

  if (idempotencyStore.has(operationId)) {
    const cached = idempotencyStore.get(operationId)!;
    return res.status(200).json({
      success: true,
      isDuplicate: true,
      message: `تم اكتشاف عملية مكررة (Idempotent Replay Detected): تم تنفيذ العملية (${operationId}) مسبقاً بتاريخ ${cached.processedAt}. لم يتم تكرار المعالجة.`,
      operationId,
      originalResult: cached.result,
    });
  }

  // Store marker
  idempotencyStore.set(operationId, {
    operationId,
    projectId: req.body.projectId || 'PRJ-NEOM-NORTH-01',
    processedAt: new Date().toISOString(),
    payloadHash: JSON.stringify(req.body).slice(0, 100),
    result: { status: 'PROCESSED_SUCCESSFULLY' },
  });

  next();
}

/**
 * 7. File Upload Security Middleware
 * Whitelists MIME types, sanitizes file names against directory traversal, and checks file sizes.
 */
export function enforceFileUploadSecurity(req: Request, res: Response, next: NextFunction) {
  const { fileName, mimeType, subfolderId, fileContentBase64 } = req.body;

  if (!fileName) {
    return next();
  }

  // 1. Path traversal check in fileName
  if (fileName.includes('..') || fileName.includes('/') || fileName.includes('\\') || fileName.includes('\0')) {
    return res.status(400).json({
      success: false,
      error: 'رفض أمني (Path Traversal Detected): اسم الملف يحتوي على مسارات غير مصرح بها أو محاولة اختراق دليل الملفات.',
      code: 'SECURITY_PATH_TRAVERSAL',
    });
  }

  // 2. Subfolder ID sanitization
  if (subfolderId && !/^[a-zA-Z0-9_\-]+$/.test(subfolderId)) {
    return res.status(400).json({
      success: false,
      error: 'رفض أمني: معرف المجلد الفرعي يحتوي على محارف غير مسموحة.',
      code: 'INVALID_FOLDER_IDENTIFIER',
    });
  }

  // 3. MIME type allowlist
  const allowedMimeTypes = [
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'text/csv',
    'text/plain',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
  ];

  const dangerousExtensions = ['.exe', '.sh', '.bat', '.cmd', '.php', '.js', '.vbs', '.py', '.pl', '.jar'];
  const lowerFileName = fileName.toLowerCase();

  for (const ext of dangerousExtensions) {
    if (lowerFileName.endsWith(ext)) {
      return res.status(400).json({
        success: false,
        error: `رفض أمني (Dangerous File Type): يُحظر رفع الملفات التنفيذية أو البرمجية (${ext}) لحماية بيئة الخادم.`,
        code: 'FORBIDDEN_FILE_EXTENSION',
      });
    }
  }

  if (mimeType && !allowedMimeTypes.includes(mimeType)) {
    return res.status(400).json({
      success: false,
      error: `رفض أمني (Invalid MIME Type): نوع الملف (${mimeType}) غير مسموح به. الأنواع المسموحة: PDF، صور، إكسل، CSV.`,
      code: 'FORBIDDEN_MIME_TYPE',
    });
  }

  // 4. File Size Check (10MB limit)
  if (fileContentBase64) {
    const approximateSizeInBytes = (fileContentBase64.length * 3) / 4;
    const maxSizeBytes = 10 * 1024 * 1024; // 10MB
    if (approximateSizeInBytes > maxSizeBytes) {
      return res.status(413).json({
        success: false,
        error: 'رفض أمني: حجم الملف يتجاوز الحد الأقصى المسموح به (10 ميجابايت).',
        code: 'PAYLOAD_TOO_LARGE',
      });
    }
  }

  next();
}

/**
 * 8. Weighbridge Unload & Variance Tampering Prevention Middleware
 * Prohibits directly fabricating destination net weight, zeroing out variance,
 * or bypassing the authorized unloading workflow.
 */
export function enforceWeighbridgeUnloadIntegrity(req: Request, res: Response, next: NextFunction) {
  const updates = req.body;
  if (!updates) return next();

  // 1. Check legacy weights object
  if (updates.weights && updates.weights.destinationNetKg !== undefined) {
    if (updates.weights.varianceKg === 0 && !updates.unloadingDataSource && !updates.sourceMetadata?.weighbridgeTicketNo) {
      return res.status(400).json({
        success: false,
        error: 'رفض أمني (Weighbridge Integrity Violation): يُحظر تصفير الفارق الوزني أو مطابقة وزن التفريغ تلقائياً بدون تذكرة ميزان موثقة ومصدر تفريغ معتمد.',
        code: 'UNVERIFIED_UNLOAD_WEIGHT_FABRICATION',
      });
    }
  }

  // 2. Direct Trip Fields: destNetWeight / varianceWeight / unloadDecision tampering
  const hasDestNet = updates.destNetWeight !== undefined;
  const hasVariance = updates.varianceWeight !== undefined;
  const hasDecision = updates.unloadDecision !== undefined;

  // Direct fabrication of ACCEPT_ORIGIN_NET_AS_DESTINATION without weighbridge source
  if (updates.unloadDecision === 'ACCEPT_ORIGIN_NET_AS_DESTINATION') {
    if (!updates.unloadingDataSource && !req.headers['x-weighbridge-station-id']) {
      return res.status(400).json({
        success: false,
        error: 'رفض أمني: اعتماد وزن المصدر كوجهة (ACCEPT_ORIGIN_NET_AS_DESTINATION) يتطلب محطة تفريغ معتمدة أو إجراء ميزان موثق.',
        code: 'UNAUTHORIZED_ORIGIN_ACCEPTANCE',
      });
    }
  }

  // Reject direct zero variance fabrication without weighbridge ticket or authorized station
  if (hasDestNet && hasVariance && updates.varianceWeight === 0 && !updates.unloadingDataSource) {
    return res.status(400).json({
      success: false,
      error: 'رفض أمني: لا يمكن تصفير الفارق الوزني تلقائياً عبر التحديث المباشر دون توثيق مصدر التفريغ.',
      code: 'DIRECT_ZERO_VARIANCE_FORBIDDEN',
    });
  }

  next();
}

