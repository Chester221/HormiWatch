import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  Pencil,
  Trash2,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';

export type NotificationVisualKind =
  | 'create'
  | 'update'
  | 'delete'
  | 'warning'
  | 'critical'
  | 'info';

export interface NotificationVisual {
  kind: NotificationVisualKind;
  Icon: LucideIcon;
  containerClass: string;
  dotClass: string;
  badgeClass: string;
}

interface NotificationVisualInput {
  eventKey?: string | null;
  level?: string | null;
  category?: string | null;
  data?: Record<string, any> | null;
}

type EntityStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

const STYLES: Record<NotificationVisualKind, Omit<NotificationVisual, 'kind' | 'Icon'>> = {
  create: {
    containerClass: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30',
  },
  update: {
    containerClass: 'bg-blue-500/10 text-blue-600 border-blue-500/30',
    dotClass: 'bg-blue-500',
    badgeClass: 'bg-blue-500/10 text-blue-600 border-blue-500/30',
  },
  delete: {
    containerClass: 'bg-red-500/10 text-red-600 border-red-500/30',
    dotClass: 'bg-red-500',
    badgeClass: 'bg-red-500/10 text-red-600 border-red-500/30',
  },
  warning: {
    containerClass: 'bg-amber-500/10 text-amber-600 border-amber-500/30',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-500/10 text-amber-600 border-amber-500/30',
  },
  critical: {
    containerClass: 'bg-red-600/10 text-red-700 border-red-600/40',
    dotClass: 'bg-red-600',
    badgeClass: 'bg-red-600/10 text-red-700 border-red-600/40',
  },
  info: {
    containerClass: 'bg-slate-500/10 text-slate-600 border-slate-500/30',
    dotClass: 'bg-slate-400',
    badgeClass: 'bg-slate-500/10 text-slate-600 border-slate-500/30',
  },
};

const visual = (kind: NotificationVisualKind, Icon: LucideIcon): NotificationVisual => ({
  kind,
  Icon,
  ...STYLES[kind],
});

const normalize = (value?: string | null) => String(value || '').trim().toLowerCase();

const STATUS_FROM_KEY: Record<string, EntityStatus> = {
  'task.completed': 'COMPLETED',
  'task.in_progress': 'IN_PROGRESS',
  'task.pending': 'PENDING',
  'task.cancelled': 'CANCELLED',
  'contract.closed': 'COMPLETED',
};

const isWarningEvent = (eventKey: string) =>
  eventKey === 'tasks.stale' ||
  eventKey === 'projects.inactive' ||
  eventKey === 'contract.expiring' ||
  eventKey.startsWith('users.inactive') ||
  eventKey.startsWith('contract.threshold.') ||
  eventKey.startsWith('profile.incomplete');

function normalizeStatus(value: unknown): EntityStatus | null {
  const status = String(value || '').trim().toUpperCase();
  if (
    status === 'PENDING' ||
    status === 'IN_PROGRESS' ||
    status === 'COMPLETED' ||
    status === 'CANCELLED'
  ) {
    return status;
  }
  return null;
}

function resolveStatus(
  eventKey: string,
  data?: Record<string, any> | null,
): EntityStatus | null {
  const d = data || {};
  const explicit =
    normalizeStatus(d.newStatus) ||
    normalizeStatus(d.status) ||
    normalizeStatus(d.projectStatus) ||
    normalizeStatus(d.taskStatus) ||
    STATUS_FROM_KEY[eventKey] ||
    null;
  if (explicit) return explicit;
  if (eventKey === 'project.created') return 'PENDING';
  return null;
}

function visualForStatus(
  status: EntityStatus,
  eventKey: string,
  category: string,
): NotificationVisual {
  if (status === 'COMPLETED') return visual('create', CheckCircle2);
  if (status === 'IN_PROGRESS') return visual('update', Loader2);
  if (status === 'PENDING') return visual('warning', Clock);
  // CANCELLED: tarea cancelada = naranja; cancelación/pausa de proyecto/contrato = rojo
  const isTaskCancel =
    category === 'tasks' || eventKey.startsWith('task.');
  return isTaskCancel ? visual('warning', AlertTriangle) : visual('delete', AlertCircle);
}

export function getNotificationVisual({
  eventKey,
  level,
  category,
  data,
}: NotificationVisualInput): NotificationVisual {
  const key = normalize(eventKey);
  const normalizedLevel = normalize(level);
  const normalizedCategory = normalize(category);
  const status = resolveStatus(key, data);

  if (key === 'system.error' || key === 'auth.login.failed') {
    return visual('critical', AlertCircle);
  }

  if (key.endsWith('.deleted')) {
    return visual('delete', Trash2);
  }

  if (isWarningEvent(key)) {
    // contract.threshold.red puede tratarse como más severo si llega como critical por level,
    // pero el eventKey es warning-domain; mantenemos warning salvo critical explícito.
    return visual('warning', AlertTriangle);
  }

  // Estado conocido gana sobre acción genérica
  if (status) {
    // project.assigned pedido como azul/info, aunque tenga status
    if (key === 'project.assigned') return visual('update', Info);
    return visualForStatus(status, key, normalizedCategory);
  }

  if (key.endsWith('.created')) {
    return visual(
      'create',
      normalizedCategory === 'users' ? UserPlus : CheckCircle2,
    );
  }

  if (key === 'project.assigned') {
    return visual('update', Info);
  }

  if (
    key.endsWith('.updated') ||
    key.endsWith('.role.changed') ||
    key === 'auth.password.changed' ||
    key.endsWith('.assigned') ||
    key === 'contract.renewed' ||
    key === 'contract.paused' ||
    key.endsWith('.activated') ||
    key.endsWith('.deactivated')
  ) {
    return visual('update', Pencil);
  }

  if (normalizedLevel === 'critical') {
    return visual('critical', AlertCircle);
  }
  if (normalizedLevel === 'warning') {
    return visual('warning', AlertTriangle);
  }

  return visual('info', Info);
}
