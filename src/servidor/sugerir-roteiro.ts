/**
 * sugerir-roteiro.ts — o botão "Sugerir roteiro" do plano de cuidados de cada
 * paciente (decisão do Everson em 29/12/2026: a sugestão vem do plano de
 * cuidados daquele paciente).
 *
 * Regra simples, sem inteligência artificial: olha os cuidados ativos do plano
 * e propõe itens para quem visita conferir, sempre com o motivo. Não entram os
 * itens que o roteiro da clínica ou o próprio paciente já têm (mesmo texto). Nada
 * muda até alguém clicar em Adicionar. Função pura (sem servidor), testada em
 * scripts/testar-sugerir-roteiro.mts.
 */
import type { ItemDoRoteiro } from './visitas';

/** O que a sugestão precisa de cada cuidado do plano. */
export type CuidadoParaSugerir = { categoria: string; titulo: string; dados: Record<string, unknown>; ativo: boolean };

export type Sugestao = ItemDoRoteiro & { motivo: string };

export const normalizarTexto = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Identificador estável a partir do texto (o mesmo item sugerido duas vezes tem o mesmo id). */
export function idDaSugestao(texto: string): string {
  const base = normalizarTexto(texto).replace(/ /g, '-');
  let h = 0;
  for (const ch of base) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `s${h.toString(36)}-${base}`.slice(0, 40);
}

const FERIDA = /curativ|ferid|lesao|escara|ulcera|dreno|ostomia|estoma/;
const POSICAO = /posi[cç]ao|decubito|reposicion/;

function item(secao: number, texto: string, tipo: ItemDoRoteiro['tipo'], motivo: string, extra: Partial<ItemDoRoteiro> = {}): Sugestao {
  return {
    id: idDaSugestao(texto),
    secao,
    texto: texto.length > 120 ? `${texto.slice(0, 117)}...` : texto,
    tipo,
    obrigatorio: tipo === 'foto',
    familia: tipo !== 'foto',
    motivo: motivo.length > 160 ? `${motivo.slice(0, 157)}...` : motivo,
    ...extra,
  };
}

/** As sugestões para um paciente. jaExistem: textos do roteiro da clínica e dos itens do paciente. */
export function sugerirRoteiro(cuidados: CuidadoParaSugerir[], jaExistem: string[]): Sugestao[] {
  const ativos = cuidados.filter((c) => c.ativo && c.titulo.trim());
  const saida: Sugestao[] = [];

  for (const c of ativos) {
    const titulo = c.titulo.trim();
    const n = normalizarTexto(titulo);
    if (c.categoria === 'procedimento') {
      saida.push(item(0, titulo, 'status', `Plano: procedimento "${titulo}"`));
      if (FERIDA.test(n)) saida.push(item(0, `Foto: ${titulo}`, 'foto', `Plano: acompanhar "${titulo}" com foto`));
    } else if (c.categoria === 'medicao') {
      const dor = /\bdor\b/.test(n) || c.dados.tipo === 'dor';
      if (dor) saida.push(item(0, 'Dor relatada pelo paciente', 'numero', `Plano: medição de dor ("${titulo}")`, { unidade: 'de 0 a 10' }));
      else saida.push(item(2, `${titulo}: medida nos horários do plano`, 'status', `Plano: medição "${titulo}"`));
    } else if (c.categoria === 'controle_diario') {
      saida.push(item(2, `${titulo}: anotado pelo cuidador`, 'status', `Plano: controle diário "${titulo}"`));
    } else if (c.categoria === 'atividade') {
      if (POSICAO.test(n)) saida.push(item(2, `${titulo}: anotada nos horários`, 'status', `Plano: atividade "${titulo}"`));
      else saida.push(item(2, `${titulo}: feita como no plano`, 'status', `Plano: atividade "${titulo}"`));
    }
  }

  // Medicamentos com controle de estoque: um item só para conferir o estoque.
  const comEstoque = ativos.filter((c) => c.categoria === 'medicamento' && c.dados.controlarEstoque === true);
  if (comEstoque.length) {
    const quais = comEstoque.length === 1 ? `"${comEstoque[0].titulo.trim()}"` : `${comEstoque.length} medicamentos`;
    saida.push(item(2, 'Estoque dos medicamentos conferido', 'status', `Plano: ${quais} com controle de estoque`));
  }

  const existentes = new Set(jaExistem.map(normalizarTexto));
  const vistos = new Set<string>();
  return saida.filter((s) => {
    const chave = normalizarTexto(s.texto);
    if (existentes.has(chave) || vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}
