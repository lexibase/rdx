# RDX — prioridades de desenvolvimento

Este arquivo registra as prioridades combinadas. Itens sem marcação são
planejamento, não recursos já implementados. O layout de referência continua
sendo `apps/web`, com componentes compartilhados em `packages/rdx-ui`.

## Ajustes imediatos no projeto gerado

- [x] Explicitar `navbar: { title: '' }` no `rdx.config.ts` padrão.
- [x] Explicitar `homepage: { enabled: false }` no mesmo arquivo.
- [x] Manter `plugins` ausente no template: nenhum plugin é ativado por padrão.
- [x] Corrigir o marcador do nome do projeto no README para resistir à formatação.
- [x] Publicar os ajustes do gerador em uma nova beta após validação e revisão.

## Próximas prioridades

- [ ] Preparar a primeira versão estável **antes da tradução da interface**.
      Seguir o fluxo de release em `PUBLISHING.md`. Estabilizar
      a experiência atual sem adicionar recursos ou alterar versões a cada ajuste.
- [x] Suporte completo a `public/` na raiz do projeto: criar a pasta no template,
      disponibilizar imagens, favicon e downloads em desenvolvimento e produção,
      sem exigir alterações manuais em `.rdx/`.
- [x] Instalação e ativação assistidas do versionamento pela CLI, com
      `rdx add versioning`. O primeiro plugin
      deve poder adicionar o import e `plugins: [plugin()]` à configuração, sem
      apagar opções ou plugins existentes. A implementação valida o resultado,
      evita duplicações e fornece orientação se a configuração não puder ser
      editada com segurança. Não usar hooks de instalação para modificar o projeto
      silenciosamente ao executar `npm/pnpm add`.
- [ ] Expandir o catálogo de instalação assistida à medida que surgirem novos
      plugins oficiais. A implementação inicial suporta apenas `versioning`.
- [ ] Categorias aninhadas — adiado por decisão do projeto; não alterar a sidebar
      nesta etapa. Categorias por pastas do primeiro nível já funcionam. A lacuna
      é representar, por exemplo, `docs/guias/avancado/` como subcategoria de Guias,
      em vez de agrupar todas as suas páginas diretamente em Guias. Preservar o
      layout e o comportamento que já funcionam para pastas simples.
- [x] Testes automáticos nos PRs, incluindo verificação do workspace e testes
      de projetos gerados a partir dos pacotes empacotados.
      Workflow em Linux/Node 22 e Windows/Node 24, sem publicação automática.
      A execução remota começa após enviar a PR; detalhes no [guia de desenvolvimento](./apps/web/docs/05-guides/development.mdx#pull-request-checks).
- [ ] Melhorar erros e validação dos argumentos da CLI e a documentação de uso.
      Primeira etapa: validação compartilhada do gerador, ajuda, proteção de
      destinos existentes e recuperação de falhas; conclusão completa depende
      das validações interativas e documentação da release.
- [x] Metadados por página, sitemap e documentação de deploy na framework.
- [x] `rdx check`: links, âncoras e arquivos locais, com diagnósticos por arquivo,
      linha e coluna; compartilhado com a validação da documentação oficial.

## Depois da consolidação da base

- [x] Manter uma edição publicada por major. Releases atualizam o número e o
      conteúdo dessa edição; uma nova major preserva a anterior. Canary/Current
      permanece independente. URLs substituídas redirecionam para a edição da
      mesma major, sem duplicar o seletor ou os índices de busca. Arquivos
      históricos permanecem no projeto e linhas arquivadas mantêm seu estado.

- [x] Alinhar configuração, leitura de conteúdo e versionamento do site oficial ao
      motor dos projetos instalados. `apps/web` usa `RDXConfig`, `createRdxProject`
      e o plugin atual via `workspace:*`, com `docs/` e `versioned_docs/`. Preservar
      Canary, URLs e snapshots. O adaptador de URLs do site é intencional; ele
      mantém os endereços antigos sem duplicar o motor ou mudar o visual.

- [x] Personalização das cores de destaque por `rdx.css` opcional, usando
      `--rdx-highlighting` em `:root` e `.dark`. Integrar links, foco e estados
      selecionados aos tokens do shadcn/ui, preservando os padrões existentes,
      as cores semânticas dos Callouts e o tema de syntax highlighting.
- [ ] Avaliar paletas prontas e escolha opcional da cor durante a criação pela CLI.
- [ ] Evoluir Markdown/MDX e componentes próprios: tabelas, listas de tarefas,
      código com destaque/cópia, Callout, Tabs, Steps e Cards.
- [ ] Syntax highlighting personalizado nos code blocks — adiado para uma
      atualização futura. Permitir registrar gramáticas TextMate e temas
      claro/escuro do Shiki pelo `rdx.config.ts`, com arquivos do projeto
      organizados, por exemplo, em `syntax/`. O nome registrado deve funcionar
      como linguagem do fence Markdown, sem imports na página nem edição de
      `.rdx/`. Definir a API e validar arquivos, aliases, dependências entre
      gramáticas e cores antes da implementação. Semantic Highlighting de
      extensões VS Code não é uma gramática TextMate: avaliar separadamente
      adaptações que aproveitem as regras da linguagem, sem prometer conversão
      automática ou exigir um language server para renderizar a documentação.
- [x] Modo `folder` nos code blocks: listas com dois espaços por nível geram
      árvores com linhas de conexão. Visual compacto e cópia do desenho gerado.
      Implementado; aguarda publicação agrupada e lançamento dos guias públicos.
- [ ] Documentar a extensão e substituição de componentes MDX pelo usuário.
- [x] Code blocks de diff, no estilo Git: distinguir linhas adicionadas e
      removidas, com marcadores `+`/`-` e realces acessíveis nos temas claro e
      escuro. Autoria com fences `diff` e cópia integral do patch, mantendo o
      bloco compacto. Implementado; aguarda publicação agrupada e guias públicos.
- [x] Links entre documentos, âncoras e TOC flutuante opcional (`TOC: false`
      por padrão).
- [x] Busca local opcional, desativada por padrão no `rdx.config.ts`. Implementação
      inicial: acesso pela navbar e por Ctrl+K/Command+K, modal com o Command
      oficial do shadcn/ui e Dialog na variante Base UI, navegação por teclado,
      resultados por título/conteúdo da versão consultada e carregamento sob
      demanda do índice. Sem serviço externo obrigatório. Não carregar índices
      de todas as versões na abertura de uma página nem gerar o índice quando
      a busca estiver desativada.
- [x] Internacionalização (i18n) dos textos internos, guiada por `lang` no
      `rdx.config.ts`, com catálogos compartilhados em inglês e português
      brasileiro. Busca, TOC, navegação, cópia, créditos, avisos e nomes acessíveis
      usam a mesma localidade no servidor e no navegador. Localidades portuguesas
      usam pt-BR; idiomas sem catálogo usam inglês. Conteúdo MDX e nomes
      personalizados permanecem como escritos pelo autor.
- [x] Configuração inicial de idiomas somente na ativação opcional com
      `rdx add i18n`: reutilizar `lang` e perguntar os idiomas adicionais,
      aceitando tags válidas e `--locales` para scripts. A CLI principal continua
      perguntando apenas o nome do projeto. Novos idiomas são adicionados depois
      em `locales` e nas pastas de tradução; não exigem reinstalar o plugin.
- [x] Documentação multilíngue e seletor opcional na navbar: implementar uma
      arquitetura como plugin opcional. Conteúdo principal em `docs/`; traduções
      em `locale/<pasta>/docs/`, com códigos de idioma separados de aliases como
      `ptbr`. Proposta de URLs: `/<idioma>/docs/<versão opcional>/<página>`.
      Preservar idioma, página e edição na navegação; na ausência de tradução,
      mostrar o original da mesma edição com Callout explícito. Busca isolada
      por idioma/edição e snapshots conjuntos, sem depender da ordem dos plugins.
      Veja o [guia de idiomas](./apps/web/docs/04-features/languages.mdx) para a configuração.
      Implementado como plugin opcional: rotas por idioma, fallback com Callout,
      seletor, busca, metadados e snapshots multilíngues com publicação conjunta.
      Instalação assistida, versões e redirecionamentos validados localmente;
      matriz de pacotes e instaláveis preparada para a publicação agrupada 4.1.0.
- [ ] Traduzir rótulos de categorias da sidebar com um `categoryTitle` opcional
      no frontmatter de uma página traduzida, uma vez por categoria e idioma.
      Preservar a ordem da árvore principal e as URLs existentes.

- [ ] Exportar a documentação de uma biblioteca ou CLI documentada com RDX em
      Markdown para dentro do pacote npm dela, como a própria RDX faz com
      `dist/docs/`, para que agentes de IA de quem instala o pacote leiam a
      versão instalada. Avaliar depois de observar o uso real de `AGENTS.md` e
      `llms.txt` nos projetos que usam a 7.1.

- [ ] Componentes próprios em páginas `.mdx`. Hoje o runtime compila as páginas
      com `blockJS` e `blockDangerousJS`, então uma página não importa um
      componente React do projeto, como `components/`. A homepage e o logo
      aceitam componentes; o conteúdo não. Definir como um projeto registra
      componentes para o MDX (por exemplo, um arquivo de componentes conhecido
      pela RDX) sem reabrir a execução de JavaScript arbitrário nas páginas.

- [ ] Controlar a superfície de personalização. O `rdx.css` foi criado para a
      cor de destaque, mas é uma folha CSS comum carregada depois do tema, então
      também altera o layout da documentação. A RDX deve bloquear no código o
      que não é personalizável, em vez de depender da documentação. Avaliar
      junto com o item anterior: o que o projeto pode trocar (destaque,
      homepage, logo, componentes do MDX) e o que é da framework.

- [x] Revisar o `rdx.config.ts` (feito para a RDX 8, em grupos por assunto). O arquivo deve configurar a framework; opções
      de apresentação do conteúdo, como a quebra de linha inicial dos blocos de
      código, precisam de um lugar próprio, talvez um grupo dedicado ou outro
      arquivo. Reorganizar opções existentes quebra projetos e exige major com
      guia de migração. Decidir o formato antes de acrescentar opções novas.

## Final da lista

- [x] Primeira camada de autoria Markdown sobre os componentes existentes:
      Callouts com `> [!NOTE]`, `TIP`, `SUCCESS`, `WARNING` e `DANGER`;
      `:::tabs` e `:::accordion` com títulos `###`; teclas com `:kbd[Ctrl]`.
      Preservar JSX, escapes, exemplos em fences, links e busca por versão.
- [ ] Avaliar outras extensões de Markdown conforme as necessidades de autoria.
