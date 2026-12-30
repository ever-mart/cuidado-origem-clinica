/**
 * html.ts — a página do relatório semanal para a família (a mesma na revisão,
 * no PDF do painel e no PDF do app). Linguagem simples, cabe numa folha A4.
 * Cabeçalho com o logotipo da clínica (padrão dos relatórios do painel).
 */
import { cabecalhoDaClinica, CSS_DA_MARCA_DA_CLINICA, paginasDaClinica } from '@/componentes/relatorios/marca-da-clinica';
import { CSS_DA_MARCA } from '@/marca/relatorios';
import { dataHora, escaparHtml as e } from '@/regras/chat/pdf';
import { CSS_DA_CONSULTA } from '@/regras/relatorios/consulta';
import type { LogoDaClinica } from '@/servidor/marca-clinica';
import type { ConteudoSemanal } from '@/servidor/semanal';

const CSS = `
  .paciente { font-size: 13px; margin: 6px 0 2px; }
  .recado { border-left: 4px solid #2563EB; background: #F1F5FF; padding: 8px 12px; margin: 10px 0; white-space: pre-wrap; }
  .recado .quem { color: #56657A; font-size: 11px; margin-bottom: 2px; }
  .numeros { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 8px 0; }
  .num-c { border: 1px solid #D3DCE6; border-radius: 6px; padding: 6px 8px; }
  .num-c .rot { color: #56657A; font-size: 10px; }
  .num-c .val { font-size: 18px; font-weight: bold; color: #0B1B33; }
  .num-c .det { color: #56657A; font-size: 10px; }
  .med { page-break-inside: avoid; margin: 6px 0 10px; }
  .med svg { width: 100%; height: auto; }
  ul.fatos { margin: 4px 0; padding-left: 18px; } ul.fatos li { margin: 3px 0; }
  .quando { color: #56657A; }
  .visita { border: 1px solid #D3DCE6; border-radius: 6px; padding: 6px 10px; margin: 6px 0; page-break-inside: avoid; }
  .visita .quem { color: #56657A; font-size: 11px; margin-bottom: 4px; }
  .visita .item { margin: 3px 0; } .visita .val { font-weight: bold; }
  .visita .tom-ok { color: #15803D; } .visita .tom-atencao { color: #B45309; } .visita .tom-problema { color: #B91C1C; }
`;

const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const diaHora = (iso: string) => dataHora(iso).slice(0, 16).replace(/\/\d{4}/, '');

/** `logo`: o logotipo da clínica já reduzido (logoPequeno), para a página guardada não ficar pesada. */
export function htmlDoSemanal(c: Omit<ConteudoSemanal, 'html'>, geradoEm: Date, logo: LogoDaClinica = null): string {
  const n = c.numeros;
  const cartao = (rot: string, val: string, det: string) => `<div class="num-c"><div class="rot">${e(rot)}</div><div class="val">${e(val)}</div><div class="det">${e(det)}</div></div>`;
  const numeros = [
    cartao('Medicamentos no horário', n.medicamentosNoHorario === null ? '—' : `${n.medicamentosNoHorario}%`, n.dosesPrevistas ? `${n.dosesNoHorario} de ${n.dosesPrevistas} doses` : 'sem doses previstas'),
    cartao('Cuidados realizados', String(n.cuidadosRealizados), 'atividades, procedimentos e controles'),
    cartao('Plantões cobertos', n.turnosPrevistos ? `${n.turnosCobertos} de ${n.turnosPrevistos}` : '—', n.turnosPrevistos ? 'turnos da semana' : 'sem turnos no plano'),
    cartao('Ocorrências', String(n.ocorrencias), n.ocorrencias ? 'veja abaixo' : 'nenhuma na semana'),
  ].join('');
  const medicoes = c.medicoes.length
    ? c.medicoes.map((m) => `<div class="med"><h3>${e(m.titulo)}${m.unidade ? ` (${e(m.unidade)})` : ''}</h3><p>${e(m.frase)}</p>${m.svg}</div>`).join('')
    : '<p class="sus">Nenhuma medição registrada na semana.</p>';
  const lista = (l: { quando: string; texto: string }[], vazio: string) =>
    l.length ? `<ul class="fatos">${l.map((x) => `<li><span class="quando">${e(diaHora(x.quando))}</span> · ${e(x.texto)}</li>`).join('')}</ul>` : `<p class="sus">${e(vazio)}</p>`;

  const visitas = c.visitas?.length
    ? `<h2>Visita de supervisão</h2>${c.visitas
        .map(
          (v) =>
            `<div class="visita"><div class="quem">${e(diaHora(v.feita_em))}${v.visitante ? ` · ${e(v.visitante)}${v.funcao ? `, ${e(v.funcao.toLowerCase())}` : ''}` : ''}${v.emergencia ? ' · visita de emergência' : ''}</div>${
              v.blocos.length
                ? v.blocos
                    .map((b) => `<div class="item"><b>${e(b.titulo)}</b>${b.valor ? `: <span class="val tom-${e(b.tom)}">${e(b.valor)}</span>` : ''}${b.texto ? ` — ${e(b.texto)}` : ''}</div>`)
                    .join('')
                : '<div class="item sus">Visita feita, sem itens para a família.</div>'
            }${v.orientacoes.length ? `<div class="item"><b>Combinado com os cuidadores:</b> ${v.orientacoes.map((o) => e(o.texto)).join('; ')}</div>` : ''}</div>`
        )
        .join('')}`
    : '';
  const corpo = `${cabecalhoDaClinica('Relatório da semana', c.clinica, logo)}
<p class="paciente"><span class="sus">Paciente:</span> <b>${e(c.paciente)}</b></p>
<p class="sub">Semana de ${e(ddmm(c.semana.de))} a ${e(ddmm(c.semana.ate))}/${e(c.semana.ate.slice(0, 4))}</p>
${c.recado ? `<div class="recado"><div class="quem">Recado da equipe</div>${e(c.recado)}</div>` : ''}
<h2>A semana em números</h2>
<div class="numeros">${numeros}</div>
<h2>Medições da semana</h2>
${c.medicoes.length ? '<p class="legenda">Faixa verde: referência do plano de cuidados. ▲ acima e ▼ abaixo da faixa.</p>' : ''}
${medicoes}
<h2>O que aconteceu</h2>
${lista(c.aconteceu, 'Nenhuma ocorrência nem mudança nos medicamentos na semana.')}
${visitas}
<h2>Próxima semana</h2>
${lista(c.proxima, 'Nenhuma consulta agendada no plano para a próxima semana.')}`;

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<title>Relatório da semana · ${e(c.paciente)}</title>
<style>${CSS_DA_CONSULTA}${CSS_DA_MARCA}${CSS_DA_MARCA_DA_CLINICA}${CSS}</style></head><body>
${paginasDaClinica(corpo, dataHora(geradoEm))}
</body></html>`;
}
