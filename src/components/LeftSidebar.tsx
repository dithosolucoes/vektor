import {
  BarChart3,
  BookTemplate,
  BrainCircuit,
  Building2,
  FolderKanban,
  LogIn,
  LogOut,
  Network,
  Shield,
  ShieldCheck,
  Webhook,
} from 'lucide-react';

export type NavSection =
  | 'overview'
  | 'brain'
  | 'companies'
  | 'funnels'
  | 'builder'
  | 'templates'
  | 'integrations'
  | 'control_tower'
  | 'operation';

interface LeftSidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  hasActiveFunnel: boolean;
  hiddenSections?: NavSection[];
  pendingApprovalsCount?: number;
  currentUserName?: string | null;
  onAccountClick?: () => void;
}

const MAIN_NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof BarChart3;
}> = [
  { id: 'overview', label: 'Geral', icon: BarChart3 },
  { id: 'brain', label: 'Cérebro', icon: BrainCircuit },
  { id: 'companies', label: 'Empresas', icon: Building2 },
  { id: 'funnels', label: 'Funis', icon: FolderKanban },
  { id: 'builder', label: 'Canvas', icon: Network },
  { id: 'templates', label: 'Modelos', icon: BookTemplate },
  { id: 'integrations', label: 'API/MCP', icon: Webhook },
  { id: 'control_tower', label: 'Controle', icon: ShieldCheck },
];

export function LeftSidebar({
  activeSection,
  onSelectSection,
  hasActiveFunnel,
  hiddenSections = [],
  pendingApprovalsCount = 0,
  currentUserName,
  onAccountClick,
}: LeftSidebarProps) {
  const visibleMain = MAIN_NAV_ITEMS.filter((item) => !hiddenSections.includes(item.id));
  const showOperation = !hiddenSections.includes('operation');
  const opActive = activeSection === 'operation';

  return (
    <>
      {/* Desktop Rail */}
      <aside
        aria-label="Navegação principal"
        className="hidden md:flex w-[66px] shrink-0 bg-[#000000] border-r border-white/10 flex-col items-center py-3 select-none z-30"
      >
        <button
          type="button"
          onClick={() => onSelectSection('overview')}
          title="VektorFunnel"
          className="w-9 h-9 rounded-[10px] bg-[#F4F4F5] text-[#000000] flex items-center justify-center mb-4 shadow-sm hover:bg-white transition-all cursor-pointer shrink-0"
        >
          <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M4 5h16l-5.5 7.2v5.3l-5 2v-7.3L4 5z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <nav className="flex flex-col items-center gap-1 w-full px-1.5 flex-1 overflow-y-auto">
          {visibleMain.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const disabled = item.id === 'builder' && !hasActiveFunnel;

            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectSection(item.id)}
                title={item.label}
                className={`w-full py-2 px-1 rounded-lg flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#18181B] text-[#F4F4F5] ring-1 ring-inset ring-white/25'
                    : disabled
                      ? 'text-[#71717A]/50 cursor-not-allowed'
                      : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#18181B]'
                }`}
              >
                <Icon className="w-[17px] h-[17px]" strokeWidth={isActive ? 2.1 : 1.75} />
                <span className={`text-[10px] leading-none whitespace-nowrap ${isActive ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom System Group: Operação + Conta (Entrar / Sair / Trocar) */}
        <div className="w-full px-1.5 pt-2 mt-2 border-t border-white/10 flex flex-col items-center gap-1 shrink-0">
          {showOperation && (
            <button
              type="button"
              onClick={() => onSelectSection('operation')}
              title={
                pendingApprovalsCount > 0
                  ? `Operação (${pendingApprovalsCount} aprovação pendente)`
                  : 'Operação & Sistema (Equipe, Maestro, Saúde, Backups, QA)'
              }
              className={`relative w-full py-2 px-1 rounded-lg flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                opActive
                  ? 'bg-[#18181B] text-[#F4F4F5] ring-1 ring-inset ring-white/25'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#18181B]'
              }`}
            >
              <Shield className={`w-[17px] h-[17px] ${pendingApprovalsCount > 0 ? 'text-amber-400' : ''}`} strokeWidth={opActive ? 2.1 : 1.75} />
              <span className={`text-[10px] leading-none whitespace-nowrap ${opActive ? 'font-semibold' : 'font-medium'}`}>
                Operação
              </span>
              {pendingApprovalsCount > 0 && (
                <span className="absolute top-1 right-1 px-1 rounded-full text-[9px] font-bold bg-amber-500 text-white leading-tight">
                  {pendingApprovalsCount}
                </span>
              )}
            </button>
          )}

          {onAccountClick && (
            <button
              type="button"
              onClick={onAccountClick}
              title={currentUserName ? `Sair / Trocar conta (${currentUserName})` : 'Entrar / Trocar conta'}
              className="w-full py-2 px-1 rounded-lg flex flex-col items-center justify-center gap-1 text-[#A1A1AA] hover:text-white hover:bg-[#18181B] transition-colors cursor-pointer"
            >
              {currentUserName ? (
                <LogOut className="w-[16px] h-[16px]" strokeWidth={1.8} />
              ) : (
                <LogIn className="w-[16px] h-[16px]" strokeWidth={1.8} />
              )}
              <span className="text-[10px] leading-none whitespace-nowrap font-medium">
                {currentUserName ? 'Sair' : 'Entrar'}
              </span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navegação mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-[#000000]/98 backdrop-blur-md border-t border-white/10 flex items-center justify-around px-1"
      >
        {[
          ...visibleMain.filter((i) => i.id !== 'templates' && i.id !== 'integrations'),
          ...(showOperation ? [{ id: 'operation' as const, label: 'Operação', icon: Shield }] : []),
        ].map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const disabled = item.id === 'builder' && !hasActiveFunnel;
          return (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelectSection(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium ${
                isActive ? 'text-[#F4F4F5] font-semibold' : disabled ? 'text-[#71717A]/50' : 'text-[#A1A1AA]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
