import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Dialog, DialogContent, DialogFooter, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Mail, Phone, CreditCard, Calendar, Pencil,
  Briefcase, Shield, CheckCircle2, Ban,
  Building2, MapPin, Clock, User, X,
} from "lucide-react";

interface MemberLike {
  id?: string;
  email?: string | null;
  full_name?: string | null;
  avatar_url?: string | null;
  is_active?: boolean;
  isActive?: boolean;
  phone?: string | null;
  cedula?: string | null;
  idCard?: string | null;
  position?: string | null;
  department?: string | null;
  deparment?: string | null;
  company?: string | null;
  lastConnection?: string | null;
  createdAt?: string;
  created_at?: string;
  role?: string | { name?: string };
  profile?: {
    name?: string;
    lastName?: string;
    phone?: string;
    idCard?: string;
    position?: string;
    department?: string;
    deparment?: string;
    company?: string;
    profilePicture?: string;
    avatar_url?: string;
    createdAt?: string;
  };
  name?: string;
}

const ROLE_CONFIG: Record<string, { label: string }> = {
  Admin: { label: "Administrador" },
  Manager: { label: "Manager" },
  Technician: { label: "Técnico" },
};

const getFullName = (m?: MemberLike | null): string | null => {
  const name =
    m?.full_name ||
    (m?.profile?.name ? `${m.profile.name} ${m.profile.lastName || ""}`.trim() : m?.name || "");
  const trimmed = name.trim();
  return trimmed || null;
};

const getRoleName = (role: string | { name?: string } | null | undefined) =>
  typeof role === "string" ? role : role?.name || "Technician";

const getRoleConfig = (role: string | { name?: string } | null | undefined) => {
  const name = getRoleName(role);
  return ROLE_CONFIG[name] || ROLE_CONFIG.Technician;
};

const getIsActive = (m?: MemberLike | null) => m?.isActive !== false && m?.is_active !== false;

const getPhone = (m?: MemberLike | null) => m?.phone || m?.profile?.phone || null;

const getCedula = (m?: MemberLike | null) => m?.cedula || m?.profile?.idCard || null;

const getCreatedAt = (m?: MemberLike | null) => m?.createdAt || m?.created_at || m?.profile?.createdAt || null;

const getPosition = (m?: MemberLike | null) =>
  m?.position || m?.profile?.position || null;

const getDepartment = (m?: MemberLike | null) =>
  m?.department || m?.profile?.department || m?.profile?.deparment || m?.deparment || null;

const getCompany = (m?: MemberLike | null) => m?.company || m?.profile?.company || null;

const getLastConnection = (m?: MemberLike | null) => m?.lastConnection || null;

const formatDate = (value: string | null, withTime = false): string => {
  if (!value) return "";
  const date = new Date(value);
  if (isNaN(date.getTime())) return "";
  return format(date, withTime ? "d MMM yyyy HH:mm" : "d MMM yyyy", { locale: es });
};

/** Vacío = "No registrado" en gris suave, nunca un guion. */
const displayValue = (value?: string | null): { text: string; missing: boolean } => {
  const text = value?.trim();
  return text
    ? { text, missing: false }
    : { text: "No registrado", missing: true };
};

interface MemberDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberLike | null;
  isAdmin: boolean;
  isManager: boolean;
  onEdit?: (m: MemberLike) => void;
  onDelete?: (m: MemberLike) => void;
  onToggleActive?: (m: MemberLike) => void;
}

export function MemberDetailModal({
  open, onOpenChange, member, isAdmin, isManager, onEdit, onToggleActive,
}: MemberDetailModalProps) {
  if (!member) return null;

  const roleConfig = getRoleConfig(member.role);
  const isActive = getIsActive(member);
  const phone = getPhone(member);
  const cedula = getCedula(member);
  const position = getPosition(member);
  const department = getDepartment(member);
  const company = getCompany(member);
  const lastConnection = getLastConnection(member);
  const createdAt = getCreatedAt(member);
  const canManage = isAdmin || isManager;

  const rows = [
    { icon: User, label: "Nombre completo", value: getFullName(member) },
    { icon: Mail, label: "Email", value: member.email },
    { icon: Phone, label: "Teléfono", value: phone },
    { icon: CreditCard, label: "Cédula", value: cedula },
    { icon: Briefcase, label: "Cargo", value: position },
    { icon: MapPin, label: "Departamento", value: department },
    { icon: Building2, label: "Empresa", value: company },
    { icon: Clock, label: "Última conexión", value: formatDate(lastConnection, true) || null },
    { icon: Shield, label: "Rol", value: roleConfig.label },
    { icon: Calendar, label: "Usuario desde", value: formatDate(createdAt) || null },
    { icon: isActive ? CheckCircle2 : Ban, label: "Estado", value: isActive ? "Activo" : "Suspendido" },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideCloseButton
        className="flex w-[calc(100%-2rem)] max-w-3xl max-h-[70vh] flex-col gap-0 overflow-hidden rounded-2xl border-border bg-card p-0 shadow-2xl sm:rounded-2xl"
      >
        <DialogDescription className="sr-only">Información del miembro</DialogDescription>

        {/* Header fijo */}
        <div className="flex shrink-0 items-center justify-between border-b border-border/40 bg-card px-6 py-4">
          <DialogTitle className="text-lg font-semibold tracking-tight text-foreground">
            Detalle del Usuario
          </DialogTitle>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-md p-1.5 text-muted-foreground/70 transition-colors hover:bg-muted/40 hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body con scroll interno */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {rows.map(({ icon: Icon, label, value }) => {
              const display = displayValue(value);
              return (
                <div key={label} className="flex min-w-0 items-center gap-3 rounded-xl border border-border/40 bg-muted/5 p-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                    <Icon className="h-4 w-4 text-primary" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">{label}</p>
                    <p
                      title={display.text}
                      className={`truncate text-sm ${display.missing ? "font-normal text-muted-foreground/60" : "font-medium text-foreground"}`}
                    >
                      {display.text}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer fijo: acciones */}
        {( (isAdmin && onToggleActive) || (canManage && onEdit) ) && (
          <div className="shrink-0 border-t border-border/40 bg-card">
            <DialogFooter className="gap-2 px-6 py-4 sm:justify-end">
              {isAdmin && onToggleActive && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onToggleActive(member)}
                  className={`h-10 rounded-lg px-4 text-sm border-border/60 ${isActive ? "hover:border-amber-300 hover:text-amber-600" : "hover:border-emerald-300 hover:text-emerald-600"}`}
                >
                  {isActive ? <Ban className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                  {isActive ? "Desactivar" : "Activar"}
                </Button>
              )}
              {canManage && onEdit && (
                <Button
                  type="button"
                  onClick={() => onEdit(member)}
                  className="h-10 gap-2 rounded-lg bg-primary px-4 text-sm text-white transition-all hover:bg-primary/90 hover:shadow-lg hover:shadow-primary/25"
                >
                  <Pencil className="h-4 w-4" />
                  Editar
                </Button>
              )}
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
