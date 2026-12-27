/**
 * aba-contatos.tsx — página do paciente → Contatos (pedido de 09/12/2026):
 * Profissionais de saúde e Contatos de suporte, os mesmos do app Cuidado em Dia (menu
 * Pessoas). Todos que abrem o paciente veem e podem ligar ou abrir o
 * WhatsApp; o profissional da equipe do paciente (Corresponsável) cadastra,
 * altera e remove, aqui ou no app. Os campos e as conferências são os do app.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { useEnderecoPeloCep } from '@/componentes/endereco-pelo-cep';
import { Chip, Chips, Interruptor } from '@/componentes/paciente/plano/comum';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Icone } from '@/componentes/ui/icone';
import { DuasColunas } from '@/componentes/ui/pagina';
import { LinkTelefone } from '@/componentes/ui/telefone';
import { Texto } from '@/componentes/ui/texto';
import { formatarEndereco, linkMapa, mascararCep, mascararTelefone, type Endereco, type Telefone } from '@/regras/campos/mascaras';
import {
  DADOS_CONTATO_SUPORTE_VAZIOS,
  DADOS_MEDICO_VAZIOS,
  enderecoPreenchido,
  problemasNoContatoSuporte,
  problemasNoMedico,
  semProblemas,
  TIPOS_DE_SUPORTE,
  type DadosContatoSuporte,
  type DadosMedico,
  type Problemas,
} from '@/regras/cadastros/pessoas';
import { t } from '@/textos';
import {
  contatosDoPaciente,
  removerContato,
  removerMedico,
  salvarContato,
  salvarMedico,
  type ContatoDoPaciente,
  type ContatosDoPaciente,
  type MedicoDoPaciente,
} from '@/servidor/contatos-paciente';
import type { PacienteDetalhado } from '@/servidor/pacientes';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

const tm = t.medicos;
const ts = t.contatosSuporte;
const tc = t.campos;


/**
 * Tipos sugeridos no painel (18/12/2026): sem "Clínica contratada" e "Home care",
 * que no painel são a própria clínica. Quem quiser ainda pode digitar o tipo no campo.
 */
const TIPOS_DO_PAINEL = TIPOS_DE_SUPORTE.filter((x) => x !== 'Clínica contratada' && x !== 'Home care');

// ------------------------------------------------------------------ campos

export function CampoTelefone({ rotulo, valor, aoMudar, erro }: { rotulo: string; valor: Telefone; aoMudar: (v: Telefone) => void; erro?: string }) {
  return (
    <View style={{ gap: esp[2] }}>
      <Campo
        rotulo={rotulo}
        placeholder="(11) 98765-4321"
        keyboardType="phone-pad"
        value={mascararTelefone(valor.numero, valor.ddi)}
        onChangeText={(v) => aoMudar({ ...valor, numero: v.replace(/\D/g, '').slice(0, 11) })}
        erro={erro}
      />
      <Interruptor rotulo={tc.ehWhatsApp} valor={valor.whatsapp} aoMudar={(whatsapp) => aoMudar({ ...valor, whatsapp })} />
    </View>
  );
}

export function CamposEndereco({ titulo, valor, aoMudar, erro }: { titulo: string; valor: Endereco; aoMudar: (v: Endereco) => void; erro?: string }) {
  const m = (p: Partial<Endereco>) => aoMudar({ ...valor, ...p });
  const { mudarCep, buscando, aviso } = useEnderecoPeloCep(valor, aoMudar);
  const linha = { flexDirection: 'row' as const, gap: esp[3], minWidth: 0 };
  return (
    <View style={{ gap: esp[3] }}>
      <Texto peso="forte">{titulo}</Texto>
      <View style={linha}>
        <View style={{ width: 130 }}>
          <Campo rotulo={tc.cep} placeholder="00000-000" keyboardType="number-pad" value={mascararCep(valor.cep)} onChangeText={mudarCep} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Campo rotulo={tc.rua} value={valor.rua} onChangeText={(rua) => m({ rua })} />
        </View>
      </View>
      {buscando || aviso ? (
        <View accessibilityLiveRegion="polite">
          <Texto suave pequeno>{buscando ? 'Buscando o endereço pelo CEP...' : aviso}</Texto>
        </View>
      ) : null}
      <View style={linha}>
        <View style={{ width: 110 }}>
          <Campo rotulo={tc.numero} value={valor.numero} onChangeText={(numero) => m({ numero })} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Campo rotulo={tc.complemento} value={valor.complemento} onChangeText={(complemento) => m({ complemento })} />
        </View>
      </View>
      <Campo rotulo={tc.bairro} value={valor.bairro} onChangeText={(bairro) => m({ bairro })} />
      <View style={linha}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Campo rotulo={tc.cidade} value={valor.cidade} onChangeText={(cidade) => m({ cidade })} />
        </View>
        <View style={{ width: 80 }}>
          <Campo rotulo={tc.uf} value={valor.uf} onChangeText={(v) => m({ uf: v.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2) })} />
        </View>
      </View>
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
    </View>
  );
}

export function LinkEndereco({ e }: { e: Endereco }) {
  const c = useCores();
  if (!enderecoPreenchido(e)) return null;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${formatarEndereco(e)}, ${tc.abrirMapa}`} onPress={() => void Linking.openURL(linkMapa(e))} style={{ flexDirection: 'row', gap: esp[1], alignItems: 'flex-start' }}>
      <Texto suave pequeno estilo={{ textDecorationLine: 'underline', color: c.textoSuave }}>
        {formatarEndereco(e)}
      </Texto>
    </Pressable>
  );
}

// ------------------------------------------------------------------ gavetas

/** Remover em dois passos (o primeiro clique pede a confirmação). */
function BotaoRemover({ rotulo, confirmar, aoRemover, ocupado }: { rotulo: string; confirmar: string; aoRemover: () => void; ocupado: boolean }) {
  const [certeza, setCerteza] = useState(false);
  return certeza ? (
    <Botao titulo={confirmar} variante="perigo" ocupado={ocupado} onPress={aoRemover} />
  ) : (
    <Botao titulo={rotulo} variante="discreto" onPress={() => setCerteza(true)} />
  );
}

function GavetaMedico(props: { pessoa: string; medico: MedicoDoPaciente | null; todos: MedicoDoPaciente[]; aoFechar: () => void; aoSalvar: () => void }) {
  const avisar = useAvisos();
  const [d, setD] = useState<DadosMedico>(props.medico?.dados ?? DADOS_MEDICO_VAZIOS);
  const [problemas, setProblemas] = useState<Problemas>({});
  const [ocupado, setOcupado] = useState(false);
  const mudar = (p: Partial<DadosMedico>) => setD((x) => ({ ...x, ...p }));

  async function executar(f: () => Promise<void>, aviso: string) {
    setOcupado(true);
    try {
      await f();
      avisar(aviso);
      props.aoSalvar();
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), 'erro');
    } finally {
      setOcupado(false);
    }
  }

  function salvar() {
    const p = problemasNoMedico(d);
    setProblemas(p);
    if (!semProblemas(p)) return;
    void executar(() => salvarMedico(props.pessoa, props.medico?.id ?? null, d, props.todos), tm.salvo);
  }

  return (
    <Gaveta
      aberta
      titulo={props.medico ? tm.tituloEditar : tm.tituloNovo}
      subtitulo={props.medico?.dados.nome}
      aoFechar={props.aoFechar}
      rodape={
        <>
          {props.medico ? (
            <BotaoRemover rotulo={tm.remover} confirmar={`${tm.removerBotao}: ${tm.removerTexto(props.medico.dados.nome)}`} ocupado={ocupado} aoRemover={() => void executar(() => removerMedico(props.medico!.id), tm.removido)} />
          ) : null}
          <Botao titulo="Cancelar" variante="discreto" onPress={props.aoFechar} />
          <Botao titulo={tm.salvar} ocupado={ocupado} onPress={salvar} />
        </>
      }>
      <Campo rotulo={tm.nome} placeholder={tm.exNome} value={d.nome} onChangeText={(nome) => mudar({ nome })} erro={problemas.nome} />
      <Campo rotulo={tm.especialidade} placeholder={tm.exEspecialidade} value={d.especialidade} onChangeText={(especialidade) => mudar({ especialidade })} erro={problemas.especialidade} />
      <CampoTelefone rotulo={tm.telefone} valor={d.telefone} aoMudar={(telefone) => mudar({ telefone })} erro={problemas.telefone} />
      <CampoTelefone rotulo={tm.telefoneClinica} valor={d.telefoneClinica} aoMudar={(telefoneClinica) => mudar({ telefoneClinica })} erro={problemas.telefoneClinica} />
      <CamposEndereco titulo={tm.endereco} valor={d.endereco} aoMudar={(endereco) => mudar({ endereco })} erro={problemas.endereco} />
      <Interruptor rotulo={tm.principal} valor={d.principal} aoMudar={(principal) => mudar({ principal })} ajuda={tm.principalAjuda} />
    </Gaveta>
  );
}

function GavetaContato(props: { pessoa: string; contato: ContatoDoPaciente | null; aoFechar: () => void; aoSalvar: () => void }) {
  const avisar = useAvisos();
  const [d, setD] = useState<DadosContatoSuporte>(props.contato?.dados ?? DADOS_CONTATO_SUPORTE_VAZIOS);
  const [problemas, setProblemas] = useState<Problemas>({});
  const [ocupado, setOcupado] = useState(false);
  const mudar = (p: Partial<DadosContatoSuporte>) => setD((x) => ({ ...x, ...p }));

  async function executar(f: () => Promise<void>, aviso: string) {
    setOcupado(true);
    try {
      await f();
      avisar(aviso);
      props.aoSalvar();
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), 'erro');
    } finally {
      setOcupado(false);
    }
  }

  function salvar() {
    const p = problemasNoContatoSuporte(d);
    setProblemas(p);
    if (!semProblemas(p)) return;
    void executar(() => salvarContato(props.pessoa, props.contato?.id ?? null, d), 'Contato salvo.');
  }

  return (
    <Gaveta
      aberta
      titulo={props.contato ? ts.tituloEditar : ts.tituloNovo}
      subtitulo={props.contato?.dados.nome}
      aoFechar={props.aoFechar}
      rodape={
        <>
          {props.contato ? (
            <BotaoRemover rotulo={ts.remover} confirmar={`${ts.removerBotao}: ${ts.removerTexto(props.contato.dados.nome)}`} ocupado={ocupado} aoRemover={() => void executar(() => removerContato(props.contato!.id), 'Contato removido.')} />
          ) : null}
          <Botao titulo="Cancelar" variante="discreto" onPress={props.aoFechar} />
          <Botao titulo={ts.salvar} ocupado={ocupado} onPress={salvar} />
        </>
      }>
      <Texto suave pequeno>
        {ts.explicacao}
      </Texto>
      <Campo rotulo={ts.nome} placeholder={ts.exNome} value={d.nome} onChangeText={(nome) => mudar({ nome })} erro={problemas.nome} />
      <View style={{ gap: esp[2] }}>
        <Texto peso="forte">{ts.tipo}</Texto>
        <Chips>
          {TIPOS_DO_PAINEL.map((x) => (
            <Chip key={x} texto={x} selecionado={d.tipo === x} aoTocar={() => mudar({ tipo: x })} />
          ))}
        </Chips>
        <Campo placeholder={ts.exTipo} accessibilityLabel={ts.tipo} value={d.tipo} onChangeText={(tipo) => mudar({ tipo })} erro={problemas.tipo} />
      </View>
      <CampoTelefone rotulo={ts.telefone} valor={d.telefone} aoMudar={(telefone) => mudar({ telefone })} erro={problemas.telefone} />
      <CamposEndereco titulo={ts.endereco} valor={d.endereco} aoMudar={(endereco) => mudar({ endereco })} erro={problemas.endereco} />
    </Gaveta>
  );
}

// ------------------------------------------------------------------ aba

type Edicao = { tipo: 'medico'; item: MedicoDoPaciente | null } | { tipo: 'contato'; item: ContatoDoPaciente | null };

function Item({ titulo, detalhe, etiqueta, aoEditar, children }: { titulo: string; detalhe?: string; etiqueta?: string; aoEditar?: () => void; children: React.ReactNode }) {
  const c = useCores();
  return (
    <View style={{ flexDirection: 'row', gap: esp[3], paddingVertical: esp[3], borderTopWidth: 1, borderTopColor: c.borda }}>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], flexWrap: 'wrap' }}>
          <Texto peso="forte">{titulo}</Texto>
          {etiqueta ? <Etiqueta texto={etiqueta} tom="info" icone={null} /> : null}
        </View>
        {detalhe ? (
          <Texto suave pequeno>
            {detalhe}
          </Texto>
        ) : null}
        {children}
      </View>
      {aoEditar ? <Botao titulo="Editar" variante="discreto" pequeno onPress={aoEditar} /> : null}
    </View>
  );
}

export function AbaContatos({ p }: { p: PacienteDetalhado }) {
  const c = useCores();
  const [dados, setDados] = useState<ContatosDoPaciente | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [edicao, setEdicao] = useState<Edicao | null>(null);

  const carregar = useCallback(async () => {
    try {
      setDados(await contatosDoPaciente(p.contrato));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [p.contrato]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar])
  );

  if (!dados) return <Cartao>{erro ? <Faixa tom="perigo" texto={erro} /> : <Esqueleto linhas={5} />}</Cartao>;
  const pode = dados.podeMudar && !!p.pessoa;
  const aoSalvar = () => {
    setEdicao(null);
    void carregar();
  };

  return (
    <>
      <DuasColunas
        principal={
          <>
            <Cartao titulo={tm.tituloLista} gap={esp[2]} acao={pode ? <Botao titulo={tm.novo} icone="mais" variante="secundario" pequeno onPress={() => setEdicao({ tipo: 'medico', item: null })} /> : null}>
              {dados.medicos.length === 0 ? <Texto suave>{tm.nenhum}</Texto> : null}
              {dados.medicos.map((m) => (
                <Item
                  key={m.id}
                  titulo={m.dados.nome}
                  detalhe={m.dados.especialidade}
                  etiqueta={m.dados.principal ? 'Principal' : undefined}
                  aoEditar={pode ? () => setEdicao({ tipo: 'medico', item: m }) : undefined}>
                  <View style={{ flexDirection: 'row', gap: esp[4], flexWrap: 'wrap' }}>
                    {m.dados.telefone.numero ? <LinkTelefone telefone={m.dados.telefone} rotulo="Profissional de saúde" /> : null}
                    {m.dados.telefoneClinica.numero ? <LinkTelefone telefone={m.dados.telefoneClinica} rotulo="Clínica" /> : null}
                  </View>
                  <LinkEndereco e={m.dados.endereco} />
                </Item>
              ))}
            </Cartao>
            <Cartao titulo={ts.tituloLista} gap={esp[2]} acao={pode ? <Botao titulo={ts.novo} icone="mais" variante="secundario" pequeno onPress={() => setEdicao({ tipo: 'contato', item: null })} /> : null}>
              {dados.contatos.length === 0 ? <Texto suave>{ts.nenhum}</Texto> : null}
              {dados.contatos.map((x) => (
                <Item key={x.id} titulo={x.dados.nome} detalhe={x.dados.tipo} aoEditar={pode ? () => setEdicao({ tipo: 'contato', item: x }) : undefined}>
                  {x.dados.telefone.numero ? <LinkTelefone telefone={x.dados.telefone} /> : null}
                  <LinkEndereco e={x.dados.endereco} />
                </Item>
              ))}
            </Cartao>
          </>
        }
        lateral={
          <Cartao titulo="Quem muda os contatos">
            <View style={{ flexDirection: 'row', gap: esp[2], alignItems: 'flex-start' }}>
              <Icone nome="medico" cor={c.textoSuave} />
              <Texto suave estilo={{ flex: 1 }}>
                Os mesmos profissionais de saúde e contatos de suporte do app Cuidado em Dia (menu Pessoas). Os profissionais da equipe do paciente cadastram e alteram, aqui ou no app. Os profissionais de saúde aparecem
                também na escolha do profissional de saúde das consultas.
              </Texto>
            </View>
            {!pode ? <Faixa tom="info" texto="Você vê os contatos. Para mudar, é preciso ser Coordenador de Cuidados da equipe deste paciente." /> : null}
          </Cartao>
        }
      />
      {edicao?.tipo === 'medico' && p.pessoa ? <GavetaMedico pessoa={p.pessoa} medico={edicao.item} todos={dados.medicos} aoFechar={() => setEdicao(null)} aoSalvar={aoSalvar} /> : null}
      {edicao?.tipo === 'contato' && p.pessoa ? <GavetaContato pessoa={p.pessoa} contato={edicao.item} aoFechar={() => setEdicao(null)} aoSalvar={aoSalvar} /> : null}
    </>
  );
}
