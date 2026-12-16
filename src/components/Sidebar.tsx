import React, { useState, useEffect, useMemo } from 'react';
import { 
  Building2,
  LayoutDashboard, 
  Calendar,
  CalendarDays,
  Layers,
  GraduationCap,
  BookOpen,
  Users,
  Clock,
  UserCheck,
  Award,
  ShieldAlert,
  FileText,
  FileCheck2,
  FileSpreadsheet,
  FileBox,
  ClipboardList,
  DollarSign,
  TrendingUp,
  Library,
  Boxes,
  UserCog,
  Settings,
  ShieldCheck,
  Database,
  LifeBuoy,
  User,
  LogOut,
  ChevronRight,
  Gavel,
  CreditCard,
  Calculator,
  MessageSquare,
  BarChart3,
  Search,
  Compass,
  Sparkles,
  History,
  CalendarCheck,
  Wallet,
  ClipboardCheck,
  PackageCheck,
  UserPlus,
  Archive,
  Zap,
  MessageCircle,
  Scale,
  Banknote,
  FileBarChart
} from 'lucide-react';
import { UserRole, Funcionario } from '../types';
import { dbService } from '../services/storage';
import { resolverPermissoesDelegacaoEComissao } from '../utils/delegationAndCommissionHelper';

export type NavTab = 
  // PRINCIPAL
  | 'dashboard'
  // ACADÊMICO
  | 'ano_lectivo'
  | 'periodos_letivos'
  | 'calendario_escolar'
  | 'classes'
  | 'cursos'
  | 'disciplinas'
  | 'turmas'
  | 'turnos'
  | 'horarios'
  | 'presencas'
  | 'plano_atividades'
  | 'provas_fiscalizacao'
  // GESTÃO
  | 'alunos'
  | 'consultas_admissao'
  | 'historico_escolar'
  | 'arquivo_finalistas'
  | 'professores'
  | 'coordenacao'
  | 'comissao_juri'
  | 'comissoes_trabalho'
  | 'delegacao_poderes'
  | 'direcao'
  // DOCUMENTOS
  | 'declaracoes'
  | 'certificados'
  | 'pautas'
  | 'boletins'
  | 'termos_exame'
  | 'passes_escolares'
  // FINANCEIRO
  | 'pagamentos'
  | 'cobranca_rapida'
  | 'lembrete_whatsapp'
  | 'registo_anulacoes'
  | 'receitas_despesas'
  | 'relatorios_financeiros'
  | 'salarios'
  | 'relatorio_salarial'
  | 'minhas_financas'
  // RELATÓRIOS & ESTATÍSTICAS
  | 'relatorios'
  | 'estatisticas'
  // OUTROS
  | 'biblioteca'
  | 'patrimonio'
  | 'estoque_limpeza'
  | 'mapa_ferias'
  // SISTEMA
  | 'usuarios_perfis'
  | 'configuracoes'
  | 'formulas_notas'
  | 'auditoria_logs'
  | 'backup_restauro'
  | 'apoio_tecnico'
  // MEU PERFIL
  | 'meu_perfil'
  // Compatibilidade legada
  | 'admin_escolas'
  | 'academico'
  | 'estudantes'
  | 'avaliacoes'
  | 'rh'
  | 'financeiro'
  | 'comunicacao'
  | 'documentos'
  | 'sistema'
  | 'auditoria'
  | 'arquitetura';

export interface MenuGroup {
  categoria: string;
  items: {
    id: NavTab;
    label: string;
    icon: React.ElementType;
    roles: UserRole[];
    badge?: string;
  }[];
}

interface SidebarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  userRole: UserRole;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  currentUser?: Funcionario;
  onLogout?: () => void;
  onOpenTour?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  userRole,
  mobileMenuOpen,
  setMobileMenuOpen,
  currentUser,
  onLogout,
  onOpenTour
}) => {
  if (userRole === 'Encarregado') return null;

  const menuGrupos: MenuGroup[] = [
    {
      categoria: 'INÍCIO & DIA-A-DIA',
      items: [
        {
          id: 'dashboard',
          label: userRole === 'AdminGeral' ? 'Painel Central' : 'Início',
          icon: LayoutDashboard,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'SubdirectorAdministrativo', 'SubdiretorAdministrativo', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Professor', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'Tesoureiro', 'Bibliotecario', 'Estagiario', 'TecnicoTI', 'AuxiliarLimpeza', 'Encarregado']
        },
        {
          id: 'presencas',
          label: 'Presenças',
          icon: ClipboardList,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Professor', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'Estagiario']
        },
        {
          id: 'horarios',
          label: userRole === 'Professor' ? 'Meu Horário' : 'Horários',
          icon: Clock,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Professor', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'Bibliotecario', 'Estagiario']
        },
        {
          id: 'avaliacoes',
          label: 'Notas (MAC)',
          icon: BarChart3,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'CoordenadorTurno', 'Professor']
        },
        {
          id: 'provas_fiscalizacao',
          label: 'Provas & Atas',
          icon: ClipboardCheck,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Professor']
        },
        {
          id: 'plano_atividades',
          label: 'Planos',
          icon: CalendarCheck,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'Tesoureiro', 'Professor']
        }
      ]
    },
    {
      categoria: 'REDE NACIONAL',
      items: [
        {
          id: 'admin_escolas',
          label: 'Escolas',
          icon: Building2,
          roles: ['AdminGeral']
        }
      ]
    },
    {
      categoria: 'PESSOAS & PASSES',
      items: [
        {
          id: 'alunos',
          label: 'Alunos',
          icon: Users,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'Professor', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'Encarregado', 'SecretarioEscolar', 'CoordenadorDisciplina']
        },
        {
          id: 'consultas_admissao',
          label: 'Admissões',
          icon: UserPlus,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar']
        },
        {
          id: 'professores',
          label: 'Pessoal',
          icon: UserCheck,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico']
        },
        {
          id: 'passes_escolares',
          label: 'Passes',
          icon: CreditCard,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar']
        },
        {
          id: 'comissao_juri',
          label: 'Júris',
          icon: Gavel,
          roles: ['DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'Professor']
        },
        {
          id: 'comissoes_trabalho',
          label: 'Comissões',
          icon: ClipboardCheck,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'ChefeSecretaria', 'Secretaria', 'Secretario', 'SecretarioEscolar', 'Professor', 'Tesoureiro', 'Bibliotecario', 'TecnicoTI', 'Estagiario', 'AuxiliarLimpeza']
        },
        {
          id: 'delegacao_poderes',
          label: 'Delegações',
          icon: Award,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'ChefeSecretaria', 'Secretaria', 'Secretario', 'SecretarioEscolar', 'Professor', 'Tesoureiro', 'Bibliotecario', 'TecnicoTI', 'Estagiario', 'AuxiliarLimpeza']
        },
        {
          id: 'direcao',
          label: 'Direção',
          icon: ShieldAlert,
          roles: ['DiretorGeral', 'SubdirectorAdministrativo', 'SubdiretorAdministrativo', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'ChefeSecretaria', 'Secretaria', 'Secretario', 'SecretarioEscolar', 'Professor', 'Tesoureiro', 'Bibliotecario', 'TecnicoTI', 'Estagiario', 'AuxiliarLimpeza']
        },
        {
          id: 'mapa_ferias',
          label: 'Férias',
          icon: CalendarDays,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'Secretaria', 'Tesoureiro', 'Bibliotecario', 'TecnicoTI', 'Estagiario', 'AuxiliarLimpeza']
        }
      ]
    },
    {
      categoria: 'SECRETARIA & ENSINO',
      items: [
        {
          id: 'ano_lectivo',
          label: 'Ano Letivo',
          icon: Calendar,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico']
        },
        {
          id: 'periodos_letivos',
          label: 'Períodos',
          icon: CalendarDays,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'CoordenadorTurno', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar']
        },
        {
          id: 'calendario_escolar',
          label: 'Calendário',
          icon: CalendarDays,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Professor', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'Tesoureiro', 'Bibliotecario', 'Estagiario', 'TecnicoTI', 'AuxiliarLimpeza', 'Encarregado']
        },
        {
          id: 'classes',
          label: 'Classes',
          icon: Layers,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'CoordenadorTurno', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar']
        },
        {
          id: 'cursos',
          label: 'Cursos',
          icon: GraduationCap,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'CoordenadorTurno', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar']
        },
        {
          id: 'disciplinas',
          label: 'Disciplinas',
          icon: BookOpen,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'CoordenadorTurno', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar']
        },
        {
          id: 'turmas',
          label: 'Turmas',
          icon: Users,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'CoordenadorTurno', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar']
        },
        {
          id: 'turnos',
          label: 'Turnos',
          icon: Clock,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar']
        },
        {
          id: 'coordenacao',
          label: userRole === 'Professor' ? 'Notas Turma' : 'Coordenação',
          icon: Award,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'Professor']
        },
        {
          id: 'historico_escolar',
          label: 'Histórico',
          icon: History,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'CoordenadorDisciplina']
        },
        {
          id: 'arquivo_finalistas',
          label: 'Finalistas',
          icon: Archive,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar']
        }
      ]
    },
    {
      categoria: 'DOCUMENTOS & RELATÓRIOS',
      items: [
        {
          id: 'declaracoes',
          label: 'Declarações',
          icon: FileText,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar']
        },
        {
          id: 'certificados',
          label: 'Certificados',
          icon: FileCheck2,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar']
        },
        {
          id: 'pautas',
          label: 'Pautas',
          icon: FileSpreadsheet,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Professor', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar']
        },
        {
          id: 'boletins',
          label: 'Boletins',
          icon: FileBox,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Professor', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'Encarregado']
        },
        {
          id: 'termos_exame',
          label: 'Termos',
          icon: ClipboardList,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar']
        },
        {
          id: 'relatorios',
          label: 'Relatórios',
          icon: FileSpreadsheet,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Professor', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'TecnicoTI']
        },
        {
          id: 'estatisticas',
          label: 'Estatísticas',
          icon: TrendingUp,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Professor', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'TecnicoTI']
        }
      ]
    },
    {
      categoria: 'FINANÇAS & SALÁRIOS',
      items: [
        {
          id: 'pagamentos',
          label: 'Caixa & Propinas',
          icon: DollarSign,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'Encarregado', 'Tesoureiro', 'SecretarioEscolar']
        },
        {
          id: 'cobranca_rapida',
          label: 'Cobrança Rápida',
          icon: Zap,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'Tesoureiro', 'SecretarioEscolar']
        },
        {
          id: 'salarios',
          label: ['AdminGeral', 'DiretorGeral', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'ChefeSecretaria', 'Tesoureiro', 'SecretarioEscolar'].includes(userRole) ? 'Salários' : 'Meu Salário',
          icon: Banknote,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Professor', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'Tesoureiro', 'Bibliotecario', 'Estagiario', 'TecnicoTI', 'AuxiliarLimpeza']
        },
        {
          id: 'relatorio_salarial',
          label: 'Rel. Salários',
          icon: FileBarChart,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'ChefeSecretaria', 'Tesoureiro', 'SecretarioEscolar']
        },
        {
          id: 'receitas_despesas',
          label: 'Despesas & Caixa',
          icon: Scale,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'ChefeSecretaria', 'Tesoureiro', 'SecretarioEscolar']
        },
        {
          id: 'relatorios_financeiros',
          label: 'Balancete',
          icon: TrendingUp,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'ChefeSecretaria', 'Tesoureiro', 'SecretarioEscolar']
        },
        {
          id: 'lembrete_whatsapp',
          label: 'Avisos Caixa',
          icon: MessageCircle,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'ChefeSecretaria', 'Tesoureiro', 'SecretarioEscolar']
        },
        {
          id: 'registo_anulacoes',
          label: 'Anulações',
          icon: History,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'ChefeSecretaria', 'Tesoureiro', 'SecretarioEscolar']
        },
        {
          id: 'minhas_financas',
          label: 'Minhas Finanças',
          icon: Wallet,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'SubdirectorAdministrativo', 'SubdiretorAdministrativo', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Professor', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'Tesoureiro', 'Bibliotecario', 'Estagiario', 'TecnicoTI', 'AuxiliarLimpeza']
        }
      ]
    },
    {
      categoria: 'COMUNIDADE & LOGÍSTICA',
      items: [
        {
          id: 'comunicacao',
          label: 'Mensagens',
          icon: MessageSquare,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'Professor', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'Encarregado', 'SecretarioEscolar', 'CoordenadorDisciplina', 'Tesoureiro', 'Bibliotecario', 'Estagiario', 'TecnicoTI', 'AuxiliarLimpeza']
        },
        {
          id: 'biblioteca',
          label: 'Biblioteca',
          icon: Library,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Professor', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'Bibliotecario', 'Encarregado', 'Tesoureiro', 'Estagiario', 'TecnicoTI']
        },
        {
          id: 'patrimonio',
          label: 'Património',
          icon: Boxes,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'Tesoureiro', 'TecnicoTI']
        },
        {
          id: 'estoque_limpeza',
          label: 'Limpeza',
          icon: PackageCheck,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'AuxiliarLimpeza']
        }
      ]
    },
    {
      categoria: 'CONFIGURAÇÕES & SISTEMA',
      items: [
        {
          id: 'configuracoes',
          label: 'Configurações',
          icon: Settings,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'TecnicoTI']
        },
        {
          id: 'usuarios_perfis',
          label: userRole === 'AdminGeral' ? 'Diretores' : 'Usuários',
          icon: UserCog,
          roles: ['AdminGeral', 'DiretorGeral', 'TecnicoTI', 'SecretarioEscolar']
        },
        {
          id: 'formulas_notas',
          label: 'Fórmulas',
          icon: Calculator,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico']
        },
        {
          id: 'auditoria_logs',
          label: 'Auditoria',
          icon: ShieldCheck,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico', 'CoordenadorTurno', 'CoordenadorDisciplina', 'ChefeSecretaria', 'Secretaria', 'Secretario', 'SecretarioEscolar', 'Professor', 'Tesoureiro', 'Bibliotecario', 'TecnicoTI', 'Estagiario', 'AuxiliarLimpeza']
        },
        {
          id: 'backup_restauro',
          label: 'Backup',
          icon: Database,
          roles: ['AdminGeral', 'DiretorGeral', 'TecnicoTI']
        },
        {
          id: 'apoio_tecnico',
          label: 'Suporte',
          icon: LifeBuoy,
          roles: ['AdminGeral', 'DiretorGeral', 'TecnicoTI']
        },
        {
          id: 'meu_perfil',
          label: 'Meu Perfil',
          icon: User,
          roles: ['AdminGeral', 'DiretorGeral', 'SubdiretorPedagogico', 'CoordenadorPedagogico', 'SubdirectorAdministrativo', 'SubdiretorAdministrativo', 'CoordenadorTurno', 'CoordenadorDisciplina', 'Professor', 'Secretaria', 'ChefeSecretaria', 'Secretario', 'SecretarioEscolar', 'Tesoureiro', 'Bibliotecario', 'Estagiario', 'TecnicoTI', 'AuxiliarLimpeza', 'Encarregado']
        }
      ]
    }
  ];

  const [filtroMenu, setFiltroMenu] = useState('');
  const [sidebarTick, setSidebarTick] = useState(0);
  const [gruposRecolhidos, setGruposRecolhidos] = useState<Record<string, boolean>>({});
  const [uiDesignMode, setUiDesignMode] = useState<'classico' | 'moderno_hub'>(() => dbService.getUiDesignMode());
  const [hubCorDestaque, setHubCorDestaque] = useState<string>(() => dbService.getHubCorDestaque());

  const alternarGrupo = (categoria: string) => {
    setGruposRecolhidos((prev) => ({ ...prev, [categoria]: !prev[categoria] }));
  };

  useEffect(() => {
    const refresh = () => {
      setSidebarTick(v => v + 1);
      setUiDesignMode(dbService.getUiDesignMode());
      setHubCorDestaque(dbService.getHubCorDestaque());
    };
    const onLocalWrite = (ev: Event) => {
      const key = (ev as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || ['sge_juris', 'sge_turmas', 'sge_coordenacoes', 'sge_atribuicoes', 'sge_delegacoes_poderes', 'sge_delegacoes_cobranca', 'sge_comissoes_trabalho', 'sge_escolas', 'sge_active_escola_id', 'sge_configuracao_sistema'].includes(key)) {
        refresh();
      }
    };
    window.addEventListener('sge_local_write', onLocalWrite);
    window.addEventListener('sge_dados_atualizados_remoto', refresh);
    window.addEventListener('sge_ano_lectivo_alterado', refresh);
    window.addEventListener('sge_ui_design_changed', refresh);
    window.addEventListener('sge_configuracao_sistema_atualizada', refresh);
    return () => {
      window.removeEventListener('sge_local_write', onLocalWrite);
      window.removeEventListener('sge_dados_atualizados_remoto', refresh);
      window.removeEventListener('sge_ano_lectivo_alterado', refresh);
      window.removeEventListener('sge_ui_design_changed', refresh);
      window.removeEventListener('sge_configuracao_sistema_atualizada', refresh);
    };
  }, []);

  const isModernoHub = uiDesignMode === 'moderno_hub';

  const menuContext = useMemo(() => {
    const escolaAtiva = dbService.getEscolaAtiva();
    const configSistema = dbService.getConfiguracaoSistema();
    const escId = escolaAtiva?.id || '';
    const anoAtivo = escolaAtiva?.anoLectivoActivo || '';
    const visibilidade = dbService.getVisibilidadeEfetivaUsuario(currentUser, escolaAtiva);
    const temSessaoApoioAtiva = Boolean(escolaAtiva?.sessaoApoioTecnicoAtiva);
    const permissoesDC = resolverPermissoesDelegacaoEComissao(currentUser, escId, anoAtivo);
    const temDelegacaoMatriculas = permissoesDC.temDelegacaoMatriculas;
    const temDelegacaoCobranca = permissoesDC.temDelegacaoCobranca;
    const temInterinidade = permissoesDC.temInterinidade;

    const isProf = userRole === 'Professor' && Boolean(currentUser);
    const jurisProf = isProf && currentUser
      ? dbService.getJuris(escId, anoAtivo).filter(j =>
          j.estado !== 'Encerrada' &&
          (j.presidenteId === currentUser.id ||
            j.secretarioId === currentUser.id ||
            j.membros?.some(
              m =>
                m.usuarioId === currentUser.id ||
                (currentUser.nomeCompleto && m.nome?.toLowerCase().trim() === currentUser.nomeCompleto.toLowerCase().trim())
            ))
        )
      : [];
    const turmasCoordProf = isProf && currentUser
      ? dbService.getTurmas(escId, anoAtivo).filter(t => t.coordenadorId === currentUser.id)
      : [];
    const coordsProf = isProf && currentUser
      ? dbService.getCoordenacoes(escId, anoAtivo).filter(c => (c.funcionarioId === currentUser.id || c.professorId === currentUser.id) && c.ativo !== false)
      : [];
    const atribsCoordProf = isProf && currentUser
      ? dbService.getAtribuicoes(escId, anoAtivo).filter(a => a.professorId === currentUser.id && Boolean(a.ehCoordenadorTurma))
      : [];

    const ehMembroComissaoTrabalho = permissoesDC.ehMembroComissaoTrabalho;
    const ehExecutivoComissoes = ['DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo', 'CoordenadorPedagogico'].includes(userRole);
    const ehExecutivoDelegacoes = [
      'DiretorGeral',
      'SubdiretorPedagogico',
      'SubdiretorAdministrativo',
      'SubdirectorAdministrativo',
      'CoordenadorPedagogico',
      'CoordenadorTurno',
      'ChefeSecretaria',
      'Secretaria',
      'Secretario',
      'SecretarioEscolar'
    ].includes(userRole);

    return {
      escolaAtiva,
      configSistema,
      visibilidade,
      temSessaoApoioAtiva,
      permissoesDC,
      temInterinidade,
      temDelegacaoMatriculas,
      temDelegacaoCobranca,
      temAlgumaDelegacao: permissoesDC.temAlgumaDelegacao,
      estaEmComissaoJuri: jurisProf.length > 0,
      ehCoordenadorTurma: turmasCoordProf.length > 0,
      ehMembroComissaoTrabalho,
      ehExecutivoComissoes,
      ehExecutivoDelegacoes,
      podeAcederPlanoAtividadesProf: turmasCoordProf.length > 0 || coordsProf.length > 0 || atribsCoordProf.length > 0
    };
  }, [userRole, currentUser?.id, currentUser?.nomeCompleto, sidebarTick]);

  const handleSelect = (tab: NavTab) => {
    onTabChange(tab);
    setMobileMenuOpen(false);
  };

  return (
    <>
      {/* Mobile backdrop */}
      {mobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-2xs z-20 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar container */}
      <aside className={`
        fixed lg:sticky top-16 bottom-0 lg:bottom-auto left-0 z-20
        lg:h-[calc(100vh-4rem)] w-72 shrink-0 flex flex-col justify-between
        transition-transform duration-200 ease-in-out no-print
        ${isModernoHub
          ? 'bg-[#0b1635] text-slate-200 border-r border-white/10 shadow-xl'
          : 'bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800'}
        ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        {/* Cabeçalho Compacto do Modo Moderno HUB (Identidade + Utilizador Ativo conforme Design 2) */}
        {isModernoHub && currentUser && (
          <div className="px-3 pt-3 pb-2 border-b border-white/10 bg-[#081028] space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <p className="text-[11px] font-black text-white uppercase tracking-wider truncate">
                  {menuContext.escolaAtiva?.nomeOficial || 'SGE-NG HUB'}
                </p>
                <p className="text-[10px] text-slate-400 font-semibold truncate">
                  Sistema Integrado · {menuContext.escolaAtiva?.anoLectivoActivo || 'Ativo'}
                </p>
              </div>
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-white/20"
                style={{ backgroundColor: hubCorDestaque }}
                title="Design Moderno HUB Ativo"
              />
            </div>
            <button
              type="button"
              onClick={() => handleSelect('meu_perfil')}
              className="w-full flex items-center gap-2.5 p-2 rounded-xl bg-[#0f1d45] hover:bg-[#152759] border border-white/10 transition-colors text-left cursor-pointer"
            >
              {currentUser.fotoUrl && currentUser.fotoUrl.trim() !== '' ? (
                <img
                  src={currentUser.fotoUrl}
                  alt={currentUser.nomeCompleto}
                  className="h-8 w-8 rounded-full object-cover border border-white/30 shrink-0"
                />
              ) : (
                <div
                  className="h-8 w-8 rounded-full text-white font-black text-xs flex items-center justify-center shrink-0"
                  style={{ backgroundColor: hubCorDestaque }}
                >
                  {(currentUser.nomeCompleto || 'SGE').split(' ').filter(Boolean).map(n => n[0]).slice(0, 2).join('').toUpperCase() || 'SG'}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">{currentUser.nomeCompleto}</p>
                <p className="text-[10px] text-amber-300 font-semibold truncate">
                  {currentUser.cargo || currentUser.role}
                </p>
              </div>
            </button>
          </div>
        )}

        {/* Barra de Pesquisa Rápida de Módulos */}
        <div className={`p-2.5 pb-2 border-b ${
          isModernoHub
            ? 'border-white/10 bg-[#0b1635]'
            : 'border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900'
        }`}>
          <div className="relative">
            <Search className={`w-3.5 h-3.5 absolute left-2.5 top-2.5 ${isModernoHub ? 'text-slate-400' : 'text-slate-400 dark:text-slate-500'}`} />
            <input
              type="text"
              value={filtroMenu}
              onChange={(e) => setFiltroMenu(e.target.value)}
              placeholder="Pesquisar módulo ou menu..."
              className={`w-full pl-8 pr-7 py-1.5 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all font-medium ${
                isModernoHub
                  ? 'bg-[#112047] hover:bg-[#162958] focus:bg-[#162958] border border-white/10 text-white placeholder-slate-400'
                  : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100/70 dark:hover:bg-slate-800/90 focus:bg-white dark:focus:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500'
              }`}
            />
            {filtroMenu && (
              <button
                type="button"
                onClick={() => setFiltroMenu('')}
                className={`absolute right-2 top-1.5 text-xs font-bold px-1 cursor-pointer ${
                  isModernoHub ? 'text-slate-300 hover:text-white' : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
                title="Limpar pesquisa"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        <div className="p-3 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
          {(() => {
            const {
              escolaAtiva,
              configSistema,
              visibilidade,
              temSessaoApoioAtiva,
              permissoesDC,
              temInterinidade,
              temDelegacaoMatriculas,
              temDelegacaoCobranca,
              temAlgumaDelegacao,
              estaEmComissaoJuri,
              ehCoordenadorTurma,
              ehMembroComissaoTrabalho,
              ehExecutivoComissoes,
              ehExecutivoDelegacoes,
              podeAcederPlanoAtividadesProf
            } = menuContext;
            return menuGrupos.map((grupo) => {

            const menusAdminGeralPadrao: NavTab[] = [
              'dashboard', 
              'admin_escolas',
              'calendario_escolar',
              'plano_atividades',
              'relatorios',
              'estatisticas',
              'apoio_tecnico', 
              'usuarios_perfis', 
              'configuracoes', 
              'auditoria_logs', 
              'backup_restauro', 
              'minhas_financas',
              'meu_perfil'
            ];

            const itensPermitidos = grupo.items.filter(item => {
              // Filtro por texto digitado na pesquisa
              if (filtroMenu.trim()) {
                const termo = filtroMenu.toLowerCase().trim();
                const bateu = item.label.toLowerCase().includes(termo) || 
                              (item.badge && item.badge.toLowerCase().includes(termo)) ||
                              grupo.categoria.toLowerCase().includes(termo);
                if (!bateu) return false;
              }

              // 1. Regra MED: Admin Geral sem Pedido de Apoio Técnico Ativo só vê menus da administração dele
              if (userRole === 'AdminGeral') {
                // Norma do Sistema: Administrador Geral não precisa ver comissões de júri
                if (item.id === 'comissao_juri') return false;
                if (!temSessaoApoioAtiva) {
                  return menusAdminGeralPadrao.includes(item.id);
                }
                // Com sessão de apoio técnico autorizada pelo Diretor, o Admin Geral tem ACESSO aos demais menus
                return true;
              }

              // Interruptores globais/escolares de módulos ativos (comissões/delegações permanecem acessíveis)
              if (
                !['meu_perfil', 'minhas_financas', 'comissoes_trabalho', 'delegacao_poderes', 'direcao', 'auditoria_logs'].includes(item.id) &&
                !dbService.isModuloAtivoNaEscola(item.id, escolaAtiva, configSistema)
              ) {
                return false;
              }

              if (item.id === 'meu_perfil' || item.id === 'minhas_financas') return true;

              // 2. Prioridade Máxima: Poderes Delegados, Interinidade e Comissões de Trabalho Ativas
              // Desbloqueiam os menus de trabalho correspondentes mesmo que o cargo base tenha restrições de visibilidade
              if (permissoesDC.menusDesbloqueados.has(item.id)) {
                return true;
              }
              if (item.id === 'comissao_juri' && userRole === 'Professor' && estaEmComissaoJuri) {
                return true;
              }

              if (item.id === 'comissoes_trabalho') {
                return ehExecutivoComissoes || ehMembroComissaoTrabalho;
              }
              if (item.id === 'delegacao_poderes') {
                return ehExecutivoDelegacoes || ehCoordenadorTurma || temAlgumaDelegacao;
              }

              // 3. Controlo de Visibilidade configurado pela Direcção Geral para o cargo base
              if (!visibilidade.irrestrito) {
                if ((item.id === 'auditoria_logs' || item.id === 'auditoria') && !visibilidade.dadosSensiveis.verLogsAuditoriaSistema) {
                  return false;
                }
                if (item.id === 'estatisticas' && !visibilidade.dadosSensiveis.verEstatisticasGlobaisEscola) {
                  return false;
                }
                if (visibilidade.modulosBloqueados.has(item.id)) {
                  return false;
                }
                if (visibilidade.modulosExtrasPermitidos.has(item.id)) {
                  return true;
                }
              }

              // Compatibilidade direta para delegações clássicas
              if (item.id === 'alunos' && temDelegacaoMatriculas) {
                return true;
              }
              if ((item.id === 'pagamentos' || item.id === 'cobranca_rapida') && temDelegacaoCobranca) {
                return true;
              }

              if (!item.roles.includes(userRole)) return false;

              // Norma Estrita do MED: Administrador Geral não vê comissão de júri; apenas Diretor, Subdiretores ou Professor da comissão
              if (item.id === 'comissao_juri') {
                if (['DiretorGeral', 'SubdiretorPedagogico', 'SubdiretorAdministrativo', 'SubdirectorAdministrativo'].includes(userRole)) {
                  return true;
                }
                if (userRole === 'Professor' && currentUser) {
                  return estaEmComissaoJuri;
                }
                return false;
              }

              if (item.id === 'direcao' && currentUser) {
                if (['Professor', 'Tesoureiro', 'Bibliotecario', 'Estagiario', 'AuxiliarLimpeza', 'TecnicoTI'].includes(userRole)) {
                  return ehCoordenadorTurma || ehMembroComissaoTrabalho || temAlgumaDelegacao;
                }
              }

              if (item.id === 'plano_atividades' && userRole === 'Professor' && currentUser) {
                return podeAcederPlanoAtividadesProf || permissoesDC.ehMembroAvaliacaoDesempenho || permissoesDC.ehMembroPersonalizada;
              }

              return true;
            });
            if (itensPermitidos.length === 0) return null;

            const temItemAtivoNoGrupo = itensPermitidos.some((it) => it.id === activeTab);
            const grupoEstaRecolhido = Boolean(gruposRecolhidos[grupo.categoria]) && !temItemAtivoNoGrupo && !filtroMenu.trim();

            return (
              <div key={grupo.categoria} className="space-y-1">
                <button
                  type="button"
                  onClick={() => alternarGrupo(grupo.categoria)}
                  className={`w-full flex items-center justify-between px-3 py-1 rounded-md text-left cursor-pointer transition-colors ${
                    isModernoHub
                      ? 'text-slate-400/90 hover:text-white hover:bg-white/5'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="text-[10px] font-black uppercase tracking-[0.08em]">
                    {grupo.categoria}
                  </span>
                  <ChevronRight
                    className={`w-3 h-3 shrink-0 transition-transform duration-150 ${
                      grupoEstaRecolhido ? '' : 'rotate-90'
                    }`}
                  />
                </button>

                {!grupoEstaRecolhido && (
                <div className="space-y-0.5">
                  {itensPermitidos.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    const badgeExibido = (item.id === 'comissoes_trabalho' && ehMembroComissaoTrabalho && !ehExecutivoComissoes)
                      ? 'Membro'
                      : (item.id === 'delegacao_poderes' && temInterinidade)
                        ? 'Interino'
                        : (item.id === 'delegacao_poderes' && temAlgumaDelegacao && !ehExecutivoDelegacoes)
                          ? 'Ativo'
                          : (['alunos', 'consultas_admissao', 'historico_escolar', 'arquivo_finalistas'].includes(item.id) && temDelegacaoMatriculas && !item.roles.includes(userRole))
                            ? 'Delegado'
                            : (['pagamentos', 'cobranca_rapida', 'lembrete_whatsapp', 'registo_anulacoes'].includes(item.id) && temDelegacaoCobranca && !item.roles.includes(userRole))
                              ? 'Delegado Caixa'
                              : (permissoesDC.menusDesbloqueados.has(item.id) && !item.roles.includes(userRole) && !['comissoes_trabalho', 'delegacao_poderes', 'direcao', 'auditoria_logs'].includes(item.id))
                                ? 'Comissão'
                                : item.badge;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelect(item.id)}
                        style={isModernoHub && isActive ? { backgroundColor: hubCorDestaque, color: '#ffffff' } : undefined}
                        className={`
                          w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-all text-left cursor-pointer
                          ${isModernoHub
                            ? (isActive
                                ? 'text-white font-bold shadow-md border border-white/15'
                                : 'text-slate-200 hover:bg-white/10 hover:text-white border border-transparent')
                            : (isActive
                                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-2 border-blue-600 dark:border-blue-500 shadow-2xs font-bold'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white border border-transparent')}
                        `}
                      >
                        <div className="flex items-center space-x-2.5 min-w-0">
                          <Icon className={`h-4 w-4 shrink-0 ${
                            isModernoHub
                              ? (isActive ? 'text-white' : 'text-slate-400')
                              : (isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400')
                          }`} />
                          <span className="truncate">{item.label}</span>
                        </div>
                        {badgeExibido ? (
                          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold shrink-0 ml-1.5 ${
                            badgeExibido.startsWith('Delegado') 
                              ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                              : isModernoHub
                                ? (isActive ? 'bg-white/20 text-white' : 'bg-[#112047] text-slate-300 border border-white/10')
                                : (isActive ? 'bg-blue-200 dark:bg-blue-900 text-blue-800 dark:text-blue-200' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400')
                          }`}>
                            {badgeExibido}
                          </span>
                        ) : (
                          isActive && <ChevronRight className={`h-3.5 w-3.5 shrink-0 ${isModernoHub ? 'text-white' : 'text-blue-600 dark:text-blue-400'}`} />
                        )}
                      </button>
                    );
                  })}
                </div>
                )}
              </div>
            );
          });
          })()}
        </div>

        {/* Botão de Tour & Guia do Sistema no Menu Lateral */}
        {onOpenTour && (
          <div className="px-3 pb-2 pt-1">
            <button
              type="button"
              onClick={() => {
                if (mobileMenuOpen) setMobileMenuOpen(false);
                onOpenTour();
              }}
              className={`w-full flex items-center justify-between p-2 rounded-xl transition-all text-xs font-bold shadow-2xs group cursor-pointer ${
                isModernoHub
                  ? 'bg-[#112047] hover:bg-[#162958] border border-amber-400/30 text-amber-200'
                  : 'bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/50 dark:to-orange-950/40 hover:from-amber-100 hover:to-orange-100 dark:hover:from-amber-900/60 dark:hover:to-orange-900/50 border border-amber-200 dark:border-amber-800/80 text-amber-950 dark:text-amber-200'
              }`}
              title="Abrir o Guia do Sistema e Tour da Dashboard"
            >
              <div className="flex items-center space-x-2">
                <Compass className="w-4 h-4 text-amber-500 dark:text-amber-400 group-hover:rotate-45 transition-transform" />
                <span>Tour da Plataforma</span>
              </div>
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            </button>
          </div>
        )}

        {/* User Account & Logout in Sidebar Footer (no modo Clássico mostra card completo; no Moderno HUB mantém botão rápido de Sair) */}
        {currentUser && !isModernoHub && (
          <div className="p-3 mx-2 mb-2 bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xs">
            <button
              type="button"
              onClick={() => handleSelect('meu_perfil')}
              className="w-full flex items-center space-x-2.5 mb-2 p-1 rounded-lg hover:bg-white dark:hover:bg-slate-800 transition-colors text-left cursor-pointer group"
              title="Abrir Meu Perfil para atualizar dados, foto ou palavra-passe"
            >
              {currentUser.fotoUrl && currentUser.fotoUrl.trim() !== '' ? (
                <img 
                  src={currentUser.fotoUrl} 
                  alt={currentUser.nomeCompleto} 
                  className="h-8 w-8 rounded-full object-cover border border-blue-200 dark:border-blue-600 shrink-0" 
                />
              ) : (
                <div className="h-8 w-8 rounded-full bg-blue-100 dark:bg-blue-900/70 text-blue-700 dark:text-blue-200 font-black text-xs flex items-center justify-center shrink-0 border border-blue-200 dark:border-blue-700">
                  {(currentUser.nomeCompleto || 'SGE').split(' ').filter(Boolean).map(n => n[0]).slice(0, 2).join('').toUpperCase() || 'SG'}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate group-hover:text-blue-700 dark:group-hover:text-blue-300">
                  {currentUser.nomeCompleto}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold truncate">
                  {currentUser.cargo || currentUser.role}
                </p>
              </div>
            </button>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center justify-center space-x-1.5 py-1.5 px-2.5 text-xs font-bold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-900/60 border border-red-200 dark:border-red-800/80 rounded-lg transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                <span>Terminar Sessão</span>
              </button>
            )}
          </div>
        )}

        {currentUser && isModernoHub && onLogout && (
          <div className="px-3 pb-2">
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center justify-center space-x-1.5 py-1.5 px-2.5 text-xs font-bold text-red-300 bg-red-950/40 hover:bg-red-900/60 border border-red-500/30 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5 text-red-400" />
              <span>Terminar Sessão</span>
            </button>
          </div>
        )}

        {/* Informações Oficiais e Desenvolvedor no Rodapé do Menu */}
        <div className={`p-2.5 border-t text-xs space-y-1 ${
          isModernoHub
            ? 'border-white/10 bg-[#081028] text-slate-400'
            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-slate-600 dark:text-slate-400'
        }`}>
          <div className={`flex items-center justify-between text-[11px] font-semibold ${
            isModernoHub ? 'text-slate-200' : 'text-slate-700 dark:text-slate-300'
          }`}>
            <span>SGE-NG Angola</span>
            <span className={`font-bold px-1.5 py-0.2 rounded-sm text-[10px] ${
              isModernoHub
                ? 'text-emerald-300 bg-emerald-950/70 border border-emerald-500/30'
                : 'text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/70'
            }`}>
              Offline-First
            </span>
          </div>
          <div className={`flex items-center justify-between text-[10px] ${
            isModernoHub ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
          }`}>
            <span>© {new Date().getFullYear()} MED Angola</span>
            <span className={`font-semibold ${isModernoHub ? 'text-slate-300' : 'text-slate-600 dark:text-slate-300'}`}>Dite Zola NG</span>
          </div>
        </div>
      </aside>
    </>
  );
};
