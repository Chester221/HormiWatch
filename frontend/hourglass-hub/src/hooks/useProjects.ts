import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { projectsApi, tasksApi, usersApi } from '@/lib/api';
import { toast } from 'sonner';
import { normalizeTask, taskHours } from '@/lib/dashboardUtils';
import { fetchAllPages } from '@/lib/pagination';

export type Project = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  client_id?: string;
  customer_id?: string | null;
  customer_name?: string | null;
  customer_contact_id?: string | null;
  contact_id?: string | null;
  contact_name?: string | null;
  contact_email?: string | null;
  clients?: { name: string; logo_url?: string } | null;
  pool_hours?: number;
  hours_consumed?: number;
  end_date?: string;
  start_date?: string;
  hourly_rate?: number;
  created_at: string;
  created_by?: string;
  project_leader_id?: string | null;
  technicians?: { id: string; name?: string; lastName?: string }[];
  tasks?: any[];
};

export type ProjectMutationPayload = {
  title?: string;
  name?: string;
  description?: string | null;
  status?: string;
  hourlyRate?: number;
  poolHours?: number;
  startDate?: string;
  endDate?: string;
  customerContactId?: string;
  projectLeaderId?: string;
  technicianIds?: string[];
  clientId?: string;
  customerName?: string;
};

const PROJECTS_KEY = ['projects'] as const;

// ✅ NORMALIZACIÓN ÚNICA: usada por el fetch y por los updates optimistas.
const normalizeProject = (project: any, tasksByProject: Record<string, any[]> = {}): Project => {
  const normalizedProject: any = {
    id: project.id,
    name: project.title || project.name || 'Proyecto sin nombre',
    description: project.description || null,
    status: project.status || 'active',
    pool_hours: project.poolHours || project.pool_hours || 0,
    hourly_rate: project.hourlyRate || project.hourly_rate || 0,
    start_date: project.startDate || project.start_date || null,
    end_date: project.endDate || project.end_date || null,
    created_at: project.createdAt || project.created_at,
    created_by: project.createdBy || project.created_by || null,
    customer_id: project.customer_id || null,
    customer_name: project.customer_name || 'Sin cliente',
    customer_contact_id: project.customer_contact_id || project.customerContact?.id || null,
    contact_id: project.customer_contact_id || project.customerContact?.id || null,
    contact_name: project.contact_name || project.customerContact?.name || null,
    contact_email: project.contact_email || project.customerContact?.email || null,
    client_id: project.client_id || project.customer_id || null,
    clients: project.clients ??
      (project.customer_id
        ? { name: project.customer_name || 'Sin cliente' }
        : null),
    lead_id: project.lead_id || project.project_leader_id || project.projectLeader?.id || null,
    project_leader_id: project.project_leader_id || project.projectLeader?.id || null,
    leader_email: project.leader_email || project.projectLeader?.email || 'Sin líder',
    projectLeader: project.projectLeader || null,
    technicians: project.technicians || [],
    tasks: [],
  };

  const projectTasks = tasksByProject[project.id] || [];
  const totalHours = projectTasks.reduce((total: number, task: any) => total + taskHours(task), 0);

  return {
    ...normalizedProject,
    hours_consumed: totalHours,
    tasks: projectTasks,
  };
};

const restorePrevious = (queryClient: ReturnType<typeof useQueryClient>, previous: [unknown, unknown][]) => {
  if (!previous) return;
  for (const [key, data] of previous) {
    queryClient.setQueryData(key as any, data);
  }
};

const fetchProjectsList = async (signal?: AbortSignal): Promise<Project[]> => {
  try {
    const projects = await fetchAllPages<any>(
      (page, pageSignal) => projectsApi.getAll({ page, take: 100 }, pageSignal),
      { take: 100, signal },
    );
    return projects.map((project: any) => normalizeProject(project));
  } catch (err) {
    if (signal?.aborted) throw err;
    console.error('Error in useProjectsList:', err);
    return [];
  }
};

// Lista liviana de proyectos (SIN traer /tasks). Usar en vistas que no necesitan horas por tarea.
export const useProjectsList = (enabled = true) => {
  return useQuery({
    queryKey: PROJECTS_KEY,
    enabled: enabled !== false,
    staleTime: 30_000,
    retry: false,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    queryFn: ({ signal }) => fetchProjectsList(signal),
  });
};

// Compat: alias liviano (no trae tareas). Para horas/tareas embebidas usar useProjectsWithTasks().
export const useProjects = useProjectsList;

// Proyectos + tareas embebidas (solo donde se necesitan horas/progreso/export por tareas).
// Reutiliza el fetch de tareas y NO a?ade una key distinta: compone projects + tasks.
export const useProjectsWithTasks = (enabled = true) => {
  const projectsQuery = useProjectsList(enabled);
  // Reusa ['tasks', undefined, undefined] (misma query que Dashboard/Technician)
  const tasksQuery = useQuery({
    queryKey: ['tasks', undefined, undefined],
    enabled: enabled !== false,
    staleTime: 30_000,
    retry: false,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    queryFn: async ({ signal }) => {
      const rawTasks = await fetchAllPages<Record<string, unknown>>(
        (page, pageSignal) => tasksApi.getAll({ page, take: 100 }, pageSignal),
        { take: 100, signal },
      );
      return rawTasks.map(normalizeTask);
    },
  });

  const data = (projectsQuery.data ?? []).map((project: any) => {
    const tasksByProject: Record<string, any[]> = {};
    (tasksQuery.data ?? []).forEach((task: any) => {
      if (!task.project_id) return;
      (tasksByProject[task.project_id] ||= []).push(task);
    });
    return normalizeProject(project, tasksByProject);
  });

  return {
    ...projectsQuery,
    data,
    isLoading: projectsQuery.isLoading || tasksQuery.isLoading,
    isFetching: projectsQuery.isFetching || tasksQuery.isFetching,
    isError: projectsQuery.isError || tasksQuery.isError,
    error: projectsQuery.error || tasksQuery.error,
    refetch: async () => {
      const [p] = await Promise.all([projectsQuery.refetch(), tasksQuery.refetch()]);
      return p;
    },
  } as typeof projectsQuery;
};

export const useCreateProject = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (newProject: ProjectMutationPayload) => {
      // ✅ PAYLOAD CAMELCASE (0 snake_case): el DTO usa title, hourlyRate,
      // poolHours, startDate... Inyectar pool_hours/hourly_rate causaba
      // 400 "property pool_hours should not exist".
      const project = await projectsApi.create({
        title: newProject.title ?? newProject.name,
        description: newProject.description ?? undefined,
        status: newProject.status || 'IN_PROGRESS',
        ...(newProject.hourlyRate !== undefined && { hourlyRate: newProject.hourlyRate }),
        ...(newProject.poolHours !== undefined && { poolHours: newProject.poolHours }),
        ...(newProject.startDate && { startDate: newProject.startDate }),
        ...(newProject.endDate && { endDate: newProject.endDate }),
        ...(newProject.customerContactId && { customerContactId: newProject.customerContactId }),
        ...(newProject.projectLeaderId && { projectLeaderId: newProject.projectLeaderId }),
        ...(newProject.technicianIds && newProject.technicianIds.length > 0 && { technicianIds: newProject.technicianIds }),
      });
      return project;
    },
    onMutate: async (newProject) => {
      await queryClient.cancelQueries({ queryKey: PROJECTS_KEY });
      const previous = queryClient.getQueriesData({ queryKey: PROJECTS_KEY });
      const tempId = `temp-project-${Date.now()}`;

      // ✅ UPDATE OPTIMISTA: el proyecto aparece al instante
      const optimistic = normalizeProject({
        id: tempId,
        title: newProject.name || newProject.title,
        description: newProject.description,
        status: newProject.status || 'IN_PROGRESS',
        poolHours: newProject.poolHours || 0,
        hourlyRate: newProject.hourlyRate || 0,
        start_date: newProject.startDate || (newProject as any).start_date,
        end_date: newProject.endDate || (newProject as any).end_date,
        created_at: new Date().toISOString(),
        created_by: (newProject as any).created_by,
        project_leader_id: newProject.projectLeaderId,
        customer_id: newProject.clientId,
        customer_name: newProject.customerName,
        clients: newProject.clientId
          ? { name: newProject.customerName || 'Sin cliente' }
          : null,
      });

      queryClient.setQueriesData({ queryKey: PROJECTS_KEY }, (old) => {
        if (!Array.isArray(old)) return old;
        return [optimistic, ...old];
      });

      return { previous, tempId };
    },
    onSuccess: (created: any, _vars, context) => {
      if (context?.tempId) {
        const real = normalizeProject({ ...(created || {}), title: created?.title || created?.name });
        queryClient.setQueriesData({ queryKey: PROJECTS_KEY }, (old) => {
          if (!Array.isArray(old)) return old;
          return old.map((p: any) =>
            p.id === context.tempId ? { ...real, id: created?.id } : p,
          );
        });
      }
      void queryClient.invalidateQueries({ queryKey: PROJECTS_KEY });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      toast.success('Proyecto creado correctamente'); 
    },
    onError: (error: any, _vars, context) => {
      restorePrevious(queryClient, context?.previous ?? []);
      toast.error(`Error al crear proyecto: ${error.message}`);
    },
  });
};

export const useUpdateProject = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: ProjectMutationPayload }) => {
      const updated = await projectsApi.update(id, data);
      return updated;
    },
    onMutate: async ({ id, data }) => {
      await queryClient.cancelQueries({ queryKey: PROJECTS_KEY });
      const previous = queryClient.getQueriesData({ queryKey: PROJECTS_KEY });

      // ✅ UPDATE OPTIMISTA: los campos editados cambian al instante
      queryClient.setQueriesData({ queryKey: PROJECTS_KEY }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.map((p: any) => {
          if (String(p.id) !== String(id)) return p;
          const patch: any = {};
          if (data.title !== undefined) patch.name = data.title;
          if (data.name !== undefined) patch.name = data.name;
          if (data.status !== undefined) patch.status = data.status;
          if (data.poolHours !== undefined) patch.pool_hours = data.poolHours;
          if (data.hourlyRate !== undefined) patch.hourly_rate = data.hourlyRate;
          if (data.startDate !== undefined) patch.start_date = data.startDate;
          if (data.endDate !== undefined) patch.end_date = data.endDate;
          if (data.description !== undefined) patch.description = data.description;
          return { ...p, ...patch };
        });
      });

      return { previous };
    },
    onSuccess: (updated) => {
      if (updated) {
        const real = normalizeProject(updated);
        queryClient.setQueriesData({ queryKey: PROJECTS_KEY }, (old) => {
          if (!Array.isArray(old)) return old;
          return old.map((p: any) =>
            String(p.id) === String(real.id)
              ? {
                  ...p,
                  ...real,
                  tasks: p.tasks,
                  hours_consumed: p.hours_consumed,
                }
              : p,
          );
        });
      }
      void queryClient.invalidateQueries({ queryKey: PROJECTS_KEY });
      toast.success('Proyecto actualizado correctamente');
    },
    onError: (error: any, _vars, context) => {
      restorePrevious(queryClient, context?.previous ?? []);
      toast.error(`Error al actualizar proyecto: ${error.message}`);
    },
  });
};

export const useDeleteProject = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ projectId }: { projectId: string }) => {
      await projectsApi.delete(projectId);
      return true;
    },
    onMutate: async ({ projectId }) => {
      await queryClient.cancelQueries({ queryKey: PROJECTS_KEY });
      const previous = queryClient.getQueriesData({ queryKey: PROJECTS_KEY });

      // ✅ DELETE OPTIMISTA: desaparece al instante
      queryClient.setQueriesData({ queryKey: PROJECTS_KEY }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.filter((p: any) => String(p.id) !== String(projectId));
      });

      return { previous };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PROJECTS_KEY });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      toast.success('Proyecto eliminado correctamente');
    },
    onError: (error: Error, _vars, context) => {
      restorePrevious(queryClient, context?.previous ?? []);
      toast.error(error.message);
    },
  });
};