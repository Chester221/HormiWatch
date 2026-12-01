import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { Project } from './entities/project.entity';
import { ProjectPageOptionsDto } from './dto/project-page-options.dto';
import { PageDto } from '../../common/pagination/pagination.dto';
import { PageMeta } from '../../common/pagination/metadata';
import { buildRelevance } from '../../common/search/relevance';
import { User } from '../users/entities/user.entity';
import { IActiveUser } from '../auth/interface/payload.interface';
import { CustomerContact } from '../customers/entities/customer_contact.entity';
import { UsersService } from '../users/users.service';
import { ProjectResponseDto } from './dto/project-response.dto';
import { ProjectUserResponseDto } from './dto/project-user-response.dto';
import { plainToInstance } from 'class-transformer';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ProjectAssignedEvent } from 'src/mails/events/project-assigned.event';
import { ProjectUnassignedEvent } from 'src/mails/events/project-unassigned.event';
import { NotificationEmitterService } from '../notifications/services/notification-emitter.service';
import { ContractThresholdsService } from '../notifications/services/contract-thresholds.service';
import { NotificationLevel } from '../notifications/enums/notification-level.enum';

@Injectable()
export class ProjectsService {
  private readonly logger = new Logger(ProjectsService.name);

  constructor(
    @InjectRepository(Project)
    private readonly projectRepository: Repository<Project>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(CustomerContact)
    private readonly customerContactRepository: Repository<CustomerContact>,
    private readonly usersService: UsersService,
    private readonly eventEmitter: EventEmitter2,
    private readonly notifications: NotificationEmitterService,
    private readonly contractThresholds: ContractThresholdsService,
  ) {}

  private async emitProjectCreated(
    project: Project,
    creator?: IActiveUser,
  ): Promise<void> {
    let creatorUser: User | null = null;
    if (creator?.userId) {
      try {
        creatorUser = await this.usersService.findOneById(creator.userId);
      } catch {
        creatorUser = null;
      }
    }

    const creatorRole = (
      creatorUser?.role?.name ||
      creator?.role ||
      ''
    ).toLowerCase();
    const manager =
      creatorRole === 'manager' ? creatorUser : project.projectLeader;
    const extraUserIds =
      creatorRole === 'manager' &&
      creatorUser?.id &&
      creatorUser.id !== project.projectLeader?.id
        ? [creatorUser.id]
        : [];

    this.notifications.projectCreated(
      'project.created',
      NotificationLevel.INFO,
      'Proyecto creado',
      `El proyecto "${project.title}" ha sido creado y está en espera de ejecución.`,
      project.id,
      { projectId: project.id, title: project.title, status: project.status },
      extraUserIds,
    );

    const technicians = project.technicians || [];
    if (!technicians.length) return;

    const managerName = manager?.profile?.name || manager?.email || 'Manager';
    this.notifications.projectAssignment(
      project.id,
      project.title,
      managerName,
      technicians.map((t) => t.id),
    );
  }

  private emitProjectStatusChanged(
    project: Project,
    oldStatus: string,
    newStatus: string,
  ): void {
    if (!newStatus || oldStatus === newStatus) return;
    const map: Record<string, { title: string; level: NotificationLevel }> = {
      COMPLETED: { title: 'Contrato cerrado', level: NotificationLevel.INFO },
      IN_PROGRESS: {
        title: 'Proyecto iniciado',
        level: NotificationLevel.INFO,
      },
      CANCELLED: {
        title: 'Proyecto cancelado',
        level: NotificationLevel.WARNING,
      },
      PENDING: { title: 'Proyecto pausado', level: NotificationLevel.WARNING },
    };
    const msg = map[newStatus] || {
      title: 'Proyecto actualizado',
      level: NotificationLevel.INFO,
    };
    const eventKey =
      newStatus === 'COMPLETED' ? 'contract.closed' : 'contract.paused';
    this.notifications.projectChanged(
      eventKey,
      msg.level,
      msg.title,
      `El estado del proyecto "${project.title}" cambió de ${oldStatus} a ${newStatus}.`,
      project.id,
      { projectId: project.id, oldStatus, newStatus },
    );
  }

  private emitPoolRenewed(
    project: Project,
    oldPool: number,
    newPool: number,
  ): void {
    if (!(newPool > oldPool)) return;
    this.notifications.projectChanged(
      'contract.renewed',
      NotificationLevel.INFO,
      'Contrato renovado',
      `El proyecto "${project.title}" recibió más horas de pool: ${oldPool}h → ${newPool}h.`,
      project.id,
      { projectId: project.id, oldPool, newPool },
    );
  }

  private dateKey(
    value: { toString(): string } | null | undefined,
  ): string | null {
    if (value === null || value === undefined) return null;
    return value.toString();
  }

  private collectProjectChangeLabels(
    previous: {
      title: string;
      description: string | null;
      hourlyRate: number;
      startDate: string | null;
      endDate: string | null;
      projectLeaderId: string | null;
      technicianIds: string[];
      customerContactId: string | null;
    },
    project: Project,
  ): string[] {
    const current = {
      title: project.title || '',
      description: project.description ?? null,
      hourlyRate: Number(project.hourlyRate ?? 0),
      startDate: this.dateKey(project.startDate),
      endDate: this.dateKey(project.endDate),
      projectLeaderId: project.projectLeader?.id ?? null,
      technicianIds: (project.technicians || []).map((t) => t.id).sort(),
      customerContactId: project.customerContact?.id ?? null,
    };

    const sameTechnicians =
      previous.technicianIds.length === current.technicianIds.length &&
      previous.technicianIds.every(
        (id, index) => id === current.technicianIds[index],
      );

    const changes: string[] = [];
    const addIfChanged = (label: string, changed: boolean) => {
      if (changed) changes.push(label);
    };

    addIfChanged('nombre', (previous.title || '') !== current.title);
    addIfChanged(
      'descripción',
      (previous.description ?? '') !== (current.description ?? ''),
    );
    addIfChanged('tarifa por hora', previous.hourlyRate !== current.hourlyRate);
    addIfChanged('fecha de inicio', previous.startDate !== current.startDate);
    addIfChanged('fecha de fin', previous.endDate !== current.endDate);
    addIfChanged('líder', previous.projectLeaderId !== current.projectLeaderId);
    addIfChanged('técnicos asignados', !sameTechnicians);
    addIfChanged(
      'contacto del cliente',
      previous.customerContactId !== current.customerContactId,
    );

    return changes;
  }

  private async resolveActorName(user?: IActiveUser): Promise<string> {
    if (!user?.userId) return 'Sistema';
    try {
      const actor = await this.usersService.findOneById(user.userId);
      return actor.profile?.name || actor.email || user.userId;
    } catch {
      return user.userId;
    }
  }

  async create(
    createProjectDto: CreateProjectDto,
    creator?: IActiveUser,
  ): Promise<ProjectResponseDto> {
    const {
      projectLeaderId,
      technicianIds,
      customerContactId,
      ...projectData
    } = createProjectDto;

    this.logger.log(`Creating new project: ${projectData.title}`);

    // 1. Validate Project Leader (Manager)
    const leader = await this.userRepository.findOne({
      where: { id: projectLeaderId },
      relations: ['role', 'profile'],
    });

    if (!leader) {
      throw new NotFoundException(
        `Project Leader with ID ${projectLeaderId} not found`,
      );
    }

    const roleName = leader.role?.name?.toLowerCase() || '';
    if (roleName !== 'manager' && roleName !== 'admin') {
      throw new BadRequestException(
        `User ${leader.email} is not a Manager or Admin. Current role: ${leader.role.name}. Only Managers/Admins can be Project Leaders.`,
      );
    }

    // 2. Validate Technicians
    let technicians: User[] = [];
    if (technicianIds && technicianIds.length > 0) {
      technicians = await this.userRepository.find({
        where: { id: In(technicianIds) },
        relations: ['role', 'profile'],
      });

      if (technicians.length !== technicianIds.length) {
        throw new NotFoundException('One or more technicians not found');
      }

      for (const tech of technicians) {
        const techRole = tech.role?.name?.toLowerCase() || '';
        if (techRole !== 'technician' && techRole !== 'employee') {
          throw new BadRequestException(
            `User ${tech.email} is not a Technician or Employee. Current role: ${tech.role?.name}`,
          );
        }
      }
    }

    // 3. Validate Customer Contact
    const customerContact = await this.customerContactRepository.findOne({
      where: { id: customerContactId },
    });

    if (!customerContact) {
      this.logger.warn(
        `Customer Contact with ID ${customerContactId} not found`,
      );
      throw new NotFoundException(
        `Customer Contact with ID ${customerContactId} not found`,
      );
    }

    // 4. Create Project
    const project = this.projectRepository.create({
      ...projectData,
      projectLeader: leader,
      technicians: technicians,
      customerContact: customerContact,
    });

    const savedProject = await this.projectRepository.save(project);
    this.logger.log(`Project created successfully with ID: ${savedProject.id}`);

    // Emit Assignment Events
    if (savedProject.technicians && savedProject.technicians.length > 0) {
      for (const tech of savedProject.technicians) {
        if (tech.email) {
          this.eventEmitter.emit(
            'project.assigned',
            new ProjectAssignedEvent(
              tech.email,
              tech.profile?.name || 'Technician',
              savedProject.title,
              savedProject.description || 'No description provided',
              savedProject.id,
              savedProject.startDate?.toString(),
              savedProject.poolHours,
            ),
          );
        }
      }
    }

    // Notificación multicanal: proyecto creado + evaluación de umbrales
    await this.emitProjectCreated(savedProject, creator);
    void this.contractThresholds.checkAndNotify(savedProject.id);

    return this.mapToResponseDto(savedProject);
  }

  async findAll(
    pageOptionsDto: ProjectPageOptionsDto,
    user?: IActiveUser,
  ): Promise<PageDto<ProjectResponseDto>> {
    this.logger.log('Fetching projects with filters');
    const queryBuilder = this.projectRepository.createQueryBuilder('project');

    // ✅ INCLUIR TODAS LAS RELACIONES NECESARIAS
    queryBuilder
      .leftJoinAndSelect('project.projectLeader', 'projectLeader')
      .leftJoinAndSelect('projectLeader.profile', 'leaderProfile')
      .leftJoinAndSelect('projectLeader.role', 'leaderRole')
      .leftJoinAndSelect('project.technicians', 'technicians')
      .leftJoinAndSelect('technicians.profile', 'techProfile')
      .leftJoinAndSelect('technicians.role', 'techRole')
      .leftJoinAndSelect('project.customerContact', 'customerContact')
      .leftJoinAndSelect('customerContact.customer', 'customer')
      .leftJoinAndSelect('project.tasks', 'tasks');

    if (pageOptionsDto.status) {
      queryBuilder.andWhere('project.status = :status', {
        status: pageOptionsDto.status,
      });
    }

    if (pageOptionsDto.leaderId) {
      queryBuilder.andWhere('projectLeader.id = :leaderId', {
        leaderId: pageOptionsDto.leaderId,
      });
    }

    if (pageOptionsDto.technicianId) {
      queryBuilder.andWhere('technicians.id = :technicianId', {
        technicianId: pageOptionsDto.technicianId,
      });
    }

    if (this.isTechnician(user)) {
      queryBuilder.andWhere('technicians.id = :userId', {
        userId: user.userId,
      });
    }

    if (pageOptionsDto.q) {
      const q = `%${pageOptionsDto.q}%`;
      if (pageOptionsDto.matchRelations) {
        // El buscador global debe encontrar también proyectos por el nombre
        // de su líder o de su cliente (joins ya presentes más arriba).
        queryBuilder.andWhere(
          '(project.title ILIKE :q OR project.description ILIKE :q OR leaderProfile.full_name ILIKE :q OR leaderProfile.name ILIKE :q OR leaderProfile.lastName ILIKE :q OR customer.name ILIKE :q)',
          { q },
        );
      } else {
        queryBuilder.andWhere('project.title ILIKE :q', { q });
      }
    }

    if (pageOptionsDto.q && pageOptionsDto.rankByPrefix) {
      const relevance = buildRelevance(pageOptionsDto.q, {
        primary: 'project.title',
        related: [
          'project.description',
          'leaderProfile.full_name',
          'leaderProfile.name',
          'leaderProfile.lastName',
          'customer.name',
        ],
      });
      queryBuilder
        .addSelect(relevance.expression, 'search_relevance')
        .setParameters(relevance.params);
    }

    if (pageOptionsDto.rankByPrefix) {
      queryBuilder
        .orderBy('search_relevance', 'ASC')
        .addOrderBy('project.createdAt', pageOptionsDto.order);
    } else {
      queryBuilder.orderBy('project.createdAt', pageOptionsDto.order);
    }

    queryBuilder.skip(pageOptionsDto.skip).take(pageOptionsDto.take);

    const itemCount = await queryBuilder.getCount();
    const { entities } = await queryBuilder.getRawAndEntities();

    const pageMetaDto = new PageMeta(pageOptionsDto, itemCount);

    // ✅ MAPEAR CON LOS DATOS COMPLETOS
    const dtos = entities.map((entity) => {
      const dto = this.mapToResponseDto(entity);

      // ✅ AGREGAR DATOS DEL CLIENTE
      if (entity.customerContact?.customer) {
        dto.customer_id = entity.customerContact.customer.id;
        dto.customer_name = entity.customerContact.customer.name;
        dto.contact_name = entity.customerContact.name;
        dto.contact_email = entity.customerContact.email;
      }

      // ✅ AGREGAR DATOS DEL LÍDER
      if (entity.projectLeader) {
        dto.leader_email = entity.projectLeader.email;
        dto.leader_name =
          entity.projectLeader.profile?.name || entity.projectLeader.email;
      }

      return dto;
    });

    return new PageDto(dtos, pageMetaDto);
  }

  async findOne(id: string, user?: IActiveUser): Promise<ProjectResponseDto> {
    const project = await this.projectRepository.findOne({
      where: { id },
      relations: [
        'projectLeader',
        'projectLeader.profile',
        'projectLeader.role',
        'technicians',
        'technicians.profile',
        'technicians.role',
        'tasks',
        'customerContact',
        'customerContact.customer',
      ],
    });

    if (!project) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }

    if (this.isTechnician(user)) {
      const isMember =
        project.technicians?.some((t) => t.id === user.userId) ||
        project.projectLeader?.id === user.userId;
      if (!isMember) {
        throw new ForbiddenException('You do not have access to this project');
      }
    }

    return this.mapToResponseDto(project);
  }

  async update(
    id: string,
    updateProjectDto: UpdateProjectDto,
    user?: IActiveUser,
  ): Promise<ProjectResponseDto> {
    this.logger.log(`Updating project with ID: ${id}`);
    const project = await this.projectRepository.findOne({
      where: { id },
      relations: [
        'projectLeader',
        'projectLeader.profile',
        'projectLeader.role',
        'technicians',
        'technicians.profile',
        'technicians.role',
        'customerContact',
        'customerContact.customer',
      ],
    });

    if (!project) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }

    const { projectLeaderId, technicianIds, customerContactId, ...updateData } =
      updateProjectDto;

    // Capturar estado previo para eventos de dominio y diferencias
    const oldStatus = project.status;
    const oldPool = project.poolHours;
    const previous = {
      title: project.title,
      description: project.description ?? null,
      hourlyRate: Number(project.hourlyRate ?? 0),
      startDate: this.dateKey(project.startDate),
      endDate: this.dateKey(project.endDate),
      projectLeaderId: project.projectLeader?.id ?? null,
      technicianIds: (project.technicians || []).map((t) => t.id).sort(),
      customerContactId: project.customerContact?.id ?? null,
    };

    // Update Scalar fields
    Object.assign(project, updateData);

    // Update Relations
    if (projectLeaderId) {
      const leader = await this.userRepository.findOne({
        where: { id: projectLeaderId },
        relations: ['role', 'profile'],
      });
      if (!leader)
        throw new NotFoundException(
          `Project Leader with ID ${projectLeaderId} not found`,
        );

      const roleName = leader.role?.name?.toLowerCase() || '';
      if (roleName !== 'manager' && roleName !== 'admin') {
        throw new BadRequestException(
          `User ${leader.email} is not a Manager or Admin. Current role: ${leader.role?.name}`,
        );
      }
      project.projectLeader = leader;
    }

    // Capture old technicians for event diffing
    const oldTechnicians = project.technicians || [];

    if (technicianIds) {
      const technicians = await this.userRepository.find({
        where: { id: In(technicianIds) },
        relations: ['role', 'profile'],
      });
      if (technicians.length !== technicianIds.length) {
        throw new NotFoundException('One or more technicians not found');
      }

      for (const tech of technicians) {
        const techRole = tech.role?.name?.toLowerCase() || '';
        if (techRole !== 'technician' && techRole !== 'employee') {
          throw new BadRequestException(
            `User ${tech.email} is not a Technician or Employee. Current role: ${tech.role?.name}`,
          );
        }
      }
      project.technicians = technicians;

      // Handle Events
      const oldTechIds = oldTechnicians.map((t) => t.id);
      const newTechIds = technicians.map((t) => t.id);

      // Added Technicians
      const addedTechs = technicians.filter((t) => !oldTechIds.includes(t.id));
      for (const tech of addedTechs) {
        if (tech.email) {
          this.eventEmitter.emit(
            'project.assigned',
            new ProjectAssignedEvent(
              tech.email,
              tech.profile?.name || 'Technician',
              project.title,
              project.description || 'No description provided',
              project.id,
              project.startDate?.toString(),
              project.poolHours,
            ),
          );
        }
      }

      // Removed Technicians
      const removedTechs = oldTechnicians.filter(
        (t) => !newTechIds.includes(t.id),
      );
      for (const tech of removedTechs) {
        if (tech.email) {
          this.eventEmitter.emit(
            'project.unassigned',
            new ProjectUnassignedEvent(
              tech.email,
              tech.profile?.name || 'Technician',
              project.title,
              project.id,
            ),
          );
        }
      }
    }

    if (customerContactId) {
      const contact = await this.customerContactRepository.findOne({
        where: { id: customerContactId },
      });
      if (!contact)
        throw new NotFoundException(
          `Customer Contact with ID ${customerContactId} not found`,
        );
      project.customerContact = contact;
    }

    const savedProject = await this.projectRepository.save(project);

    // Notificaciones multicanal por cambios de dominio
    this.emitPoolRenewed(savedProject, oldPool, savedProject.poolHours);
    this.emitProjectStatusChanged(savedProject, oldStatus, savedProject.status);

    const changes = this.collectProjectChangeLabels(previous, savedProject);
    if (changes.length) {
      const actorName = await this.resolveActorName(user);
      this.notifications.projectChanged(
        'project.updated',
        NotificationLevel.INFO,
        'Proyecto modificado',
        `El proyecto "${savedProject.title}" fue modificado por ${actorName}. Cambios: ${changes.join(', ')}.`,
        savedProject.id,
        {
          projectId: savedProject.id,
          title: savedProject.title,
          actorName,
          changes,
          status: savedProject.status,
        },
      );
    }

    void this.contractThresholds.checkAndNotify(savedProject.id);

    return this.mapToResponseDto(savedProject);
  }

  async remove(id: string): Promise<void> {
    this.logger.log(`Soft deleting project with ID: ${id}`);
    const project = await this.projectRepository.findOne({ where: { id } });
    const deleteResult = await this.projectRepository.softDelete({ id });
    if (deleteResult.affected === 0) {
      this.logger.warn(`Project with ID ${id} not found for deletion`);
      throw new NotFoundException(`Project with ID ${id} not found`);
    }
    if (project) {
      this.notifications.projectChanged(
        'project.deleted',
        NotificationLevel.WARNING,
        'Proyecto eliminado',
        `El proyecto "${project.title}" fue eliminado del sistema.`,
        id,
        { projectId: id, title: project.title },
      );
    }
  }

  async restore(id: string): Promise<ProjectResponseDto> {
    this.logger.log(`Restoring project with ID: ${id}`);
    const restoreResult = await this.projectRepository.restore({ id });
    if (restoreResult.affected === 0) {
      this.logger.warn(`Project with ID ${id} not found for restoration`);
      throw new NotFoundException(`Project with ID ${id} not found`);
    }
    return this.findOne(id);
  }

  private isTechnician(user?: IActiveUser): user is IActiveUser {
    return !!user && String(user.role).toLowerCase() === 'technician';
  }

  async findLeaders(): Promise<User[]> {
    return this.usersService.findManagers();
  }

  async findTechnicians(): Promise<User[]> {
    return this.usersService.findTechnicians();
  }

  private mapToResponseDto(project: Project): ProjectResponseDto {
    const dto = plainToInstance(ProjectResponseDto, project, {
      excludeExtraneousValues: true,
    });

    if (project.projectLeader) {
      dto.projectLeader = this.mapUserToProjectUserDto(project.projectLeader);
    }

    if (project.technicians) {
      dto.technicians = project.technicians.map((t) =>
        this.mapUserToProjectUserDto(t),
      );
    }

    // Calculated property from entity getter
    dto.poolHoursWorked = project.poolHoursWorked;

    // ✅ AGREGAR DATOS DEL CLIENTE Y CONTACTO
    if (project.customerContact) {
      if (project.customerContact.customer) {
        dto.customer_id = project.customerContact.customer.id;
        dto.customer_name = project.customerContact.customer.name;
      }
      dto.customer_contact_id = project.customerContact.id;
      dto.contact_name = project.customerContact.name;
      dto.contact_email = project.customerContact.email;
    }

    // ✅ AGREGAR DATOS DEL LÍDER
    if (project.projectLeader) {
      dto.leader_email = project.projectLeader.email;
      dto.leader_name =
        project.projectLeader.profile?.name || project.projectLeader.email;
    }

    return dto;
  }

  private mapUserToProjectUserDto(user: User): ProjectUserResponseDto {
    return {
      id: user.id,
      name: user.profile?.name,
      lastName: user.profile?.lastName,
      role: user.role?.name,
      position: user.profile?.position,
      idCard: user.profile?.idCard,
      profilePicture: user.profile?.profilePicture,
      metadata: {
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        deletedAt: user.deletedAt,
      },
    } as ProjectUserResponseDto;
  }
}
