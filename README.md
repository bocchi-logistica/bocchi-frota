# Bocchi Frota — Portal

Portal da Logística Bocchi Agrobios. O mesmo frontend apresenta a área do motorista e os módulos administrativos conforme o acesso retornado pela API.

## Entrega para avaliação do TI

A documentação consolidada, revisada em **03/12/2026**, está no [guia de entrega da Plataforma Logística](https://github.com/bocchi-logistica/bocchi-frota-api/blob/migracao/cloudflare-d1-r2/docs/ENTREGA_TI.md). Para análise completa, baixar **este portal e a API**, ambos na branch `migracao/cloudflare-d1-r2`. O guia descreve regras, dados, limitações e cenários para avaliar integração ou reconstrução no bFlow.

## Onde mexer

| Arquivo | Responsabilidade |
| --- | --- |
| [index.html](index.html) | Página de entrada, estilos e carregamento do JavaScript |
| [app.js](app.js) | Configuração do portal, sessão, cliente da API, navegação e telas |
| [js/modulos/tratativas.js](js/modulos/tratativas.js) | Central de Tratativas: pendências de contestações de carga/PBT, checklists e sinistros, com atalhos para os módulos responsáveis. |
| [js/modulos/checklist.js](js/modulos/checklist.js) | Checklist do motorista, detalhe e telas administrativas de aprovação, perguntas e relatório. |
| [js/modulos/agendamentos.js](js/modulos/agendamentos.js) | Agenda do motorista e da gestão, reservas, retirada, devolução e parâmetros. |
| [js/modulos/sinistros.js](js/modulos/sinistros.js) | Registro e consulta de sinistros no app, gestão e configurações administrativas. |
| [js/modulos/contestacoes.js](js/modulos/contestacoes.js) | Consulta e análise administrativa de contestações de carga e PBT. O motorista abre a contestação pela tela de Cargas. |
| [js/modulos/premiacao.js](js/modulos/premiacao.js) | Premiação do motorista, régua, metas, descontos e auditoria interna. |
| [js/modulos/fechamento-rh.js](js/modulos/fechamento-rh.js) | Fechamento do RH, fila de apuração e reabertura do quadrimestre. |
| [js/modulos/importacao.js](js/modulos/importacao.js) | Importação de cargas e despesas, prévia por competência e placa, sincronização e histórico de estorno. |
| [js/modulos/cargas-motorista.js](js/modulos/cargas-motorista.js) | Consulta de cargas próprias por competência e envio de contestações pelo motorista. |
| [js/modulos/indicadores.js](js/modulos/indicadores.js) | Navegação e filtros dos indicadores de frota pesada, faturamento e despesas por placa e competência, metas e detalhamento. |
| [js/modulos/indicadores-km.js](js/modulos/indicadores-km.js) | Quilometragem, abastecimento, consumo, custo por km, odômetro e ajustes de saldo. |
| [js/modulos/indicadores-resultado.js](js/modulos/indicadores-resultado.js) | Resultado e margem a partir de faturamento e despesas. |
| [js/modulos/ia-logistica.js](js/modulos/ia-logistica.js) | Interface de consultas da IA Logística, com opção de voz. |
| [js/modulos/cadastros.js](js/modulos/cadastros.js) | Cadastro de usuários, frota, regras de capacidade e perfis de acesso. |
| [js/core/cache-leituras.js](js/core/cache-leituras.js) | Implementação do cache de sessão, carregada antes de `app.js` e usada nos testes da API. |

A API é mantida em [bocchi-frota-api](https://github.com/bocchi-logistica/bocchi-frota-api/tree/migracao/cloudflare-d1-r2). Veja o [mapa de rotas e acessos](https://github.com/bocchi-logistica/bocchi-frota-api/blob/migracao/cloudflare-d1-r2/docs/ROTAS_E_ACESSOS.md).

## O que são as pastas test e tests?

São testes automatizados do portal. `test/` contém verificações da interface de IA; `tests/` contém verificações de checklist, agenda, premiação, sessão, permissões e outros comportamentos da interface. A diferença de nome é apenas a organização atual das suítes.

Manter as duas pastas na entrega técnica ao TI. Não são dados operacionais ou telas do motorista. Na raiz deste repositório, com Node.js 24 ou superior, executar:

```sh
node --test tests/*.mjs test/*.mjs
```

Esses testes não substituem testes completos em navegador e celular com contas e permissões de teste.

## Carregamento de checklists

A Central de Tratativas consulta apenas as contagens de pendentes por mês. As listas de registros são carregadas na tela de aprovação ou relatório, com a competência selecionada. A tela de perguntas consulta o catálogo. Os anexos são consultados ao abrir o detalhe autorizado.

## Testar uma alteração

1. Para executar a versão entregue em homologação, abra `/portal` no Worker de homologação. O Worker serve o commit do frontend fixado na API.
2. Para testar arquivos alterados localmente, sirva a raiz deste repositório em um servidor HTTP local. Aponte `CONFIG.API_URL` para o Worker local e configure a origem do portal em `ALLOWED_ORIGINS` no ambiente local. Essas alterações são específicas do ambiente de desenvolvimento.
3. Use contas de teste com perfis distintos. Confira o login, a navegação e a resposta da API com e sem a permissão do módulo. Esconder um botão ou uma tela faz parte da interface; a autorização precisa ser verificada no servidor.

## Publicação em homologação

Registre a versão do frontend e o commit correspondente. A entrega só está confirmada quando o Worker da homologação aponta para esse commit e o portal exibe a versão esperada. Veja o [guia de entrega da API](https://github.com/bocchi-logistica/bocchi-frota-api/blob/migracao/cloudflare-d1-r2/README.md).



A área interna `PAINEL` é mantida como identificador dos perfis existentes, com rótulo **Tratativas**. As antigas subtelas do Painel foram aposentadas; não concedem consulta de cargas, cálculo de terceiros ou acesso ao RH. A consulta de cargas administrativas fica em Indicadores, sob sua própria permissão.
