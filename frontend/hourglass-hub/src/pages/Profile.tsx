import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Loader2, Mail, UserRound, ShieldCheck, LifeBuoy, Save, CheckCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { usersApi } from "@/lib/api";
import { toast } from "sonner";
import { motion } from "framer-motion";

export default function Profile() {
    const { user, profile, updateProfile, isManager, refreshProfile } = useAuth();

    const [fullName, setFullName] = useState("");
    const [idCard, setIdCard] = useState("");
    const [position, setPosition] = useState("");
    const [department, setDepartment] = useState("");
    const [company, setCompany] = useState("");
    const [isSaving, setIsSaving] = useState(false);

    // Sincronizar valores cuando profile carga
    useEffect(() => {
        if (profile?.full_name) {
            setFullName(profile.full_name);
        } else if (profile?.name && profile?.lastName) {
            // Fallback: combinar name + lastName
            setFullName(`${profile.name} ${profile.lastName || ""}`.trim());
        }
        setIdCard(profile?.idCard || "");
        setPosition(profile?.position || "");
        setDepartment(profile?.department || profile?.deparment || "");
        setCompany(profile?.company || "");
    }, [profile]);

    // Iniciales para el avatar
    const userInitials = (profile?.full_name || profile?.name || user?.email || "U")
        .split(" ")
        .map((n: string) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);

    const avatarUrl = profile?.avatar_url || profile?.profilePicture || undefined;

    // Guardar cambios del perfil
    const handleSaveProfile = async () => {
        if (!fullName.trim()) {
            toast.error("El nombre no puede estar vacío");
            return;
        }

        setIsSaving(true);

        try {
            const { error } = await updateProfile({ full_name: fullName.trim() });

            if (error) {
                toast.error(`Error al guardar: ${error.message}`);
            } else {
                if (user?.id) {
                    try {
                        await usersApi.update(user.id, {
                            idCard: idCard.trim() || null,
                            position: position.trim() || null,
                            deparment: department.trim() || null,
                            company: company.trim() || null,
                        });
                    } catch (e: any) {
                        toast.error(`Error al guardar datos del perfil: ${e?.message || "desconocido"}`);
                    }
                }
                await refreshProfile();
                toast.success("Perfil actualizado correctamente");
            }
        } catch (error: any) {
            toast.error(`Error: ${error.message}`);
        }

        setIsSaving(false);
    };

    const roleName = typeof profile?.role === "string"
        ? profile.role
        : profile?.role?.name || "Technician";
    const isAdmin = roleName === "Admin";
    const isManagerOrAdmin = isManager || isAdmin;

    const getRoleLabel = () => {
        if (isAdmin) return "Administrador";
        if (isManager) return "Manager";
        return "Técnico";
    };

    const getRoleDescription = () => {
        if (isAdmin) return "Acceso total al sistema. Puedes gestionar usuarios, proyectos y configuraciones.";
        if (isManager) return "Puedes gestionar proyectos, asignar técnicos y ver reportes.";
        return "Puedes registrar horas en proyectos asignados.";
    };

    return (
        <DashboardLayout>
            <div className="max-w-3xl mx-auto space-y-4">
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                >
                    <Card className="border-border/40 shadow-sm">
                        <CardContent className="p-6 space-y-6">
                            {/* Identidad */}
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex items-center gap-4 min-w-0">
                                    <Avatar className="h-14 w-14 border border-border/60 shadow-sm shrink-0">
                                        {avatarUrl ? <AvatarImage src={avatarUrl} alt={fullName || "Avatar"} /> : null}
                                        <AvatarFallback className="bg-[#0DA2E7]/10 text-[#0DA2E7] text-base font-semibold">
                                            {userInitials}
                                        </AvatarFallback>
                                    </Avatar>
                                    <div className="min-w-0">
                                        <p className="text-lg font-semibold text-foreground tracking-tight truncate">
                                            {fullName || profile?.full_name || "Mi perfil"}
                                        </p>
                                        <p className="text-sm text-muted-foreground truncate">{user?.email || ""}</p>
                                    </div>
                                </div>
                                <Badge
                                    className={`w-fit gap-1 px-3 py-1 text-xs font-medium ${
                                        isManagerOrAdmin
                                            ? "bg-[#0DA2E7]/10 text-[#0DA2E7] border-[#0DA2E7]/20"
                                            : "bg-muted/30 text-muted-foreground border-border/30"
                                    }`}
                                >
                                    {isManagerOrAdmin ? <CheckCircle className="h-3 w-3" /> : null}
                                    {getRoleLabel()}
                                </Badge>
                            </div>

                            <div className="h-px bg-border/40" />

                            {/* Datos personales */}
                            <div className="space-y-4">
                                <div>
                                    <h2 className="text-sm font-semibold text-foreground">Datos personales</h2>
                                    <p className="text-xs text-muted-foreground mt-1">
                                        Tu nombre se muestra en toda la aplicación.
                                    </p>
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div className="space-y-2">
                                        <Label htmlFor="fullName" className="text-xs font-semibold text-foreground">
                                            Nombre completo
                                        </Label>
                                        <div className="relative">
                                            <UserRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                            <Input
                                                id="fullName"
                                                value={fullName}
                                                onChange={(e) => setFullName(e.target.value)}
                                                placeholder="Tu nombre completo"
                                                autoComplete="name"
                                                className="pl-10 h-10 text-sm bg-background border-border/60 rounded-lg focus:border-[#0DA2E7]/50 transition-colors"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="email" className="text-xs font-semibold text-foreground">
                                            Correo electrónico
                                        </Label>
                                        <div className="relative">
                                            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                            <Input
                                                id="email"
                                                value={user?.email || ""}
                                                disabled
                                                className="pl-10 h-10 text-sm bg-muted/30 border-border/60 rounded-lg cursor-not-allowed"
                                            />
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            El correo electrónico no puede ser modificado.
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="h-px bg-border/40" />

                            {/* Información laboral */}
                            <div className="space-y-4">
                                <div>
                                    <h2 className="text-sm font-semibold text-foreground">Información laboral</h2>
                                    <p className="text-xs text-muted-foreground mt-1">
                                        Completa estos datos para identificar tu perfil dentro del equipo.
                                    </p>
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div className="space-y-2">
                                        <Label htmlFor="idCard" className="text-xs font-semibold text-foreground">
                                            Cédula
                                        </Label>
                                        <Input
                                            id="idCard"
                                            value={idCard}
                                            onChange={(e) => setIdCard(e.target.value)}
                                            placeholder="V-12345678"
                                            className="h-10 text-sm bg-background border-border/60 rounded-lg focus:border-[#0DA2E7]/50 transition-colors"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="position" className="text-xs font-semibold text-foreground">
                                            Cargo
                                        </Label>
                                        <Input
                                            id="position"
                                            value={position}
                                            onChange={(e) => setPosition(e.target.value)}
                                            placeholder="Tu cargo"
                                            className="h-10 text-sm bg-background border-border/60 rounded-lg focus:border-[#0DA2E7]/50 transition-colors"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="department" className="text-xs font-semibold text-foreground">
                                            Departamento
                                        </Label>
                                        <Input
                                            id="department"
                                            value={department}
                                            onChange={(e) => setDepartment(e.target.value)}
                                            placeholder="Tu departamento"
                                            className="h-10 text-sm bg-background border-border/60 rounded-lg focus:border-[#0DA2E7]/50 transition-colors"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="company" className="text-xs font-semibold text-foreground">
                                            Empresa
                                        </Label>
                                        <Input
                                            id="company"
                                            value={company}
                                            onChange={(e) => setCompany(e.target.value)}
                                            placeholder="Nombre de la empresa"
                                            className="h-10 text-sm bg-background border-border/60 rounded-lg focus:border-[#0DA2E7]/50 transition-colors"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="h-px bg-border/40" />

                            {/* Rol + acciones */}
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex items-start gap-3 min-w-0">
                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0DA2E7]/10">
                                        <ShieldCheck className="h-4 w-4 text-[#0DA2E7]" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium text-foreground">Rol en el sistema</p>
                                        <p className="text-xs text-muted-foreground mt-0.5">
                                            {getRoleDescription()}
                                        </p>
                                    </div>
                                </div>
                                <Button
                                    onClick={handleSaveProfile}
                                    disabled={isSaving}
                                    className="gap-2 bg-[#0DA2E7] hover:bg-[#0B8BC7] text-white shadow-sm hover:shadow-md transition-all duration-200 sm:self-end"
                                >
                                    {isSaving ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Save className="h-4 w-4" />
                                    )}
                                    Guardar cambios
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>

                {/* Info Card */}
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: 0.05 }}
                >
                    <Card className="bg-muted/20 border-border/50 shadow-none">
                        <CardContent className="flex items-start gap-3 p-4">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0DA2E7]/10">
                                <LifeBuoy className="h-4 w-4 text-[#0DA2E7]" />
                            </div>
                            <div>
                                <p className="text-sm font-medium text-foreground">¿Necesitas cambiar tu rol?</p>
                                <p className="text-xs text-muted-foreground mt-1">
                                    Los roles son asignados por administradores del sistema. Si necesitas acceso como Líder de Proyecto, contacta al administrador.
                                </p>
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>
            </div>
        </DashboardLayout>
    );
}
