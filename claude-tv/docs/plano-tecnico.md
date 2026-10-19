# Plano técnico revisado

> Atualizado em 19/10/2026 (decisão sobre a interface). Primeira versão em 18/10/2026, depois da pesquisa
> da Fase 0 (TV confirmada como **LG 39LB5800**).
> Base: o roadmap original do Claude TV, ajustado ao que a documentação mostrou sobre o aparelho real.

## 1. Resumo das decisões

1. **O núcleo não depende da TV.** O celular (botão de falar), o backend Fastify, o Claude e a pesquisa
   web estão prontos e testados com respostas simuladas.
2. **A tela da TV é uma página web conservadora** (ES5, `XMLHttpRequest`, sem frameworks, sem flexbox),
   para ter chance de rodar no navegador de 2014 da LG e rodar com folga no Fire TV.
3. **O Claude TV roda dentro do sistema da LG** (decisão de 19/10/2026). Ordem de tentativa:
   - **A:** navegador da própria LG (zero instalação), a testar já;
   - **B:** app NetCast instalado pelo pendrive ("USB app test"), depois que a rota A funcionar e se o
     serviço de empacotamento da LG ainda existir;
   - **C:** navegador Silk do Fire TV, só como plano B para a tela.
4. **A interface se inspira no Fire TV, sem copiar código:** menu no topo, área de destaque com a resposta
   do Claude e fileiras de cartões (Resultados, Sugestões, Apps de streaming) percorridas pelas setas,
   com o cartão em foco ampliado. Os cartões de sugestão enviam o comando pela própria TV.
5. **Apps de streaming ficam no Fire TV.** No sistema da LG, o Claude TV não consegue instalar nem abrir
   apps (não há API documentada no NetCast 4.5), e Disney+ e HBO Max nem existem para essa TV
   (fontes em [compatibilidade-lg.md](compatibilidade-lg.md)). Os cartões de apps explicam onde assistir.
   Abrir apps por comando de voz só será possível no Fire TV (Fase 7, a testar).
6. **Nada de compras agora.** O PC Windows roda o backend durante o protótipo.

## 2. Arquitetura implementada

```
 Celular (/controle/)          PC Windows (backend Fastify)          API do Claude
┌──────────────────────┐ HTTPS ┌─────────────────────────────┐ HTTPS ┌──────────────────┐
│ botão de falar       │──────▶│ código de acesso e limites  │──────▶│ intenção em JSON │
│ Web Speech API pt-BR │       │ chave da API (só no .env)   │◀──────│ busca na web     │
│ ou ditado do teclado │◀──────│ valida e executa a intenção │       └──────────────────┘
└──────────────────────┘       │ estado da TV (em memória)   │
                               └──────────────┬──────────────┘
                                              │ HTTP na rede de casa (long-polling)
                                              ▼
                               ┌─────────────────────────────┐
                               │ TV: navegador da LG ou Silk │
                               │ /tv/ (sem chave de API)     │
                               │ pareada por código + cookie │
                               └─────────────────────────────┘
```

Fluxo de um comando:

1. O celular manda o texto transcrito para `POST /api/command`.
2. O backend confere o código de acesso e os limites, e mostra "Pensando..." na TV.
3. O Claude devolve uma intenção em JSON no esquema fixo (`help`, `show_answer`, `clarify`, `search_web`,
   `search_video`, `open_app`, `unsupported`).
4. O backend valida a intenção, executa só o que está no catálogo e atualiza a TV.
5. Ações com efeito (abrir app) ficam pendentes até o usuário confirmar no celular. O sucesso só é
   anunciado se o adaptador confirmar a execução.

## 3. Decisões técnicas e motivos

| Tema | Decisão | Motivo |
|---|---|---|
| Modelo | `claude-opus-5-5` por padrão, esforço `low`. Troca pelo `CLAUDE_MODEL`. | É o modelo atual mais indicado. Para classificar comandos curtos, esforço baixo dá menos latência e custo. A escolha de um modelo mais barato (por exemplo `claude-haiku-5-5`) é sua; os custos estão na seção 6. |
| Formato da resposta | Saídas estruturadas (`output_config.format` com JSON Schema) mais validação própria no backend. | A API garante o formato; o backend confere catálogo, tamanhos e campos, porque o esquema da API não aceita `minLength`/`maxLength`. |
| Recusas do modelo | `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`) ligado para Opus/Sonnet; desligado no Haiku. Uma recusa vira a intenção `unsupported`. | Se o modelo recusar por engano, a API tenta outro modelo no mesmo pedido. Desligue com `CLAUDE_FALLBACKS=off`. |
| Pesquisa web | Ferramenta de busca da própria API (`web_search_20250305`, até 2 buscas, localizada para o Brasil). | Não exige outra conta nem chave. A versão básica foi escolhida pela latência menor; dá para trocar em `WEB_SEARCH_TOOL`. Precisa estar habilitada no Console da organização. |
| Busca de vídeos | Mesma ferramenta, restrita a `youtube.com` (`VIDEO_SEARCH_DOMAINS`). | Dispensa a API do YouTube e outra chave. |
| Fontes | Títulos e domínios na TV; links clicáveis só no celular; só URLs `http/https` validadas. | A documentação pede que as citações acompanhem o texto; nenhum link do modelo vira navegação automática. |
| Tela da TV | ES5, XHR, long-polling de 20 s, layout com posicionamento absoluto, fonte escalada pela largura (720p → 1080p). | O navegador do NetCast 4.5 é um WebKit 537. Um teste automatizado garante que o arquivo continua ES5. |
| Pareamento | A TV mostra um código de 6 dígitos; o celular aprova; a TV recebe um cookie `HttpOnly` (só o hash fica no disco). | Digitar um código longo com o controle remoto seria inviável. |
| Voz | Web Speech API do navegador do celular, pt-BR. Alternativa: ditado do teclado. | Custo zero. **Privacidade:** o áudio é processado pelo serviço de voz do navegador (no Chrome, do Google); o servidor do Claude TV só recebe texto e não guarda áudio. |
| HTTPS | Opcional, com certificado local (mkcert). O celular usa HTTPS; a TV usa HTTP na rede de casa. | O microfone do navegador só funciona em HTTPS. A TV não aceita autoridade certificadora local e só exibe texto, sem segredos. |
| Segurança | Chave só no `.env` do servidor; código de acesso do celular; CSP; limites por minuto e por dia; logs sem o texto dos comandos. | Itens 7 e 15 do roadmap. |
| Modo demonstração | `INTERPRETER=demo`: palavras-chave, sem API e sem custo, com selo "MODO DEMONSTRAÇÃO". | Permite testar celular → servidor → TV antes de pagar pela API. |

## 4. Fases e status

| Fase | Status | Observação |
|---|---|---|
| 0: descoberta da plataforma | **em andamento** | Documentação feita. Faltam as evidências do aparelho (foto, versões, diagnóstico). |
| 1: núcleo móvel | **feito** | Falta testar no seu celular (microfone exige HTTPS). |
| 2: backend e Claude | **feito** | Testado com respostas simuladas; falta rodar com a sua chave (`npm run avaliar`). |
| 3: interface de TV | **feito** | Refeita em 19/10/2026 no estilo Fire TV. Testada no Chromium; falta testar na LG. |
| 4: pesquisa web | **feito** | Falta testar com a chave real. |
| 5: app na LG | próxima | Rota A não precisa de instalação. Para instalar pelo pendrive (rota B) é preciso conta de desenvolvedor LG e ler o SDK do NetCast (o site da LG está bloqueado no ambiente de desenvolvimento). Abrir apps na LG não tem método documentado. |
| 6: adaptador Fire TV | condicional | Depende de confirmar Fire OS. Primeiro o Silk (sem instalar nada). |
| 7: ações de apps | não iniciada | Candidato: ADB no Fire TV, com nomes de pacote lidos do aparelho. |
| 8: TTS, histórico, acabamento | parcial | Histórico em memória (últimos 10) com botão de limpar. Sem TTS. |

## 5. "Sem computador ligado durante o uso"

A TV e o Fire TV só exibem a tela. O backend (que guarda a chave e fala com o Claude) precisa rodar em
algum lugar. As opções, em ordem de custo:

1. **PC ligado** durante o uso: é o protótipo atual.
2. **Servidor na nuvem:** o celular e a TV acessam pela internet. Exige HTTPS público. O diagnóstico
   mostra se o navegador da LG consegue abrir sites HTTPS atuais. Se não conseguir, a tela iria para o
   Fire TV. Exige autenticação forte e não deve ser montado antes de o protótipo funcionar em casa.
3. **Computador pequeno sempre ligado** em casa (por exemplo, uma placa tipo Raspberry Pi): roda o backend
   e pode até mostrar a tela pelo HDMI. É a versão que funciona da ideia do pendrive. **Não comprar agora.**

## 6. Custos estimados da API

Preços conferidos em 18/10/2026 na [página de preços](https://platform.claude.com/docs/en/about-claude/pricing),
em US$ por milhão de tokens (entrada / saída):

| Modelo | Entrada | Saída |
|---|---|---|
| Claude Opus 5.5 (`claude-opus-5-5`) | 4,00 | 20,00 |
| Claude Sonnet 5.5 (`claude-sonnet-5-5`) | 2,00 | 10,00 |
| Claude Haiku 5.5 (`claude-haiku-5-5`, prompts até 100 mil tokens) | 0,10 | 0,50 |

A busca na web custa **US$ 10 por 1.000 buscas**, mais os tokens dos resultados (que entram como tokens
de entrada).

Estimativas por comando (aproximadas; meça na prática):

| Tipo de comando | Opus 5.5 | Haiku 5.5 |
|---|---|---|
| Interpretação (cerca de 800–1.000 tokens de entrada e 100–400 de saída, contando o raciocínio) | ~US$ 0,005–0,012 | ~US$ 0,0002–0,0003 |
| Comando com pesquisa (1–2 buscas + alguns milhares de tokens de resultados) | ~US$ 0,03–0,10 | ~US$ 0,01–0,02 |

O celular mostra o custo estimado do dia, calculado com o uso real que a API devolve.
O limite padrão é US$ 2,00 por dia (`DAILY_MAX_COST_USD`) e 200 comandos (`DAILY_MAX_COMMANDS`).
A cobrança da API é separada da assinatura do app Claude. **Defina também um limite de gastos no
Console da Anthropic**; o limite do Claude TV é uma estimativa local, não substitui o do Console.

## 7. Riscos

| Risco | Probabilidade | Plano |
|---|---|---|
| O navegador da LG não roda a tela (memória, JS, cookies) | média | O diagnóstico mostra o motivo; a tela vai para o Fire TV (rota C). |
| O navegador da LG não abre sites HTTPS atuais | alta | Dentro de casa não importa (HTTP local). Com backend na nuvem, usar o Fire TV. |
| O serviço de DRM do NetCast não existe mais | alta | A rota B fica descartada; não é necessária para exibir. |
| O reconhecimento de voz do navegador do celular falhar | média | Ditado do teclado; depois, avaliar transcrição no servidor. |
| O roteador isolar os aparelhos do Wi-Fi | baixa | Desligar o isolamento de clientes / não usar a rede de visitantes. |
| Custo da API acima do esperado | baixa | Limites diários, esforço baixo, troca de modelo, limite no Console. |
| O IP do PC mudar (DHCP) | média | Reservar o IP no roteador; o certificado HTTPS precisa do IP certo. |

## 8. Próximos passos (para você)

1. Instalar o Node.js 22 LTS no Windows e rodar o Claude TV em **modo demonstração** (README).
2. Na LG: tirar foto de Configurações → Suporte → Informações do produto/serviço; abrir
   `/diagnostico/` e `/tv/` no navegador da TV (roteiro em [compatibilidade-lg.md](compatibilidade-lg.md), seção 5).
3. No Fire TV: anotar Configurações → Minha Fire TV → Sobre e repetir o teste no Silk.
4. Criar a chave da API no Console, definir um limite de gastos e rodar `npm run avaliar -- --confirmar`
   (custa poucos centavos de dólar).
5. Se quiser o microfone do navegador do celular, configurar o HTTPS (README); senão, usar o ditado do
   teclado.
6. Se a tela funcionar no navegador da LG e você quiser instalar pelo pendrive (rota B): criar uma conta
   de desenvolvedor LG e liberar o domínio `webostv.developer.lge.com` nas configurações de rede do
   ambiente do Claude, para eu ler o SDK do NetCast e montar o pacote no formato oficial.
7. Ligar o Fire TV Stick na LG para os apps de streaming e decidir se vale testar a abertura de apps por
   voz nele (Fase 7).
