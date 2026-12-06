/**
 * clinica.tsx — dados da clínica e documentos da validação (técnico e
 * administrativo). Os dados cadastrais são mantidos pela Nexxiva; aqui a
 * clínica envia o alvará sanitário e o registro do responsável técnico, que a
 * Nexxiva confere no Console.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { Aviso, Botao, Campo, Cartao, Etiqueta, Opcoes, Tela, Texto } from '@/componentes/basicos';
import { dataHora, useCores } from '@/componentes/tema';
import {
  dadosDaClinica,
  dataCurta,
  dataDoFormulario,
  enviarDocumento,
  formatarCnpj,
  NOMES_DOCUMENTO,
  NOMES_PENDENCIA,
  NOMES_SITUACAO,
  type DadosDaClinica,
  type MinhaClinica,
  type TipoDocumento,
} from '@/servidor/clinica';
import { ComClinica } from '@/sessao/guarda';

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

function EnviarDocumento({ org, aoEnviar }: { org: string; aoEnviar: (aviso: string) => Promise<void> }) {
  const c = useCores();
  const [tipo, setTipo] = useState<TipoDocumento>('alvara_sanitario');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [validade, setValidade] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const pedeValidade = tipo === 'alvara_sanitario';

  async function enviar() {
    if (!arquivo) return;
    setErro(null);
    setOcupado(true);
    try {
      let data: string | null = null;
      if (pedeValidade) {
        data = dataDoFormulario(validade);
        if (!data) throw new Error('Informe a validade do alvará no formato dd/mm/aaaa.');
      }
      await enviarDocumento(org, tipo, arquivo, data);
      setArquivo(null);
      setValidade('');
      await aoEnviar(`${NOMES_DOCUMENTO[tipo]} enviado. A Nexxiva vai conferir.`);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao>
      <Text style={{ fontSize: 16, fontWeight: '700', color: c.texto }}>Enviar documento</Text>
      <Opcoes opcoes={(Object.entries(NOMES_DOCUMENTO) as [TipoDocumento, string][]).map(([valor, rotulo]) => ({ valor, rotulo }))} valor={tipo} aoEscolher={setTipo} />
      <Botao titulo={arquivo ? `Arquivo: ${arquivo.name}` : 'Escolher o arquivo (PDF, JPG ou PNG, até 10 MB)'} secundario onPress={() => void escolherArquivo().then((a) => a && setArquivo(a))} />
      {pedeValidade ? <Campo rotulo="Válido até (dd/mm/aaaa)" value={validade} onChangeText={setValidade} keyboardType="numbers-and-punctuation" /> : null}
      {erro ? <Aviso tipo="erro" texto={erro} /> : null}
      <Botao titulo="Enviar" ocupado={ocupado} desabilitado={!arquivo || (pedeValidade && validade.trim().length < 10)} onPress={() => void enviar()} />
    </Cartao>
  );
}

function Clinica({ clinica }: { clinica: MinhaClinica }) {
  const c = useCores();
  const [dados, setDados] = useState<DadosDaClinica | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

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
      <Tela>
        <Aviso tipo="pendente" texto="Só os responsáveis técnico e administrativo veem os dados da clínica." />
      </Tela>
    );
  }
  if (!dados) {
    return <Tela>{erro ? <Aviso tipo="erro" texto={erro} /> : <Texto suave>Carregando…</Texto>}</Tela>;
  }

  const hoje = new Date().toISOString().slice(0, 10);
  return (
    <Tela>
      {aviso ? <Aviso tipo="sucesso" texto={aviso} /> : null}
      {erro ? <Aviso tipo="erro" texto={erro} /> : null}
      <Cartao>
        <Text style={{ fontSize: 17, fontWeight: '700', color: c.texto }}>{dados.razaoSocial}</Text>
        {dados.nomeFantasia ? <Texto>{dados.nomeFantasia}</Texto> : null}
        <Texto suave>CNPJ {formatarCnpj(dados.cnpj)}</Texto>
        <Texto suave>CNES {dados.cnes ?? 'não informado'}</Texto>
        <Texto suave>
          Situação: {NOMES_SITUACAO[dados.situacao]}
          {dados.cobranca === 'piloto' && dados.pilotoAte ? ` · piloto até ${dataCurta(dados.pilotoAte)}` : ''}
        </Texto>
        <Texto suave>
          {dados.membros} {dados.membros === 1 ? 'membro' : 'membros'} · {dados.pacientesAtivos} {dados.pacientesAtivos === 1 ? 'paciente ativo' : 'pacientes ativos'}
        </Texto>
        <Texto suave>Para corrigir os dados cadastrais (razão social, CNES), fale com a Nexxiva: contato@nexxiva.com.br.</Texto>
      </Cartao>

      {dados.situacao !== 'ativa' && dados.pendencias.length > 0 ? (
        <Aviso tipo="pendente" texto={`Para a Nexxiva ativar a clínica, falta: ${dados.pendencias.map((p) => NOMES_PENDENCIA[p] ?? p).join(', ')}.`} />
      ) : null}

      <EnviarDocumento
        org={clinica.id}
        aoEnviar={async (texto) => {
          setAviso(texto);
          await carregar();
        }}
      />

      <Cartao>
        <Text style={{ fontSize: 16, fontWeight: '700', color: c.texto }}>Documentos enviados</Text>
        {dados.documentos.length === 0 ? <Texto suave>Nenhum documento enviado ainda.</Texto> : null}
        {dados.documentos.map((d) => (
          <View key={d.id} style={{ gap: 4, borderTopWidth: 1, borderTopColor: c.borda, paddingTop: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <Text style={{ color: c.texto, fontWeight: '600' }}>{NOMES_DOCUMENTO[d.tipo]}</Text>
              {d.conferidoEm ? (
                <Etiqueta texto="Aprovado" cor={c.sucesso} />
              ) : d.recusadoMotivo ? (
                <Etiqueta texto="Recusado" cor={c.erro} />
              ) : (
                <Etiqueta texto="Em conferência" cor={c.pendente} />
              )}
              {d.validoAte && d.validoAte < hoje ? <Etiqueta texto="Vencido" cor={c.erro} /> : null}
            </View>
            <Texto suave>
              Enviado em {dataHora(d.enviadoEm)}
              {d.validoAte ? ` · válido até ${dataCurta(d.validoAte)}` : ''}
            </Texto>
            {d.recusadoMotivo ? <Texto>Motivo da recusa: {d.recusadoMotivo}. Envie o documento corrigido.</Texto> : null}
          </View>
        ))}
      </Cartao>
    </Tela>
  );
}

export default function TelaDaClinica() {
  return <ComClinica>{(clinica) => <Clinica clinica={clinica} />}</ComClinica>;
}
