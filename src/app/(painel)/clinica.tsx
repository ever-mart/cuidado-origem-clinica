/**
 * clinica.tsx — dados da clínica e documentos da validação (técnico e
 * administrativo). Os dados cadastrais são mantidos pela Nexxiva; aqui a
 * clínica envia o alvará sanitário e o registro do responsável técnico, que a
 * Nexxiva confere no Console.
 *
 * Contato da clínica (14/12/2026): telefone, e-mail e endereço, que o técnico
 * e o administrativo alteram aqui. Aparecem para a família nos Contatos do app.
 * Validação da clínica (18/12/2026): veio do Início para cá, depois do Contato.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { ValidacaoDaClinica } from '@/componentes/clinica/validacao';
import { CampoTelefone, CamposEndereco, LinkEndereco } from '@/componentes/paciente/aba-contatos';
import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Campo } from '@/componentes/ui/campo';
import { Cartao } from '@/componentes/ui/cartao';
import { Esqueleto, EstadoVazio } from '@/componentes/ui/estados';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Filtros } from '@/componentes/ui/filtros';
import { Icone } from '@/componentes/ui/icone';
import { DuasColunas, Pagina } from '@/componentes/ui/pagina';
import { LinkTelefone } from '@/componentes/ui/telefone';
import { Texto } from '@/componentes/ui/texto';
import {
  dadosDaClinica,
  dataCurta,
  dataDoFormulario,
  enviarDocumento,
  salvarContatoDaClinica,
  formatarCnpj,
  NOMES_DOCUMENTO,
  NOMES_PENDENCIA,
  NOMES_SITUACAO,
  type ContatoDaClinica,
  type DadosDaClinica,
  type Documento,
  type MinhaClinica,
  type TipoDocumento,
} from '@/servidor/clinica';
import { ComClinica } from '@/sessao/guarda';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

/** Abre o seletor de arquivos do navegador (o painel é só web). */
function escolherArquivo(): Promise<File | null> {
  return new Promise((resolver) => {
    if (typeof document === 'undefined') {
      resolver(null);
      return;
    }
    const campo = document.createElement('input');
    campo.type = 'file';
    campo.accept = 'application/pdf,image/jpeg,image/png';
    campo.onchange = () => resolver(campo.files?.[0] ?? null);
    campo.click();
  });
}

function dataHora(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <View style={{ minWidth: 180, flex: 1, gap: 2 }}>
      <Texto suave pequeno>
        {rotulo}
      </Texto>
      <Texto peso="medio">{valor}</Texto>
    </View>
  );
}

function EnviarDocumento({ org, aoEnviar }: { org: string; aoEnviar: () => Promise<void> }) {
  const avisar = useAvisos();
  const [tipo, setTipo] = useState<TipoDocumento>('alvara_sanitario');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [validade, setValidade] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const pedeValidade = tipo === 'alvara_sanitario';
  const dataValida = !pedeValidade || dataDoFormulario(validade) !== null;

  async function enviar() {
    if (!arquivo) return;
    setErro(null);
    setOcupado(true);
    try {
      await enviarDocumento(org, tipo, arquivo, pedeValidade ? dataDoFormulario(validade) : null);
      setArquivo(null);
      setValidade('');
      avisar(`${NOMES_DOCUMENTO[tipo]} enviado. A Nexxiva vai conferir.`);
      await aoEnviar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao titulo="Enviar documento">
      <Filtros
        opcoes={(Object.entries(NOMES_DOCUMENTO) as [TipoDocumento, string][]).map(([valor, rotulo]) => ({ valor, rotulo }))}
        valor={tipo}
        aoEscolher={(t) => {
          setTipo(t);
          setErro(null);
        }}
      />
      <Botao titulo={arquivo ? arquivo.name : 'Escolher o arquivo'} icone="arquivo" variante="secundario" largo onPress={() => void escolherArquivo().then((a) => a && setArquivo(a))} />
      <Texto suave pequeno>
        PDF, JPG ou PNG, de até 10 MB. Confira se está legível e em nome da clínica (CNPJ).
      </Texto>
      {pedeValidade ? (
        <Campo
          rotulo="Válido até"
          mascara="data"
          placeholder="dd/mm/aaaa"
          value={validade}
          onChangeText={setValidade}
          erro={validade.length === 10 && !dataValida ? 'Data inválida.' : null}
        />
      ) : null}
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      <Botao titulo="Enviar para a Nexxiva" icone="enviar" ocupado={ocupado} desabilitado={!arquivo || !dataValida || (pedeValidade && validade.length < 10)} onPress={() => void enviar()} />
    </Cartao>
  );
}

function LinhaDoDocumento({ d, primeira }: { d: Documento; primeira: boolean }) {
  const c = useCores();
  const hoje = new Date().toISOString().slice(0, 10);
  return (
    <View style={{ flexDirection: 'row', gap: esp[3], paddingVertical: esp[3], borderTopWidth: primeira ? 0 : 1, borderTopColor: c.borda }}>
      <View style={{ paddingTop: 2 }}>
        <Icone nome="arquivo" cor={c.textoSuave} />
      </View>
      <View style={{ flex: 1, gap: esp[1] }}>
        <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap', alignItems: 'center' }}>
          <Texto peso="forte">{NOMES_DOCUMENTO[d.tipo]}</Texto>
          {d.conferidoEm ? <Etiqueta texto="Aprovado" tom="sucesso" /> : d.recusadoMotivo ? <Etiqueta texto="Recusado" tom="perigo" /> : <Etiqueta texto="Em conferência" tom="info" />}
          {d.validoAte && d.validoAte < hoje ? <Etiqueta texto="Vencido" tom="perigo" /> : null}
        </View>
        <Texto suave pequeno>
          Enviado em {dataHora(d.enviadoEm)}
          {d.validoAte ? ` · válido até ${dataCurta(d.validoAte)}` : ''}
          {d.conferidoEm ? ` · aprovado em ${dataHora(d.conferidoEm)}` : ''}
        </Texto>
        {d.recusadoMotivo ? <Texto cor={c.perigo}>Motivo da recusa: {d.recusadoMotivo}. Envie o documento corrigido.</Texto> : null}
      </View>
    </View>
  );
}

const TELEFONE_VAZIO = { ddi: '55', numero: '', whatsapp: true };
const ENDERECO_VAZIO = { cep: '', rua: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' };

/** Telefone, e-mail e endereço da clínica: mostra e, com "Alterar", edita. */
function ContatoDaClinicaCartao({ org, dados, aoSalvar }: { org: string; dados: DadosDaClinica | null; aoSalvar: () => Promise<void> }) {
  const avisar = useAvisos();
  const [editando, setEditando] = useState(false);
  const [telefone, setTelefone] = useState(TELEFONE_VAZIO);
  const [email, setEmail] = useState('');
  const [endereco, setEndereco] = useState(ENDERECO_VAZIO);
  const [ocupado, setOcupado] = useState(false);

  function abrir() {
    if (!dados) return;
    setTelefone(dados.telefone ?? TELEFONE_VAZIO);
    setEmail(dados.email ?? '');
    setEndereco(dados.endereco ?? ENDERECO_VAZIO);
    setEditando(true);
  }

  async function salvar() {
    setOcupado(true);
    try {
      const contato: ContatoDaClinica = { telefone: telefone.numero ? telefone : null, email: email.trim() || null, endereco };
      await salvarContatoDaClinica(org, contato);
      await aoSalvar();
      setEditando(false);
      avisar('Contato da clínica salvo.');
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), 'erro');
    } finally {
      setOcupado(false);
    }
  }

  const vazio = dados && !dados.telefone && !dados.email && !dados.endereco;
  return (
    <Cartao titulo="Contato da clínica" acao={dados && !editando ? <Botao titulo="Alterar" variante="secundario" pequeno onPress={abrir} /> : null}>
      {!dados ? (
        <Esqueleto linhas={2} />
      ) : editando ? (
        <>
          <CampoTelefone rotulo="Telefone" valor={telefone} aoMudar={setTelefone} />
          <Campo rotulo="E-mail" placeholder="contato@clinica.com.br" keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} />
          <CamposEndereco titulo="Endereço" valor={endereco} aoMudar={setEndereco} />
          <View style={{ flexDirection: 'row', gap: esp[2], flexWrap: 'wrap' }}>
            <Botao titulo="Salvar" icone="ok" ocupado={ocupado} onPress={() => void salvar()} />
            <Botao titulo="Cancelar" variante="discreto" desabilitado={ocupado} onPress={() => setEditando(false)} />
          </View>
        </>
      ) : vazio ? (
        <Texto suave>Nenhum contato cadastrado. Clique em Alterar para incluir telefone, e-mail e endereço.</Texto>
      ) : (
        <>
          {dados.telefone ? <LinkTelefone telefone={dados.telefone} /> : null}
          {dados.email ? <Texto>{dados.email}</Texto> : null}
          {dados.endereco ? <LinkEndereco e={dados.endereco} /> : null}
        </>
      )}
      <Texto suave pequeno>
        O nome, o telefone e o endereço aparecem para a família nos Contatos do app Cuidado em Dia.
      </Texto>
    </Cartao>
  );
}

function Clinica({ clinica }: { clinica: MinhaClinica }) {
  const [dados, setDados] = useState<DadosDaClinica | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      setDados(await dadosDaClinica(clinica.id));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }, [clinica.id]);

  useFocusEffect(
    useCallback(() => {
      void carregar();
    }, [carregar])
  );

  if (!clinica.tecnico && !clinica.administrativo) {
    return (
      <Pagina titulo="Clínica">
        <Faixa tom="info" texto="Só os responsáveis técnico e administrativo veem os dados da clínica." />
      </Pagina>
    );
  }

  return (
    <Pagina titulo="Dados e documentos" subtitulo="Os dados cadastrais são mantidos pela Nexxiva. Aqui você envia os documentos da validação.">
      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
      {dados && dados.situacao !== 'ativa' && dados.pendencias.length > 0 ? (
        <Faixa tom="atencao" texto={`Para a Nexxiva ativar a clínica, falta: ${dados.pendencias.map((p) => NOMES_PENDENCIA[p] ?? p).join(', ')}.`} />
      ) : null}
      <DuasColunas
        principal={
          <>
            <Cartao titulo="Dados da clínica">
              {!dados ? (
                <Esqueleto linhas={4} />
              ) : (
                <>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: esp[4] }}>
                    <Dado rotulo="Razão social" valor={dados.razaoSocial} />
                    <Dado rotulo="Nome fantasia" valor={dados.nomeFantasia ?? '—'} />
                    <Dado rotulo="CNPJ" valor={formatarCnpj(dados.cnpj)} />
                    <Dado rotulo="CNES" valor={dados.cnes ?? 'não informado'} />
                    <Dado rotulo="Situação" valor={NOMES_SITUACAO[dados.situacao]} />
                    <Dado rotulo="Equipe e pacientes" valor={`${dados.membros} ${dados.membros === 1 ? 'membro' : 'membros'} · ${dados.pacientesAtivos} ${dados.pacientesAtivos === 1 ? 'paciente' : 'pacientes'}`} />
                    {dados.cobranca === 'piloto' && dados.pilotoAte ? <Dado rotulo="Piloto" valor={`até ${dataCurta(dados.pilotoAte)}`} /> : null}
                  </View>
                  <Texto suave pequeno>
                    Para corrigir a razão social ou o CNES, fale com a Nexxiva: contato@nexxiva.com.br.
                  </Texto>
                </>
              )}
            </Cartao>
            <ContatoDaClinicaCartao org={clinica.id} dados={dados} aoSalvar={carregar} />
            {dados ? <ValidacaoDaClinica dados={dados} /> : null}
            <Cartao titulo="Documentos enviados" gap={0}>
              {!dados ? (
                <Esqueleto linhas={3} />
              ) : dados.documentos.length === 0 ? (
                <EstadoVazio icone="arquivo" titulo="Nenhum documento enviado" texto="Envie o alvará sanitário e o registro do responsável técnico no conselho para a Nexxiva ativar a clínica." />
              ) : (
                dados.documentos.map((d, i) => <LinhaDoDocumento key={d.id} d={d} primeira={i === 0} />)
              )}
            </Cartao>
          </>
        }
        lateral={<EnviarDocumento org={clinica.id} aoEnviar={carregar} />}
      />
    </Pagina>
  );
}

export default function TelaDaClinica() {
  return <ComClinica>{(clinica) => <Clinica clinica={clinica} />}</ComClinica>;
}
