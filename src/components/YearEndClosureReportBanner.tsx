import React, { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Download, FileText, X } from 'lucide-react';
import { Escola, Funcionario, RelatorioEncerramentoAno } from '../types';
import { dbService } from '../services/storage';
import { ChaveSecaoEncerramento, exportarRelatorioEncerramentoPdf } from '../utils/yearEndReportPdfExporter';

interface YearEndClosureReportBannerProps {
  escola: Escola;
  currentUser: Funcionario;
}

const ROLE_DEFAULT_TAB: Record<string, ChaveSecaoEncerramento> = {
  AdminGeral: 'diretorGeral',
  DiretorGeral: 'diretorGeral',
  SubdiretorPedagogico: 'subdiretorPedagogico',
  SubdirectorPedagogico: 'subdiretorPedagogico',
  SubdiretorAdministrativo: 'subdiretorAdministrativo',
  SubdirectorAdministrativo: 'subdiretorAdministrativo',
  Secretaria: 'secretaria',
  ChefeSecretaria: 'secretaria',
  Secretario: 'secretaria',
  SecretarioEscolar: 'secretaria'
};

const ROLE_LABELS: Array<{ key: Exclude<ChaveSecaoEncerramento, 'completo'>; label: string }> = [
  { key: 'diretorGeral', label: 'Diretor Geral' },
  { key: 'subdiretorPedagogico', label: 'Subdiretor Pedagógico' },
  { key: 'subdiretorAdministrativo', label: 'Subdiretor Administrativo' },
  { key: 'secretaria', label: 'Secretaria' }
];

export const YearEndClosureReportBanner: React.FC<YearEndClosureReportBannerProps> = ({
  escola,
  currentUser
}) => {
  const [tick, setTick] = useState(0);
  const [modalAberto, setModalAberto] = useState(false);
  const [relatorioSelecionadoId, setRelatorioSelecionadoId] = useState<string>('');
  const roleDefaultTab = ROLE_DEFAULT_TAB[currentUser.role];
  const [abaAtiva, setAbaAtiva] = useState<Exclude<ChaveSecaoEncerramento, 'completo'>>(
    (roleDefaultTab && roleDefaultTab !== 'completo' ? roleDefaultTab : 'diretorGeral')
  );

  useEffect(() => {
    const onEncerrado = () => {
      setTick((t) => t + 1);
      if (ROLE_DEFAULT_TAB[currentUser.role]) {
        const def = ROLE_DEFAULT_TAB[currentUser.role];
        if (def !== 'completo') setAbaAtiva(def);
      }
    };
    window.addEventListener('sge_ano_encerrado', onEncerrado);
    window.addEventListener('sge_data_synced', onEncerrado);
    return () => {
      window.removeEventListener('sge_ano_encerrado', onEncerrado);
      window.removeEventListener('sge_data_synced', onEncerrado);
    };
  }, [currentUser.role]);

  const relatorios = useMemo(() => {
    void tick;
    return [...dbService.getRelatoriosEncerramentoAno(escola.id)].sort((a, b) =>
      String(b.dataEncerramento || '').localeCompare(String(a.dataEncerramento || ''))
    );
  }, [escola.id, tick]);

  // Apenas perfis de direção e secretaria recebem o banner automático
  if (!roleDefaultTab || relatorios.length === 0) return null;

  const relatorio = relatorios.find((r) => r.id === relatorioSelecionadoId) || relatorios[0];
  const podeVerTodos = currentUser.role === 'DiretorGeral' || currentUser.role === 'AdminGeral';
  const naoVisto = !(relatorio.vistoPorUsuariosIds || []).includes(currentUser.id);
  const secaoAtual = relatorio.secoes[abaAtiva];
  const configSistema = dbService.getConfiguracaoSistema();

  const handleAbrirModal = () => {
    setModalAberto(true);
    if (naoVisto && currentUser.id) {
      dbService.marcarRelatorioEncerramentoVisto(relatorio.id, currentUser.id);
      setTick((t) => t + 1);
    }
  };

  return (
    <>
      <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-gradient-to-r from-indigo-950 via-slate-900 to-emerald-950 text-white p-4 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-white/10 shrink-0">
            <Award className="w-5 h-5 text-amber-300" />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                Ano Lectivo {relatorio.anoLectivo} Encerrado
              </span>
              {relatorios.length > 1 && (
                <select
                  value={relatorio.id}
                  onChange={(e) => setRelatorioSelecionadoId(e.target.value)}
                  className="bg-slate-900/90 border border-white/25 text-white text-[11px] font-bold rounded-lg px-2 py-0.5"
                  aria-label="Selecionar ano letivo encerrado"
                >
                  {relatorios.map((r) => (
                    <option key={r.id} value={r.id} className="bg-slate-900 text-white">
                      {r.anoLectivo}
                    </option>
                  ))}
                </select>
              )}
              {naoVisto && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black uppercase">
                  Novo Relatório
                </span>
              )}
            </div>
            <p className="text-sm font-bold text-white">
              O seu relatório síntese ({ROLE_LABELS.find((r) => r.key === abaAtiva)?.label}) está disponível para consulta e descarga em PDF.
            </p>
            <p className="text-[11px] text-slate-300">
              Encerrado em {new Date(relatorio.dataEncerramento).toLocaleDateString('pt-AO')} por {relatorio.encerradoPorNome} • Aproveitamento: {relatorio.taxaAprovacaoGeral}% • Média: {relatorio.mediaGeralEscola}v
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAbrirModal}
            className="px-3.5 py-2 bg-white/15 hover:bg-white/25 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>Ver Relatório</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportarRelatorioEncerramentoPdf(
                relatorio,
                abaAtiva,
                configSistema.insigniaNacionalUrl
              )
            }
            className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Baixar PDF</span>
          </button>
        </div>
      </div>

      {modalAberto && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-700 pb-3 gap-3">
              <div>
                <h3 className="text-base font-black flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>Relatórios de Encerramento do Ano Lectivo {relatorio.anoLectivo}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {relatorio.escolaNome} • Encerrado por {relatorio.encerradoPorNome} em {new Date(relatorio.dataEncerramento).toLocaleString('pt-AO')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalAberto(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {podeVerTodos && (
              <div className="flex flex-wrap gap-2">
                {ROLE_LABELS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setAbaAtiva(tab.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      abaAtiva === tab.key
                        ? 'bg-slate-900 text-white dark:bg-indigo-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <h4 className="text-sm font-black">{secaoAtual.titulo}</h4>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{secaoAtual.resumoExecutivo}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {secaoAtual.indicadores.map((ind) => (
                  <div
                    key={ind.label}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 text-center"
                  >
                    <p className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">{ind.label}</p>
                    <p className="text-lg font-black mt-0.5">{ind.valor}</p>
                  </div>
                ))}
              </div>

              {(secaoAtual.tabelas || []).map((tab) => (
                <div key={tab.titulo} className="space-y-1.5">
                  <h5 className="text-xs font-black uppercase text-slate-600 dark:text-slate-300">{tab.titulo}</h5>
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-900 text-white text-[10px] uppercase font-bold">
                        <tr>
                          {tab.colunas.map((col) => (
                            <th key={col} className="p-2">{col}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {tab.linhas.map((linha, idx) => (
                          <tr key={idx}>
                            {linha.map((cel, cIdx) => (
                              <td key={cIdx} className="p-2">{cel}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 space-y-1">
                  <h5 className="text-[11px] font-black uppercase text-amber-900 dark:text-amber-300">Observações Finais</h5>
                  <ul className="text-xs space-y-1 text-slate-700 dark:text-slate-300 list-disc pl-4">
                    {secaoAtual.observacoes.map((o, idx) => <li key={idx}>{o}</li>)}
                  </ul>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 space-y-1">
                  <h5 className="text-[11px] font-black uppercase text-emerald-900 dark:text-emerald-300">Recomendações</h5>
                  <ul className="text-xs space-y-1 text-slate-700 dark:text-slate-300 list-disc pl-4">
                    {secaoAtual.recomendacoes.map((r, idx) => <li key={idx}>{r}</li>)}
                  </ul>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-700">
              {podeVerTodos && (
                <button
                  type="button"
                  onClick={() =>
                    exportarRelatorioEncerramentoPdf(
                      relatorio,
                      'completo',
                      configSistema.insigniaNacionalUrl
                    )
                  }
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Baixar Dossiê Completo (4 Relatórios)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  exportarRelatorioEncerramentoPdf(
                    relatorio,
                    abaAtiva,
                    configSistema.insigniaNacionalUrl
                  )
                }
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Baixar Este Relatório (.pdf)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
