# Compatibilidade da LG 39LB5800 (Fase 0)

> **Status: em verificação.** Ainda não foi feito nenhum teste na TV. Este documento reúne o que a
> documentação indica e lista o que falta comprovar no aparelho. Nada aqui afirma que a TV roda o
> Claude TV: isso só vale depois de um teste registrado na seção 7.
>
> Atualizado em 19/10/2026.

## 1. Identificação do aparelho

| Item | Valor | Origem / como confirmar |
|---|---|---|
| Modelo | **39LB5800** | Confirmado pelo usuário em 18/10/2026. O roadmap citava "38LB5800", mas não há registro desse modelo; a 39LB5800 tem tela de 38,5" de diagonal ([Best Buy](https://www.bestbuy.com/site/lg-39-class-38-1-2-diag--led-1080p-smart-hdtv/6114039.p?skuId=6114039)), o que explica a confusão. |
| Sufixo regional (ex.: `39LB5800-SD`) | **pendente** | Etiqueta na traseira da TV. |
| Ano / série | 2014, série LB5800 | Ficha técnica da LG ([LB5800 Spec Sheet](https://www.lg.com/us/support/products/documents/LB5800-Spec-Sheet.pdf)). |
| Software Version | **pendente** | Configurações → Suporte → Informações do produto/serviço. |
| SDK Version | **pendente** | Mesma tela. É o dado que confirma a geração do NetCast. |
| Plataforma | **provável: NetCast 4.5** | Ver seção 2. |
| Navegador web | **provável: sim** | A ficha da série cita "Smart TV with Web Browser". Falta abrir na TV. |
| Menu "My Apps" com ícone de USB | **pendente** | Só importa para a rota B (seção 3). |
| Conexão com a internet | **pendente** | Configurações → Rede. |

O caminho do menu vem do FAQ do NetCast: *"go to Setting and select Support > Product/Service Info. Here,
you can check [Software Version] and [SDK Version] of your TV"* ([NetCast FAQ](https://webostv.developer.lge.com/more/netcast/netcast-faq)).
Os nomes em português podem variar com a versão do software. **Não** entre em menus de serviço nem use
códigos encontrados na internet para isso.

## 2. Qual é a plataforma da TV

| Evidência | Fonte | Peso |
|---|---|---|
| A LG diz que o NetCast foi usado nas Smart TVs lançadas de 2011 (NetCast 2.0) a 2015 (NetCast 4.5), e que o webOS estreou em 2014 nas linhas "Smart+". | [Comparison with NetCast](https://webostv.developer.lge.com/develop/specifications/comparison-netcast), [FAQ](https://webostv.developer.lge.com/faq/general-what-difference-webos-tv-and-netcast-platform) (oficiais) | Alto: mostra que 2014 teve as duas plataformas. |
| A ficha da 39LB5800 no LCD-Compare lista "Smart TV: NetCast 4.5". | [LCD-Compare](https://www.lcd-compare.com/televiseur-LG39LB5800-LG-39LB5800.htm) (terceiros) | Médio. |
| A análise da 42LB5800 (mesma série) diz que a plataforma smart não se compara ao webOS dos modelos mais caros. | [Reviewed](https://reviewed.com/televisions/content/lg-42lb5800-led-tv-review) (terceiros) | Médio. |
| Especificação oficial do NetCast 4.5: motor WebKit 537.1+, HTML5 e CSS3 com suporte parcial. | [NetCast Platform Specifications](https://webostv.developer.lge.com/more/netcast/platform-specifications) (oficial) | Descreve a plataforma, não o modelo. |

**Conclusão provisória:** a 39LB5800 muito provavelmente roda **NetCast 4.5**. Confirme pela SDK Version.

O que isso significa, se confirmado:

- **Não existe o Developer Mode do webOS.** Pela documentação do webOS, o teste no aparelho com o app
  Developer Mode vale a partir do webOS TV 3.0 ([Developer Mode App](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app)).
- **Não há controle pela rede documentado para esse modelo.** O protocolo UDAP 2.0 da LG vale só para o
  NetCast 3.0 (2012) e 4.0 (2013) ([NetCast UDAP, PDF](https://webostv.developer.lge.com/assets/netcast/NetCast-UDAP.pdf)).
  Portanto, abrir YouTube/Netflix na própria LG por comando não tem método documentado para o NetCast 4.5.
- **Navegador antigo.** WebKit 537 de 2014: JavaScript ES5, HTML5 parcial, certificados raiz antigos.
  Por isso a tela da TV do Claude TV foi escrita em ES5 com `XMLHttpRequest`, sem frameworks.
- **Códigos das teclas do controle precisam ser medidos.** O código 461 (Voltar) aparece na documentação
  e no fórum do webOS; não encontrei confirmação para o NetCast. A página de diagnóstico registra os
  códigos reais.

## 3. Rotas para rodar o Claude TV na própria TV

### Rota A: navegador da TV abrindo uma URL (primeira a testar)

- **Como funciona:** o servidor roda no PC; na TV, o navegador abre `http://IP-DO-PC:3000/tv/`.
  A página mostra o estado, o que você falou e a resposta. Os comandos vêm do celular.
- **O que já está pronto:** a tela da TV (`public/tv/`) em ES5, navegação por setas/OK/Voltar,
  pareamento por código de 6 dígitos e atualização por long-polling (sem WebSocket).
- **Riscos:** o navegador pode não suportar algo de que a página precisa (cookies, requisições longas),
  pode limitar memória ou fechar sozinho. O diagnóstico mede isso antes.
- **Limites, mesmo funcionando:** o navegador precisa ser aberto à mão; a página não controla outros
  apps da TV; o PC (ou outro servidor) precisa estar ligado.
- **Status:** a testar. **Custo:** zero.

### Rota B: app próprio pelo "USB app test" do NetCast

Resumo do procedimento oficial ([Deploying and Testing App on Real TV, PDF](https://webostv.developer.lge.com/assets/netcast/NetCast-Deploying_and_Testing_App_on_Real_TV.pdf)):

1. Criar o app no LG Smart TV SDK/IDE e exportar como zip ("export app test").
2. Enviar o zip para o **App Test** do site de desenvolvedores da LG, sem assinatura digital.
3. Baixar o pacote com DRM gerado pela LG.
4. No pendrive, criar `lgapps/installed/` na raiz e extrair o app ali.
5. Na TV, entrar com a conta LG **da TV** (diferente da conta de desenvolvedor), abrir **My Apps** e
   escolher o ícone de USB.

Restrições documentadas:

- As TVs "lightweight" LH55/LH56/LH57/LH58 não suportam o teste por USB
  ([NetCast Technical Notes](https://webostv.developer.lge.com/more/netcast/technical-notes)).
  A 39LB5800 não está nessa lista, mas também não encontrei confirmação de que suporta.
- TVs de antes de 2012 com uma única porta USB não servem para testes.
- Um app executado com uma conta não aparece em outra TV com outra conta.

Incertezas:

- **Não consegui confirmar se o serviço de empacotamento com DRM ainda funciona em 2026** para o NetCast,
  que é uma plataforma descontinuada. Isso exige conta de desenvolvedor LG para verificar.
- Mesmo instalado, o app continua precisando do backend rodando em outro lugar, como na rota A.
- O formato exato do pacote vem do SDK oficial; não vou montar um pacote "no chute".

**Status:** possível pela documentação, não verificado. **Esforço:** alto. Só vale a pena se a rota A
falhar ou se você quiser um ícone instalado na TV.

### Rota C: aparelho HDMI externo

O Fire TV Stick que você já tem é um computador pequeno que entra no HDMI. A LG vira só monitor.
Ver [compatibilidade-fire-tv.md](compatibilidade-fire-tv.md).

### O que não funciona (e não deve ser tentado)

| Ideia | Por que não |
|---|---|
| Copiar um `.html` ou `.exe` para o pendrive e abrir na TV | A porta USB da TV serve para mídia, gravação e atualização de firmware. Ela não executa páginas nem programas. |
| Pendrive + adaptador "USB fêmea → HDMI macho" | O pendrive só guarda arquivos: não tem processador, memória nem placa de vídeo, então não gera imagem. A TV mostraria "sem sinal". |
| Iniciar um sistema operacional pelo pendrive na TV | A TV não faz boot de sistemas genéricos. Um pendrive bootável só funciona num computador. |
| Copiar o sistema do Fire TV para a LG | Firmware proprietário, hardware diferente. |
| Firmware de outro modelo, downgrade, menus de serviço | Risco de danificar a TV. A atualização por USB da LG é só para o firmware oficial do próprio modelo ([LG Brasil](https://www.lg.com/br/suporte/suporte-ao-producto/solucionar-problemas/help-library/cs-CT52001752-20155444912241/)). |
| Aceitar aviso de "certificado inválido" no navegador da TV | Desliga a proteção do HTTPS. Se o HTTPS não funcionar, use HTTP só na rede de casa, com a TV apenas exibindo (sem chave de API). |
| Rodar uma cópia do sistema do Fire TV na LG | O sistema é da Amazon e feito para o hardware do Fire TV. Decisão de 19/10/2026: o Claude TV se **inspira** na interface do Fire TV, sem copiar código. |

### Apps de streaming no sistema desta TV

O Claude TV roda dentro do sistema da LG como uma página (rota A) ou, no futuro, como app instalado
pelo pendrive (rota B). Em nenhum dos dois casos ele consegue instalar ou abrir outros apps: o NetCast
não oferece uma API documentada para isso, e os apps vêm da loja da própria TV. Além disso:

| App | Situação nesta TV (NetCast, 2014) | Fonte |
|---|---|---|
| Disney+ | **Não existe.** A LG informa que o Disney+ exige webOS 3.0 ou mais novo (TVs de 2016 em diante) e que TVs com NetCast e o navegador da TV não são compatíveis. | [LG: Disney+](https://lg.com/us/support/disney-plus-lg-tv) |
| HBO Max | **Não existe.** O app foi lançado para TVs LG com webOS 4.0 ou mais novo (modelos a partir de 2018). | [Next TV](https://nexttv.com/news/hbo-max-finally-gets-support-on-lg-smart-tvs), [Tom's Guide](https://www.tomsguide.com/news/hbo-max-lands-on-lg-tvs-more-than-a-year-after-launch) |
| Netflix | **Provavelmente encerrado.** Há relatos de que a Netflix tirou o app de muitas TVs fabricadas antes de 2015 a partir de março de 2026, sem lista oficial publicada. Confira no menu de apps da TV. | [El Output](https://en.eloutput.com/news/sound-image/Netflix-stops-working-on-older-smart-TV-models/), [Lycamobile](https://www.lycamobile.it/blog/en/netflix-app-stop-working/) (terceiros) |
| Prime Video | **Não verificado.** Confira no menu de apps da TV. | — |

Nas duas rotas, o navegador antigo da TV também não roda os players web desses serviços.

**Conclusão:** para Netflix, Prime Video, HBO Max e Disney+ nesta TV, o caminho é o Fire TV Stick na
entrada HDMI, com os apps instalados pela loja oficial dele. A tela do Claude TV mostra isso no cartão
de cada app ("Onde assistir"), em vez de fingir um botão de instalar.

## 4. Decisão atual

| Rota | Status | Próximo passo |
|---|---|---|
| A: navegador da LG | **a testar** | Abrir `/diagnostico/` e `/tv/` na TV (seção 5). |
| B: USB app test | possível em tese; serviço incerto | Só se a rota A falhar e você quiser um app instalado. |
| C: Fire TV Stick | provável | Confirmar Fire OS em Configurações → Minha Fire TV → Sobre. |

**Decisão do usuário em 19/10/2026:** o Claude TV deve rodar **dentro do sistema da LG**, com interface e
navegação inspiradas no Fire TV. Portanto a prioridade é a rota A (testar já) e depois a rota B
(instalação pelo pendrive, se o serviço da LG ainda funcionar). O Fire TV fica como o lugar dos apps de
streaming.

Resultado da Fase 0 até agora: **limitado / em verificação**. A decisão final (viável, limitado ou não
viável) depende do teste da seção 5.

## 5. Roteiro de teste na TV (etapas LG-0 a LG-3 do roadmap)

**LG-0: identificação.** Abra Configurações → Suporte → Informações do produto/serviço. Fotografe a tela e
preencha a tabela da seção 1 (Software Version, SDK Version, sufixo do modelo).

**LG-2: protótipo mínimo, sem Claude** (não gasta créditos):

1. No PC, rode o servidor em modo demonstração (`INTERPRETER=demo` no `.env`, depois `npm start`).
   O terminal mostra os endereços, como `http://192.168.0.10:3000/...`.
2. Na TV, abra o navegador da web (no menu Smart/Home; o nome pode ser "Navegador da Web" ou
   "Web Browser").
3. Digite `http://IP-DO-PC:3000/diagnostico/` e espere aparecer "Testes concluídos. Relatório salvo...".
   O relatório vai para `claude-tv/data/diagnosticos/` no PC.
4. Ainda nessa página, aperte as setas, OK, os botões coloridos e alguns números. Escolha
   "Enviar relatório de novo" com o OK. Aperte Voltar por último.
5. Abra `http://IP-DO-PC:3000/tv/`. Deve aparecer um código de 6 dígitos. No celular, abra
   `http://IP-DO-PC:3000/controle/`, entre com o código de acesso, vá em "Parear uma TV" e digite o código.
6. Mande um comando pelo celular (ex.: "o que você sabe fazer?") e veja se aparece na TV. Depois,
   com as setas do controle, escolha um cartão de "Sugestões" e aperte OK: o comando sai da própria TV.
   Desça até "Apps de streaming" e abra um cartão para ver a janela de informações.
7. Saia do navegador da TV e abra a página de novo: o pareamento deve continuar.

**LG-3: HTTPS.** O diagnóstico testa sozinho:

- **Site público com TLS moderno (google.com).** Se falhar, a TV provavelmente não consegue falar com
  servidores HTTPS atuais. Isso importa se no futuro o backend ficar na nuvem.
- **Servidor Claude TV em HTTPS** (só se você configurou HTTPS). O esperado é falhar: não há como
  instalar a autoridade certificadora local na TV. Nesse caso a TV usa HTTP na rede de casa, só para
  exibir; a chave da API nunca vai para a TV.

**Critério de sucesso da rota A:** o relatório de diagnóstico mostra o user agent do navegador da LG
(não do PC nem do celular), e os passos 5 a 7 funcionam.

**LG-4 (microfone na TV)** não é requisito: o microfone é o do celular.
**LG-5 (abrir apps)** depende de um método documentado, que não existe para o NetCast 4.5 (seção 2).

## 6. O que a página de diagnóstico mede

| Grupo | O que mede | Por que importa |
|---|---|---|
| Ambiente | User agent, resolução, cookies | O user agent identifica o navegador e o motor (WebKit). |
| JavaScript | JSON, XHR, localStorage, Promise, fetch, EventSource, WebSocket... | Mostra o que a tela da TV pode usar. |
| Sintaxe | ES2015, ES2017, ES2020 (arquivos separados que só marcam sucesso se o navegador entender) | Diz se dá para usar JavaScript moderno. |
| CSS | flexbox, grid, transições, rem | Diz se dá para usar layouts modernos. |
| Rede | 3 pings ao servidor e uma requisição de 8 s | A tela da TV usa requisições longas (long-polling). |
| HTTPS | imagem por HTTPS de um site público e do próprio servidor | Ver LG-3. |
| Teclas | keyCode, key e keyIdentifier de cada tecla | Confirma setas, OK, Voltar (461?) e os coloridos. |

## 7. Registro de evidências

Preencha a cada teste (fotos e relatórios em [evidencias/](evidencias/README.md)).

| Data | Aparelho | Teste | Resultado | Evidência |
|---|---|---|---|---|
| 18/10/2026 | Chromium (PC de desenvolvimento, Linux) | Diagnóstico, pareamento, comandos em modo demonstração e navegação por teclado | Funcionou. **Não vale como teste da TV.** | Teste automatizado; ver [matriz-capacidades.md](matriz-capacidades.md) |
| 19/10/2026 | Chromium (PC de desenvolvimento, Linux) | Nova tela no estilo Fire TV: menu, fileiras, rolagem, sugestões enviadas pela TV, janelas de informação, 720p e 1080p | Funcionou. **Não vale como teste da TV.** | Teste automatizado com teclado |
| | LG 39LB5800 | Informações do produto (LG-0) | pendente | |
| | LG 39LB5800 | Diagnóstico no navegador (LG-2/LG-3) | pendente | |
| | LG 39LB5800 | Tela `/tv/` + pareamento + comando (LG-2) | pendente | |

## 8. Fontes

Oficiais (LG):

- [Comparison with NetCast](https://webostv.developer.lge.com/develop/specifications/comparison-netcast)
- [Diferença entre webOS TV e NetCast (FAQ)](https://webostv.developer.lge.com/faq/general-what-difference-webos-tv-and-netcast-platform)
- [NetCast FAQ](https://webostv.developer.lge.com/more/netcast/netcast-faq)
- [NetCast Technical Notes](https://webostv.developer.lge.com/more/netcast/technical-notes)
- [NetCast Platform Specifications](https://webostv.developer.lge.com/more/netcast/platform-specifications)
- [NetCast: Deploying and Testing App on Real TV (PDF)](https://webostv.developer.lge.com/assets/netcast/NetCast-Deploying_and_Testing_App_on_Real_TV.pdf)
- [NetCast UDAP (PDF)](https://webostv.developer.lge.com/assets/netcast/NetCast-UDAP.pdf)
- [NetCast: guias e PDFs](https://webostv.developer.lge.com/more/netcast/guide-pdf) e [Tools and Samples](https://webostv.developer.lge.com/more/netcast/tools-samples)
- [webOS TV: App Testing with Developer Mode App](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app)
- [LG LB5800 Spec Sheet (PDF)](https://www.lg.com/us/support/products/documents/LB5800-Spec-Sheet.pdf)
- [LG Brasil: atualizar o firmware por USB](https://www.lg.com/br/suporte/suporte-ao-producto/solucionar-problemas/help-library/cs-CT52001752-20155444912241/)

Terceiros:

- [LCD-Compare: LG 39LB5800](https://www.lcd-compare.com/televiseur-LG39LB5800-LG-39LB5800.htm)
- [Reviewed: LG 42LB5800](https://reviewed.com/televisions/content/lg-42lb5800-led-tv-review)
- [Best Buy: LG 39LB5800](https://www.bestbuy.com/site/lg-39-class-38-1-2-diag--led-1080p-smart-hdtv/6114039.p?skuId=6114039)

> **Como as fontes foram consultadas:** o ambiente onde este documento foi escrito bloqueou o acesso direto
> a `webostv.developer.lge.com` e `www.lg.com`. O conteúdo das páginas da LG foi lido por meio de
> resultados de busca na web, não pela página aberta. Abra os links para conferir os trechos citados
> antes de tomar decisões que dependam deles.
