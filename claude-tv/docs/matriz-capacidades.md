# Matriz de capacidades

> Atualizado em 19/10/2026. Atualize esta tabela a cada teste no aparelho e anote a evidência.

## Legenda

| Símbolo | Significado |
|---|---|
| ✅ Comprovado | Testado neste projeto, com evidência registrada (diz onde foi testado). |
| 🟡 Provável | A documentação indica que funciona, mas ainda não foi testado no aparelho. |
| ❓ Desconhecido | Não há documentação conclusiva; só um teste resolve. |
| ❌ Não suportado | Documentado como não suportado, ou fisicamente impossível. |

A coluna "PC" se refere ao Chromium automatizado no ambiente de desenvolvimento (Linux).
**O projeto ainda não foi executado no seu PC com Windows**, então nada aqui vale como teste no Windows.

## Aparelhos

| Capacidade | LG 39LB5800 (NetCast 4.5 provável) | Fire TV Stick S3L46N (Fire OS 7 provável) | Celular | PC (Chromium) |
|---|---|---|---|---|
| Abrir a tela do Claude TV por URL no navegador | 🟡 a ficha cita navegador | 🟡 Silk (Chromium) | 🟡 | ✅ |
| Rodar a tela da TV (ES5 + XMLHttpRequest) | 🟡 WebKit 537 deveria rodar ES5 | 🟡 | n/a | ✅ |
| Requisições longas de 20 s (long-polling) | ❓ | 🟡 | n/a | ✅ |
| Cookie de pareamento sobreviver a fechar o navegador | ❓ | 🟡 | n/a | ✅ |
| JavaScript moderno (ES2015+), fetch, Promise | ❓ provavelmente não | 🟡 | 🟡 | ✅ |
| HTTPS para sites com certificado público atual | ❓ risco alto: raízes de 2014 | 🟡 | 🟡 | ✅ |
| HTTPS com certificado local (mkcert) | ❓ provavelmente não: não dá para instalar a autoridade na TV | ❓ | 🟡 instalando a autoridade no celular | ✅ (certificado de teste) |
| Navegar com setas e OK | ❓ códigos a medir no diagnóstico | 🟡 D-pad padrão | n/a | ✅ teclado |
| Capturar a tecla Voltar | ❓ 461 é o código documentado para webOS, não para NetCast | ❓ | n/a | ✅ Esc/Backspace |
| Microfone na própria TV | ❌ não é requisito da V1 | ❌ botão Alexa não é requisito (sem garantia para terceiros) | n/a | n/a |
| Reconhecimento de voz pt-BR no navegador | n/a | n/a | 🟡 Chrome Android (exige HTTPS) | 🟡 a API existe no Chromium; o reconhecimento em si não foi testado |
| Ditado pelo teclado do celular (sem HTTPS) | n/a | n/a | 🟡 | n/a |
| Instalar app próprio | 🟡 USB app test documentado; serviço de DRM de 2026 incerto | 🟡 ADB/APK documentado para Fire OS | n/a | n/a |
| Abrir outros apps (YouTube etc.) por comando | ❌ sem método documentado para NetCast 4.5 (UDAP só 3.0/4.0) | ❓ provável via ADB; a testar | n/a | n/a |
| Pesquisar dentro de outro app | ❌ | ❓ | n/a | n/a |
| Netflix no sistema da TV | ❓ relatos de fim do app em TVs anteriores a 2015 (março/2026); conferir no menu de apps | 🟡 loja oficial | n/a | n/a |
| Prime Video no sistema da TV | ❓ conferir no menu de apps | 🟡 já vem instalado | n/a | n/a |
| HBO Max no sistema da TV | ❌ exige webOS 4.0+ | 🟡 loja oficial no Brasil | n/a | n/a |
| Disney+ no sistema da TV | ❌ a LG informa que NetCast não é compatível | 🟡 loja oficial | n/a | n/a |
| O Claude TV instalar apps de streaming | ❌ sem API no NetCast; a loja é a da própria TV | 🟡 abrir a página do app na loja oficial (link documentado pela Amazon); a instalação é confirmada pelo usuário na loja | n/a | n/a |
| Rodar o backend Node.js no próprio aparelho | ❌ | ❓ não recomendado | ❌ | 🟡 (Linux ✅; Windows não testado) |
| Boot de sistema pelo pendrive | ❌ | ❌ | n/a | n/a (só em PC com boot por USB) |
| Executar `.html` ou `.exe` copiado no pendrive | ❌ o USB da TV é para mídia e firmware | ❌ | n/a | n/a |

## Servidor (backend)

| Capacidade | Status | Como foi verificado |
|---|---|---|
| Receber comandos autenticados do celular | ✅ | Testes automatizados (`test/server.test.js`) e Chromium. |
| Receber comandos da TV pareada (cartões de sugestão) | ✅ | `test/server.test.js` e Chromium. Confirmar ações continua exclusivo do celular. |
| Tela da TV no estilo Fire TV (menu, destaque, fileiras, foco pelo controle) | ✅ no Chromium | Teste automatizado com teclado; falta testar na LG. |
| Interpretar com o Claude em JSON estruturado | 🟡 | Testado com respostas simuladas no formato documentado da API. **Falta rodar com uma chave real** (`npm run avaliar -- --confirmar`). |
| Validar intenções, campos e tamanhos | ✅ | `test/catalog.test.js`. |
| Erros claros: chave ausente, API fora do ar, timeout, JSON inválido, limite excedido | ✅ | `test/server.test.js`, `test/interpreter.test.js`. |
| Pesquisa web com fontes | 🟡 | Extração testada com o formato documentado da ferramenta de busca. Falta testar com a chave real. A busca precisa estar habilitada no Console. |
| Busca de vídeos (restrita ao YouTube) | 🟡 | Idem. |
| Pareamento da TV por código e cookie | ✅ | Testes automatizados e Chromium. |
| Atualização da TV por long-polling | ✅ | Testes automatizados e Chromium. |
| Limites diário (comandos e custo estimado) e por minuto | ✅ | `test/usage.test.js`, `test/server.test.js`. |
| HTTPS no servidor | ✅ | Testado com certificado autoassinado de teste no ambiente de desenvolvimento. |
| Confirmação antes de ações com efeito | ✅ | Testado com um adaptador falso. Não existe adaptador real. |
| Abrir apps na TV | ❌ | Nenhum adaptador comprovado (`PLATFORM_ADAPTER=nenhum`). |
| Resposta falada (TTS) | ❌ | Fase 8, não implementada. |
