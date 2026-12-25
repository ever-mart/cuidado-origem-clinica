# Design system do painel — Cuidado Origem · Clínica

Versão 0.1 · 06/12/2026 · Protótipo: [`docs/prototipo/index.html`](prototipo/index.html) (abrir no navegador).

O objetivo é um painel **moderno e prático**, feito para quem trabalha nele o dia todo, e **fácil de evoluir**:
um só lugar para cada decisão visual (tokens), poucos componentes reutilizáveis e telas montadas só com eles.

## 1. Princípios

1. **Ação antes de informação.** A tela inicial é uma central de pendências; cada item leva à ação.
2. **Contexto preservado.** Detalhes abrem numa gaveta lateral, sem sair da lista.
3. **Situação clínica sempre com cor + ícone + texto** (nunca só a cor: daltonismo e impressão).
4. **Rastreabilidade visível.** Todo registro mostra quem fez e quando; correção aparece como adendo.
5. **Tempo relativo onde importa** ("atrasada há 25 min"), hora exata no detalhe.
6. **Computador primeiro**, adaptado ao celular (menu vira gaveta, tabela esconde colunas secundárias).
7. **Acessível:** contraste WCAG AA, foco visível, tudo alcançável pelo teclado, texto mínimo de 13–14 px.

## 2. Tokens (fonte única)

No código: `src/tema/tokens.ts` (claro e escuro). No protótipo: as variáveis CSS com os mesmos nomes
(`--cor-destaque` = `cores.destaque`). **Nenhuma cor, raio ou espaço solto nas telas**: sempre um token.

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `fundo` | `#F6F7FB` | `#0A0F1C` | fundo da página |
| `superficie` / `superficie2` | `#FFFFFF` / `#F1F3F9` | `#111827` / `#172033` | cartões / áreas internas, hover |
| `borda` | `#E3E7EF` | `#243049` | divisórias e contornos |
| `texto` / `textoSuave` | `#0B1220` / `#5A6478` | `#E8EDF7` / `#98A3BA` | textos |
| `destaque` (+ `Suave`, `Texto`) | `#2563FF` | `#5B8CFF` | ação principal, item ativo (Azul Elétrico Nexxiva) |
| `marca2` / `marca3` | `#7C3AED` / `#E100FF` | iguais | só no símbolo e em detalhes da marca |
| `sucesso` (+ `Suave`) | `#13804B` | `#4CC38A` | em dia, aprovado, feito |
| `atencao` (+ `Suave`) | `#9A6200` | `#F2C14E` | ocorrência, aviso prévio, vence em breve |
| `perigo` (+ `Suave`) | `#C2261C` | `#FF8A80` | atrasado, recusado, bloqueado |
| `info` (+ `Suave`) | `#2563FF` | `#5B8CFF` | aguardando, próximo |
| `lateral`, `lateralTexto`, `lateralAtivo` | `#0A0F1C`, `#C9D1E3`, `#18213A` | mais escuros | menu lateral (sempre escuro) |

- **Paletas** (as mesmas do app Cuidado em Dia): **Nexxiva** (padrão, a tabela acima), **Cuidado em Dia** (azul-marinho e
  verde-água) e **Alto contraste** (preto, branco e azul forte), cada uma clara e escura. A pessoa escolhe a paleta e
  claro/escuro/sistema em Configurações; fica salvo no navegador. Em `src/tema/tokens.ts` → `PALETAS`.
- **Espaço:** `esp1..6` = 4, 8, 12, 16, 24, 32 px. **Raio:** `p` 6, `m` 10, `g` 14 px.
- **Tipografia:** Sora (títulos: 24/16/14, peso 600–700) e Inter (texto 14, rótulos 12). Números alinhados
  (`tabular-nums`) em horários e valores.
- **Sombra:** só em elementos flutuantes (gaveta, busca rápida, aviso flutuante). Cartões usam borda.

## 3. Componentes (`src/componentes/ui/`)

Cada componente tem **variantes por nome**, não estilos soltos. Nomes iguais aos do protótipo.

| Componente | Variantes / props principais | Observação |
|---|---|---|
| `Moldura` | `menu`, `barra`, `children` | menu lateral + barra superior; recolhe; vira gaveta no celular |
| `MenuLateral`, `ItemMenu` | `icone`, `rotulo`, `ativo`, `contador` | marca, clínica atual no rodapé |
| `BarraSuperior` | — | busca rápida, avisos, tema, pessoa |
| `Botao` | `primario` · `secundario` · `discreto` · `perigo`; `pequeno`; `icone`; `ocupado` | um primário por área |
| `BotaoIcone` | `rotulo` (acessível obrigatório) | |
| `Campo` | `rotulo`, `mascara` (cpf, cnpj, data, telefone), `erro`, `icone` | validação enquanto digita; fundo `campoFundo` e borda `campoBorda` (via `caixaDeDigitacao`, a mesma em toda caixa onde se digita) |
| `Etiqueta` | `sucesso` · `atencao` · `perigo` · `info` · `neutra` | ícone automático pela variante |
| `Cartao` | `titulo`, `acao`, `semRespiro` | |
| `Indicador` | `rotulo`, `valor`, `detalhe`, `icone`, `tom` | números da tela inicial |
| `ListaDePendencias`, `Pendencia` | `tom`, `icone`, `titulo`, `detalhe`, `acao` | central de pendências |
| `Tabela` | `colunas` (com `prioridade` para esconder no celular), `linhas`, `aoEscolher`, `selecionada` | busca e filtros em cima |
| `Filtros` | `opcoes` com contagem | |
| `Gaveta` | `aberta`, `titulo`, `rodape`, `aoFechar` | Esc fecha; foco preso dentro |
| `Abas` | `abas`, `ativa` | no paciente: Resumo, Registros, Plano, Equipe, Família, Contrato |
| `LinhaDoTempo`, `Registro` | `tom`, `icone`, `titulo`, `autor`, `quando`, `adendo` | |
| `AgendaDoDia` | itens com `hora`, `estado` (feito, atrasado, próximo, futuro) | cada item com borda discreta (`borda`) e cantos `raio.m` (aprovado em 08/12) |
| `Avatar` | `nome` (iniciais e cor estável), `tamanho` | |
| `BuscaRapida` | `Ctrl+K`; grupos (pacientes, equipe) | |
| `AvisoFlutuante` | `sucesso` · `erro` | some em 3,5 s; substitui os avisos fixos no topo |
| `Esqueleto` | `linhas` | no lugar de "Carregando…" |
| `EstadoVazio` | `icone`, `texto`, `acao` | sempre diz o próximo passo |

Ícones: `lucide-react-native` (traço 1.8), um só conjunto em todo o painel.

## 4. Padrões de tela

- **Lista + gaveta** (Pacientes, Equipe): filtros com contagem, busca, tabela; clique abre a gaveta com o
  resumo e o botão para a página completa.
- **Página de entidade** (Paciente): trilha, cabeçalho com etiquetas e ações, abas.
- **Formulário** em gaveta (cadastros curtos) ou página (cadastro do paciente com contrato): um passo por
  seção, botão principal fixo no rodapé, confirmação explicando a consequência em ações destrutivas.
- **Estados de bloqueio** (clínica pendente, só leitura por inadimplência): faixa no topo da área, com o
  motivo e o que fazer; botões de cadastro desabilitados com explicação.

## 5. Como evoluir sem retrabalho

1. **Tokens primeiro:** mudar a identidade = mudar `tokens.ts` (e as variáveis do protótipo).
2. **Telas só com componentes de `ui/`.** Se faltar algo, cria-se um componente (ou variante), não um estilo
   local. Revisão de código recusa cor/espaço solto.
3. **Protótipo antes de tela grande nova:** acrescentar a tela em `docs/prototipo/` para aprovar, e só depois
   codar. O protótipo é HTML puro, abre em qualquer navegador.
4. **Reaproveitamento:** quando estável, `src/tema` e `src/componentes/ui` podem ir para um pacote comum com o
   Nexxiva Console (mesma stack).

## 6. Implantação no código

Feito em 06/12/2026 (itens 1 a 3): tokens em `src/tema/tokens.ts`, tema em `src/tema/tema.tsx` (escolha em
Configurações), componentes em `src/componentes/ui/` e as telas da etapa 3 no visual novo, dentro da `Moldura`
(rotas em `src/app/(painel)/`). Falta o item 4.


1. `src/tema/tokens.ts` + tema claro/escuro (segue o sistema; troca manual guardada no navegador) + fontes
   Sora e Inter (`expo-font`).
2. Componentes base: `Botao`, `Campo` (com máscaras), `Etiqueta`, `Cartao`, `Avatar`, `AvisoFlutuante`,
   `Esqueleto`, `EstadoVazio`.
3. `Moldura` (menu lateral + barra superior) e migração das telas da etapa 3 (Início, Clínica, Equipe, Convites).
4. `Tabela`, `Gaveta`, `Abas`, `LinhaDoTempo`, `AgendaDoDia`, `BuscaRapida`: entram com as etapas 4 e 5
   (pacientes, registros), que são as telas que precisam deles.
