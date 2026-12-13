/**
 * formularios.tsx — os formulários do plano de cuidados no painel, um para cada
 * tipo, com os mesmos campos, textos e regras das telas do app Cuidado em Dia
 * (src/app/cuidados/medicamento.tsx, medicao.tsx e outro.tsx de lá):
 *  - Medicamento: nome, quantidade por dose e unidade, via, instruções,
 *    controle de estoque (quantidade em casa, +5/+20/+30, "agora: ...") e
 *    quando acontece;
 *  - Medição: tipo (traz unidade e faixa sugerida), nome, referências
 *    (sistólica e diastólica na pressão), instruções e quando acontece;
 *  - Atividade e Procedimento: título, quando acontece e instruções;
 *  - Consulta: título, dia e hora, profissional de saúde (do cadastro de profissionais de saúde do
 *    paciente: traz endereço e telefone, que continuam editáveis), telefone,
 *    endereço e instruções;
 *  - Controle diário: tipo, a partir de quando, até quando, faixa em mL
 *    (diurese e líquidos) e instruções.
 * Gravam a "fotografia" do cuidado (evento cuidado_salvo), como o app.
 */
import * as Crypto from 'expo-crypto';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { payloadDoCuidado, validarDadosDoCuidado } from '@/regras/cadastros/fotografia';
import { CONTROLES_NUMERICOS, lerDadosControle, TIPOS_CONTROLE_NOVOS, type TipoControle } from '@/regras/cuidados/controles';
import {
  ACRESCIMOS_ESTOQUE,
  descreverEstoque,
  ehUnidade,
  formatarQuantidade,
  lerContagem,
  lerQuantidade,
  novaContagem,
  textoDaDose,
  UNIDADES_MEDICAMENTO,
  type SituacaoDoEstoque,
  type UnidadeMedicamento,
} from '@/regras/cuidados/estoque';
import { MODELOS_DE_MEDICAO, modeloDe, tipoDaMedicao, type Faixa as FaixaRef, type TipoMedicao } from '@/regras/cuidados/medicoes';
import { NOMES_CATEGORIAS, type CategoriaCuidado } from '@/regras/cuidados/tipos';
import { validarMedicamento, validarMedicao } from '@/regras/cuidados/validacao';
import { mascararTelefone } from '@/regras/campos/mascaras';
import { enderecoPreenchido } from '@/regras/cadastros/pessoas';
import { t } from '@/textos';
import { contatosDoPaciente, type MedicoDoPaciente } from '@/servidor/contatos-paciente';
import { gravarNoPlano, type CuidadoDoPlano, type VersaoDoPlano } from '@/servidor/paciente-clinico';
import type { PacienteDetalhado } from '@/servidor/pacientes';
import { esp } from '@/tema/tokens';

import { Bloco, brParaIso, Chip, Chips, hojeIso, Historico, Interruptor, isoParaBr, quandoInicial, recorrenciaDo, SecaoQuando, type Quando } from './comum';

const tx = t.cuidadoForm;
const te = t.estoque;
const to = t.outroCuidado;
const texto = (v: unknown) => (typeof v === 'string' ? v : '');
const numeroComoTexto = (v: unknown) => (typeof v === 'number' ? String(v).replace('.', ',') : '');
const faixaComoTexto = (f: FaixaRef | null | undefined) => ({ min: numeroComoTexto(f?.minima), max: numeroComoTexto(f?.maxima) });
const lerReferencia = (s: string): number | null => (s.trim() === '' ? null : lerQuantidade(s));

type PropsDoEditor = {
  paciente: PacienteDetalhado;
  cuidado: CuidadoDoPlano | null;
  historico: VersaoDoPlano[];
  aoFechar: () => void;
  aoSalvar: () => Promise<void>;
};

/** A gaveta com os botões e a gravação, igual para todos os tipos. */
function GavetaDoCuidado(props: {
  titulo: string;
  categoria: CategoriaCuidado;
  editando: boolean;
  aoFechar: () => void;
  aoSalvar: () => Promise<void>;
  montar: () => { titulo: string; dados: Record<string, unknown>; problemas: string[] } | null;
  ativo: boolean;
  registroId: string | null;
  paciente: PacienteDetalhado;
  historico: VersaoDoPlano[];
  rotuloSalvar?: string;
  children: ReactNode;
}) {
  const avisar = useAvisos();
  const [problemas, setProblemas] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);

  async function salvar() {
    const m = props.montar();
    if (!m) return;
    const todos = [...new Set([...m.problemas, ...(m.problemas.length ? [] : validarDadosDoCuidado({ categoria: props.categoria, titulo: m.titulo, dados: m.dados }))])];
    setProblemas(todos);
    if (todos.length || !props.paciente.pessoa) return;
    setOcupado(true);
    try {
      await gravarNoPlano(
        props.paciente.pessoa,
        'cuidado_salvo',
        payloadDoCuidado(props.registroId ?? Crypto.randomUUID(), { categoria: props.categoria, titulo: m.titulo, dados: m.dados, ativo: props.ativo })
      );
      avisar(props.editando ? `${m.titulo} foi atualizado.` : `${m.titulo} entrou no plano de cuidados.`);
      await props.aoSalvar();
    } catch (e) {
      setProblemas([e instanceof Error ? e.message : String(e)]);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Gaveta
      aberta
      titulo={props.titulo}
      subtitulo={`${NOMES_CATEGORIAS[props.categoria]} · os mesmos campos do app`}
      aoFechar={props.aoFechar}
      rodape={
        <>
          <Botao titulo="Cancelar" variante="secundario" onPress={props.aoFechar} />
          <Botao titulo={props.rotuloSalvar ?? to.salvar} icone="ok" ocupado={ocupado} onPress={() => void salvar()} />
        </>
      }>
      {props.children}
      {problemas.length ? <Faixa tom="perigo" texto={problemas.join(' ')} /> : null}
      <Texto suave pequeno>
        O que mudar aqui aparece no celular da equipe na próxima sincronização.
      </Texto>
      <Historico versoes={props.historico} />
    </Gaveta>
  );
}

function Ativo({ ativo, aoMudar }: { ativo: boolean; aoMudar: (v: boolean) => void }) {
  return <Interruptor rotulo={tx.ativo} valor={ativo} aoMudar={aoMudar} ajuda={tx.ativoAjuda} />;
}

// ------------------------------------------------------------------ medicamento

export function EditorMedicamento({ paciente, cuidado, historico, aoFechar, aoSalvar, estoqueAtual }: PropsDoEditor & { estoqueAtual: SituacaoDoEstoque | null }) {
  const d0 = cuidado?.dados ?? {};
  const [titulo, setTitulo] = useState(cuidado?.titulo ?? '');
  const [unidade, setUnidade] = useState<UnidadeMedicamento | ''>(ehUnidade(d0.unidade) ? d0.unidade : '');
  const [quantidadeDose, setQuantidadeDose] = useState(
    typeof d0.quantidadeDose === 'number' ? formatarQuantidade(d0.quantidadeDose) : (/^\s*(\d+(?:[.,]\d+)?)/.exec(texto(d0.dose))?.[1] ?? '').replace('.', ',')
  );
  const [via, setVia] = useState(texto(d0.via));
  const [observacoes, setObservacoes] = useState(texto(d0.observacoes));
  const [controlar, setControlar] = useState(d0.controlarEstoque === true);
  const [estoqueTexto, setEstoqueTexto] = useState(estoqueAtual ? formatarQuantidade(estoqueAtual.restante) : '');
  const [ativo, setAtivo] = useState(cuidado?.ativo ?? true);
  const [quando, setQuando] = useState<Quando>(quandoInicial(d0, { novo: !cuidado }));
  const estoque = lerQuantidade(estoqueTexto);

  function montar() {
    const dose = lerQuantidade(quantidadeDose);
    const { recorrencia, problemas: pq } = recorrenciaDo(quando);
    const dados: Record<string, unknown> = { ...d0 };
    delete dados.agenda;
    Object.assign(dados, {
      dose: dose !== null && unidade ? textoDaDose(dose, unidade) : '',
      via: via.trim(),
      ...(unidade ? { unidade } : {}),
      ...(dose !== null ? { quantidadeDose: dose } : {}),
    });
    if (observacoes.trim()) dados.observacoes = observacoes.trim();
    else delete dados.observacoes;
    if (recorrencia) dados.recorrencia = recorrencia;
    else delete dados.recorrencia;
    if (controlar) {
      dados.controlarEstoque = true;
      if (estoque !== null) dados.estoque = novaContagem(lerContagem(d0.estoque), estoqueAtual?.restante ?? null, estoque, new Date());
    } else {
      delete dados.controlarEstoque;
    }
    const problemas = [
      ...(unidade ? [] : [te.regras.unidade]),
      ...(dose === null || dose <= 0 ? [te.regras.quantidadeDose] : []),
      ...(controlar && estoque === null ? [te.regras.quantidadeEstoque] : []),
      ...validarMedicamento(titulo.trim(), dados as never).filter((p) => p !== t.regras.cuidado.dose && p !== te.regras.unidade),
      ...pq,
    ];
    return { titulo: titulo.trim(), dados, problemas };
  }

  return (
    <GavetaDoCuidado
      titulo={cuidado ? tx.editarMedicamento : tx.novoMedicamento}
      categoria="medicamento"
      editando={!!cuidado}
      aoFechar={aoFechar}
      aoSalvar={aoSalvar}
      montar={montar}
      ativo={ativo}
      registroId={cuidado?.registroId ?? null}
      paciente={paciente}
      historico={historico}
      rotuloSalvar={tx.salvarMedicamento}>
      <Campo rotulo={tx.nomeMedicamento} placeholder={tx.exMedicamento} value={titulo} onChangeText={setTitulo} />
      <View style={{ flexDirection: 'row', gap: esp[3], alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <View style={{ width: 120 }}>
          <Campo rotulo={te.quantidadeDose} placeholder={te.exQuantidadeDose} value={quantidadeDose} onChangeText={setQuantidadeDose} />
        </View>
        <View style={{ flex: 1, minWidth: 180, gap: esp[1] }}>
          <Texto peso="forte" pequeno>
            {te.unidade}
          </Texto>
          <Chips>
            {UNIDADES_MEDICAMENTO.map((u) => (
              <Chip key={u} texto={te.unidades[u]} selecionado={unidade === u} aoTocar={() => setUnidade(u)} />
            ))}
          </Chips>
        </View>
      </View>
      {unidade && te.ajudaDose[unidade] ? (
        <Texto suave pequeno>
          {te.ajudaDose[unidade]}
        </Texto>
      ) : null}
      <Campo rotulo={tx.via} placeholder={tx.exVia} value={via} onChangeText={setVia} />
      <Campo rotulo={tx.observacoes} value={observacoes} onChangeText={setObservacoes} multiline />

      <Bloco>
        <Interruptor rotulo={te.controlar} valor={controlar} aoMudar={setControlar} ajuda={te.controlarAjuda} />
        {controlar ? (
          <>
            <Campo rotulo={te.emEstoque(unidade ? te.nomesUnidades[unidade] : te.unidade.toLowerCase())} placeholder="0" value={estoqueTexto} onChangeText={setEstoqueTexto} />
            <Chips>
              {ACRESCIMOS_ESTOQUE.map((n) => (
                <Chip key={n} texto={te.acrescentar(n)} selecionado={false} aoTocar={() => setEstoqueTexto(formatarQuantidade((estoque ?? 0) + n))} />
              ))}
            </Chips>
            {estoqueAtual ? (
              <Texto suave pequeno>
                {te.atual(descreverEstoque(estoqueAtual))}
                {estoqueAtual.noMinimo ? ' · no mínimo: hora de comprar' : ''}
              </Texto>
            ) : null}
          </>
        ) : null}
      </Bloco>

      <SecaoQuando q={quando} aoMudar={setQuando} />
      {cuidado ? <Ativo ativo={ativo} aoMudar={setAtivo} /> : null}
    </GavetaDoCuidado>
  );
}

// ------------------------------------------------------------------ medição

function CamposDaFaixa({ titulo, unidade, valor, aoMudar }: { titulo?: string; unidade: string; valor: { min: string; max: string }; aoMudar: (v: { min: string; max: string }) => void }) {
  return (
    <View style={{ gap: esp[1] }}>
      {titulo ? (
        <Texto peso="forte" pequeno>
          {titulo}
        </Texto>
      ) : null}
      <View style={{ flexDirection: 'row', gap: esp[2] }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Campo rotulo={tx.refMinimaCurta(unidade)} value={valor.min} onChangeText={(min) => aoMudar({ ...valor, min })} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Campo rotulo={tx.refMaximaCurta(unidade)} value={valor.max} onChangeText={(max) => aoMudar({ ...valor, max })} />
        </View>
      </View>
    </View>
  );
}

export function EditorMedicao({ paciente, cuidado, historico, aoFechar, aoSalvar }: PropsDoEditor) {
  const d0 = cuidado?.dados ?? {};
  const [tipo, setTipo] = useState<TipoMedicao | null>(cuidado ? tipoDaMedicao(d0) : null);
  const [titulo, setTitulo] = useState(cuidado?.titulo ?? '');
  const [unidade, setUnidade] = useState(texto(d0.unidade));
  const [faixa, setFaixa] = useState({ min: numeroComoTexto(d0.referenciaMinima), max: numeroComoTexto(d0.referenciaMaxima) });
  const [faixaDiastolica, setFaixaDiastolica] = useState({ min: numeroComoTexto(d0.referenciaDiastolicaMinima), max: numeroComoTexto(d0.referenciaDiastolicaMaxima) });
  const [instrucoes, setInstrucoes] = useState(texto(d0.instrucoes));
  const [ativo, setAtivo] = useState(cuidado?.ativo ?? true);
  const [quando, setQuando] = useState<Quando>(quandoInicial(d0, { novo: !cuidado }));

  function escolherTipo(novo: TipoMedicao) {
    const m = modeloDe(novo);
    setTipo(novo);
    setTitulo(novo === 'outro' ? '' : m.nome);
    setUnidade(m.unidade);
    setFaixa(faixaComoTexto(m.faixa));
    setFaixaDiastolica(faixaComoTexto(m.faixaDiastolica));
  }

  function montar() {
    const { recorrencia, problemas: pq } = recorrenciaDo(quando);
    const ehPressao = tipo === 'pressao';
    const dados: Record<string, unknown> = { ...d0 };
    delete dados.agenda;
    Object.assign(dados, {
      tipo: tipo ?? 'outro',
      unidade: unidade.trim(),
      referenciaMinima: lerReferencia(faixa.min),
      referenciaMaxima: lerReferencia(faixa.max),
    });
    if (ehPressao) Object.assign(dados, { referenciaDiastolicaMinima: lerReferencia(faixaDiastolica.min), referenciaDiastolicaMaxima: lerReferencia(faixaDiastolica.max) });
    if (instrucoes.trim()) dados.instrucoes = instrucoes.trim();
    else delete dados.instrucoes;
    if (recorrencia) dados.recorrencia = recorrencia;
    else delete dados.recorrencia;
    const problemas = [...(tipo ? [] : [tx.escolhaTipo]), ...validarMedicao(titulo.trim(), dados as never), ...pq];
    return { titulo: titulo.trim(), dados, problemas };
  }

  return (
    <GavetaDoCuidado
      titulo={cuidado ? tx.editarMedicao : tx.novaMedicao}
      categoria="medicao"
      editando={!!cuidado}
      aoFechar={aoFechar}
      aoSalvar={aoSalvar}
      montar={montar}
      ativo={ativo}
      registroId={cuidado?.registroId ?? null}
      paciente={paciente}
      historico={historico}
      rotuloSalvar={tx.salvarMedicao}>
      <Texto peso="forte" pequeno>
        {tx.tipoMedicao}
      </Texto>
      {cuidado ? (
        <Chips>
          <Chip texto={modeloDe(tipo ?? 'outro').nome} selecionado aoTocar={() => undefined} />
        </Chips>
      ) : (
        <Chips>
          {MODELOS_DE_MEDICAO.map((m) => (
            <Chip key={m.tipo} texto={m.tipo === 'outro' ? tx.outro : m.nome} selecionado={tipo === m.tipo} aoTocar={() => escolherTipo(m.tipo)} />
          ))}
        </Chips>
      )}
      {tipo ? (
        <>
          {tipo === 'outro' ? (
            <>
              <Campo rotulo={tx.descricaoMedicao} placeholder={tx.exOutraMedicao} value={titulo} onChangeText={setTitulo} />
              <Campo rotulo={tx.unidade} placeholder={tx.exUnidade} value={unidade} onChangeText={setUnidade} />
            </>
          ) : (
            <Campo rotulo={tx.nomeNaAgenda} value={titulo} onChangeText={setTitulo} />
          )}
          <Bloco titulo={tx.referencias}>
            {tipo === 'pressao' ? (
              <>
                <CamposDaFaixa titulo={tx.sistolica} unidade={unidade} valor={faixa} aoMudar={setFaixa} />
                <CamposDaFaixa titulo={tx.diastolica} unidade={unidade} valor={faixaDiastolica} aoMudar={setFaixaDiastolica} />
              </>
            ) : (
              <CamposDaFaixa unidade={unidade} valor={faixa} aoMudar={setFaixa} />
            )}
            {modeloDe(tipo).faixa !== null ? <Faixa tom="atencao" texto={tx.confirmeFaixa} /> : null}
            <Texto suave pequeno>
              {tx.refAjuda}
            </Texto>
          </Bloco>
          <Campo rotulo={tx.observacoes} value={instrucoes} onChangeText={setInstrucoes} multiline />
          <SecaoQuando q={quando} aoMudar={setQuando} />
          {cuidado ? <Ativo ativo={ativo} aoMudar={setAtivo} /> : null}
        </>
      ) : (
        <Texto suave>{tx.escolhaTipoAjuda}</Texto>
      )}
    </GavetaDoCuidado>
  );
}

// ------------------------------------------------------------------ atividade, procedimento, consulta e controle diário

type CategoriaOutra = 'atividade' | 'procedimento' | 'consulta' | 'controle_diario';

export function EditorOutro({ paciente, cuidado, historico, aoFechar, aoSalvar, categoria }: PropsDoEditor & { categoria: CategoriaOutra }) {
  const d0 = cuidado?.dados ?? {};
  const ehConsulta = categoria === 'consulta';
  const ehControle = categoria === 'controle_diario';
  const controle0 = lerDadosControle(d0);
  const tel0 = d0.telefone && typeof d0.telefone === 'object' ? (d0.telefone as Record<string, unknown>) : null;
  const end0 = d0.endereco && typeof d0.endereco === 'object' ? (d0.endereco as Record<string, unknown>) : null;
  const [titulo, setTitulo] = useState(cuidado?.titulo ?? '');
  const [instrucoes, setInstrucoes] = useState(texto(d0.instrucoes));
  const [ativo, setAtivo] = useState(cuidado?.ativo ?? true);
  const [quando, setQuando] = useState<Quando>(quandoInicial(d0, { novo: !cuidado, obrigatoria: ehConsulta, frequencia: ehConsulta ? 'pontual' : 'dia' }));
  // Consulta (o profissional de saúde vem do cadastro de profissionais de saúde do paciente, aba Contatos)
  const [telefone, setTelefone] = useState(mascararTelefone(texto(tel0?.numero)));
  const [medicoId, setMedicoId] = useState<string | null>(typeof d0.medicoId === 'string' ? d0.medicoId : null);
  const [medicos, setMedicos] = useState<MedicoDoPaciente[]>([]);
  useEffect(() => {
    if (!ehConsulta) return;
    contatosDoPaciente(paciente.contrato)
      .then((r) => setMedicos(r.medicos))
      .catch(() => setMedicos([]));
  }, [ehConsulta, paciente.contrato]);
  const [endereco, setEndereco] = useState({
    cep: texto(end0?.cep),
    rua: texto(end0?.rua),
    numero: texto(end0?.numero),
    complemento: texto(end0?.complemento),
    bairro: texto(end0?.bairro),
    cidade: texto(end0?.cidade),
    uf: texto(end0?.uf),
  });
  // Controle diário
  const [tipoControle, setTipoControle] = useState<TipoControle | null>(controle0?.tipo ?? null);
  const [desde, setDesde] = useState(isoParaBr(controle0?.inicio ?? hojeIso()));
  const [temFim, setTemFim] = useState(!!controle0?.fim);
  const [ate, setAte] = useState(isoParaBr(controle0?.fim ?? null));
  const [faixa, setFaixa] = useState({ min: numeroComoTexto(controle0?.referenciaMinima), max: numeroComoTexto(controle0?.referenciaMaxima) });
  const numerico = tipoControle !== null && CONTROLES_NUMERICOS.includes(tipoControle);
  const controleComNome = ehControle && tipoControle === 'outro';

  /** Como no app: o profissional de saúde traz o endereço e o telefone (o da clínica, senão o dele); trocar não deixa os do anterior. */
  function escolherMedico(m: MedicoDoPaciente | null) {
    setMedicoId(m?.id ?? null);
    const e = m && enderecoPreenchido(m.dados.endereco) ? m.dados.endereco : null;
    setEndereco({ cep: e?.cep ?? '', rua: e?.rua ?? '', numero: e?.numero ?? '', complemento: e?.complemento ?? '', bairro: e?.bairro ?? '', cidade: e?.cidade ?? '', uf: e?.uf ?? '' });
    const tel = m ? (m.dados.telefoneClinica.numero ? m.dados.telefoneClinica : m.dados.telefone) : null;
    setTelefone(tel?.numero ? mascararTelefone(tel.numero, tel.ddi) : '');
  }

  function montar() {
    const dados: Record<string, unknown> = { ...d0 };
    delete dados.agenda;
    if (instrucoes.trim()) dados.instrucoes = instrucoes.trim();
    else delete dados.instrucoes;
    const problemas: string[] = [];
    if (ehControle) {
      const inicio = brParaIso(desde);
      const fim = temFim ? brParaIso(ate) : null;
      if (!tipoControle) problemas.push(t.regras.controle.tipo);
      if (!inicio) problemas.push('Data de início inválida (dd/mm/aaaa).');
      if (temFim && !fim) problemas.push('Data de término inválida (dd/mm/aaaa).');
      delete dados.recorrencia;
      Object.assign(dados, {
        tipo: tipoControle,
        inicio,
        fim,
        referenciaMinima: numerico ? lerReferencia(faixa.min) : null,
        referenciaMaxima: numerico ? lerReferencia(faixa.max) : null,
      });
    } else {
      const { recorrencia, problemas: pq } = recorrenciaDo(quando);
      problemas.push(...pq);
      if (recorrencia) dados.recorrencia = recorrencia;
      else delete dados.recorrencia;
      if (ehConsulta) {
        const temEndereco = Object.values(endereco).some((v) => v.trim());
        dados.endereco = temEndereco ? { ...endereco, cep: endereco.cep.replace(/\D/g, ''), uf: endereco.uf.toUpperCase().slice(0, 2) } : null;
        dados.telefone = telefone.replace(/\D/g, '') ? { ddi: '55', numero: telefone.replace(/\D/g, ''), whatsapp: false } : null;
        if (medicoId) dados.medicoId = medicoId;
        else delete dados.medicoId;
      }
    }
    const nome = ehControle && tipoControle && !controleComNome ? t.controles.nomes[tipoControle] : titulo.trim();
    if ((!ehControle || controleComNome) && !titulo.trim()) problemas.push(controleComNome ? t.regras.controle.nomeOutro : t.regras.cuidado.titulo);
    return { titulo: nome, dados, problemas };
  }

  const tit = to.titulos[categoria];
  return (
    <GavetaDoCuidado
      titulo={cuidado ? tit.editar : tit.novo}
      categoria={categoria}
      editando={!!cuidado}
      aoFechar={aoFechar}
      aoSalvar={aoSalvar}
      montar={montar}
      ativo={ativo}
      registroId={cuidado?.registroId ?? null}
      paciente={paciente}
      historico={historico}>
      {ehControle ? (
        <>
          <Texto peso="forte" pequeno>
            {to.tipoControle}
          </Texto>
          <Chips>
            {(cuidado && tipoControle ? [tipoControle] : TIPOS_CONTROLE_NOVOS).map((tp) => (
              <Chip key={tp} texto={t.controles.nomes[tp]} selecionado={tipoControle === tp} aoTocar={() => !cuidado && setTipoControle(tp)} />
            ))}
          </Chips>
          <Texto suave pequeno>
            {to.controleAjuda}
          </Texto>
          {controleComNome ? <Campo rotulo={to.nomeControleOutro} placeholder={to.exNomeControleOutro} value={titulo} onChangeText={setTitulo} maxLength={120} /> : null}
          <Bloco>
            <Campo rotulo={to.acompanharDesde} mascara="data" placeholder="dd/mm/aaaa" value={desde} onChangeText={setDesde} />
            <Interruptor rotulo={to.temFim} valor={temFim} aoMudar={setTemFim} />
            {temFim ? <Campo rotulo={to.ate} mascara="data" placeholder="dd/mm/aaaa" value={ate} onChangeText={setAte} /> : null}
            {numerico ? (
              <>
                <Texto peso="forte" pequeno>
                  {to.referenciaMl}
                </Texto>
                <CamposDaFaixa unidade="mL" valor={faixa} aoMudar={setFaixa} />
                <Texto suave pequeno>
                  {tx.refAjuda}
                </Texto>
              </>
            ) : null}
          </Bloco>
        </>
      ) : (
        <Campo rotulo={to.titulo} placeholder={to.exemplos[categoria]} value={titulo} onChangeText={setTitulo} maxLength={120} />
      )}

      {ehConsulta ? <SecaoQuando q={quando} aoMudar={setQuando} frequencias={['pontual']} obrigatoria /> : null}

      {ehConsulta ? (
        <Bloco>
          <Texto peso="forte">{to.medico}</Texto>
          <Chips>
            <Chip texto={to.semMedico} selecionado={medicoId === null} aoTocar={() => escolherMedico(null)} />
            {medicos.map((m) => (
              <Chip key={m.id} texto={m.dados.especialidade ? `${m.dados.nome} (${m.dados.especialidade})` : m.dados.nome} selecionado={medicoId === m.id} aoTocar={() => escolherMedico(m)} />
            ))}
          </Chips>
          <Texto suave pequeno>
            {medicos.length === 0 ? 'Nenhum profissional de saúde cadastrado. Cadastre na aba Contatos do paciente.' : to.medicoAjuda}
          </Texto>
          <Campo rotulo={to.telefone} placeholder="(11) 3333-4444" value={telefone} onChangeText={(v) => setTelefone(mascararTelefone(v))} keyboardType="phone-pad" />
          <Titulo nivel={3}>{to.endereco}</Titulo>
          <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
            <View style={{ width: 130 }}>
              <Campo rotulo="CEP" value={endereco.cep} onChangeText={(cep) => setEndereco({ ...endereco, cep })} keyboardType="number-pad" />
            </View>
            <View style={{ flex: 1, minWidth: 200 }}>
              <Campo rotulo="Rua" value={endereco.rua} onChangeText={(rua) => setEndereco({ ...endereco, rua })} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
            <View style={{ width: 100 }}>
              <Campo rotulo="Número" value={endereco.numero} onChangeText={(numero) => setEndereco({ ...endereco, numero })} />
            </View>
            <View style={{ flex: 1, minWidth: 160 }}>
              <Campo rotulo="Complemento" value={endereco.complemento} onChangeText={(complemento) => setEndereco({ ...endereco, complemento })} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
            <View style={{ flex: 1, minWidth: 150 }}>
              <Campo rotulo="Bairro" value={endereco.bairro} onChangeText={(bairro) => setEndereco({ ...endereco, bairro })} />
            </View>
            <View style={{ flex: 1, minWidth: 150 }}>
              <Campo rotulo="Cidade" value={endereco.cidade} onChangeText={(cidade) => setEndereco({ ...endereco, cidade })} />
            </View>
            <View style={{ width: 70 }}>
              <Campo rotulo="UF" value={endereco.uf} onChangeText={(uf) => setEndereco({ ...endereco, uf: uf.toUpperCase().slice(0, 2) })} />
            </View>
          </View>
        </Bloco>
      ) : null}

      {!ehControle && !ehConsulta ? <SecaoQuando q={quando} aoMudar={setQuando} /> : null}

      <Campo rotulo={to.instrucoes} value={instrucoes} onChangeText={setInstrucoes} multiline maxLength={2000} />
      {cuidado ? <Ativo ativo={ativo} aoMudar={setAtivo} /> : null}
    </GavetaDoCuidado>
  );
}
