# Compatibilidade do Fire TV Stick S3L46N (rota C)

> **Status: provável, não testado.** Nenhum teste foi feito no aparelho. Atualizado em 18/10/2026.

O Fire TV Stick é um computador pequeno ligado ao HDMI. Com ele, a LG vira só monitor e o Claude TV não
depende do sistema da TV. É o plano B se o navegador da LG não der conta (ver
[compatibilidade-lg.md](compatibilidade-lg.md)).

## 1. Identificação

| Item | Valor | Origem / como confirmar |
|---|---|---|
| Modelo da etiqueta | S3L46N | Informado pelo usuário. |
| Nome comercial | **Fire TV Stick (3ª geração) ou Fire TV Stick Lite (1ª geração)** | Os dois usam o mesmo número de modelo, o mesmo FCC ID (2AUQI-7436) e o mesmo hardware ([AFTVnews](https://www.aftvnews.com/fire-tv-stick-3-stick-lite-share-the-same-model-number-and-are-the-same-size-as-the-fire-tv-stick-2/)). Confirme em Configurações → Minha Fire TV → Sobre. |
| Sistema operacional | **provável: Fire OS 7** (baseado em Android 9, API 28) | As especificações da Amazon listam Fire OS 7 para o Stick de 3ª geração e o Lite ([Device Specifications](https://developer.amazon.com/docs/device-specs/device-specifications-fire-tv-streaming-media-player.html)). |
| Versão do software | **pendente** | Configurações → Minha Fire TV → Sobre. |
| Opções do desenvolvedor | **pendente** | Configurações → Minha Fire TV → Opções do desenvolvedor (ver seção 3). |

Diferenças práticas entre os dois: o controle do Stick de 3ª geração costuma ter botão de liga/desliga
e de volume da TV; o do Lite, não. Isso não muda nada para o Claude TV.

## 2. Fire OS ou Vega OS?

O Vega OS é outro sistema da Amazon, que estreou no Fire TV Stick 4K Select
([Amazon SDKs](https://developer.amazon.com/apps-and-games/sdks)). Ele usa pacotes `.vpkg`, e o fluxo de
ferramentas consultado exige Mac ou Linux ([Vega: setup](https://developer.amazon.com/docs/vega/latest/setup-overview)).

Pelo modelo (S3L46N, de 2020/2021), o seu aparelho deve ser **Fire OS**, não Vega OS. Então:

- **Não use** as ferramentas do Vega nem tente instalar `.vpkg`.
- As ferramentas de Android (ADB) funcionam no Windows.

Se a tela "Sobre" mostrar Vega OS, pare e revise este documento: os métodos abaixo não valem.

## 3. Rotas no Fire TV

### C1: navegador Silk abrindo a tela do Claude TV (primeira a testar)

- O Silk e o WebView do Fire TV usam o motor do Chromium ([Web App FAQ](https://developer.amazon.com/docs/fire-tv/web-app-faq.html)).
  Isso deve ser bem mais moderno que o navegador da LG de 2014.
- Instale o Silk pela loja do Fire TV, se ainda não tiver, e abra `http://IP-DO-PC:3000/diagnostico/`
  e depois `http://IP-DO-PC:3000/tv/`, como no roteiro da LG.
- Não instala nada além do navegador. **Status: provável, a testar.**

### C2: app próprio instalado pelo PC (Fase 6, condicional)

- A Amazon documenta a conexão por ADB pela rede: ligar **Depuração ADB** em Opções do desenvolvedor e
  conectar com `adb connect IP:5555` ([Connect to Fire TV Through ADB](https://developer.amazon.com/docs/fire-tv/connecting-adb-to-device.html)).
- Em algumas versões, o menu de desenvolvedor só aparece depois de clicar 7 vezes em
  Configurações → Minha Fire TV → Sobre → nome do aparelho (mesma página da Amazon).
- O app seria um "embrulho" da tela web (WebView) que abre direto no Claude TV. Só vale a pena se o
  Silk funcionar mal ou se você quiser um ícone próprio.
- **Status: provável pela documentação, não testado.**

### C3: abrir outros apps por comando de voz (Fase 7, condicional)

- É o caminho mais promissor do projeto para "abrir o YouTube" de verdade, porque o Fire OS é Android
  e o ADB consegue iniciar apps instalados.
- Regras antes de implementar:
  1. Os nomes de pacote dos apps devem ser lidos **do próprio aparelho** (`adb shell pm list packages`),
     nunca inventados ou copiados de listas da internet.
  2. Testar um app de cada vez e registrar a evidência.
  3. O adaptador só pode responder "aberto" se o comando confirmar a execução.
- O PC (ou outro servidor com ADB) precisa estar ligado e na mesma rede.
- **Status: desconhecido até testar.**

### O que não fazer

- Não instalar APK se o aparelho for Vega OS.
- Não presumir que o ADB está disponível antes de ver o menu de desenvolvedor.
- Não instalar APKs de fontes desconhecidas.
- Não usar o botão Alexa do controle como requisito: não há garantia de que apps de terceiros consigam
  usá-lo. O microfone do Claude TV continua sendo o do celular.
- Não copiar o firmware do Fire TV para a LG.

## 4. Checklist

- [ ] Configurações → Minha Fire TV → Sobre: anotar nome, versão do Fire OS e versão do software (foto).
- [ ] Confirmar que não é Vega OS.
- [ ] Ver se existe "Opções do desenvolvedor" (sem ativar nada ainda).
- [ ] Instalar/abrir o Silk e rodar `/diagnostico/`.
- [ ] Abrir `/tv/`, parear e mandar um comando pelo celular.
- [ ] Registrar os resultados em [compatibilidade-lg.md](compatibilidade-lg.md) (seção 7) e na
      [matriz de capacidades](matriz-capacidades.md).

## 5. Fontes

- [AFTVnews: Fire TV Stick 3 e Stick Lite usam o mesmo número de modelo](https://www.aftvnews.com/fire-tv-stick-3-stick-lite-share-the-same-model-number-and-are-the-same-size-as-the-fire-tv-stick-2/)
- [Amazon: especificações dos Fire TV Streaming Media Players](https://developer.amazon.com/docs/device-specs/device-specifications-fire-tv-streaming-media-player.html)
- [Amazon: Connect to Fire TV Through ADB](https://developer.amazon.com/docs/fire-tv/connecting-adb-to-device.html)
- [Amazon: Web App FAQ (Silk e WebView)](https://developer.amazon.com/docs/fire-tv/web-app-faq.html)
- [Amazon: SDKs (Vega OS)](https://developer.amazon.com/apps-and-games/sdks)
- [Amazon Vega: preparar o ambiente](https://developer.amazon.com/docs/vega/latest/setup-overview) e [executar apps](https://developer.amazon.com/docs/vega/latest/run-apps)

> As páginas foram consultadas por meio de resultados de busca na web. Confira os links antes de decisões
> que dependam deles.
