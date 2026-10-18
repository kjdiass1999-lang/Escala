# Evidências dos testes nos aparelhos

O roadmap exige registrar a evidência de cada teste antes de afirmar que algo funciona. Guarde aqui:

- **Fotos das telas de informação**, por exemplo `2026-10-20-lg-info-produto.jpg` (Configurações → Suporte
  → Informações do produto/serviço) e `2026-10-20-firetv-sobre.jpg`.
- **Relatórios do diagnóstico**: o servidor salva cada um em `claude-tv/data/diagnosticos/` (essa pasta não
  vai para o Git). Copie para cá os que servirem de evidência, com um nome que diga o aparelho, por
  exemplo `2026-10-20-lg-diagnostico.json`. Eles contêm o IP do aparelho na rede de casa; apague esse
  campo se for compartilhar o repositório.
- **Fotos ou vídeos curtos** da tela `/tv/` funcionando no aparelho.

Depois de cada teste, atualize:

1. a tabela da seção 7 de [compatibilidade-lg.md](../compatibilidade-lg.md);
2. a [matriz de capacidades](../matriz-capacidades.md), trocando 🟡/❓ por ✅ ou ❌ e citando o arquivo daqui.

Modelo de registro:

| Data | Aparelho | Teste | Resultado | Arquivo |
|---|---|---|---|---|
| | LG 39LB5800 | Informações do produto/serviço | | |
| | LG 39LB5800 | Diagnóstico no navegador | | |
| | LG 39LB5800 | Tela /tv/ + pareamento + comando | | |
| | Fire TV Stick S3L46N | Tela Sobre | | |
| | Fire TV Stick S3L46N | Diagnóstico no Silk | | |
