# 🧬 Simulador de Ecossistema e Evolução Natural

> Uma simulação interativa de vida artificial onde criaturas, vegetais e parasitas evoluem sob rigorosos custos energéticos, seleção natural, seleção sexual e adaptação climática em um ecossistema com estações do ano e solos dinâmicos.

---

## 📌 Documentos do Projeto

O projeto possui duas documentações complementares salvas neste repositório:

1. **[Especificação Técnica Completa](DOCUMENTACAO-PROJETO-SIMULACAO-EVOLUCAO.md)**: Documento técnico e formal com todos os modelos matemáticos, fórmulas metabólicas, tabela de biomas e regras detalhadas para entrega acadêmica.
2. **[Documento Vivo de Brainstorm](projeto-simulacao-evolucao.md)**: Histórico de todas as 26 decisões aprovadas e 18 alternativas descartadas durante o processo de design.

---

## 🏗️ Arquitetura do Sistema

O projeto é dividido em uma arquitetura **Cliente-Servidor (Java + Web Canvas)**:

```mermaid
graph TD
    subgraph Backend ["Backend (Java)"]
        A[Grid 2D de Células & Biomas] --> B[Dinâmica do Solo & 4 Estações]
        B --> C[Plantas com Trade-offs Energéticos]
        C --> D[Animais & Metabolismo Dinâmico]
        D --> E[Parasitas Ativos & Carcaças]
        E --> F[Herança Genética, Seleção Sexual & Especiação]
        F --> G[Modo Salto de Gerações em Lote]
    end

    subgraph Frontend ["Frontend (HTML5 / Canvas / JS)"]
        H[Renderização 2D em Canvas]
        I[Sprites Compostos Modulares em PNG & Importação]
        J[Teia Alimentar Dinâmica]
        K[Árvore Filogenética em Modal]
        L[Gráficos de População e Genes]
        M[Painel de Controle: 1x a 10x]
    end

    Backend -->|Streaming JSON / WebSocket| Frontend
```

- **Backend (Java):** Responsável por toda a matemática pesada, geração de mapas, ciclo das 4 estações, simulação física e avanço de gerações em lote.
- **Frontend (Web/Canvas):** Interface visual fluida no navegador, com controles de tempo, sprites compostos em camadas (com suporte a importação de imagens customizadas) e painéis científicos modais.

---

## 📐 Regras e Padrões de Arquitetura (POO)

Para manter o código consistente, modular e escalável, **toda nova funcionalidade ou alteração** deve seguir rigorosamente os padrões orientados a objetos abaixo:

### 1. Frontend (JavaScript ES Modules — `web/js/`)

- **Orientação a Objetos obrigatória:** Cada novo sistema ou módulo deve ser implementado como uma classe dedicada com construtor e métodos (`ClimateSystem`, `EcologyManager`, `MeteorSystem`, `SimulationEngine`, etc.). Evite funções soltas no escopo global ou de módulo.
- **Comportamento nas entidades:** Regras e comportamentos de cada organismo pertencem a métodos de instância na respectiva classe de entidade (`Entity`, `Organism`, `Animal`, `Plant`, `Carcass` em `web/js/entities/`).
- **Separação UI/DOM vs. Simulação:** Toda lógica de interface e manipulação de DOM deve ficar encapsulada como métodos estáticos no Controller correspondente (`UIController`, `SimulationController`, `AnimalCreatorController`, `PlantCreatorController`, `WorldCreatorController` em `web/js/controllers/`). **Nunca** manipule o DOM dentro de entidades ou renderizadores de simulação (`Renderer`).
- **Renderização compartilhada:** Utilize métodos estáticos em `MorphologyRenderer` e o singleton `PreviewRenderer.getShared()` (ambos em `web/js/renderer.js`) para qualquer desenho de criaturas/plantas. **Nunca** duplique geometria vetorial entre `web/js/systems/Renderer.js` e as pré-visualizações de UI.
- **Exposição global restrita:** O vínculo com eventos HTML (`window.*`) deve acontecer exclusivamente em `web/js/main.js`. Nunca invoque `window.*` a partir de métodos de classe.
- **Granularidade de arquivos:** Crie um novo arquivo dedicado quando um módulo ultrapassar ~100 linhas; utilitários pequenos devem residir na classe relacionada mais próxima.

### 2. Backend (Java — `src/com/evolucao/`)

- **Encapsulamento estrito:** Todos os atributos das classes de modelo e motor devem ser `private` ou `protected`, expostos apenas via getters/setters quando necessário. Não utilize campos públicos mutáveis.
- **Domínio vs. Orquestração:** Comportamentos próprios de cada entidade ficam na classe de modelo correspondente (`Entity`, `Organism`, `Animal`, `Plant`, `Carcass`, `GridCell`). Lógicas complexas de orquestração ecológica entre múltiplas entidades ficam como métodos privados auxiliares no `SimulationEngine`.
- **Objetos de valor imutáveis:** Estruturas de transferência/estado como `SimulationEngine.SpeciesInfo` e `Animal.OffspringGenome` devem ser imutáveis (`final`), mantendo sobrecarga de construtores sempre que novos campos forem adicionados para preservar retrocompatibilidade.
- **Serialização isolada:** Toda serialização/desserialização JSON e comunicação WebSocket/HTTP ocorre exclusivamente no `SimulationServer`. Classes de modelo e o `SimulationEngine` não devem conhecer detalhes de transporte ou JSON.

### 3. Regras Gerais & Paridade

- **Código orientado a dados:** Prefira tabelas, mapas e escalonamento orientado a dados em vez de longas cadeias `if/else` ou `switch` rígidas por tipo.
- **Fluxo limpo:** Prefira *early returns* (retornos antecipados) em vez de blocos condicionais profundamente aninhados.
- **Paridade Frontend ↔ Backend:** Ao adicionar, remover ou alterar qualquer gene, atributo morfológico/metabólico ou regra ecológica, mantenha a paridade entre as implementações em JavaScript (`web/js/`) e Java (`src/com/evolucao/`).
- **Comentários significativos:** Comente o *porquê* (regras de negócio, invariantes matemáticos e decisões não óbvias), nunca o *o quê* o código já expressa claramente.
