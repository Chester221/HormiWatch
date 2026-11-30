import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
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
}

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

const isWarningEvent = (eventKey: string) =>
  eventKey === 'tasks.stale' ||
  eventKey === 'projects.inactive' ||
  eventKey === 'contract.expiring' ||
  eventKey.startsWith('users.inactive') ||
  eventKey.startsWith('contract.threshold.') ||
  eventKey.startsWith('profile.incomplete');

export function getNotificationVisual({
  eventKey,
  level,
  category,
}: NotificationVisualInput): NotificationVisual {
  const key = normalize(eventKey);
  const normalizedLevel = normalize(level);
  const normalizedCategory = normalize(category);

  if (key === 'system.error' || key === 'auth.login.failed') {
    return visual('critical', AlertCircle);
  }

  if (key.endsWith('.deleted')) {
    return visual('delete', Trash2);
  }

  if (isWarningEvent(key)) {
    return visual('warning', AlertTriangle);
  }

  if (key.endsWith('.created')) {
    return visual(
      'create',
      normalizedCategory === 'users' ? UserPlus : CheckCircle2,
    );
  }

  // Decisiones explícitas del producto
  if (key === 'task.completed') {
    return visual('create', CheckCircle2);
  }
  if (key === 'task.cancelled' || key === 'contract.closed') {
    return visual('warning', AlertTriangle);
  }
  if (key === 'project.assigned') {
    return visual('update', Info);
  }

  if (
    key.endsWith('.updated') ||
    key.endsWith('.role.changed') ||
    key === 'auth.password.changed' ||
    key.endsWith('.assigned') ||
    key === 'task.in_progress' ||
    key === 'task.pending' ||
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
