import { useState, useEffect } from "react";
import {
  Dialog, DialogContent, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  Loader2, Mail, Phone, User, Save, X, Lock,
  Briefcase, CreditCard, MapPin, Building2,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

interface MemberLike {
  id?: string;
  email?: string | null;
  full_name?: string | null;
  name?: string;
  phone?: string | null;
  idCard?: string | null;
  cedula?: string | null;
  position?: string | null;
  department?: string | null;
  deparment?: string | null;
  company?: string | null;
  avatar_url?: string | null;
  is_active?: boolean;
  isActive?: boolean;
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
  };
}

type UserFormData = {
  id?: string;
  name?: string;
  email?: string;
  phone?: string | null;
  idCard?: string | null;
  position?: string | null;
  department?: string | null;
  company?: string | null;
};

interface TeamMemberFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberLike | null;
  onSubmit: (data: UserFormData) => void;
}

const getFullName = (member: MemberLike | null | undefined) => {
  if (member?.full_name) return member.full_name;
  if (member?.profile?.name) {
    return `${member.profile.name} ${member.profile.lastName || ""}`.trim();
  }
  return member?.name || "Sin nombre";
};

const inputClassName =
  "h-11 text-sm bg-muted/50 border-transparent rounded-xl focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/15 transition-all";

export function TeamMemberFormModal({ open, onOpenChange, member, onSubmit }: TeamMemberFormModalProps) {
  const { profile } = useAuth();
  const userRole = typeof profile?.role === "string" ? profile?.role : profile?.role?.name || "Technician";
  const canEdit = userRole === "Admin" || userRole === "Manager";

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    idCard: "",
    position: "",
    department: "",
    company: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (member && open) {
      setFormData({
        name: getFullName(member),
        email: member.email || "",
        phone: member.phone || member?.profile?.phone || "",
        idCard: member.idCard || member.cedula || member.profile?.idCard || "",
        position: member.position || member.profile?.position || "",
        department:
          member.department || member.profile?.department || member.profile?.deparment || member.deparment || "",
        company: member.company || member.profile?.company || "",
      });
      setErrors({});
    }
    if (!member && open) {
      setFormData({ name: "", email: "", phone: "", idCard: "", position: "", department: "", company: "" });
      setErrors({});
    }
  }, [member, open]);

  const validateForm = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.name.trim()) newErrors.name = "El nombre es obligatorio";
    if (!formData.email.trim()) newErrors.email = "El email es obligatorio";
    else if (!/\S+@\S+\.\S+/.test(formData.email)) newErrors.email = "Email inválido";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;
    setIsLoading(true);
    try {
      await onSubmit({
        id: member?.id,
        name: formData.name,
        email: formData.email,
        phone: formData.phone || null,
        idCard: formData.idCard || null,
        position: formData.position || null,
        department: formData.department || null,
        company: formData.company || null,
      });
      onOpenChange(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      toast.error(`Error: ${message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const title = member?.id
    ? `Modificar el perfil de: ${getFullName(member)}`
    : "Agregar Usuario";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideCloseButton
        className="flex w-[calc(100%-2rem)] max-w-2xl max-h-[80vh] flex-col gap-0 overflow-hidden rounded-2xl border-border bg-card p-0 shadow-2xl sm:rounded-2xl"
      >
        <DialogDescription className="sr-only">Formulario de edición de usuario</DialogDescription>

        {/* Header fijo */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border/40 bg-card px-6 py-4">
          <DialogTitle className="min-w-0 truncate text-lg font-semibold tracking-tight text-foreground">
            {title}
          </DialogTitle>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="shrink-0 rounded-md p-1.5 text-muted-foreground/70 transition-colors hover:bg-muted/40 hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body con scroll interno */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Nombre */}
            <div className="sm:col-span-2">
              <Label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-primary/10">
                  <User className="h-3 w-3 text-primary" strokeWidth={2} />
                </span>
                Nombre completo
                <span className="ml-1 text-[10px] text-red-400">*</span>
              </Label>
              <Input
                placeholder="Juan Pérez"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className={`${inputClassName} ${errors.name ? "border-red-400 focus-visible:ring-red-100" : ""}`}
              />
              {errors.name && (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-red-500">
                  <X className="h-3 w-3" /> {errors.name}
                </p>
              )}
            </div>

            {/* Email */}
            <div className="sm:col-span-2">
              <Label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-primary/10">
                  <Mail className="h-3 w-3 text-primary" strokeWidth={2} />
                </span>
                Correo electrónico
                <span className="ml-1 text-[10px] text-red-400">*</span>
              </Label>
              <div className="relative">
                <Input
                  type="email"
                  placeholder="ejemplo@correo.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  disabled={!!member?.id}
                  className={`${inputClassName} pr-10 ${errors.email ? "border-red-400 focus-visible:ring-red-100" : ""} ${member?.id ? "opacity-60" : ""}`}
                />
                {member?.id && (
                  <Lock className="absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                )}
              </div>
              {member?.id && (
                <p className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground/60">
                  <Lock className="h-2.5 w-2.5" /> El email no es editable
                </p>
              )}
              {errors.email && (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-red-500">
                  <X className="h-3 w-3" /> {errors.email}
                </p>
              )}
            </div>

            {/* Teléfono */}
            <div className="sm:col-span-2">
              <Label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-primary/10">
                  <Phone className="h-3 w-3 text-primary" strokeWidth={2} />
                </span>
                Teléfono
                <span className="ml-1 text-[10px] font-light text-muted-foreground/50">(Opcional)</span>
              </Label>
              <Input
                placeholder="+58 412-1234567"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className={inputClassName}
              />
            </div>

            {/* Cédula */}
            <div>
              <Label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-primary/10">
                  <CreditCard className="h-3 w-3 text-primary" strokeWidth={2} />
                </span>
                Cédula
              </Label>
              <Input
                placeholder="Ej. 12345678"
                value={formData.idCard}
                onChange={(e) => setFormData({ ...formData, idCard: e.target.value })}
                className={inputClassName}
              />
            </div>

            {/* Cargo */}
            <div>
              <Label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-primary/10">
                  <Briefcase className="h-3 w-3 text-primary" strokeWidth={2} />
                </span>
                Cargo
              </Label>
              <Input
                placeholder="Ej. Desarrollador"
                value={formData.position}
                onChange={(e) => setFormData({ ...formData, position: e.target.value })}
                className={inputClassName}
              />
            </div>

            {/* Departamento */}
            <div>
              <Label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-primary/10">
                  <MapPin className="h-3 w-3 text-primary" strokeWidth={2} />
                </span>
                Departamento
              </Label>
              <Input
                placeholder="Ej. Tecnología"
                value={formData.department}
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                className={inputClassName}
              />
            </div>

            {/* Empresa */}
            <div>
              <Label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-primary/10">
                  <Building2 className="h-3 w-3 text-primary" strokeWidth={2} />
                </span>
                Empresa
              </Label>
              <Input
                placeholder="Bytes Creativos o Gal Secure"
                value={formData.company}
                onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                className={inputClassName}
              />
            </div>
          </div>
        </div>

        {/* Footer fijo */}
        <div className="shrink-0 border-t border-border/40 bg-card">
          <DialogFooter className="gap-2 px-6 py-4 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
              className="h-11 rounded-xl border-border/60 px-4 text-sm font-medium hover:bg-muted/50"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={isLoading || !canEdit}
              className="h-11 gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-white shadow-md shadow-primary/25 transition-all hover:bg-primary/90 hover:shadow-lg hover:shadow-primary/25 disabled:opacity-50"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" strokeWidth={2} />
              )}
              {member?.id ? "Guardar Cambios" : "Crear Usuario"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
