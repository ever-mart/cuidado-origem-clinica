/**
 * importar-planilha.tsx — Equipe → "Importar planilha" (pedido de 16/12/2026).
 *
 * 1. Baixar o modelo (.xlsx) e preencher uma pessoa por linha.
 * 2. Enviar a planilha: o painel confere os CPFs (dígitos, repetidos na
 *    planilha) e o servidor diz quem já é da clínica, já está cadastrado ou já
 *    tem convite. Tudo aparece na lista de importação antes de importar.
 * 3. Importar as linhas sem problema, em lotes de 20. Sem senha e sem convite
 *    (migração 20270209120000): cada pessoa já entra na clínica; quem ainda
 *    não tem conta ganha a conta e recebe por e-mail o link de primeiro acesso
 *    (7 dias). Na lista do resultado, cada pessoa nova tem o botão para mandar
 *    o mesmo link pelo WhatsApp. Quem já tem conta entra com a senha de sempre e
 *    recebe um aviso por e-mail (migração 20270226120000).
 *
 * Só o administrativo vê o botão. O resultado baixado (CSV) não traz links.
 */
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { Faixa, useAvisos } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { Cartao } from '@/componentes/ui/cartao';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Gaveta } from '@/componentes/ui/gaveta';
import { Texto, Titulo } from '@/componentes/ui/texto';
import { textoDoAcesso } from '@/componentes/equipe/cadastro-de-membro';
import { linkWhatsApp } from '@/regras/campos/mascaras';
import {
  conferirCpfsDaEquipe,
  importarLoteDaEquipe,
  LOTE_DA_PLANILHA,
  type ResultadoDaLinha,
  type SituacaoDoCpf,
} from '@/servidor/contas';
import { baixarArquivo } from '@/servidor/horas';
import { conferirPlanilha, lerPlanilha, modeloDaPlanilha, type LinhaDaPlanilha } from '@/servidor/planilha-equipe';
import { useCores } from '@/tema/tema';
import { esp } from '@/tema/tokens';

type Passo = 'inicio' | 'lista' | 'importando' | 'pronto';

type Linha = LinhaDaPlanilha & { situacao: SituacaoDoCpf | null; resultado: ResultadoDaLinha | null };

const MOTIVO_DA_SITUACAO: Partial<Record<SituacaoDoCpf, string>> = {
  invalido: 'CPF inválido',
  repetido: 'CPF repetido na planilha',
  membro: 'Já faz parte da clínica',
  cadastrado: 'Já está cadastrado na equipe, aguardando paciente',
  convidado: 'Já tem convite da clínica em aberto',
};

/** Problemas da linha: os da planilha e, depois, a situação do CPF na clínica. */
const problemasDe = (l: Linha) => {
  const daClinica = l.situacao && l.situacao !== 'livre' && !l.cpfLocal ? MOTIVO_DA_SITUACAO[l.situacao] : undefined;
  return daClinica ? [daClinica, ...l.problemas] : l.problemas;
};
const prontaParaImportar = (l: Linha) => l.pessoa !== null && l.situacao === 'livre';

function escolherPlanilha(): Promise<File | null> {
  return new Promise((resolver) => {
    if (typeof document === 'undefined') {
      resolver(null);
      return;
    }
    const campo = document.createElement('input');
    campo.type = 'file';
    campo.accept = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    campo.onchange = () => resolver(campo.files?.[0] ?? null);
    campo.click();
  });
}

function baixarModelo(nomeDaClinica: string) {
  if (typeof document === 'undefined') return;
  const dados = modeloDaPlanilha(nomeDaClinica);
  const url = URL.createObjectURL(new Blob([dados as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'modelo-equipe.xlsx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const celulaCsv = (v: string) => `"${v.replace(/"/g, '""')}"`;

function LinhaDaLista({ l, nomeDaClinica }: { l: Linha; nomeDaClinica: string }) {
  const c = useCores();
  const acesso = l.resultado?.ok ? l.resultado.acesso : null;
  const celular = l.pessoa && l.pessoa.celular.replace(/\D/g, '').length >= 10 ? { ddi: '55', numero: l.pessoa.celular.replace(/\D/g, ''), whatsapp: true } : null;
  const problemas = l.resultado && !l.resultado.ok ? [l.resultado.motivo] : problemasDe(l);
  const etiqueta = l.resultado
    ? l.resultado.ok
      ? { texto: l.resultado.contaNova ? 'Cadastrado (conta nova)' : 'Cadastrado', tom: 'sucesso' as const }
      : { texto: 'Não importado', tom: 'perigo' as const }
    : l.situacao === null && !l.cpfLocal
      ? { texto: 'Conferindo', tom: 'neutra' as const }
      : prontaParaImportar(l)
        ? { texto: 'Pronto', tom: 'sucesso' as const }
        : { texto: 'Com problema', tom: 'perigo' as const };
  return (
    <View style={{ paddingVertical: esp[2], borderTopWidth: 1, borderTopColor: c.borda, gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], flexWrap: 'wrap' }}>
        <Texto suave pequeno>
          Linha {l.numero}
        </Texto>
        <Texto peso="forte">{l.nome || 'Sem nome'}</Texto>
        <Texto suave pequeno>
          {l.cpf || 'sem CPF'}
        </Texto>
        <View style={{ flex: 1 }} />
        <Etiqueta texto={etiqueta.texto} tom={etiqueta.tom} icone={null} />
      </View>
      {problemas.length > 0 ? (
        <Texto pequeno cor={c.perigo}>
          {problemas.join(' · ')}
        </Texto>
      ) : null}
      {acesso ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp[2], flexWrap: 'wrap' }}>
          <Texto suave pequeno>
            {acesso.emailEnviado ? `Link de primeiro acesso enviado para ${acesso.email ?? 'o e-mail'}.` : 'O e-mail com o link não saiu: mande pelo WhatsApp.'}
          </Texto>
          <Botao
            titulo="WhatsApp"
            icone="whatsapp"
            variante="secundario"
            pequeno
            desabilitado={!celular}
            onPress={() => {
              if (!celular || !l.pessoa) return;
              const { texto } = textoDoAcesso({
                nome: l.pessoa.nome,
                nomeDaClinica,
                cpf: l.pessoa.cpf,
                link: { url: acesso.url, expiraEm: acesso.expiraEm },
                profissional: l.pessoa.funcoes.includes('profissional'),
              });
              void Linking.openURL(linkWhatsApp(celular, texto));
            }}
          />
        </View>
      ) : l.resultado?.ok && !l.resultado.contaNova ? (
        <Texto suave pequeno>
          Já tinha conta: entra no app com a senha de sempre. {l.resultado.avisoPorEmail ? 'Avisamos por e-mail.' : 'O e-mail de aviso não saiu.'}
        </Texto>
      ) : null}
    </View>
  );
}

export function ImportarPlanilha({
  clinica,
  nomeDaClinica,
  aberta,
  aoFechar,
  aoMudar,
}: {
  clinica: string;
  nomeDaClinica: string;
  aberta: boolean;
  aoFechar: () => void;
  aoMudar: () => Promise<void>;
}) {
  const avisar = useAvisos();
  const [passo, setPasso] = useState<Passo>('inicio');
  const [arquivo, setArquivo] = useState<string | null>(null);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [feitas, setFeitas] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [filtro, setFiltro] = useState<'todas' | 'problema'>('todas');

  function fechar() {
    if (passo === 'importando') return;
    setPasso('inicio');
    setArquivo(null);
    setLinhas([]);
    setFeitas(0);
    setErro(null);
    setFiltro('todas');
    aoFechar();
  }

  async function abrirPlanilha() {
    const f = await escolherPlanilha();
    if (!f) return;
    setErro(null);
    setOcupado(true);
    try {
      if (f.size > 5 * 1024 * 1024) throw new Error('A planilha passa de 5 MB. Confira se é o modelo baixado aqui.');
      const lidas = conferirPlanilha(await lerPlanilha(await f.arrayBuffer()));
      if (lidas.length === 0) throw new Error('A planilha não tem nenhuma pessoa preenchida. Preencha a partir da linha 2 da aba Equipe.');
      const base: Linha[] = lidas.map((l) => ({ ...l, situacao: l.cpfLocal, resultado: null }));
      // Só os CPFs com dígitos certos e não repetidos vão para o servidor (até 500, numa chamada).
      const consultar = base.filter((l) => !l.cpfLocal);
      const situacoes = consultar.length > 0 ? await conferirCpfsDaEquipe(clinica, consultar.map((l) => l.cpf)) : [];
      const porCpf = new Map(consultar.map((l, i) => [l.cpf, situacoes[i]]));
      setLinhas(base.map((l) => (l.cpfLocal ? l : { ...l, situacao: porCpf.get(l.cpf) ?? 'invalido' })));
      setArquivo(f.name);
      setFiltro('todas');
      setPasso('lista');
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  async function importar() {
    const prontas = linhas.filter(prontaParaImportar);
    if (prontas.length === 0) return;
    setErro(null);
    setPasso('importando');
    setFeitas(0);
    const resultados = new Map<number, ResultadoDaLinha>();
    try {
      for (let i = 0; i < prontas.length; i += LOTE_DA_PLANILHA) {
        const lote = prontas.slice(i, i + LOTE_DA_PLANILHA);
        const r = await importarLoteDaEquipe(
          clinica,
          lote.map((l) => l.pessoa!)
        );
        lote.forEach((l, j) => resultados.set(l.numero, r[j]));
        setFeitas(i + lote.length);
        setLinhas((atual) => atual.map((l) => (resultados.has(l.numero) ? { ...l, resultado: resultados.get(l.numero)! } : l)));
      }
    } catch (e) {
      setErro(`A importação parou: ${e instanceof Error ? e.message : String(e)}. As linhas já marcadas como cadastradas ficaram feitas; envie a planilha de novo para o resto.`);
    }
    await aoMudar();
    setPasso('pronto');
  }

  function baixarResultado() {
    const cab = ['Linha', 'CPF', 'Nome', 'Resultado'];
    const corpo = linhas.map((l) => {
      const r = l.resultado ? (l.resultado.ok ? (l.resultado.contaNova ? 'Cadastrado (conta nova)' : 'Cadastrado') : `Não importado: ${l.resultado.motivo}`) : `Não importado: ${problemasDe(l).join('; ')}`;
      return [String(l.numero), l.cpf, l.nome, r].map(celulaCsv).join(';');
    });
    baixarArquivo('resultado-importacao-equipe.csv', '﻿' + [cab.map(celulaCsv).join(';'), ...corpo].join('\r\n'));
  }

  const prontas = linhas.filter(prontaParaImportar).length;
  const comProblema = linhas.length - prontas;
  const visiveis = filtro === 'problema' ? linhas.filter((l) => (l.resultado ? !l.resultado.ok : !prontaParaImportar(l))) : linhas;
  const cadastradas = linhas.filter((l) => l.resultado?.ok).length;
  const contasNovas = linhas.filter((l) => l.resultado?.ok && l.resultado.contaNova).length;
  const emailsEnviados = linhas.filter((l) => l.resultado?.ok && (l.resultado.acesso?.emailEnviado || l.resultado.avisoPorEmail)).length;
  const naoImportadas = linhas.length - cadastradas;

  const rodape =
    passo === 'inicio' ? (
      <>
        <Botao titulo="Cancelar" variante="secundario" onPress={fechar} />
        <Botao titulo="Enviar a planilha" icone="enviar" ocupado={ocupado} onPress={() => void abrirPlanilha()} />
      </>
    ) : passo === 'lista' ? (
      <>
        <Botao titulo="Outra planilha" variante="secundario" ocupado={ocupado} onPress={() => void abrirPlanilha()} />
        <Botao
          titulo={prontas === 1 ? 'Importar 1 pessoa' : `Importar ${prontas} pessoas`}
          icone="ok"
          desabilitado={prontas === 0}
          onPress={() => void importar()}
        />
      </>
    ) : passo === 'importando' ? (
      <Botao titulo={`Importando ${feitas} de ${prontas}`} ocupado desabilitado onPress={() => undefined} />
    ) : (
      <>
        <Botao titulo="Baixar o resultado" variante="secundario" onPress={baixarResultado} />
        <Botao titulo="Concluir" onPress={fechar} />
      </>
    );

  return (
    <Gaveta
      aberta={aberta}
      titulo="Importar planilha"
      subtitulo={passo === 'inicio' ? 'Cadastre a equipe de uma vez' : (arquivo ?? undefined)}
      aoFechar={fechar}
      rodape={rodape}>
      {passo === 'inicio' ? (
        <>
          <Texto>1. Baixe o modelo e preencha uma pessoa por linha, na aba Equipe.</Texto>
          <Botao
            titulo="Baixar o modelo (.xlsx)"
            icone="arquivo"
            variante="secundario"
            largo
            onPress={() => {
              baixarModelo(nomeDaClinica);
              avisar('Modelo baixado. A aba Instruções explica cada coluna.');
            }}
          />
          <Texto>2. Envie a planilha preenchida. O painel confere os CPFs e mostra a lista antes de importar.</Texto>
          <Texto suave pequeno>
            Sem convite e sem senha: cada pessoa já entra na clínica. Todos recebem um e-mail já na importação: quem ainda não tem conta, com um link para criar a senha (vale 7 dias); no fim, você também pode mandar o link pelo WhatsApp.
          </Texto>
        </>
      ) : null}

      {passo !== 'inicio' ? (
        <>
          {passo === 'pronto' ? (
            <Faixa
              tom={naoImportadas === 0 ? 'sucesso' : 'atencao'}
              texto={`${cadastradas === 1 ? '1 pessoa cadastrada' : `${cadastradas} pessoas cadastradas`} na equipe${
                contasNovas > 0 ? ` (${contasNovas === 1 ? '1 conta nova' : `${contasNovas} contas novas`})` : ''
              }. ${naoImportadas === 0 ? 'Nenhuma linha ficou de fora.' : `${naoImportadas === 1 ? '1 linha ficou' : `${naoImportadas} linhas ficaram`} de fora: veja o motivo abaixo.`}`}
            />
          ) : (
            <Faixa
              tom={comProblema === 0 ? 'sucesso' : 'atencao'}
              texto={`${linhas.length === 1 ? '1 linha lida' : `${linhas.length} linhas lidas`}: ${prontas} ${prontas === 1 ? 'pronta' : 'prontas'} para importar${
                comProblema > 0 ? `, ${comProblema} com problema (não entram na importação)` : ''
              }.`}
            />
          )}

          {passo === 'pronto' && cadastradas > 0 ? (
            <Cartao gap={esp[2]}>
              <Texto peso="forte">E-mails enviados</Texto>
              <Texto>
                {emailsEnviados === cadastradas
                  ? cadastradas === 1
                    ? 'A pessoa cadastrada já recebeu o e-mail.'
                    : `As ${cadastradas} pessoas cadastradas já receberam o e-mail.`
                  : `${emailsEnviados} de ${cadastradas} e-mails saíram. Veja na lista quem não recebeu: para as contas novas, use o botão WhatsApp.`}
              </Texto>
              <Texto suave pequeno>
                Conta nova recebe o link para criar a senha; quem já tinha conta recebe um aviso. Se um link vencer, reenvie pela tela Equipe (coluna Acesso ao app).
              </Texto>
            </Cartao>
          ) : null}

          <Titulo nivel={3}>Lista de importação</Titulo>
          <View style={{ flexDirection: 'row', gap: esp[2] }}>
            <Botao titulo="Todas" pequeno variante={filtro === 'todas' ? 'primario' : 'secundario'} onPress={() => setFiltro('todas')} />
            <Botao
              titulo={passo === 'pronto' ? 'Não importadas' : 'Com problema'}
              pequeno
              variante={filtro === 'problema' ? 'primario' : 'secundario'}
              onPress={() => setFiltro('problema')}
            />
          </View>
          <View>
            {visiveis.map((l) => (
              <LinhaDaLista key={l.numero} l={l} nomeDaClinica={nomeDaClinica} />
            ))}
            {visiveis.length === 0 ? <Texto suave>Nenhuma linha aqui.</Texto> : null}
          </View>
        </>
      ) : null}

      {erro ? <Faixa tom="perigo" texto={erro} /> : null}
    </Gaveta>
  );
}
