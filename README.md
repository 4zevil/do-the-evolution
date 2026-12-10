# 🧬 EvoSim: Simulador de Ecossistema e Evolução Natural sob Arquitetura Orientada a Objetos Dual-Engine

Um laboratório interativo de vida artificial para configurar organismos, acompanhar populações e investigar as regras por trás das mudanças. O modelo combina seleção, orçamento energético inspirado em Kleiber, crescimento vegetal limitado pelo recurso mais escasso e instrumentos de observação didática.

![Java SE](https://img.shields.io/badge/Servidor-Java%20SE-8151A8)
![JavaScript e Canvas 2D](https://img.shields.io/badge/Cliente-ES%20Modules%20%2B%20Canvas%202D-067647)
![HTTP, REST e WebSocket](https://img.shields.io/badge/Transporte-HTTP%2C%20REST%20e%20WebSocket-2055A6)
![Revisão 2354530](https://img.shields.io/badge/Revis%C3%A3o-2354530-435368)

| Ficha acadêmica | Informação |
|---|---|
| Instituição e curso | Universidade Tiradentes (UNIT) · Ciência da Computação |
| Disciplina | Projeto de Programação · GP0029VNO04C |
| Professor | Walisson de Jesus Souza |
| Autores | João Luís Aragão Rocha · Gabriel Lira Figueira |
| Local e ano | Aracaju, SE · 2026 |
| Código analisado | [`feature/4-abas-update» · `2354530»](https://github.com/4zevil/do-the-evolution/tree/23545304407f7594a28eb3475dab21b75b06f7a3) · 18 commits até o recorte |

**Atalhos:** [Como rodar](#ambiente-compilação-e-execução) · [Arquitetura](#arquitetura-do-sistema) · [Experimento](#protocolo-de-validação) · [Artigo e arquivos](#documentação-complementar)

## Resumo

O EvoSim foi desenvolvido de forma iterativa como uma simulação baseada em agentes. O navegador executa o motor JavaScript e desenha o estado em Canvas 2D. O servidor Java SE entrega os arquivos web e oferece REST e WebSocket para um motor Java separado. A aplicação web desta revisão não consome esse estado pela rede. O modelo inclui geração procedural do ambiente, busca em largura para selecionar posições de predadores, energética animal, limitação vegetal, regras dependentes de densidade e mecanismos de divergência de linhagens. Lentes, inspetor, console e análises ajudam a acompanhar essas regras. Em um ensaio exploratório de 100 atualizações por perfil, quatro das cinco cargas alcançaram 600 animais. Esse resultado não estabelece taxa de quadros, estabilidade ecológica de longo prazo ou equivalência entre os motores.

**Palavras-chave:** vida artificial; programação orientada a objetos; simulação baseada em agentes; ecologia computacional; observabilidade.

<details>
<summary>English abstract and keywords</summary>

EvoSim is an agent-based simulator for configuring organisms and environments, tracking populations, and inspecting the rules behind their behavior. The browser runs a JavaScript simulation engine and renders its state with Canvas 2D. A Java SE server delivers the web assets and exposes REST and WebSocket interfaces for a separate Java engine. The current web interface does not consume that state over the network. The implementation combines procedural terrain, breadth-first search for candidate predator spawn locations, animal energy budgets, resource-limited plant growth, and lineage divergence. Lenses, an inspector, and diagnostics support observation. In one exploratory run of 100 updates per load profile, four of five profiles reached 600 animals. These observations do not establish frame rate, long-term ecological stability, or numerical equivalence across engines.

**Keywords:** artificial life; object-oriented programming; agent-based simulation; computational ecology; observability.

</details>

## Documentação complementar

| Recurso | O que contém |
|---|---|
| [Artigo técnico completo](DOCUMENTACAO-PROJETO-SIMULACAO-EVOLUCAO.md) | Fundamentação, nove equações, diagramas, divergências Java–JS, método, resultados e apêndices. |
| [Perfis experimentais A–E](web/data/test-species.json) | Contagens solicitadas ao gerador e descrições dos cenários. |
| [Interface web](web/index.html) | Estrutura das telas, controles, modais e pontos de entrada. |
| [Motor JavaScript](web/js/SimulationEngine.js) e [motor Java](src/com/evolucao/engine/SimulationEngine.java) | Orquestração dos dois estados de simulação. |
| [Servidor Java](src/com/evolucao/server/SimulationServer.java) | Servidor HTTP, API REST, serialização e tratamento de conexões WebSocket. |
| [Registro do ensaio exploratório](dados/ensaio-funcional.json) | Entradas e observações das cinco execuções acompanhadas no artigo. |

> [!NOTE]
> Os links do artigo e de seus dados são relativos ao pacote de documentação. No commit auditado, esses arquivos ainda não faziam parte da árvore do código. Para publicar este README com os links funcionando, coloque na raiz também o artigo e as pastas `figuras-evosim/» e `dados/».

## Introdução

Uma série de populações informa **o que mudou**, mas não mostra necessariamente que célula, recurso ou decisão individual contribuiu para isso. O EvoSim permite observar o agregado e o indivíduo na mesma sessão. A separação entre domínio, interface e transporte ajuda a identificar quais efeitos vêm do modelo e quais dependem do motor usado.

**Objetivo geral:** construir e documentar uma simulação interativa de ecossistema e evolução natural, com regras rastreáveis no código e instrumentos para inspecioná-las.

1. Separar a lógica de domínio da interface e do transporte, identificando as responsabilidades de cada motor.
2. Modelar organismos, ambiente e herança de traços por meio de entidades, composição de sistemas e parâmetros.
3. Implementar mecanismos espaciais, energéticos, tróficos e de diferenciação de linhagens.
4. Tornar as variáveis observáveis sem exigir que o usuário abra as ferramentas de desenvolvimento.

| Questão de pesquisa | Investigação |
|---|---|
| **RQ1 · Arquitetura e paridade** | Que responsabilidades cabem a Java e JavaScript? Quais mecanismos são compartilhados e onde os resultados podem divergir? |
| **RQ2 · Dinâmica ecológica** | Como configuração inicial, conectividade e regras dependentes de densidade podem afetar a persistência sob diferentes cargas? |
| **RQ3 · Observabilidade** | O que as lentes, o inspetor, a árvore e o console ajudam a observar, e o que ainda precisa ser coletado para medir o modelo? |

## Metodologia de desenvolvimento

O recorte reúne **18 commits alcançáveis até `2354530»**, de **30/10/2026 a 09/12/2026**. A tabela usa marcos de cada ciclo, não uma lista exaustiva dos commits.

| Ciclo | Marcos no histórico | Mudança observada |
|---|---|---|
| 1 · Protótipo e telemetria | `68567d9», `fd3bf37», `a4ab723» | Núcleo inicial e diagnóstico integrado à simulação. |
| 2 · Dinâmica ecológica | `649ee26», `1e753fe», `fabe98a», `a52b5a8», `d6b0646» | Primeira reorganização POO, ajustes tróficos, torpor, longevidade heterogênea, clima e meteoro. |
| 3 · Modularização e transporte | `660ec27», `9fd8522», `7133433» | ES Modules, controladores, servidor Java SE e renderização morfológica compartilhada. |
| 4 · Observação e linhagens | `3678566», `b75d816», `2354530» | Parâmetros ecológicos, revisão da filogenia, modo econômico/longevo e mecanismos de divergência e nicho. |

A leitura do histórico foi combinada com inspeção das regras e um ensaio curto do frontend real. **Existir no código**, **aparecer em uma execução** e **produzir um efeito replicável** são níveis distintos de evidência.

## Arquitetura do sistema

> [!IMPORTANT]
> **O navegador não é um visor do motor Java.** Ele executa `web/js/SimulationEngine.js». O Java serve `web/» na porta `8080» e mantém outro estado, consultável por REST ou por um cliente WebSocket independente. A linha de afinidade entre motores indica semelhança de domínio, não sincronização.

**Visão geral dos dois motores**

```mermaid
flowchart LR
  subgraph JAVA["Processo Java SE"]
    S["SimulationServer"]
    J["SimulationEngine.java"]
    S --- J
  end
  subgraph WEB["Navegador"]
    M["main.js e controladores"]
    E["SimulationEngine.js"]
    R["Renderer e Canvas 2D"]
    M --> E --> R
  end
  S -->|"HTTP: documentos, módulos e dados"| M
  S -.->|"REST e WebSocket disponíveis"| O["Cliente de observação futuro"]
  J -.- E
```

**Dependências funcionais do frontend**

```mermaid
flowchart TD
  Main["main.js: composição"] --> UI["Controllers: UI, simulação e criadores"]
  UI --> Engine["SimulationEngine.js"]
  Engine --> Systems["systems: clima, ecologia, meteoro e renderização"]
  Engine --> World["world: gerador e células"]
  Engine --> Entities["entities: animais, plantas e carcaças"]
  Entities --> Core["core: Genome, constantes e vetores"]
  World --> Core
  Systems --> Draw["renderer.js: morfologia e prévias"]
  UI --> Draw
  UI --> Obs["Inspetor, console e análises"]
```

- `main.js» liga entrada, controladores, motor e rotinas legadas acessadas pela interface.
- `SimulationEngine.js» coordena o ciclo e os sistemas especializados. A representação em Canvas passa pelo renderizador.
- As rotas e a serialização são responsabilidade do `SimulationServer.java». O servidor envia um `snapshot» inicial ao cliente WebSocket e pode publicar deltas; a fila de saída é limitada a 32 mensagens por conexão.
- Espécies e configuração local podem ser guardadas pelo navegador em `localStorage». Isso não sincroniza a sessão com o Java.

## Modelagem orientada a objetos

O diagrama resume relações do domínio e da orquestração; não é uma declaração de interfaces idênticas entre as linguagens.

```mermaid
classDiagram
  Entity <|-- Organism
  Entity <|-- Carcass
  Organism <|-- Animal
  Organism <|-- Plant
  Plant --> GridCell : ocupa
  Carcass --> GridCell : deposita biomassa
  Animal --> Genome : tem no JS
  Plant --> Genome : usa traços no JS
  Engine o-- Animal : mantém
  Engine o-- Plant : mantém
  Engine o-- Carcass : mantém
  Engine o-- GridCell : organiza
  Engine --> SpeciesInfo : registra no Java
  Animal --> OffspringGenome : reprodução no Java
  Animal --> CarriedSeed : dispersão no Java
  SimulationServer --> Engine : usa versão Java
  SimulationServer o-- WebSocketClient : gerencia
  SimulationServer o-- EntityCache : compara estados

  class Entity {
    id
    x
    y
    alive
    distanceTo()
  }
  class Organism {
    energy
    age
    gainEnergy()
  }
  class Animal {
    calculateMetabolicCost()
  }
  class Plant {
    growth
    limitingFactor
  }
  class Carcass {
    remainingEnergy
    consumeBite()
  }
  class Engine {
    updateTick()
  }
```

| Padrão ou princípio | Aplicação prática |
|---|---|
| Fachada e composição | `SimulationEngine.js» expõe o ciclo e aciona sistemas de terreno, ecologia, clima, meteoro e renderização. |
| Herança e polimorfismo | `Animal» e `Plant» especializam `Organism»; `Carcass» é uma entidade, mas não um organismo vivo. |
| Separação de responsabilidades | Controladores ligam entrada e DOM ao motor; o servidor trata rede e serialização no lado Java. |
| Reuso de desenho | `MorphologyRenderer», `SpriteImageCache» e `PreviewRenderer.getShared()» reduzem duplicação entre simulação e prévias. |
| Estruturas de valor | `SimulationEngine.SpeciesInfo» e `Animal.OffspringGenome» organizam dados no Java; no JS, `Vector2D» encapsula operações vetoriais. |
| Parâmetros orientados a dados | `BIOME_PROFILES», `BiomeType», `SEASONS» e `Season» concentram valores ambientais e sazonais. |

A seguir estão as regras do README original, preservadas como diretrizes de contribuição. A exigência de paridade é uma **meta de manutenção**, não uma declaração de que a revisão já produz resultados idênticos.

### Regras e Padrões de Arquitetura (POO)

Para manter o código consistente, modular e escalável, **toda nova funcionalidade ou alteração** deve seguir rigorosamente os padrões orientados a objetos abaixo:

#### 1. Frontend (JavaScript ES Modules — `web/js/`)

- **Orientação a Objetos obrigatória:** Cada novo sistema ou módulo deve ser implementado como uma classe dedicada com construtor e métodos (`ClimateSystem`, `EcologyManager`, `MeteorSystem`, `SimulationEngine`, etc.). Evite funções soltas no escopo global ou de módulo.
- **Comportamento nas entidades:** Regras e comportamentos de cada organismo pertencem a métodos de instância na respectiva classe de entidade (`Entity`, `Organism`, `Animal`, `Plant`, `Carcass` em `web/js/entities/`).
- **Separação UI/DOM vs. Simulação:** Toda lógica de interface e manipulação de DOM deve ficar encapsulada como métodos estáticos no Controller correspondente (`UIController`, `SimulationController`, `AnimalCreatorController`, `PlantCreatorController`, `WorldCreatorController` em `web/js/controllers/`). **Nunca** manipule o DOM dentro de entidades ou renderizadores de simulação (`Renderer`).
- **Renderização compartilhada:** Utilize métodos estáticos em `MorphologyRenderer` e o singleton `PreviewRenderer.getShared()` (ambos em `web/js/renderer.js`) para qualquer desenho de criaturas/plantas. **Nunca** duplique geometria vetorial entre `web/js/systems/Renderer.js` e as pré-visualizações de UI.
- **Exposição global restrita:** O vínculo com eventos HTML (`window.*`) deve acontecer exclusivamente em `web/js/main.js`. Nunca invoque `window.*` a partir de métodos de classe.
- **Granularidade de arquivos:** Crie um novo arquivo dedicado quando um módulo ultrapassar ~100 linhas; utilitários pequenos devem residir na classe relacionada mais próxima.

#### 2. Backend (Java — `src/com/evolucao/`)

- **Encapsulamento estrito:** Todos os atributos das classes de modelo e motor devem ser `private` ou `protected`, expostos apenas via getters/setters quando necessário. Não utilize campos públicos mutáveis.
- **Domínio vs. Orquestração:** Comportamentos próprios de cada entidade ficam na classe de modelo correspondente (`Entity`, `Organism`, `Animal`, `Plant`, `Carcass`, `GridCell`). Lógicas complexas de orquestração ecológica entre múltiplas entidades ficam como métodos privados auxiliares no `SimulationEngine`.
- **Objetos de valor imutáveis:** Estruturas de transferência/estado como `SimulationEngine.SpeciesInfo` e `Animal.OffspringGenome` devem ser imutáveis (`final`), mantendo sobrecarga de construtores sempre que novos campos forem adicionados para preservar retrocompatibilidade.
- **Serialização isolada:** Toda serialização/desserialização JSON e comunicação WebSocket/HTTP ocorre exclusivamente no `SimulationServer`. Classes de modelo e o `SimulationEngine` não devem conhecer detalhes de transporte ou JSON.

#### 3. Regras Gerais & Paridade

- **Código orientado a dados:** Prefira tabelas, mapas e escalonamento orientado a dados em vez de longas cadeias `if/else` ou `switch` rígidas por tipo.
- **Fluxo limpo:** Prefira *early returns* (retornos antecipados) em vez de blocos condicionais profundamente aninhados.
- **Paridade Frontend ↔ Backend:** Ao adicionar, remover ou alterar qualquer gene, atributo morfológico/metabólico ou regra ecológica, mantenha a paridade entre as implementações em JavaScript (`web/js/`) e Java (`src/com/evolucao/`).
- **Comentários significativos:** Comente o *porquê* (regras de negócio, invariantes matemáticos e decisões não óbvias), nunca o *o quê* o código já expressa claramente.

## Fundamentação matemática

Os mecanismos abaixo traduzem ideias biológicas em regras do simulador. Não se trata de estimação com dados de campo. As nove equações completas e as diferenças de implementação estão no [artigo](DOCUMENTACAO-PROJETO-SIMULACAO-EVOLUCAO.md).

| Mecanismo | Regra ou interpretação | Onde verificar |
|---|---|---|
| **Metabolismo e locomoção** | Custo basal inspirado em Kleiber: $B=0{,}06(M_{\mathrm{kg}}/40)^{0{,}75}$. A locomoção usa $C_{\mathrm{loc}}=0{,}04(v/2)^{1{,}5}$. A estimativa de massa não é idêntica entre linguagens. | [JS](web/js/entities/Animal.js) · [Java](src/com/evolucao/model/Animal.java) |
| **Limitação vegetal** | Entre nitrogênio, disponibilidade hídrica e luz, o menor fator limita o crescimento. A penalização térmica difere entre motores. | [JS](web/js/entities/Plant.js) · [Java](src/com/evolucao/model/Plant.java) |
| **Terreno e clima** | Soma de oitavas de ruído de valores, com regras adicionais de habitabilidade. A temperatura local do JS combina estação, deslocamento global e deslocamento local; não é uma simulação física do clima. | [Geração](web/js/world/WorldGenerator.js) · [Clima](web/js/systems/ClimateSystem.js) |
| **Dinâmica trófica** | Razão de presas por predador, densidade local e disponibilidade de alimento influenciam a reprodução. `preyRefugeScale» reduz a detecção em certas condições de abundância e energia; é inspirado em Holling, não uma reprodução literal de sua curva. | [Animal.js](web/js/entities/Animal.js) |
| **Conectividade e surgimento** | Busca em largura e preferências de distância ajudam a selecionar células candidatas para predadores. Há alternativas quando não se encontra a posição preferida. | [WorldGenerator.js](web/js/world/WorldGenerator.js) |
| **Camuflagem e idade** | Similaridade angular de cor reduz alcance efetivo de detecção; estágios de vida alteram estados e custos do organismo. | [Animal.js](web/js/entities/Animal.js) |
| **Divergência de linhagens** | Distância genética em escala normalizada, $d_G=\sqrt{\frac{1}{k}\sum_{i=1}^{k}(\tilde g_{A,i}-\tilde g_{B,i})^2}$. O limiar $0{,}28$ é parte da regra do JS, não a única condição de classificação; o código inclui aumento saltacional de traços e sinais de nicho. | [Genome.js](web/js/core/Genome.js) · [SimulationEngine.js](web/js/SimulationEngine.js) |
| **Matéria e perturbações** | Consumo, carcaças, decomposição e dispersão de sementes afetam a dinâmica local. O meteoro também pode reduzir temporariamente a luz. | [EcologyManager.js](web/js/systems/EcologyManager.js) · [MeteorSystem.js](web/js/systems/MeteorSystem.js) |

## Interface e observabilidade

| Área | O que permite fazer |
|---|---|
| Início | Acessar os criadores e a configuração da simulação. |
| Espécies animais | Ajustar traços e editar componentes visuais. |
| Espécies vegetais | Configurar traços e aparência do organismo vegetal. |
| Mundo | Escolher bioma, grade, espécies, quantidades e parâmetros ambientais. |
| Simulação | Observar Canvas, velocidade, clima, lentes, censo e inspetor de indivíduos. |
| Console | Acompanhar indicadores de diagnóstico e acionar configurações prontas. |

- **Customização:** 14 parâmetros genéticos animais são representados por 16 controles: o gene de dieta é exposto em três campos acoplados (carne, vegetal e carcaça). Há oito controles genéticos vegetais. O `MiniPaint» oferece cinco componentes desenháveis por organismo.
- **Modais:** `paint-modal» (MiniPaint), `extinction-modal» (ações após extinção) e `analytics-modal» (gráficos e filogenia).
- **Lentes:** normal, temperatura (tabela de cores com 256 níveis) e nutrientes. O **Inspetor** mostra o estado de um organismo selecionado.
- **Console:** `SystemConsoleManager» e seus cartões agregam sinais para o diagnóstico, com atualização periódica de 100 ticks para os diagnósticos discutidos no artigo. A árvore filogenética mostra os registros da sessão; ela não é, sozinha, evidência de especiação.
- **Presets:** `sustainable», `eco-longevity», `accelerated-evolution», `hardcore» e `emergency-rescue». O modo econômico/longevo altera, entre outros parâmetros, reprodução, longevidade e metabolismo; é uma condição experimental diferente, não apenas uma mudança visual.

## Protocolo de validação

As contagens abaixo são as **solicitadas** em [`test-species.json»](web/data/test-species.json). O gerador pode produzir uma quantidade efetiva de plantas diferente. Os nomes dos perfis C e D são históricos: o código não impõe cortes universais em 460 ou 510 animais.

| Perfil | Descrição do arquivo | Coelhos | Lobos | Total de animais | Capim |
|---|---|---:|---:|---:|---:|
| A | População inicial equilibrada | 77 | 23 | 100 (16,7%) | 110 |
| B | População intermediária | 308 | 92 | 400 (66,7%) | 250 |
| C | Redução gradual da reprodução | 354 | 106 | 460 (76,7%) | 280 |
| D | Limite de bloqueio reprodutivo | 393 | 117 | 510 (85,0%) | 310 |
| E | Proximidade do limite absoluto | 454 | 136 | 590 (98,3%) | 360 |

Percentuais relativos a `HARD_CRASH_FAILSAFE = 600». No ciclo JS, essa constante limita **a admissão de novos animais nas vagas disponíveis**; não demonstra que todo caminho de criação, importação ou configuração esteja sujeito ao mesmo teto.

### Ensaio exploratório já realizado

Uma sessão nova por perfil, sem semente controlada, em Chromium 158, numa grade temperada de 25 × 38 e com estações de 120 ticks. Após aplicar o perfil pela lógica da interface, executaram-se 100 atualizações, do tick 1 ao 101, com o laço automático pausado.

| Perfil | Animais / plantas no tick 1 | Animais / plantas no tick 101 | Máximo de animais no intervalo |
|---|---:|---:|---:|
| A | 100 / 102 | 189 / 179 | 189 |
| B | 400 / 218 | 600 / 333 | 600 |
| C | 460 / 244 | 600 / 324 | 600 |
| D | 510 / 260 | 600 / 355 | 600 |
| E | 590 / 301 | 600 / 429 | 600 |

Houve diagnóstico nos cinco perfis. Não foram observados erros de página nem valores não finitos em posição e energia **nos campos acompanhados**. O teste não mediu FPS, não foi executado no motor Java e não demonstra estabilidade ecológica. O [registro do ensaio](dados/ensaio-funcional.json) acompanha o artigo.

### Avaliação proposta

1. Fixar revisão, navegador, dimensões, bioma, preset, configuração de autoequilíbrio e critério de semente.
2. Rodar **10 repetições por condição**, com horizonte proposto de **2.000 ticks**. Registrar contagens efetivas, abundância por espécie, nascimentos, mortes e tempo até extinção ou primeira saturação.
3. Separar duração de `updateTick()» dos intervalos entre quadros; relatar o ambiente de execução, a distribuição dos tempos e os percentis.
4. Comparar condições com e sem mudanças de preset isolando a variável de interesse. Executar um teste separado para o estado Java e só então confrontar saídas comparáveis.

## Ambiente, compilação e execução

**Pré-requisitos:** JDK **17** como referência de reprodução e navegador moderno com ES Modules e Canvas 2D. A execução padrão não usa Maven, Gradle, Node ou Python. Os comandos abaixo devem ser executados na **raiz do projeto**.

Para reproduzir exatamente o recorte, sem alterar uma cópia que você já usa:

```bash
git clone https://github.com/4zevil/do-the-evolution.git
cd do-the-evolution
git checkout --detach 23545304407f7594a28eb3475dab21b75b06f7a3
```

**Windows · PowerShell**

```powershell
New-Item -ItemType Directory -Path build-java -Force | Out-Null
$fontes = Get-ChildItem -Path src -Recurse -Filter *.java | ForEach-Object { $_.FullName }
javac -encoding UTF-8 -d build-java $fontes
java -cp build-java com.evolucao.server.SimulationServer
```

**Linux · macOS**

```bash
mkdir -p build-java
find src -name '*.java' -print0 | xargs -0 javac -encoding UTF-8 -d build-java
java -cp build-java com.evolucao.server.SimulationServer
```

Os comandos recompilam para `build-java/» para não depender das classes versionadas em `bin/». Com o servidor em execução:

1. Abra **[http://localhost:8080/](http://localhost:8080/)**.
2. Entre na configuração do mundo, selecione um perfil ou defina suas espécies e inicie a simulação.
3. Use **Ctrl+C** no terminal para encerrar o servidor.

> [!TIP]
> Abra a interface pelo servidor HTTP, não como `file://»: o navegador pode bloquear a carga de módulos nessa origem. O argumento `--autostart» inicia o ciclo **do motor Java**; ele não aciona o botão de iniciar da simulação no navegador.

### Consultas ao motor Java

| Método e endereço | Finalidade |
|---|---|
| `GET /api/state» | Consultar um snapshot com estado global, espécies e entidades. |
| `GET /api/grid» | Consultar a grade do mundo Java. |
| `GET /api/entity?id=…» ou `GET /api/entity/{id}» | Consultar uma entidade pelo identificador disponível no estado. |
| `POST /api/tick» | Avançar um tick no estado Java. |
| `POST /api/control» | Controlar execução ou aplicar uma ação, como `play», `pause», `speed», `reset», `meteor» ou `climate». |
| `ws://localhost:8080/ws» | Conectar um cliente WebSocket separado. Recebe snapshot inicial e pode enviar `ping», `sync», `grid», `inspect», `tick» ou controles. |

Para uma checagem rápida, abra `http://localhost:8080/api/state» no navegador. A resposta é **do Java**, não das populações que você criou na tela. Use o servidor para teste local; este README não propõe publicar a interface de controle do motor na internet.

## Estrutura do repositório

```text
do-the-evolution/
├── README.md
├── DOCUMENTACAO-PROJETO-SIMULACAO-EVOLUCAO.md  # adicionar com o pacote do artigo
├── figuras-evosim/                           # acompanha o artigo
├── dados/                                    # registro do ensaio; acompanha o artigo
├── init.txt
├── bin/                                      # .class versionados na revisão
├── src/com/evolucao/
│   ├── engine/                               # SimulationEngine.java
│   ├── model/                                # Animal, Plant, Carcass, GridCell e tipos associados
│   └── server/                               # SimulationServer.java
└── web/
    ├── index.html
    ├── css/style.css
    ├── data/test-species.json
    └── js/
        ├── main.js
        ├── SimulationEngine.js
        ├── renderer.js
        ├── paint.js
        ├── console.js
        ├── analytics.js
        ├── controllers/
        ├── core/
        ├── entities/
        ├── systems/
        └── world/
```

A auditoria encontrou dez fontes Java sob `src/» e 25 módulos ou scripts JavaScript sob `web/js/». A pasta `build-java/» é criada pelos comandos locais e não integra o recorte.

## Limitações e trabalhos futuros

**Limitações verificadas**

- **Custo por tick.** Uma aproximação para os termos dominantes do caminho de atualização JS é $O(R\cdot C + A^2 + A\cdot P + A\cdot K)$, com $R,C$ dimensões da grade e $A,P,K$ números de animais, plantas e carcaças. A expressão não é um benchmark nem cobre todo o trabalho de renderização.
- **Renderização.** O cache de terreno evita redesenhar o mapa em situações em que a assinatura não muda, mas a verificação dessa assinatura ainda percorre a grade. Isso não torna o custo total do quadro $O(1)$.
- **Paridade parcial.** As versões diferem na massa estimada, na tolerância térmica e no crescimento vegetal, entre outras regras. Não há evidência de equivalência numérica nem teste comparativo completo.
- **Persistência e escala.** O salvamento local não sincroniza o estado entre navegadores ou motores. O ensaio de 100 ticks não caracteriza capacidade máxima, fluidez ou sobrevivência de longo prazo.

**Próximas investigações**

1. Testar índice espacial para reduzir buscas repetidas e medir a diferença com a mesma carga.
2. Automatizar testes determinísticos para componentes equivalentes do Java e do JS.
3. Exportar séries temporais para análise de populações, recursos, linhagens e desempenho.
4. Experimentar um cliente de observação Java via WebSocket, com modo explícito que não confunda o estado remoto com o motor local.

## Autoria e referências

**Autores:** João Luís Aragão Rocha e Gabriel Lira Figueira.  
**Professor:** Walisson de Jesus Souza.  
**Universidade Tiradentes (UNIT)** · Ciência da Computação · Projeto de Programação (GP0029VNO04C) · 2026.

- **Implementação:** [código-fonte na revisão auditada](https://github.com/4zevil/do-the-evolution/tree/23545304407f7594a28eb3475dab21b75b06f7a3).
- **Modelos baseados em agentes:** Grimm et al. (2020), [protocolo ODD](https://doi.org/10.18564/jasss.4259).
- **Metabolismo:** Kleiber (1932), [Body size and metabolism](https://doi.org/10.3733/hilg.v06n11p315).
- **Predação:** Holling (1959), [Some characteristics of simple types of predation and parasitism](https://doi.org/10.4039/Ent91385-7); Lotka (1927), [Fluctuations in the abundance of a species considered mathematically](https://doi.org/10.1038/119012a0).
- **Solo e recursos:** Liebig (1840), [Organic chemistry in its applications to agriculture and physiology](https://wellcomecollection.org/works/ar8m6kq3).
- **Terreno procedural:** Mandelbrot e Van Ness (1968), [Fractional Brownian motions, fractional noises and applications](https://doi.org/10.1137/1010093), como referência conceitual, não uma descrição exata do gerador.
- **Transporte:** Fette e Melnikov (2011), [RFC 6455 · The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455).
- **Interface:** WHATWG, [HTML Living Standard · The Canvas Element](https://html.spec.whatwg.org/multipage/canvas.html#the-canvas-element).

A bibliografia expandida, a descrição das equações e as ameaças à validade estão no [artigo técnico](DOCUMENTACAO-PROJETO-SIMULACAO-EVOLUCAO.md).
