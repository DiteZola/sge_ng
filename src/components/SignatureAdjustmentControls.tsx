import React, { useState } from 'react';
import { RotateCcw, Sparkles, SlidersHorizontal, ChevronDown, ChevronUp, AlignLeft, AlignCenter, AlignRight } from 'lucide-react';
import { AjusteAssinaturaDocumento } from '../types';
import { LIMITES_AJUSTE_ASSINATURA, clampNum } from './OfficialSignatureStamp';

interface SignatureAdjustmentControlsProps {
  value: AjusteAssinaturaDocumento;
  compact?: boolean;
  onChange: (patch: Partial<AjusteAssinaturaDocumento>) => void;
  onOptimizeImage?: () => Promise<void> | void;
  otimizando?: boolean;
  mostrarBotaoAvancado?: boolean;
  accentColor?: 'indigo' | 'blue';
}

export const SignatureAdjustmentControls: React.FC<SignatureAdjustmentControlsProps> = ({
  value,
  compact = false,
  onChange,
  onOptimizeImage,
  otimizando = false,
  mostrarBotaoAvancado = true,
  accentColor = 'indigo'
}) => {
  const [mostrarAvancados, setMostrarAvancados] = useState(false);
  const lim = LIMITES_AJUSTE_ASSINATURA;

  const baseAltura = compact ? 32 : 48;
  const baseLargura = compact ? 96 : 148;

  const offsetYPercent = clampNum(value.offsetYPercent ?? 0, lim.offsetPercentMin, lim.offsetPercentMax, 0);
  const offsetXPercent = clampNum(value.offsetXPercent ?? 0, lim.offsetPercentMin, lim.offsetPercentMax, 0);
  const escalaPercent = clampNum(value.escalaPercent ?? 100, lim.escalaPercentMin, lim.escalaPercentMax, 100);
  const alturaPx = clampNum(value.alturaPx ?? baseAltura, lim.alturaMin, lim.alturaMax, baseAltura);
  const larguraPx = clampNum(value.larguraPx ?? baseLargura, lim.larguraMin, lim.larguraMax, baseLargura);
  const offsetYPx = clampNum(value.offsetYPx ?? 0, lim.offsetPxMin, lim.offsetPxMax, 0);
  const rotacaoDeg = clampNum(value.rotacaoDeg ?? 0, lim.rotacaoMin, lim.rotacaoMax, 0);
  const opacidadePercent = clampNum(value.opacidadePercent ?? 100, lim.opacidadeMin, lim.opacidadeMax, 100);
  const contrastePercent = clampNum(value.contrastePercent ?? 112, lim.contrasteMin, lim.contrasteMax, 112);
  const corTinta = value.corTinta || 'original';
  const modoMistura = value.modoMistura || 'multiply';
  const alinhamento = value.alinhamento || 'center';

  const accentRange = accentColor === 'blue' ? 'accent-blue-600' : 'accent-indigo-600';
  const accentBtnActive =
    accentColor === 'blue'
      ? 'bg-blue-600 text-white border-blue-600'
      : 'bg-indigo-600 text-white border-indigo-600';

  const aplicarPreset = (preset: 'compacta' | 'padrao' | 'destaque' | 'linha') => {
    if (preset === 'compacta') {
      onChange({
        alturaPx: compact ? 24 : 36,
        larguraPx: compact ? 76 : 118,
        escalaPercent: 85,
        offsetYPercent: 0,
        offsetXPercent: 0,
        offsetYPx: 0,
        rotacaoDeg: 0
      });
    } else if (preset === 'destaque') {
      onChange({
        alturaPx: compact ? 42 : 64,
        larguraPx: compact ? 132 : 200,
        escalaPercent: 120,
        offsetYPercent: -8,
        offsetXPercent: 0,
        offsetYPx: 0,
        contrastePercent: 128
      });
    } else if (preset === 'linha') {
      onChange({
        offsetYPercent: -15,
        offsetXPercent: 0,
        offsetYPx: 0,
        offsetXPx: 0,
        rotacaoDeg: 0,
        alinhamento: 'center'
      });
    } else {
      onChange({
        alturaPx: baseAltura,
        larguraPx: baseLargura,
        escalaPercent: 100,
        offsetYPercent: 0,
        offsetXPercent: 0,
        offsetYPx: 0,
        offsetXPx: 0,
        rotacaoDeg: 0,
        opacidadePercent: 100,
        contrastePercent: 112,
        corTinta: 'original',
        modoMistura: 'multiply',
        alinhamento: 'center'
      });
    }
  };

  return (
    <div className="space-y-2.5 text-[10px]">
      {/* Presets rápidos de enquadramento na folha */}
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => aplicarPreset('compacta')}
          className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer border border-slate-200 dark:border-slate-700"
        >
          Compacta
        </button>
        <button
          type="button"
          onClick={() => aplicarPreset('linha')}
          className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer border border-slate-200 dark:border-slate-700"
        >
          Sobre a linha
        </button>
        <button
          type="button"
          onClick={() => aplicarPreset('destaque')}
          className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer border border-slate-200 dark:border-slate-700"
        >
          Destaque
        </button>
        <button
          type="button"
          onClick={() => aplicarPreset('padrao')}
          className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer border border-slate-200 dark:border-slate-700"
          title="Repor ajustes padrão"
        >
          <RotateCcw className="w-2.5 h-2.5" />
          <span>Repor</span>
        </button>
      </div>

      {/* Posição Vertical (%) -300% a 500% */}
      <div>
        <div className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-300 mb-0.5">
          <span>Posição vertical (%)</span>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={lim.offsetPercentMin}
              max={lim.offsetPercentMax}
              step={5}
              value={offsetYPercent}
              onChange={(e) =>
                onChange({ offsetYPercent: clampNum(Number(e.target.value), lim.offsetPercentMin, lim.offsetPercentMax, 0) })
              }
              className="w-14 px-1 py-0.5 text-right rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-[10px]"
            />
            <span className="text-slate-500">%</span>
          </div>
        </div>
        <input
          type="range"
          min={lim.offsetPercentMin}
          max={lim.offsetPercentMax}
          step={1}
          value={offsetYPercent}
          onChange={(e) => onChange({ offsetYPercent: Number(e.target.value) })}
          className={`w-full ${accentRange} cursor-pointer`}
        />
      </div>

      {/* Posição Horizontal (%) -300% a 500% */}
      <div>
        <div className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-300 mb-0.5">
          <span>Posição horizontal (%)</span>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={lim.offsetPercentMin}
              max={lim.offsetPercentMax}
              step={5}
              value={offsetXPercent}
              onChange={(e) =>
                onChange({ offsetXPercent: clampNum(Number(e.target.value), lim.offsetPercentMin, lim.offsetPercentMax, 0) })
              }
              className="w-14 px-1 py-0.5 text-right rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-[10px]"
            />
            <span className="text-slate-500">%</span>
          </div>
        </div>
        <input
          type="range"
          min={lim.offsetPercentMin}
          max={lim.offsetPercentMax}
          step={1}
          value={offsetXPercent}
          onChange={(e) => onChange({ offsetXPercent: Number(e.target.value) })}
          className={`w-full ${accentRange} cursor-pointer`}
        />
      </div>

      {/* Escala / Zoom Geral (20% a 500%) */}
      <div>
        <div className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-300 mb-0.5">
          <span>Escala / Zoom (%)</span>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={lim.escalaPercentMin}
              max={lim.escalaPercentMax}
              step={5}
              value={escalaPercent}
              onChange={(e) =>
                onChange({ escalaPercent: clampNum(Number(e.target.value), lim.escalaPercentMin, lim.escalaPercentMax, 100) })
              }
              className="w-14 px-1 py-0.5 text-right rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-[10px]"
            />
            <span className="text-slate-500">%</span>
          </div>
        </div>
        <input
          type="range"
          min={lim.escalaPercentMin}
          max={lim.escalaPercentMax}
          step={1}
          value={escalaPercent}
          onChange={(e) => onChange({ escalaPercent: Number(e.target.value) })}
          className={`w-full ${accentRange} cursor-pointer`}
        />
      </div>

      {/* Altura & Comprimento */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
            <span>Altura</span>
            <span>{alturaPx}px</span>
          </div>
          <input
            type="range"
            min={lim.alturaMin}
            max={compact ? 140 : 200}
            value={Math.min(alturaPx, compact ? 140 : 200)}
            onChange={(e) => onChange({ alturaPx: Number(e.target.value) })}
            className={`w-full ${accentRange} cursor-pointer`}
          />
        </div>
        <div>
          <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
            <span>Comprimento</span>
            <span>{larguraPx}px</span>
          </div>
          <input
            type="range"
            min={lim.larguraMin}
            max={compact ? 260 : 420}
            value={Math.min(larguraPx, compact ? 260 : 420)}
            onChange={(e) => onChange({ larguraPx: Number(e.target.value) })}
            className={`w-full ${accentRange} cursor-pointer`}
          />
        </div>
      </div>

      {/* Botão para melhorar nitidez/fundo da imagem já carregada */}
      {onOptimizeImage && (
        <button
          type="button"
          onClick={() => {
            void onOptimizeImage();
          }}
          disabled={otimizando}
          className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 font-bold cursor-pointer disabled:opacity-60"
        >
          <Sparkles className="w-3 h-3" />
          <span>{otimizando ? 'A melhorar qualidade...' : 'Limpar Fundo & Melhorar Nitidez'}</span>
        </button>
      )}

      {/* Secção de Ajustes Avançados */}
      {mostrarBotaoAvancado && (
        <div className="pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
          <button
            type="button"
            onClick={() => setMostrarAvancados((v) => !v)}
            className="w-full flex items-center justify-between py-1 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <span className="inline-flex items-center gap-1">
              <SlidersHorizontal className="w-3 h-3" />
              <span>Mais ajustes (rotação, tinta, nitidez, alinhamento)</span>
            </span>
            {mostrarAvancados ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          {mostrarAvancados && (
            <div className="mt-2 space-y-2 pt-1.5">
              {/* Ajuste fino vertical px */}
              <div>
                <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                  <span>Ajuste fino vertical (px)</span>
                  <span>{offsetYPx}px</span>
                </div>
                <input
                  type="range"
                  min={-120}
                  max={120}
                  value={clampNum(offsetYPx, -120, 120, 0)}
                  onChange={(e) => onChange({ offsetYPx: Number(e.target.value) })}
                  className={`w-full ${accentRange} cursor-pointer`}
                />
              </div>

              {/* Rotação */}
              <div>
                <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                  <span>Rotação</span>
                  <span>{rotacaoDeg}°</span>
                </div>
                <input
                  type="range"
                  min={lim.rotacaoMin}
                  max={lim.rotacaoMax}
                  step={1}
                  value={rotacaoDeg}
                  onChange={(e) => onChange({ rotacaoDeg: Number(e.target.value) })}
                  className={`w-full ${accentRange} cursor-pointer`}
                />
              </div>

              {/* Opacidade & Contraste */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                    <span>Opacidade</span>
                    <span>{opacidadePercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={lim.opacidadeMin}
                    max={lim.opacidadeMax}
                    value={opacidadePercent}
                    onChange={(e) => onChange({ opacidadePercent: Number(e.target.value) })}
                    className={`w-full ${accentRange} cursor-pointer`}
                  />
                </div>
                <div>
                  <div className="flex justify-between font-bold text-slate-700 dark:text-slate-300">
                    <span>Contraste</span>
                    <span>{contrastePercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={lim.contrasteMin}
                    max={lim.contrasteMax}
                    value={contrastePercent}
                    onChange={(e) => onChange({ contrastePercent: Number(e.target.value) })}
                    className={`w-full ${accentRange} cursor-pointer`}
                  />
                </div>
              </div>

              {/* Cor da tinta */}
              <div>
                <span className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Realce da tinta</span>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    { id: 'original', label: 'Original' },
                    { id: 'preto', label: 'Preto' },
                    { id: 'azul_caneta', label: 'Azul Caneta' }
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChange({ corTinta: opt.id })}
                      className={`px-1.5 py-1 rounded-md border font-bold cursor-pointer transition-colors ${
                        corTinta === opt.id
                          ? accentBtnActive
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Modo de mistura & Alinhamento */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Mistura no papel</span>
                  <select
                    value={modoMistura}
                    onChange={(e) => onChange({ modoMistura: e.target.value as 'multiply' | 'darken' | 'normal' })}
                    className="w-full px-1.5 py-1 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-semibold text-[10px]"
                  >
                    <option value="multiply">Transparente (Multiply)</option>
                    <option value="darken">Escurecer (Darken)</option>
                    <option value="normal">Normal (PNG)</option>
                  </select>
                </div>
                <div>
                  <span className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Alinhamento</span>
                  <div className="grid grid-cols-3 gap-1">
                    {([
                      { id: 'left', icon: AlignLeft, title: 'Esquerda' },
                      { id: 'center', icon: AlignCenter, title: 'Centro' },
                      { id: 'right', icon: AlignRight, title: 'Direita' }
                    ] as const).map((a) => {
                      const Icon = a.icon;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          title={a.title}
                          onClick={() => onChange({ alinhamento: a.id })}
                          className={`flex items-center justify-center py-1 rounded-md border cursor-pointer ${
                            alinhamento === a.id
                              ? accentBtnActive
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
