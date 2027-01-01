import"./rolldown-runtime-hePW80VL.js";import{Pn as e,Un as t,_n as n,dt as ee,jn as r,lr as te,tn as i,ur as a,vn as ne,wr as o,z as re,zn as s}from"./vendor-icons-DDwQpyL0.js";import{t as c}from"./vendor-react-BfDgCTaf.js";import{a as l}from"./storage-DBZb1E22.js";import{E as u,T as ie}from"./academicHierarchyService-D0GFjE8b.js";import{t as d}from"./pdfGenerator-CSudO-Z_.js";import{n as f}from"./curriculoAngola-DrFoAq53.js";import{r as p}from"./dateFormat-QE49f7CD.js";import{l as m}from"./documentTemplateResolver-BgoWTr0d.js";import{i as ae,t as oe}from"./documentExpiryHelper-CYw27Tlc.js";o();var h=c(),g=({aluno:o,escola:c,turma:g,notas:se,onFechar:_,modoModal:v=!1})=>{let y=o.anoLectivo||o.anoMatricula||c.anoLectivoActivo||void 0,b=g||l.getTurmas(c.id,y).find(e=>e.id===o.turmaId)||l.getTurmas(c.id).find(e=>e.id===o.turmaId),x=o.classeId||b?.classe||`Não definida`,S=ie(x),C=S&&(b?.curso||o.curso)||``,w=b?.turno||`Manhã`,T=b?.sala||`Sala 01`,E=oe(ae(o)),D=o.anoLectivo||o.anoMatricula||b?.anoLectivo||c.anoLectivoActivo||``,O=(se||l.getNotasConsolidadas(c.id,D||void 0)).filter(e=>e.alunoId===o.id&&(!D||e.anoLectivo===D)),k=l.getDisciplinas(c.id,D),A=l.obterPresencasAlunos(void 0,void 0,c.id,D||void 0).filter(e=>e.alunoId===o.id&&(!D||e.anoLectivo===D)),j=O.reduce((e,t)=>e+(t.faltas||0),0),M=A.length>0?A.filter(e=>e.estado===`Falta_Justificada`).length:0,N=A.length>0?A.filter(e=>e.estado===`Falta_Injustificada`).length:j,P=A.length>0?M+N:j,F=A.length>0?A.length:180,I=A.length>0?A.filter(e=>e.estado===`Presente`).length:Math.max(0,180-N),L=F>0?Math.max(0,Math.min(100,Math.round(I/F*100))):100,R=l.getConfiguracaoFinanceira(c.id),z=l.getTransacoesFinanceiras(c.id,D).filter(e=>e.alunoId===o.id&&e.status===`Confirmado`),B=u(x),V=R.propinasPorClasse?.[B]??R.propinasPorClasse?.[x]??6500,H=(R.mesesPropinasAtivos&&R.mesesPropinasAtivos.length>0?R.mesesPropinasAtivos:[`Outubro`,`Novembro`,`Dezembro`,`Janeiro`,`Fevereiro`,`Março`,`Abril`,`Maio`,`Junho`]).map(e=>({id:e,nome:e,valor:V})),U=new Set;(o.propinaStatus===`Regularizada`||o.propinaStatus===`Isento`)&&H.forEach(e=>U.add(e.nome)),z.forEach(e=>{e.mesReferencia&&H.forEach(t=>{e.mesReferencia?.toLowerCase().includes(t.nome.toLowerCase())&&U.add(t.nome)})});let W=e=>({setembro:0,outubro:1,novembro:2,dezembro:3,janeiro:4,fevereiro:5,março:6,marco:6,abril:7,maio:8,junho:9,julho:10,agosto:11})[e.trim().toLowerCase()]??0,G=(new Date().getMonth()+4)%12,ce=H.filter(e=>W(e.nome)<=G),K=H,q=ce.filter(e=>!U.has(e.nome)).reduce((e,t)=>e+t.valor,0),J=l.getMensagens().filter(e=>{if(e.escolaId!==c.id||e.remetentePapel===`AdminGeral`||e.destinatarioId===`admin-geral`)return!1;let t=e.destinatarioTipo||(e.tipo===`GERAL`?`Todos`:void 0);return!(t!==`Todos`&&t!==`Encarregados`||t===`Encarregados`&&(e.classeDestino&&u(e.classeDestino)!==u(x)||e.turmaIdDestino&&e.turmaIdDestino!==o.turmaId))}).sort((e,t)=>new Date(t.criadaEm||t.dataHora||0).getTime()-new Date(e.criadaEm||e.dataHora||0).getTime()).slice(0,12),Y=(o.ocorrencias||[]).filter(e=>e.statusAprovacao!==`Pendente`&&e.statusAprovacao!==`Rejeitada`&&e.aprovadoCoordenador!==!1&&e.aprovadoSubdiretor!==!1),X=c.permitirBoletimNoPortalEncarregado===!0,Z=c.trimestreBoletimPortal||`todos`,Q=O.filter(e=>Z===`todos`||String(e.trimestre)===String(Z)),$=async()=>{let e=document.getElementById(`ficha-educando-encarregado`);if(e){let t=m(l.getConfiguracaoDocumentoPorTipo(c.id,`boletim_oficial`),`portrait`);await d(e,`Ficha_Educando_${(o.codigoMatricula||o.nomeCompleto).replace(/[\/\s]+/g,`_`)}`,{orientation:t,format:`a4`})}};return(0,h.jsxs)(`div`,{id:`ficha-educando-encarregado`,className:`bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden space-y-6 p-5 sm:p-6`,children:[(0,h.jsxs)(`div`,{className:`flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200`,children:[(0,h.jsxs)(`div`,{className:`flex items-center space-x-3.5`,children:[(0,h.jsx)(`div`,{className:`h-14 w-14 rounded-2xl bg-gradient-to-br from-blue-700 to-indigo-800 text-white font-black text-xl flex items-center justify-center shadow-md overflow-hidden shrink-0 border-2 border-white`,children:o.fotoUrl&&o.fotoUrl.trim()!==``?(0,h.jsx)(`img`,{src:o.fotoUrl,alt:o.nomeCompleto,className:`h-full w-full object-cover`}):o.nomeCompleto.substring(0,2).toUpperCase()}),(0,h.jsxs)(`div`,{children:[(0,h.jsxs)(`div`,{className:`flex items-center space-x-2`,children:[(0,h.jsx)(`span`,{className:`px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800`,children:`Portal dos Encarregados`}),(0,h.jsx)(`span`,{className:`text-xs text-gray-500 font-medium`,children:c.nomeOficial})]}),(0,h.jsx)(`h2`,{className:`text-lg sm:text-xl font-black text-gray-900 mt-0.5`,children:o.nomeCompleto}),(0,h.jsxs)(`p`,{className:`text-xs text-gray-500`,children:[`Processo: `,(0,h.jsx)(`span`,{className:`font-mono font-bold text-gray-800`,children:o.codigoMatricula}),` • BI: `,(0,h.jsx)(`span`,{className:`font-mono text-gray-700`,children:o.numeroBI||o.numeroDocumento||`Pendente`})]})]})]}),(0,h.jsxs)(`div`,{className:`flex items-center space-x-2 self-start sm:self-auto no-print`,children:[(0,h.jsxs)(`button`,{type:`button`,onClick:$,className:`px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-xs transition-colors cursor-pointer`,children:[(0,h.jsx)(n,{className:`h-4 w-4`}),(0,h.jsx)(`span`,{children:`Baixar Ficha em PDF`})]}),(0,h.jsx)(`button`,{type:`button`,onClick:()=>{let e=p(new Date),t=`
      <!DOCTYPE html>
      <html lang="pt-AO">
      <head>
        <meta charset="utf-8">
        <title>${o.genero===`F`?`Ficha da Educanda`:`Ficha do Educando`} - ${o.nomeCompleto}</title>
        <style>
          @page { size: A4 portrait; margin: 15mm; }
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #1e293b; font-size: 11pt; line-height: 1.4; margin: 0; padding: 10px; }
          .header-box { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px; }
          .inst-title { font-size: 15pt; font-weight: 800; text-transform: uppercase; color: #0f172a; margin: 0 0 4px 0; }
          .inst-sub { font-size: 10.5pt; color: #475569; font-weight: 600; text-transform: uppercase; margin: 0; }
          .doc-badge { display: inline-block; background-color: #f1f5f9; border: 1px solid #cbd5e1; padding: 4px 12px; border-radius: 6px; font-size: 9.5pt; font-weight: 700; color: #1e293b; margin-top: 8px; text-transform: uppercase; }
          
          .meta-download { text-align: right; font-size: 9pt; color: #64748b; margin-bottom: 15px; }
          
          .section { margin-bottom: 18px; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; background-color: #ffffff; }
          .section-title { font-size: 11pt; font-weight: 800; color: #0f172a; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-bottom: 10px; display: flex; align-items: center; }
          
          .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
          .grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }
          .grid-4 { display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 8px; }
          
          .field { font-size: 9.5pt; margin-bottom: 4px; }
          .field-label { color: #64748b; font-size: 8.5pt; text-transform: uppercase; font-weight: 600; display: block; }
          .field-val { font-weight: 700; color: #0f172a; }
          
          .card-stat { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px; text-align: center; }
          .card-stat-num { font-size: 16pt; font-weight: 900; }
          .card-stat-label { font-size: 8pt; color: #64748b; text-transform: uppercase; font-weight: 600; }
          
          table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 9.5pt; }
          th { background: #f1f5f9; color: #0f172a; font-weight: 700; text-align: left; padding: 6px 8px; border: 1px solid #cbd5e1; text-transform: uppercase; font-size: 8.5pt; }
          td { padding: 6px 8px; border: 1px solid #cbd5e1; }
          
          .badge-pago { color: #166534; font-weight: bold; background: #dcfce7; padding: 2px 6px; border-radius: 4px; font-size: 8.5pt; }
          .badge-pendente { color: #991b1b; font-weight: bold; background: #fee2e2; padding: 2px 6px; border-radius: 4px; font-size: 8.5pt; }
          
          .clean-footer { margin-top: 30px; text-align: center; border-top: 1px dashed #cbd5e1; padding-top: 12px; font-size: 8.5pt; color: #64748b; }
        </style>
      </head>
      <body>
        <div class="header-box">
          <div class="inst-sub">REPÚBLICA DE ANGOLA • MINISTÉRIO DA EDUCAÇÃO</div>
          <h1 class="inst-title">${c.nomeOficial}</h1>
          <div class="inst-sub">${c.municipio||`Município`} • ${c.provincia||`Província`}</div>
          <div class="doc-badge">${o.genero===`F`?`Portal dos Encarregados • Ficha Informativa da Educanda`:`Portal dos Encarregados • Ficha Informativa do Educando`}</div>
        </div>

        <div class="meta-download">
          Informações baixadas em: <strong>${e}</strong>
        </div>

        ${E.estado===`caducado`||E.estado===`a_caducar`?`
          <div style="margin: 10px 0 14px; padding: 10px 14px; border-radius: 6px; border: 1.5px solid ${E.estado===`caducado`?`#dc2626`:`#d97706`}; background: ${E.estado===`caducado`?`#fef2f2`:`#fffbeb`}; color: ${E.estado===`caducado`?`#7f1d1d`:`#78350f`}; font-size: 9.5pt;">
            <strong>AVISO DE DOCUMENTO (${o.tipoDocumento||`BI`} ${o.numeroBI||o.numeroDocumento||``}):</strong>
            ${E.estado===`caducado`?`Documento CADUCADO`:`Documento prestes a caducar`} (${E.descricaoCurta}). Solicita-se a renovação e entrega de cópia atualizada na Secretaria.
          </div>
        `:``}

        <!-- 1. DADOS DO ESTUDANTE -->
        <div class="section">
          <div class="section-title">${o.genero===`F`?`1. Identificação da Educanda`:`1. Identificação do Educando`}</div>
          <div class="grid-3">
            <div class="field">
              <span class="field-label">Nome Completo:</span>
              <span class="field-val">${o.nomeCompleto}</span>
            </div>
            <div class="field">
              <span class="field-label">N.º de Processo / Matrícula:</span>
              <span class="field-val">${o.codigoMatricula}</span>
            </div>
            <div class="field">
              <span class="field-label">Bilhete de Identidade (BI):</span>
              <span class="field-val">${o.numeroBI||o.numeroDocumento||`Pendente`}</span>
            </div>
            <div class="field">
              <span class="field-label">Gênero:</span>
              <span class="field-val">${o.genero===`F`?`Feminino`:`Masculino`}</span>
            </div>
            <div class="field">
              <span class="field-label">Encarregado Registado:</span>
              <span class="field-val">${o.nomeEncarregado||`Não especificado`}</span>
            </div>
            <div class="field">
              <span class="field-label">Contacto do Encarregado:</span>
              <span class="field-val">${o.telefoneEncarregado||`Não especificado`}</span>
            </div>
          </div>
        </div>

        <!-- 2. ENQUADRAMENTO PEDAGÓGICO -->
        <div class="section">
          <div class="section-title">2. Enquadramento Pedagógico</div>
          <div class="grid-4">
            <div class="card-stat">
              <div class="card-stat-label">Classe</div>
              <div class="card-stat-num" style="color: #1d4ed8;">${x}</div>
            </div>
            <div class="card-stat">
              <div class="card-stat-label">Turma</div>
              <div class="card-stat-num" style="color: #0f766e;">${b?.nome||`A`}</div>
            </div>
            <div class="card-stat">
              <div class="card-stat-label">Turno / Sala</div>
              <div class="card-stat-num" style="font-size: 12pt; margin-top: 4px; color: #4338ca;">${w} • ${T}</div>
            </div>
            <div class="card-stat">
              <div class="card-stat-label">Ano Letivo</div>
              <div class="card-stat-num" style="font-size: 13pt; margin-top: 4px; color: #b45309;">${c.anoLectivoActivo}</div>
            </div>
          </div>
          ${S&&C?`
          <div style="margin-top: 8px; font-size: 9.5pt;">
            Curso / Especialidade: <strong>${C}</strong>
          </div>`:``}
        </div>

        <!-- 3. ASSIDUIDADE E FREQUÊNCIA -->
        <div class="section">
          <div class="section-title">3. Assiduidade & Frequência Escolar</div>
          <div class="grid-4">
            <div class="card-stat">
              <div class="card-stat-label">Taxa de Assiduidade</div>
              <div class="card-stat-num" style="color: ${L>=85?`#166534`:`#dc2626`};">${L}%</div>
            </div>
            <div class="card-stat">
              <div class="card-stat-label">Faltas Injustificadas</div>
              <div class="card-stat-num" style="color: #dc2626;">${N}</div>
            </div>
            <div class="card-stat">
              <div class="card-stat-label">Faltas Justificadas</div>
              <div class="card-stat-num" style="color: #2563eb;">${M}</div>
            </div>
            <div class="card-stat">
              <div class="card-stat-label">Total de Faltas</div>
              <div class="card-stat-num" style="color: #475569;">${P}</div>
            </div>
          </div>
          <div style="margin-top: 8px; font-size: 9pt; color: #64748b;">
            Situação disciplinar de frequência: <strong style="color: ${L>=85?`#166534`:`#dc2626`};">${L>=85?`Assíduo e Regular`:`Atenção às Faltas`}</strong>.
          </div>
        </div>

        <!-- 4. SITUAÇÃO FINANCEIRA E EMOLUMENTOS POR PAGAR -->
        <div class="section">
          <div class="section-title">4. Situação Financeira • Emolumentos & Propinas</div>
          <div style="margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 9.5pt;">Total Pendente por Pagar:</span>
            <strong style="font-size: 13pt; color: ${q>0?`#dc2626`:`#166534`};">
              ${q.toLocaleString(`pt-AO`)} Kz
            </strong>
          </div>
          <table>
            <thead>
              <tr>
                <th>Mês / Emolumento</th>
                <th>Valor Previsto</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              ${K.map(e=>{let t=U.has(e.nome);return`
                  <tr>
                    <td>Mensalidade de ${e.nome}</td>
                    <td>${e.valor.toLocaleString(`pt-AO`)} Kz</td>
                    <td><span class="${t?`badge-pago`:`badge-pendente`}">${t?`LIQUIDADO`:`POR PAGAR`}</span></td>
                  </tr>
                `}).join(``)}
            </tbody>
          </table>
        </div>

        <!-- 5. BOLETIM DE NOTAS (SE PERMITIDO PELO DIRETOR) -->
        <div class="section">
          <div class="section-title">5. Boletim de Aproveitamento Trimestral</div>
          ${X?`
            <table>
              <thead>
                <tr>
                  <th>Disciplina</th>
                  <th style="text-align: center;">Trimestre</th>
                  <th style="text-align: center;">MAC</th>
                  <th style="text-align: center;">NPP</th>
                  <th style="text-align: center;">Média</th>
                  <th style="text-align: center;">Classificação</th>
                </tr>
              </thead>
              <tbody>
                ${Q.length>0?Q.map(e=>{let t=k.find(t=>t.id===e.disciplinaId)?.nome||e.disciplinaNome||`Disciplina`,n=e.mediaTrimestral>=9.5;return`
                    <tr>
                      <td><strong>${t}</strong></td>
                      <td style="text-align: center;">${e.trimestre}º</td>
                      <td style="text-align: center;">${e.mac?.toFixed(1)||`—`}</td>
                      <td style="text-align: center;">${(e.npp??e.provaTrimestral)?.toFixed(1)||`—`}</td>
                      <td style="text-align: center; font-weight: bold; color: ${n?`#166534`:`#dc2626`};">${e.mediaTrimestral?.toFixed(1)}</td>
                      <td style="text-align: center;"><span class="${n?`badge-pago`:`badge-pendente`}">${n?o.genero===`F`?`Aprovada`:`Aprovado`:o.genero===`F`?`Não Aprovada`:`Não Aprovado`}</span></td>
                    </tr>
                  `}).join(``):`
                  <tr>
                    <td colspan="6" style="text-align: center; padding: 12px; color: #64748b;">
                      Ainda não constam notas homologadas para o trimestre selecionado.
                    </td>
                  </tr>
                `}
              </tbody>
            </table>
          `:`
            <div style="background-color: #fefce8; border: 1px solid #fef08a; padding: 10px; border-radius: 6px; font-size: 9.5pt; color: #854d0e;">
              <strong>Aviso da Direção Geral:</strong> A visualização do boletim de notas está temporariamente restrita no Portal pelo Diretor Geral da Instituição até à conclusão do conselho de notas.
            </div>
          `}
        </div>

        ${J.length>0?`
        <div class="section">
          <div class="section-title">6. Comunicados da Direção, Coordenação &amp; Professores</div>
          ${J.map(e=>`
            <div style="border-bottom: 1px solid #e2e8f0; padding: 6px 0;">
              <div style="font-weight: 700; color: #0f172a;">${e.assunto||e.titulo}</div>
              <div style="font-size: 9pt; color: #475569; margin: 2px 0;">${e.conteudo}</div>
              <div style="font-size: 8pt; color: #64748b;">Por: ${e.remetenteNome} (${e.remetenteCargo||e.remetentePapel})</div>
            </div>
          `).join(``)}
        </div>`:``}

        <div class="clean-footer">
          Documento emitido exclusivamente para consulta parental através do Portal dos Encarregados de Educação.<br/>
          <strong>${c.nomeOficial}</strong> • Sem carimbo ou assinatura institucional obrigatória.
        </div>
      </body>
      </html>
    `;f(`${o.genero===`F`?`Ficha_Educanda`:`Ficha_Educando`}_${o.codigoMatricula}.html`,`${o.genero===`F`?`Ficha da Educanda`:`Ficha do Educando`} - ${o.nomeCompleto}`,t)},className:`px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-xl text-xs font-bold transition-colors cursor-pointer`,children:(0,h.jsx)(`span`,{children:`HTML`})}),v&&_&&(0,h.jsx)(`button`,{type:`button`,onClick:_,className:`px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-colors cursor-pointer`,children:`Fechar`})]})]}),(E.estado===`caducado`||E.estado===`a_caducar`)&&(0,h.jsxs)(`div`,{className:`rounded-xl border p-3.5 flex items-start space-x-3 text-xs ${E.estado===`caducado`?`bg-red-50 border-red-300 text-red-900`:`bg-amber-50 border-amber-300 text-amber-900`}`,children:[(0,h.jsx)(t,{className:`h-4 w-4 shrink-0 mt-0.5 ${E.estado===`caducado`?`text-red-600`:`text-amber-600`}`}),(0,h.jsxs)(`div`,{children:[(0,h.jsxs)(`span`,{className:`font-black uppercase tracking-wide`,children:[E.estado===`caducado`?`Documento de Identificação Caducado`:`Documento de Identificação Prestes a Caducar`,` · `,E.badgeLabel]}),(0,h.jsxs)(`p`,{className:`mt-0.5`,children:[`O documento registado (`,o.tipoDocumento||`BI`,`: `,(0,h.jsx)(`strong`,{children:o.numeroBI||o.numeroDocumento||`—`}),`) está com validade `,(0,h.jsx)(`strong`,{children:E.dataFormatada}),`. Por favor, providencie a renovação e entregue cópia na Secretaria da escola.`]})]})]}),(0,h.jsxs)(`div`,{children:[(0,h.jsxs)(`h3`,{className:`text-xs font-black uppercase text-gray-500 tracking-wider mb-2 flex items-center space-x-1.5`,children:[(0,h.jsx)(i,{className:`h-4 w-4 text-blue-600`}),(0,h.jsx)(`span`,{children:`Enquadramento Académico`})]}),(0,h.jsxs)(`div`,{className:`grid grid-cols-2 ${S&&C?`sm:grid-cols-4`:`sm:grid-cols-3`} gap-3`,children:[(0,h.jsxs)(`div`,{className:`p-3.5 bg-gray-50 rounded-xl border border-gray-200`,children:[(0,h.jsx)(`span`,{className:`text-[10px] uppercase font-bold text-gray-500 block`,children:`Classe`}),(0,h.jsx)(`span`,{className:`text-base font-black text-gray-900`,children:x})]}),(0,h.jsxs)(`div`,{className:`p-3.5 bg-gray-50 rounded-xl border border-gray-200`,children:[(0,h.jsx)(`span`,{className:`text-[10px] uppercase font-bold text-gray-500 block`,children:`Turma`}),(0,h.jsx)(`span`,{className:`text-base font-black text-gray-900`,children:b?.nome||`A`})]}),S&&C&&(0,h.jsxs)(`div`,{className:`p-3.5 bg-gray-50 rounded-xl border border-gray-200 min-w-0`,children:[(0,h.jsx)(`span`,{className:`text-[10px] uppercase font-bold text-gray-500 block`,children:`Curso`}),(0,h.jsx)(`span`,{className:`text-xs font-black text-gray-900 whitespace-normal break-words block mt-0.5`,children:C})]}),(0,h.jsxs)(`div`,{className:`p-3.5 bg-gray-50 rounded-xl border border-gray-200`,children:[(0,h.jsx)(`span`,{className:`text-[10px] uppercase font-bold text-gray-500 block`,children:`Turno & Sala`}),(0,h.jsxs)(`span`,{className:`text-xs font-black text-gray-900 block mt-0.5`,children:[w,` • `,T]})]})]})]}),(0,h.jsxs)(`div`,{children:[(0,h.jsxs)(`div`,{className:`flex items-center justify-between mb-2`,children:[(0,h.jsxs)(`h3`,{className:`text-xs font-black uppercase text-gray-500 tracking-wider flex items-center space-x-1.5`,children:[(0,h.jsx)(te,{className:`h-4 w-4 text-blue-600`}),(0,h.jsx)(`span`,{children:o.genero===`F`?`Boletim de Notas da Educanda`:`Boletim de Notas do Educando`})]}),X&&(0,h.jsx)(`span`,{className:`text-[11px] font-bold text-blue-800 bg-blue-50 px-2.5 py-0.5 rounded-md border border-blue-200`,children:Z===`todos`?`Todos os Trimestres`:`${Z}º Trimestre`})]}),X?(0,h.jsx)(`div`,{className:`border border-gray-200 rounded-xl overflow-hidden shadow-xs`,children:(0,h.jsxs)(`table`,{className:`w-full text-left text-xs`,children:[(0,h.jsx)(`thead`,{className:`bg-gray-100 text-gray-700 font-bold border-b border-gray-200 uppercase text-[10px]`,children:(0,h.jsxs)(`tr`,{children:[(0,h.jsx)(`th`,{className:`p-3`,children:`Disciplina`}),(0,h.jsx)(`th`,{className:`p-3 text-center`,children:`Trimestre`}),(0,h.jsx)(`th`,{className:`p-3 text-center`,children:`MAC`}),(0,h.jsx)(`th`,{className:`p-3 text-center`,children:`NPP`}),(0,h.jsx)(`th`,{className:`p-3 text-center`,children:`Média Trimestral`}),(0,h.jsx)(`th`,{className:`p-3 text-center`,children:`Resultado`})]})}),(0,h.jsx)(`tbody`,{className:`divide-y divide-gray-100`,children:Q.length>0?Q.map(e=>{let t=k.find(t=>t.id===e.disciplinaId)?.nome||e.disciplinaNome||`Disciplina`,n=e.mediaTrimestral>=9.5;return(0,h.jsxs)(`tr`,{className:`hover:bg-gray-50/50`,children:[(0,h.jsx)(`td`,{className:`p-3 font-bold text-gray-900`,children:t}),(0,h.jsxs)(`td`,{className:`p-3 text-center font-semibold text-gray-700 tabular-nums`,children:[e.trimestre,`º`]}),(0,h.jsx)(`td`,{className:`p-3 text-center font-mono text-gray-700 tabular-nums`,children:e.mac?.toFixed(1)||`—`}),(0,h.jsx)(`td`,{className:`p-3 text-center font-mono text-gray-700 tabular-nums`,children:(e.npp??e.provaTrimestral)?.toFixed(1)||`—`}),(0,h.jsx)(`td`,{className:`p-3 text-center font-black tabular-nums ${n?`text-emerald-700`:`text-rose-700`}`,children:e.mediaTrimestral?.toFixed(1)}),(0,h.jsx)(`td`,{className:`p-3 text-center`,children:(0,h.jsx)(`span`,{className:`px-2 py-0.5 text-[10px] font-bold rounded-md ${n?`bg-emerald-100 text-emerald-800`:`bg-rose-100 text-rose-800`}`,children:n?o.genero===`F`?`Aprovada`:`Aprovado`:o.genero===`F`?`Não Aprovada`:`Não Aprovado`})})]},e.id)}):(0,h.jsx)(`tr`,{children:(0,h.jsx)(`td`,{colSpan:6,className:`p-6 text-center text-xs text-gray-500`,children:`Não existem notas homologadas e publicadas para o trimestre selecionado.`})})})]})}):(0,h.jsxs)(`div`,{className:`p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start space-x-3 text-amber-900`,children:[(0,h.jsx)(t,{className:`h-5 w-5 text-amber-600 shrink-0 mt-0.5`}),(0,h.jsxs)(`div`,{className:`space-y-0.5 text-xs`,children:[(0,h.jsx)(`span`,{className:`font-bold block`,children:`Acesso ao Boletim Restrito pelo Diretor Geral`}),(0,h.jsx)(`p`,{className:`text-amber-800`,children:`A visualização do boletim de notas está temporariamente suspensa pela Direção da Instituição. Poderá consultar presencialmente na Secretaria da escola ou aguardar a homologação oficial no portal.`})]})]})]}),(0,h.jsxs)(`div`,{children:[(0,h.jsxs)(`h3`,{className:`text-xs font-black uppercase text-gray-500 tracking-wider mb-2 flex items-center space-x-1.5`,children:[(0,h.jsx)(r,{className:`h-4 w-4 text-indigo-600`}),(0,h.jsx)(`span`,{children:`Frequência & Assiduidade Escolar`})]}),(0,h.jsxs)(`div`,{className:`grid grid-cols-2 sm:grid-cols-4 gap-3`,children:[(0,h.jsxs)(`div`,{className:`p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl`,children:[(0,h.jsxs)(`div`,{className:`flex items-center justify-between`,children:[(0,h.jsx)(`span`,{className:`text-[10px] uppercase font-bold text-emerald-800`,children:`Assiduidade`}),(0,h.jsx)(ee,{className:`h-3.5 w-3.5 text-emerald-600`})]}),(0,h.jsxs)(`div`,{className:`text-xl font-black text-emerald-700 mt-1 tabular-nums`,children:[L,`%`]}),(0,h.jsx)(`span`,{className:`text-[10px] text-emerald-600 font-semibold block mt-0.5`,children:L>=85?`Comportamento Regular`:`Atenção aos limites`})]}),(0,h.jsxs)(`div`,{className:`p-3.5 bg-rose-50 border border-rose-200 rounded-xl`,children:[(0,h.jsxs)(`div`,{className:`flex items-center justify-between`,children:[(0,h.jsx)(`span`,{className:`text-[10px] uppercase font-bold text-rose-800`,children:`Faltas Injustificadas`}),(0,h.jsx)(e,{className:`h-3.5 w-3.5 text-rose-600`})]}),(0,h.jsx)(`div`,{className:`text-xl font-black text-rose-700 mt-1 tabular-nums`,children:N}),(0,h.jsx)(`span`,{className:`text-[10px] text-rose-600 font-semibold block mt-0.5`,children:`Impacto direto na pauta`})]}),(0,h.jsxs)(`div`,{className:`p-3.5 bg-blue-50 border border-blue-200 rounded-xl`,children:[(0,h.jsxs)(`div`,{className:`flex items-center justify-between`,children:[(0,h.jsx)(`span`,{className:`text-[10px] uppercase font-bold text-blue-800`,children:`Faltas Justificadas`}),(0,h.jsx)(s,{className:`h-3.5 w-3.5 text-blue-600`})]}),(0,h.jsx)(`div`,{className:`text-xl font-black text-blue-700 mt-1 tabular-nums`,children:M}),(0,h.jsx)(`span`,{className:`text-[10px] text-blue-600 font-semibold block mt-0.5`,children:`Com justificação averbada`})]}),(0,h.jsxs)(`div`,{className:`p-3.5 bg-gray-50 border border-gray-200 rounded-xl`,children:[(0,h.jsxs)(`div`,{className:`flex items-center justify-between`,children:[(0,h.jsx)(`span`,{className:`text-[10px] uppercase font-bold text-gray-600`,children:`Total Geral de Faltas`}),(0,h.jsx)(r,{className:`h-3.5 w-3.5 text-gray-500`})]}),(0,h.jsx)(`div`,{className:`text-xl font-black text-gray-800 mt-1 tabular-nums`,children:P}),(0,h.jsxs)(`span`,{className:`text-[10px] text-gray-500 font-semibold block mt-0.5`,children:[`Ano letivo `,c.anoLectivoActivo]})]})]})]}),(0,h.jsxs)(`div`,{className:`p-4 rounded-xl border border-gray-200 bg-gray-50/50 space-y-3`,children:[(0,h.jsxs)(`div`,{className:`flex flex-col sm:flex-row sm:items-center justify-between gap-2`,children:[(0,h.jsxs)(`div`,{children:[(0,h.jsxs)(`h3`,{className:`text-xs font-black uppercase text-gray-700 tracking-wider flex items-center space-x-1.5`,children:[(0,h.jsx)(ne,{className:`h-4 w-4 text-emerald-600`}),(0,h.jsx)(`span`,{children:`Emolumentos & Mensalidades por Pagar`})]}),(0,h.jsx)(`p`,{className:`text-[11px] text-gray-500`,children:`Controlo de pagamentos para regularização junto da tesouraria escolar.`})]}),(0,h.jsxs)(`div`,{className:`text-right`,children:[(0,h.jsx)(`span`,{className:`text-[10px] uppercase font-bold text-gray-500 block`,children:`Total a Pagar`}),(0,h.jsx)(`span`,{className:`text-base font-black tabular-nums ${q>0?`text-rose-600`:`text-emerald-700`}`,children:q>0?`${q.toLocaleString(`pt-AO`)} Kz`:`Totalmente Regularizado`})]})]}),(0,h.jsx)(`div`,{className:`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 pt-2`,children:K.map(e=>{let t=U.has(e.nome);return(0,h.jsxs)(`div`,{className:`p-2.5 rounded-lg border text-center transition-all ${t?`bg-emerald-50/70 border-emerald-200 text-emerald-800`:`bg-white border-rose-300 text-rose-800 shadow-xs`}`,children:[(0,h.jsx)(`div`,{className:`text-[11px] font-black`,children:e.nome}),(0,h.jsxs)(`div`,{className:`text-[10px] font-semibold text-gray-600 tabular-nums`,children:[e.valor.toLocaleString(`pt-AO`),` Kz`]}),(0,h.jsx)(`span`,{className:`inline-block mt-1 px-1.5 py-0.5 text-[9px] font-black rounded ${t?`bg-emerald-200 text-emerald-900`:`bg-rose-100 text-rose-800`}`,children:t?`Pago`:`Por Pagar`})]},e.id)})})]}),(0,h.jsxs)(`div`,{className:`space-y-2.5`,children:[(0,h.jsxs)(`h3`,{className:`text-xs font-black uppercase text-gray-500 tracking-wider flex items-center space-x-1.5`,children:[(0,h.jsx)(a,{className:`h-4 w-4 text-blue-600`}),(0,h.jsx)(`span`,{children:`Comunicados da Direção, Coordenação & Docentes`})]}),J.length===0?(0,h.jsx)(`div`,{className:`p-4 bg-gray-50 border border-dashed border-gray-200 rounded-xl text-xs text-gray-500 text-center`,children:`Sem comunicados recentes publicados para os encarregados de educação desta turma.`}):(0,h.jsx)(`div`,{className:`space-y-2.5`,children:J.map(e=>(0,h.jsxs)(`div`,{className:`p-3.5 rounded-xl border border-blue-200 bg-blue-50/40 space-y-1.5`,children:[(0,h.jsxs)(`div`,{className:`flex flex-wrap items-center justify-between gap-2`,children:[(0,h.jsxs)(`div`,{className:`flex items-center gap-2 flex-wrap`,children:[(0,h.jsx)(`span`,{className:`text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200`,children:e.escopoEnvioLabel||(e.destinatarioTipo===`Encarregados`?`Para Encarregados`:`Comunicado Geral`)}),(e.urgente||e.prioridade===`Urgente`)&&(0,h.jsx)(`span`,{className:`text-[10px] font-black px-2 py-0.5 rounded-full bg-red-600 text-white`,children:`URGENTE`}),(0,h.jsx)(`h4`,{className:`text-xs font-black text-gray-900`,children:e.assunto||e.titulo})]}),(0,h.jsx)(`span`,{className:`text-[10px] font-mono text-gray-500`,children:new Date(e.criadaEm||e.dataHora||Date.now()).toLocaleDateString(`pt-AO`)})]}),(0,h.jsx)(`p`,{className:`text-xs text-gray-700 leading-relaxed whitespace-pre-wrap`,children:e.conteudo}),(0,h.jsxs)(`div`,{className:`text-[11px] text-gray-500 font-medium`,children:[`Emitido por: `,(0,h.jsx)(`strong`,{className:`text-gray-800`,children:e.remetenteNome}),` (`,e.remetenteCargo||e.remetentePapel,`)`]})]},e.id))})]}),Y.length>0&&(0,h.jsxs)(`div`,{className:`space-y-2.5`,children:[(0,h.jsxs)(`h3`,{className:`text-xs font-black uppercase text-gray-500 tracking-wider flex items-center space-x-1.5`,children:[(0,h.jsx)(re,{className:`h-4 w-4 text-amber-600`}),(0,h.jsx)(`span`,{children:`Ocorrências & Registos Pedagógicos Homologados`})]}),(0,h.jsx)(`div`,{className:`space-y-2`,children:Y.map((e,t)=>(0,h.jsxs)(`div`,{className:`p-3 rounded-xl border border-amber-200 bg-amber-50/40 text-xs space-y-1`,children:[(0,h.jsxs)(`div`,{className:`flex items-center justify-between gap-2`,children:[(0,h.jsxs)(`span`,{className:`font-black text-amber-950`,children:[e.tipo||`Registo`,` • `,e.gravidade||`Informativo`]}),(0,h.jsx)(`span`,{className:`text-[10px] font-mono text-gray-500`,children:e.data||``})]}),(0,h.jsx)(`p`,{className:`text-gray-800`,children:e.descricao}),e.registadoPor&&(0,h.jsxs)(`p`,{className:`text-[10px] text-gray-500`,children:[`Registado por: `,e.registadoPor]})]},e.id||t))})]}),(0,h.jsxs)(`div`,{className:`p-3 bg-blue-50/60 border border-blue-200 rounded-xl text-[11px] text-blue-900 flex items-center justify-between no-print`,children:[(0,h.jsxs)(`span`,{children:[`O documento PDF baixado através deste portal contém apenas o nome oficial da escola e a data/hora da emissão, `,(0,h.jsx)(`strong`,{children:`sem carimbo nem assinatura institucional`}),`, sendo exclusivo para acompanhamento familiar.`]}),(0,h.jsx)(`button`,{type:`button`,onClick:$,className:`text-blue-700 hover:text-blue-900 font-bold underline shrink-0 ml-3 cursor-pointer`,children:`Baixar agora`})]})]})};export{g as ParentStudentReportView};