# Claude TV

Assistente de TV em português que roda dentro do sistema da TV: você fala no celular (ou escolhe um
cartão com o controle), o Claude entende o pedido e a resposta aparece na TV. Pesquisa na web, busca
vídeos e responde perguntas. A interface da TV se inspira na do Fire TV, sem copiar código dele.

Netflix, Prime Video, HBO Max e Disney+ não podem ser instalados nem abertos pelo Claude TV no sistema
da LG 39LB5800 (detalhes em [compatibilidade-lg.md](docs/compatibilidade-lg.md#apps-de-streaming-no-sistema-desta-tv)).
Para eles, use o Fire TV Stick na entrada HDMI.

> **Estado em 18/10/2026:** o núcleo (celular, servidor, Claude, pesquisa e tela da TV) está pronto e
> testado no computador de desenvolvimento, com respostas simuladas da API. **Ainda não foi testado na
> LG 39LB5800, no Fire TV nem com uma chave real da API.** Veja a [matriz de capacidades](docs/matriz-capacidades.md).

Documentação da Fase 0:

- [Compatibilidade da LG 39LB5800](docs/compatibilidade-lg.md): plataforma, rotas possíveis e roteiro de teste na TV.
- [Compatibilidade do Fire TV Stick](docs/compatibilidade-fire-tv.md): plano B com o aparelho que você já tem.
- [Matriz de capacidades](docs/matriz-capacidades.md): o que está comprovado, provável ou não suportado.
- [Plano técnico revisado](docs/plano-tecnico.md): arquitetura, decisões, custos, riscos e próximos passos.
- [Evidências](docs/evidencias/README.md): onde guardar fotos e relatórios dos testes.

## Como funciona

| Parte | Endereço | O que faz |
|---|---|---|
| Celular | `/controle/` | Botão "Pressione para falar", envio de comandos, confirmação de ações, pareamento da TV. |
| TV | `/tv/` | Interface no estilo Fire TV: menu no topo, resposta do Claude em destaque e fileiras de cartões (resultados, sugestões, apps de streaming). Tudo pelo controle remoto. |
| Diagnóstico | `/diagnostico/` | Testa o navegador do aparelho e salva um relatório no PC. |
| Servidor | PC Windows | Guarda a chave da API, fala com o Claude, valida tudo e controla custos. |

## Instalação no Windows

1. **Instale o Node.js 22 LTS ou mais recente:** baixe o instalador "LTS" em <https://nodejs.org>.
2. **Baixe o projeto.** Com o Git:

   ```powershell
   git clone https://github.com/kjdiass1999-lang/Escala.git
   cd Escala
   git checkout claude/claude-tv-roadmap-40maz8
   cd claude-tv
   ```

   (Ou baixe o ZIP dessa branch no GitHub e abra a pasta `claude-tv` no PowerShell.)
3. **Instale as dependências:**

   ```powershell
   npm install
   ```

4. **Crie o arquivo de configuração** e abra no Bloco de Notas:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

   - `ACCESS_TOKEN`: o código de acesso do celular. Gere um assim e cole no `.env`:

     ```powershell
     node -e "console.log(require('crypto').randomBytes(18).toString('base64url'))"
     ```

   - Para testar **sem gastar nada**, use `INTERPRETER=demo` e deixe a chave em branco.
   - Para usar o Claude, coloque `INTERPRETER=claude` e a sua chave em `ANTHROPIC_API_KEY` (seção "Chave e
     custos").
5. **Inicie o servidor:**

   ```powershell
   npm start
   ```

   O terminal mostra os endereços para o celular, a TV e o diagnóstico, como
   `http://192.168.0.10:3000/tv/`.
6. **Libere o firewall.** Na primeira vez, o Windows pergunta se o Node.js pode usar a rede: permita em
   **redes privadas**. Confira também se a rede do PC está como "Privada" (Configurações → Rede e Internet →
   Wi-Fi ou Ethernet → Tipo de perfil de rede). Se precisar criar a regra manualmente, rode o PowerShell
   **como administrador**:

   ```powershell
   New-NetFirewallRule -DisplayName "Claude TV" -Direction Inbound -Protocol TCP -LocalPort 3000,3443 -Action Allow -Profile Private
   ```

## Uso

1. **Celular:** abra o endereço "Celular" no navegador e digite o `ACCESS_TOKEN`. Ele fica salvo só nesse
   celular.
2. **TV:** abra o endereço "TV" no navegador da TV (ou no Silk do Fire TV). Aparece um código de 6 dígitos.
3. **Pareamento:** no celular, abra "Parear uma TV" e digite o código. A TV passa para a tela principal e
   continua pareada mesmo depois de fechar o navegador.
4. **Comandos:** toque em "Pressione para falar" (precisa de HTTPS, ver abaixo) ou digite. Também dá para
   usar o microfone do teclado do celular no campo de texto. Exemplos:
   - "Pesquise as notícias de hoje"
   - "Quero ver vídeos de receita de bolo de cenoura"
   - "Quem foi Santos Dumont?"
   - "Abra o YouTube" (por enquanto o Claude TV explica que ainda não há método comprovado)
5. **Na TV:** setas para navegar entre o menu e as fileiras, OK para escolher, Voltar para limpar a tela
   ou fechar uma janela.
   - **Sugestões:** cada cartão envia um comando pronto pela própria TV (gasta API como um comando falado).
   - **Resultados:** as fontes da última pesquisa; o OK mostra o endereço (o link clicável fica no celular).
   - **Apps de streaming:** cada cartão explica onde assistir aquele app.
   - **Menu do topo:** Início, Ajuda e Diagnóstico (página de testes do navegador).

Antes de tudo, rode o roteiro de teste na TV: [compatibilidade-lg.md, seção 5](docs/compatibilidade-lg.md).

## HTTPS para o microfone do celular

O navegador só libera o microfone em páginas HTTPS. Sem HTTPS, use o microfone do teclado no campo de
texto: funciona igual para o Claude TV. Para usar o botão de falar:

1. Instale o [mkcert](https://github.com/FiloSottile/mkcert): baixe o executável para Windows na página
   *Releases* do projeto (ou use `choco install mkcert` / `scoop install mkcert`, conforme o README do mkcert).
2. Crie a autoridade local e o certificado para o IP do PC (troque pelo seu IP):

   ```powershell
   mkcert -install
   mkdir certs
   cd certs
   mkcert 192.168.0.10
   cd ..
   ```

3. No `.env`:

   ```
   HTTPS_CERT_FILE=certs/192.168.0.10.pem
   HTTPS_KEY_FILE=certs/192.168.0.10-key.pem
   HTTPS_PORT=3443
   ```

4. Instale a autoridade no celular: o comando `mkcert -CAROOT` mostra a pasta do arquivo `rootCA.pem`.
   Copie **só** o `rootCA.pem` para o celular (nunca o `rootCA-key.pem`).
   - Android: Configurações → Segurança → Criptografia e credenciais → Instalar certificado → Certificado
     de CA (os nomes mudam conforme o aparelho). O Chrome costuma aceitar autoridades instaladas pelo
     usuário; se não aceitar, use o ditado do teclado.
   - iPhone: abra o arquivo, instale o perfil e ative a confiança total em Ajustes → Geral → Sobre →
     Ajustes de Confiança de Certificados.
5. Reinicie o servidor e abra no celular o endereço `https://IP-DO-PC:3443/controle/`.

Cuidados:

- Com essa autoridade instalada, o seu PC consegue criar certificados em que o celular confia. Não
  compartilhe a pasta do mkcert e remova a autoridade do celular quando parar de usar.
- **A TV continua em HTTP** (`http://IP-DO-PC:3000/tv/`): não dá para instalar a autoridade na TV, e ela
  só exibe texto, sem nenhuma chave.
- Se o IP do PC mudar, gere o certificado de novo. O ideal é reservar o IP no roteador.

## Chave e custos

- A API da Anthropic é **cobrada à parte** da assinatura do app Claude. Crie a chave no
  [Console](https://platform.claude.com) e **defina um limite de gastos lá**.
- A chave fica só no `.env` do PC. Ela nunca vai para o celular, para a TV nem para o Git.
- Modelo padrão: `claude-opus-5-5` com esforço baixo. Para gastar bem menos, use
  `CLAUDE_MODEL=claude-haiku-5-5`. Preços e estimativas por comando estão no
  [plano técnico](docs/plano-tecnico.md#6-custos-estimados-da-api).
- A pesquisa usa a ferramenta de busca da API (US$ 10 a cada 1.000 buscas, mais tokens). Ela precisa
  estar habilitada nas configurações da organização no Console.
- Limites locais: `DAILY_MAX_COMMANDS`, `DAILY_MAX_COST_USD` (estimativa) e `RATE_LIMIT_PER_MINUTE`. O
  celular mostra o uso do dia.
- Para conferir o interpretador com a API real (custa poucos centavos de dólar):

  ```powershell
  npm run avaliar -- --confirmar
  ```

## Segurança e privacidade

- O celular se autentica com o `ACCESS_TOKEN`; a TV, com um cookie `HttpOnly` recebido no pareamento.
  "Desparear todas as TVs" (no celular) invalida os cookies. A TV pareada pode enviar comandos (cartões de
  sugestão), sujeitos aos mesmos limites; confirmar ações com efeito é sempre no celular.
- Não abra portas do roteador para a internet. O Claude TV foi feito para a rede de casa.
- O servidor não recebe nem guarda áudio: o reconhecimento de voz é feito pelo navegador do celular (no
  Chrome, pelo serviço de voz do Google). O servidor só recebe o texto.
- O histórico fica só na memória do servidor (últimos 10 comandos) e pode ser apagado no celular. O texto
  dos comandos não vai para o log, a não ser com `LOG_TRANSCRIPTS=true`.
- O Claude só escolhe intenções de uma lista fechada. O servidor valida tudo, não executa comandos do
  sistema e só mostra links `http/https` validados.
- Ações com efeito na TV exigem confirmação no celular e só são anunciadas como concluídas se o aparelho
  confirmar.

## Testes

```powershell
npm test
```

Os testes cobrem a lista da seção 14 do roadmap: comando em português, comando vazio, intenção fora da
lista, JSON inválido do modelo, API indisponível, timeout, chave ausente, limites excedidos, pareamento,
long-polling, segredos fora do frontend e compatibilidade ES5 da tela da TV.

## Problemas comuns

| Sintoma | O que verificar |
|---|---|
| O celular ou a TV não abrem a página | Mesma rede Wi-Fi? IP certo (o terminal mostra)? Firewall (passo 6)? Rede de visitantes ou "isolamento de clientes" no roteador? |
| "Código de acesso inválido" | Compare com o `ACCESS_TOKEN` do `.env`. Depois de editar o `.env`, reinicie o servidor. |
| Botão de falar desativado | Página aberta em HTTP. Use o microfone do teclado ou configure o HTTPS. |
| "A chave da API não está configurada" | Preencha `ANTHROPIC_API_KEY` e reinicie. |
| Pesquisa falha com "A API do Claude recusou o pedido" | Veja o log do servidor; confira se a busca na web está habilitada no Console. |
| A TV mostra "servidor inacessível" | IP e firewall. Abra `/diagnostico/` na TV para ver o que falha. |
| Erro de script na TV (faixa vermelha) | Fotografe a mensagem e guarde em `docs/evidencias/`. |

## Estrutura

```
claude-tv/
├── src/
│   ├── server.js              inicia os servidores HTTP e HTTPS
│   ├── app.js                 rotas, autenticação, cabeçalhos de segurança
│   ├── config.js              leitura e validação do .env
│   ├── actions/               catálogo de intenções e execução das ações
│   ├── claude/                cliente da API, prompts e interpretador
│   ├── search/                pesquisa web com a ferramenta de busca da API
│   ├── platform/              adaptadores de TV (só "nenhum" por enquanto)
│   ├── demo-interpreter.js    modo demonstração (sem API)
│   ├── state.js               estado da TV e long-polling
│   ├── usage.js               uso e custo estimado do dia
│   ├── auth.js                código de acesso, pareamento e cookies da TV
│   └── diagnostics.js         relatórios da página de diagnóstico
├── public/
│   ├── controle/              página do celular
│   ├── tv/                    tela da TV (ES5)
│   └── diagnostico/           diagnóstico do navegador (ES5)
├── test/                      testes automatizados (node --test)
├── scripts/avaliar-intencoes.js
└── docs/                      documentação da Fase 0
```
