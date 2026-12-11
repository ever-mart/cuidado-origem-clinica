# Testes dos chats das clínicas

Protótipo aprovado em 10/12/2026 (`G:\Meu Drive\Nexxiva\Sugestões\clinicas-chats-prototipo.png`).

## Preparar (uma vez)

1. **Banco**, na pasta `F:\nexxiva\app-cuidados\.claude\worktrees\clinicas` (branch `ajuste/clinicas-chats`, que já tem a etapa 6):
   `node scripts\montar-ambiente-dev.mjs --so-migracoes` → aplica `20270103120000_clinicas_rescisao` (se faltar) e
   `20270104120000_clinicas_chats`.
2. **SQL Editor do desenvolvimento** (opcional): `supabase\roteiros\testar-clinicas-chats.sql` →
   "TODOS OS TESTES DOS CHATS PASSARAM".
3. **Função `notificar`** (desenvolvimento): publicar de novo `supabase\functions\notificar\index.ts` (tipos "clinica_chat" e
   "suporte_clinica").
4. **Painel:** `G:\Meu Drive\Nexxiva\cuidado-origem-clinica-web-DESENVOLVIMENTO.zip` (branch `ajuste/chats`).
5. **Console:** `G:\Meu Drive\Nexxiva\nexxiva-console-web.zip` (branch `ajuste/clinicas-chats`; em produção a aba Clínicas
   fica vazia até a migração chegar lá).
6. **App:** versão 1.8.0 (APK de desenvolvimento novo).

## Testes

### 1. Chat do paciente (painel ↔ app)
- Técnico ou profissional da equipe: paciente → aba **Chat** → escrever. No app (família e cuidador), a mensagem aparece no
  Chat com "Nome · Clínica". Resposta no app aparece no painel em até 20 s.
- Administrativo: não vê a aba Chat. Contrato encerrado: Chat só leitura (período do contrato).

### 2. Chat da equipe com a clínica
- App de um cuidador/profissional da clínica: menu ⋮ → **Chat com a clínica** → escrever.
- Painel (técnico ou administrativo): menu **Mensagens** com o número de não lidas → aba **Equipe** → conversa → responder.
- App: chega o aviso "A clínica respondeu a sua mensagem"; tocar abre o chat. A família não tem esse menu.

### 3. Suporte Nexxiva da clínica
- Painel → Mensagens → **Suporte Nexxiva** → escrever (com e sem print). Fora do horário chega a resposta automática.
- Console → Suporte → aba **Clínicas** → conversa → responder / marcar como concluída. O número de não lidas do Console soma
  as clínicas.
- Painel: a resposta aparece com "Suporte Nexxiva (nome)"; outro membro da gestão (técnico ↔ administrativo) vê a mesma conversa.
