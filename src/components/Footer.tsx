import React, { useEffect, useState } from 'react';
import { openLegalPolicyModal, resetCookieConsentBanner } from '../services/legalPoliciesService';
import { dbService } from '../services/storage';

interface FooterProps {
  className?: string;
  variant?: 'light' | 'dark' | 'transparent';
}

export const Footer: React.FC<FooterProps> = ({ 
  className = '',
  variant = 'light'
}) => {
  const anoAtual = new Date().getFullYear();
  const isDark = variant === 'dark';
  const [uiDesignMode, setUiDesignMode] = useState<'classico' | 'moderno_hub'>(() => dbService.getUiDesignMode());
  const [hubCorDestaque, setHubCorDestaque] = useState<string>(() => dbService.getHubCorDestaque());

  useEffect(() => {
    const sync = () => {
      setUiDesignMode(dbService.getUiDesignMode());
      setHubCorDestaque(dbService.getHubCorDestaque());
    };
    window.addEventListener('sge_ui_design_changed', sync);
    window.addEventListener('sge_configuracao_sistema_atualizada', sync);
    return () => {
      window.removeEventListener('sge_ui_design_changed', sync);
      window.removeEventListener('sge_configuracao_sistema_atualizada', sync);
    };
  }, []);

  const isHub = uiDesignMode === 'moderno_hub';

  return (
    <footer 
      className={`py-3.5 px-4 sm:px-6 transition-colors no-print shrink-0 ${
        isHub
          ? 'bg-[#081028] border-t border-white/10 text-slate-300'
          : isDark 
          ? 'bg-slate-950/95 border-t border-slate-800 text-slate-400' 
          : 'bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 shadow-2xs'
      } ${className}`}
    >
      <div className="w-full max-w-[1600px] mx-auto flex flex-col lg:flex-row items-center justify-between gap-2.5 text-xs">
        {/* Lado Esquerdo: Copyright e Sistema */}
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 text-center sm:text-left">
          <span className={`font-semibold ${isHub || isDark ? 'text-slate-100' : 'text-slate-900 dark:text-slate-100'}`}>
            &copy; {anoAtual} Sistema de Gestão Escolar (SKOLA360)
          </span>
          <span className="hidden sm:inline text-slate-400 dark:text-slate-600">&bull;</span>
          <span className={`font-medium ${isHub || isDark ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'}`}>
            Todos os direitos reservados
          </span>
        </div>

        {/* Centro: Políticas de Confidencialidade, Privacidade, Termos e Cookies */}
        <nav aria-label="Conformidade e Políticas Legais" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px]">
          <button
            type="button"
            onClick={() => openLegalPolicyModal('confidencialidade')}
            className={`hover:underline font-semibold cursor-pointer ${isHub || isDark ? 'text-slate-300 hover:text-white' : 'text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400'}`}
          >
            Confidencialidade
          </button>
          <span className="text-slate-500">&bull;</span>
          <button
            type="button"
            onClick={() => openLegalPolicyModal('privacidade')}
            className={`hover:underline font-semibold cursor-pointer ${isHub || isDark ? 'text-slate-300 hover:text-white' : 'text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400'}`}
          >
            Privacidade
          </button>
          <span className="text-slate-500">&bull;</span>
          <button
            type="button"
            onClick={() => openLegalPolicyModal('termos')}
            className={`hover:underline font-semibold cursor-pointer ${isHub || isDark ? 'text-slate-300 hover:text-white' : 'text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400'}`}
          >
            Termos de Uso
          </button>
          <span className="text-slate-500">&bull;</span>
          <button
            type="button"
            onClick={() => resetCookieConsentBanner()}
            className={`hover:underline font-semibold cursor-pointer ${isHub || isDark ? 'text-slate-300 hover:text-white' : 'text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400'}`}
          >
            Cookies
          </button>
        </nav>

        {/* Lado Direito: Desenvolvedor e Ano Atual */}
        <div className="flex items-center space-x-2 text-center sm:text-right">
          <span className={`text-xs ${isHub || isDark ? 'text-slate-300' : 'text-slate-600 dark:text-slate-400'}`}>
            Desenvolvido por{' '}
            <strong
              style={isHub ? { color: hubCorDestaque === '#4f46e5' ? '#818cf8' : hubCorDestaque === '#059669' ? '#34d399' : '#60a5fa' } : undefined}
              className={`font-bold tracking-tight ${isDark ? 'text-blue-400' : 'text-blue-700 dark:text-blue-400'}`}
            >
              Dite Zola NG
            </strong>
          </span>
          <span
            style={isHub ? { backgroundColor: `${hubCorDestaque}25`, borderColor: `${hubCorDestaque}70`, color: '#ffffff' } : undefined}
            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border ${
              isDark
                ? 'bg-blue-950/80 text-blue-300 border-blue-800/80'
                : 'bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-800'
            }`}
          >
            {anoAtual}
          </span>
        </div>
      </div>
    </footer>
  );
};
