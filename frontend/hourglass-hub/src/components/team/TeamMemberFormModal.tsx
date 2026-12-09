import { useState, useEffect } from "react";
import {
  Dialog, DialogContent, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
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

const COUNTRY_CODES = ['+58', '+54', '+1', '+57', '+56'] as const;
const COUNTRY_LABELS: Record<string, string> = {
  '+58': 'Venezuela (+58)',
  '+54': 'Argentina (+54)',
  '+1': 'EE.UU. (+1)',
  '+57': 'Colombia (+57)',
  '+56': 'Chile (+56)',
};
const VE_AREA_CODES = ['0412', '0414', '0416', '0422', '0424', '0426'] as const;

const getFullName = (member: MemberLike | null | undefined) => {
  if (member?.full_name) return member.full_name;
  if (member?.profile?.name) {
    return `${member.profile.name} ${member.profile.lastName || ""}`.trim();
  }
  return member?.name || "Sin nombre";
};

const inputClassName =
  "h-11 text-sm bg-muted/50 border-transparent rounded-xl focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/15 transition-all";

const normalizeDigits = (value: string, max = 20) => value.replace(/\D/g, '').slice(0, max);

const parseIdCard = (raw?: string | null): { type: 'V' | 'E'; number: string } => {
  const value = String(raw || '').trim();
  if (!value) return { type: 'V', number: '' };
  const match = value.match(/^([VEve])[\s-]*(\d+)$/);
  if (match) return { type: match[1].toUpperCase() as 'V' | 'E', number: match[2] };
  const digits = normalizeDigits(value, 12);
  const typeMatch = value.match(/^([VEve])/);
  if (digits) return { type: (typeMatch?.[1].toUpperCase() as 'V' | 'E') || 'V', number: digits };
  return { type: 'V', number: '' };
};

const composeIdCard = (type: 'V' | 'E', number: string): string | null => {
  const digits = normalizeDigits(number, 12);
  if (!digits) return null;
  return `${type}-${digits}`;
};

const detectCountryCode = (value: string): string => {
  const match = value.match(/^(\+\d{1,3})/);
  if (!match) return '+58';
  return (COUNTRY_CODES as readonly string[]).includes(match[1]) ? match[1] : '+58';
};

const parsePhone = (raw?: string | null): { country: string; area: string; number: string; rawFallback: string } => {
  const value = String(raw || '').trim();
  if (!value) return { country: '+58', area: '0412', number: '', rawFallback: '' };

  const country = detectCountryCode(value.replace(/\s+/g, ''));
  let rest = value.trim();
  if (rest.startsWith(country)) rest = rest.slice(country.length).trim();
  rest = rest.replace(/^[()\s-]+/, '');

  const digits = normalizeDigits(rest, 16);
  if (!digits) return { country, area: country === '+58' ? '0412' : '', number: '', rawFallback: value };

  if (country === '+58') {
    // Accept formats like 0412xxxxxxx, 412xxxxxxx, 0412-xxxxxxx etc.
    let area = '0412';
    let number = digits;
    const withZero = digits.match(/^(0?4(?:12|14|16|22|24|26))(\d{7})$/);
    if (withZero) {
      const a = withZero[1].startsWith('0') ? withZero[1] : `0${withZero[1]}`;
      area = (VE_AREA_CODES as readonly string[]).includes(a) ? a : '0412';
      number = withZero[2];
      return { country, area, number, rawFallback: value };
    }
    const known = digits.match(/^(0?(?:412|414|416|422|424|426))(\d+)$/);
    if (known) {
      const a = known[1].startsWith('0') ? known[1] : `0${known[1]}`;
      if ((VE_AREA_CODES as readonly string[]).includes(a)) {
        return { country, area: a, number: known[2], rawFallback: value };
      }
    }
    // Fallback: keep digits as number so user can fix; preserve raw for untouched save.
    return { country, area: '0412', number: digits, rawFallback: value };
  }

  // Non-VE: split area (1-4 digits) and number best-effort
  if (digits.length > 4) {
    const area = digits.slice(0, Math.min(4, Math.max(1, digits.length - 6)));
    const number = digits.slice(area.length);
    return { country, area, number, rawFallback: value };
  }
  return { country, area: '', number: digits, rawFallback: value };
};

const composePhone = (country: string, area: string, number: string): string | null => {
  const areaDigits = normalizeDigits(area, 4);
  const numberDigits = normalizeDigits(number, 12);
  if (!areaDigits && !numberDigits) return null;
  if (!areaDigits || !numberDigits) return null;

  if (country === '+58') {
    const normalizedArea = areaDigits.startsWith('0') ? areaDigits.slice(1) : areaDigits;
    if (!/^(412|414|416|422|424|426)$/.test(normalizedArea)) return null;
    return `+58 ${normalizedArea}-${numberDigits}`;
  }

  return `${country} ${areaDigits}-${numberDigits}`;
};

export function TeamMemberFormModal({ open, onOpenChange, member, onSubmit }: TeamMemberFormModalProps) {
  const { profile } = useAuth();
  const userRole = typeof profile?.role === "string" ? profile?.role : profile?.role?.name || "Technician";
  const canEdit = userRole === "Admin" || userRole === "Manager";

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phoneCountry: "+58",
    phoneArea: "0412",
    phoneNumber: "",
    phoneRawFallback: "",
    idCardType: "V" as 'V' | 'E',
    idCardNumber: "",
    position: "",
    department: "",
    company: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (member && open) {
      const parsedId = parseIdCard(member.idCard || member.cedula || member.profile?.idCard || "");
      const parsedPhone = parsePhone(member.phone || member?.profile?.phone || "");
      setFormData({
        name: getFullName(member),
        email: member.email || "",
        phoneCountry: parsedPhone.country,
        phoneArea: parsedPhone.area || (parsedPhone.country === '+58' ? '0412' : ''),
        phoneNumber: parsedPhone.number,
        phoneRawFallback: parsedPhone.rawFallback,
        idCardType: parsedId.type,
        idCardNumber: parsedId.number,
        position: member.position || member.profile?.position || "",
        department:
          member.department || member.profile?.department || member.profile?.deparment || member.deparment || "",
        company: member.company || member.profile?.company || "",
      });
      setErrors({});
    }
    if (!member && open) {
      setFormData({
        name: "",
        email: "",
        phoneCountry: "+58",
        phoneArea: "0412",
        phoneNumber: "",
        phoneRawFallback: "",
        idCardType: "V",
        idCardNumber: "",
        position: "",
        department: "",
        company: "",
      });
      setErrors({});
    }
  }, [member, open]);

  const validateForm = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.name.trim()) newErrors.name = "El nombre es obligatorio";
    if (!formData.email.trim()) newErrors.email = "El email es obligatorio";
    else if (!/\S+@\S+\.\S+/.test(formData.email)) newErrors.email = "Email inv?lido";

    const phoneNumberDigits = normalizeDigits(formData.phoneNumber, 12);
    const phoneAreaDigits = normalizeDigits(formData.phoneArea, 4);
    const rawFallback = formData.phoneRawFallback.trim();
    const parsedFallback = rawFallback ? parsePhone(rawFallback) : null;
    const fallbackWasUnparseable = !!(
      rawFallback &&
      parsedFallback &&
      !composePhone(parsedFallback.country, parsedFallback.area, parsedFallback.number)
    );
    const phoneLooksUntouched =
      !!rawFallback &&
      formData.phoneCountry === (parsedFallback?.country || '+58') &&
      formData.phoneArea === (parsedFallback?.area || (formData.phoneCountry === '+58' ? '0412' : '')) &&
      formData.phoneNumber === (parsedFallback?.number || '');

    // Consider phone "entered" when user provided a number (or typed an area for non-VE).
    const hasAnyPhoneInput = !!phoneNumberDigits || (formData.phoneCountry !== '+58' && !!phoneAreaDigits);
    if (hasAnyPhoneInput) {
      const composed = composePhone(formData.phoneCountry, formData.phoneArea, formData.phoneNumber);
      if (!composed) newErrors.phone = "Completa pa?s, c?digo de ?rea y n?mero";
    } else if (fallbackWasUnparseable && !phoneLooksUntouched && (phoneAreaDigits || phoneNumberDigits)) {
      newErrors.phone = "Completa pa?s, c?digo de ?rea y n?mero";
    }

    const idDigits = normalizeDigits(formData.idCardNumber, 12);
    if (formData.idCardNumber && !idDigits) newErrors.idCard = "La c?dula debe contener solo n?meros";

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;
    setIsLoading(true);
    try {
      const composedPhone = composePhone(formData.phoneCountry, formData.phoneArea, formData.phoneNumber);
      const rawFallback = formData.phoneRawFallback.trim();
      const phoneNumberDigits = normalizeDigits(formData.phoneNumber, 12);
      const phoneAreaDigits = normalizeDigits(formData.phoneArea, 4);
      const hasAnyPhoneInput = !!phoneNumberDigits || (formData.phoneCountry !== '+58' && !!phoneAreaDigits);
      const parsedFallback = rawFallback ? parsePhone(rawFallback) : null;
      const fallbackWasUnparseable = !!(
        rawFallback &&
        parsedFallback &&
        !composePhone(parsedFallback.country, parsedFallback.area, parsedFallback.number)
      );
      const phoneLooksUntouched =
        !!rawFallback &&
        formData.phoneCountry === (parsedFallback?.country || '+58') &&
        formData.phoneArea === (parsedFallback?.area || (formData.phoneCountry === '+58' ? '0412' : '')) &&
        formData.phoneNumber === (parsedFallback?.number || '');

      // Preserve unparseable legacy phone only when user didn't modify parsed fields.
      let phone = composedPhone;
      if (!composedPhone && fallbackWasUnparseable && phoneLooksUntouched && !hasAnyPhoneInput) {
        phone = rawFallback;
      } else if (!composedPhone && !hasAnyPhoneInput) {
        phone = null;
      }
      await onSubmit({
        id: member?.id,
        name: formData.name,
        email: formData.email,
        phone,
        idCard: composeIdCard(formData.idCardType, formData.idCardNumber),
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
        <DialogDescription className="sr-only">Formulario de edici?n de usuario</DialogDescription>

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
                placeholder="Juan P?rez"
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
                Correo electr?nico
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

            {/* Tel?fono */}
            <div className="sm:col-span-2">
              <Label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-primary/10">
                  <Phone className="h-3 w-3 text-primary" strokeWidth={2} />
                </span>
                Tel?fono
                <span className="ml-1 text-[10px] font-light text-muted-foreground/50">(Opcional)</span>
              </Label>
              <div className="grid grid-cols-[96px_110px_1fr] gap-2">
                <Select
                  value={formData.phoneCountry}
                  onValueChange={(value) => {
                    setFormData((prev) => ({
                      ...prev,
                      phoneCountry: value,
                      phoneArea: value === '+58' ? (VE_AREA_CODES.includes(prev.phoneArea as any) ? prev.phoneArea : '0412') : '',
                    }));
                  }}
                >
                  <SelectTrigger className={`h-11 rounded-xl bg-muted/50 border-transparent text-sm ${errors.phone ? "border-red-400" : ""}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COUNTRY_CODES.map((code) => (
                      <SelectItem key={code} value={code}>{COUNTRY_LABELS[code] || code}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {formData.phoneCountry === '+58' ? (
                  <Select
                    value={formData.phoneArea}
                    onValueChange={(value) => setFormData({ ...formData, phoneArea: value })}
                  >
                    <SelectTrigger className={`h-11 rounded-xl bg-muted/50 border-transparent text-sm ${errors.phone ? "border-red-400" : ""}`}>
                      <SelectValue placeholder="0412" />
                    </SelectTrigger>
                    <SelectContent>
                      {VE_AREA_CODES.map((code) => (
                        <SelectItem key={code} value={code}>{code}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    value={formData.phoneArea}
                    onChange={(e) => setFormData({ ...formData, phoneArea: normalizeDigits(e.target.value, 4) })}
                    placeholder="?rea"
                    inputMode="numeric"
                    maxLength={4}
                    className={`${inputClassName} ${errors.phone ? "border-red-400 focus-visible:ring-red-100" : ""}`}
                  />
                )}

                <Input
                  value={formData.phoneNumber}
                  onChange={(e) => setFormData({ ...formData, phoneNumber: normalizeDigits(e.target.value, 10) })}
                  placeholder={formData.phoneCountry === '+58' ? "1234567" : "N?mero"}
                  inputMode="numeric"
                  maxLength={10}
                  className={`${inputClassName} ${errors.phone ? "border-red-400 focus-visible:ring-red-100" : ""}`}
                />
              </div>
              {errors.phone ? (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-red-500">
                  <X className="h-3 w-3" /> {errors.phone}
                </p>
              ) : (
                <p className="mt-1 text-[10px] text-muted-foreground/60">
                  {formData.phoneCountry === '+58'
                    ? 'Venezuela: selecciona c?digo de ?rea y escribe el n?mero'
                    : 'Selecciona pa?s, escribe c?digo de ?rea y n?mero'}
                </p>
              )}
            </div>

            {/* C?dula */}
            <div>
              <Label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-primary/10">
                  <CreditCard className="h-3 w-3 text-primary" strokeWidth={2} />
                </span>
                C?dula
              </Label>
              <div className="grid grid-cols-[76px_1fr] gap-2">
                <Select
                  value={formData.idCardType}
                  onValueChange={(value) => setFormData({ ...formData, idCardType: value as 'V' | 'E' })}
                >
                  <SelectTrigger className="h-11 rounded-xl bg-muted/50 border-transparent text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="V">V</SelectItem>
                    <SelectItem value="E">E</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  placeholder="12345678"
                  value={formData.idCardNumber}
                  onChange={(e) => setFormData({ ...formData, idCardNumber: normalizeDigits(e.target.value, 12) })}
                  inputMode="numeric"
                  maxLength={12}
                  className={`${inputClassName} ${errors.idCard ? "border-red-400 focus-visible:ring-red-100" : ""}`}
                />
              </div>
              {errors.idCard && (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-red-500">
                  <X className="h-3 w-3" /> {errors.idCard}
                </p>
              )}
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
                placeholder="Ej. Tecnolog?a"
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
