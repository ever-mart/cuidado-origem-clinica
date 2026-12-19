/**
 * icone.tsx — o único conjunto de ícones do painel (Lucide, traço 1.8).
 * Para um ícone novo: acrescentar aqui, com um nome em português.
 */
import {
  AlertTriangle,
  Bandage,
  Bell,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  FileText,
  HeartPulse,
  Inbox,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  Pill,
  Plus,
  Search,
  Send,
  Settings,
  Stethoscope,
  Star,
  Trash2,
  Sun,
  Upload,
  UserMinus,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react-native';

const ICONES = {
  alerta: AlertTriangle,
  sino: Bell,
  predio: Building2,
  ok: Check,
  curativo: Bandage,
  seta: ChevronRight,
  abaixo: ChevronDown,
  acima: ChevronUp,
  telefone: Phone,
  whatsapp: MessageCircle,
  medico: Stethoscope,
  relogio: Clock,
  arquivo: FileText,
  paciente: HeartPulse,
  caixa: Inbox,
  sair: LogOut,
  convite: Mail,
  menu: Menu,
  lua: Moon,
  recolher: PanelLeftClose,
  expandir: PanelLeftOpen,
  remedio: Pill,
  mais: Plus,
  busca: Search,
  configuracoes: Settings,
  sol: Sun,
  enviar: Upload,
  mandar: Send,
  desligar: UserMinus,
  pessoas: Users,
  fechar: X,
  estrela: Star,
  lixeira: Trash2,
} satisfies Record<string, LucideIcon>;

export type NomeDoIcone = keyof typeof ICONES;

export function Icone({ nome, cor, tamanho = 18 }: { nome: NomeDoIcone; cor: string; tamanho?: number }) {
  const Componente = ICONES[nome];
  return <Componente color={cor} size={tamanho} strokeWidth={1.8} />;
}
