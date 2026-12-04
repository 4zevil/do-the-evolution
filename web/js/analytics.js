// ====================================================
//  ANALYTICS.JS — Gráficos Ecológicos & Árvore Filogenética
//  Com pan/arraste temporal completo, filtro de espécies e árvores de animais + plantas
// ====================================================

class AnalyticsModal {
  constructor() {
    this.modal = null;
    this.canvas = null;
    this.ctx = null;
    this.currentTab = 'phylo'; // 'phylo', 'pop', 'genes'
    this.selectedGeneSpecies = null;

    // Filtro de espécies para o gráfico populacional (Set de nomes; null = todas)
    this.visibleSpecies = null;

    // Filtro e visual da Árvore Filogenética
    this.phyloFilter = 'all'; // 'all', 'animal', 'plant'
    this.largeNames = false;
    this.phyloPanX = 0;
    this.phyloPanY = 0;
    this.phyloZoom = 1.0;

    // Janela temporal para gráficos ('pop' e 'genes')
    this.chartStartIdx = 0;
    this.chartWindowCount = 0; // 0 = mostra todo o histórico disponível
    this.followLive = true;

    // Estado de interação do mouse (arrastar & hover)
    this._isDragging = false;
    this._dragLastX = 0;
    this._dragLastY = 0;
    this._hoverX = null;
    this._hoverY = null;
    this._eventsBound = false;
  }

  init() {
    this.modal = document.getElementById('analytics-modal');
    this.canvas = document.getElementById('analytics-canvas');
    if (this.canvas) {
      this.ctx = this.canvas.getContext('2d');
      this._bindCanvasEvents();
    }
  }

  _bindCanvasEvents() {
    if (this._eventsBound || !this.canvas) return;
    this._eventsBound = true;

    this.canvas.addEventListener('mousedown', (e) => {
      this._isDragging = true;
      this._dragLastX = e.clientX;
      this._dragLastY = e.clientY;
      this.canvas.style.cursor = 'grabbing';
    });

    window.addEventListener('mouseup', () => {
      if (this._isDragging) {
        this._isDragging = false;
        if (this.canvas) this.canvas.style.cursor = 'grab';
      }
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / Math.max(1, rect.width);
      const scaleY = this.canvas.height / Math.max(1, rect.height);
      this._hoverX = (e.clientX - rect.left) * scaleX;
      this._hoverY = (e.clientY - rect.top) * scaleY;

      if (this._isDragging) {
        const dx = (e.clientX - this._dragLastX) * scaleX;
        const dy = (e.clientY - this._dragLastY) * scaleY;
        this._dragLastX = e.clientX;
        this._dragLastY = e.clientY;

        if (this.currentTab === 'phylo') {
          this.phyloPanX += dx;
          this.phyloPanY += dy;
          this.render();
        } else {
          this._panChartByPixels(dx);
        }
      } else if (this.currentTab !== 'phylo') {
        this.render();
      }
    });

    this.canvas.addEventListener('mouseleave', () => {
      this._hoverX = null;
      this._hoverY = null;
      if (this.currentTab !== 'phylo') this.render();
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.currentTab === 'phylo') {
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        this.phyloZoom = Math.max(0.45, Math.min(2.6, this.phyloZoom * factor));
        this.render();
      } else {
        if (e.deltaY < 0) this.zoomIn();
        else this.zoomOut();
      }
    }, { passive: false });
  }

  _panChartByPixels(dx) {
    const history = (typeof engine !== 'undefined' && engine?.history) ? engine.history : [];
    const total = history.length;
    if (total < 2) return;

    const plotW = this.canvas.width - 60 - 160;
    const winCount = this._getEffectiveWindowCount(total);
    if (winCount >= total) return;

    const idxDelta = Math.round((-dx / Math.max(1, plotW)) * winCount);
    if (idxDelta === 0) return;

    const maxStart = Math.max(0, total - winCount);
    this.chartStartIdx = Math.max(0, Math.min(maxStart, this.chartStartIdx + idxDelta));
    this.followLive = this.chartStartIdx >= maxStart;
    this.render();
  }

  _getEffectiveWindowCount(total) {
    if (total <= 1) return total;
    if (!this.chartWindowCount || this.chartWindowCount >= total) return total;
    return Math.max(10, Math.min(total, this.chartWindowCount));
  }

  panToStart() {
    const history = (typeof engine !== 'undefined' && engine?.history) ? engine.history : [];
    if (history.length < 2) return;
    if (!this.chartWindowCount || this.chartWindowCount >= history.length) {
      this.chartWindowCount = Math.max(20, Math.floor(history.length * 0.5));
    }
    this.chartStartIdx = 0;
    this.followLive = false;
    this.render();
  }

  panToEnd() {
    const history = (typeof engine !== 'undefined' && engine?.history) ? engine.history : [];
    const total = history.length;
    const winCount = this._getEffectiveWindowCount(total);
    this.chartStartIdx = Math.max(0, total - winCount);
    this.followLive = true;
    this.render();
  }

  zoomIn() {
    const history = (typeof engine !== 'undefined' && engine?.history) ? engine.history : [];
    const total = history.length;
    if (total <= 12) return;
    const curWin = this._getEffectiveWindowCount(total);
    const nextWin = Math.max(12, Math.round(curWin * 0.7));
    const center = this.chartStartIdx + curWin / 2;
    this.chartWindowCount = nextWin;
    const maxStart = Math.max(0, total - nextWin);
    this.chartStartIdx = this.followLive
      ? maxStart
      : Math.max(0, Math.min(maxStart, Math.round(center - nextWin / 2)));
    this.render();
  }

  zoomOut() {
    const history = (typeof engine !== 'undefined' && engine?.history) ? engine.history : [];
    const total = history.length;
    if (total < 2) return;
    const curWin = this._getEffectiveWindowCount(total);
    const nextWin = Math.round(curWin * 1.4);
    if (nextWin >= total) {
      this.chartWindowCount = 0;
      this.chartStartIdx = 0;
      this.followLive = true;
    } else {
      const center = this.chartStartIdx + curWin / 2;
      this.chartWindowCount = nextWin;
      const maxStart = Math.max(0, total - nextWin);
      this.chartStartIdx = this.followLive
        ? maxStart
        : Math.max(0, Math.min(maxStart, Math.round(center - nextWin / 2)));
    }
    this.render();
  }

  onTimelineSlider(val) {
    const history = (typeof engine !== 'undefined' && engine?.history) ? engine.history : [];
    const total = history.length;
    if (total < 2) return;
    const winCount = this._getEffectiveWindowCount(total);
    if (winCount >= total) {
      // Se estiver em zoom 100%, dá zoom automático para 40% para permitir arrastar pela linha do tempo
      this.chartWindowCount = Math.max(15, Math.floor(total * 0.4));
    }
    const effWin = this._getEffectiveWindowCount(total);
    const maxStart = Math.max(0, total - effWin);
    const pct = Math.max(0, Math.min(100, parseFloat(val) || 0)) / 100;
    this.chartStartIdx = Math.round(pct * maxStart);
    this.followLive = this.chartStartIdx >= maxStart;
    this.render();
  }

  _updateTimelineUI(history, startIdx, endIdx) {
    const bar = document.getElementById('analytics-timeline-bar');
    const slider = document.getElementById('analytics-time-slider');
    const label = document.getElementById('analytics-time-range-label');
    if (!bar) return;

    if (this.currentTab === 'phylo') {
      bar.style.display = 'none';
      return;
    }
    bar.style.display = 'flex';

    const total = history.length;
    if (total < 2) {
      if (slider) slider.value = 100;
      if (label) label.textContent = 'Sem dados ainda';
      return;
    }

    const winCount = endIdx - startIdx + 1;
    const maxStart = Math.max(1, total - winCount);
    if (slider) {
      slider.value = winCount >= total ? 100 : Math.round((startIdx / maxStart) * 100);
    }
    const t0 = history[startIdx]?.tick ?? 0;
    const t1 = history[endIdx]?.tick ?? 0;
    if (label) {
      label.textContent = `Ticks: ${t0} — ${t1}`;
    }
  }

  open(tab = 'phylo') {
    if (!this.modal) this.init();
    this.currentTab = tab;
    this.modal.style.display = 'flex';
    this.switchTab(tab);
  }

  close() {
    if (this.modal) this.modal.style.display = 'none';
  }

  switchTab(tab) {
    this.currentTab = tab;
    document.querySelectorAll('.analytics-tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    const phyloControls = document.getElementById('analytics-phylo-controls');
    if (phyloControls) {
      phyloControls.style.display = tab === 'phylo' ? 'flex' : 'none';
    }

    const selectorWrap = document.getElementById('analytics-gene-selector-wrap');
    if (selectorWrap) {
      selectorWrap.style.display = tab === 'genes' ? 'flex' : 'none';
      if (tab === 'genes') this.populateGeneSpeciesSelect();
    }

    const filterBar = document.getElementById('analytics-species-filter-bar');
    if (filterBar) {
      filterBar.style.display = tab === 'pop' ? 'flex' : 'none';
      if (tab === 'pop') this.populateSpeciesFilterBar();
    }

    this.render();
  }

  onPhyloFilterChange(val) {
    this.phyloFilter = val || 'all';
    this.render();
  }

  toggleLargeNames() {
    this.largeNames = !this.largeNames;
    const btn = document.getElementById('btn-phylo-large-names');
    if (btn) btn.classList.toggle('active', this.largeNames);
    this.render();
  }

  resetView() {
    this.phyloPanX = 0;
    this.phyloPanY = 0;
    this.phyloZoom = 1.0;
    this.render();
  }

  populateSpeciesFilterBar() {
    const bar = document.getElementById('analytics-species-filter-bar');
    if (!bar || typeof engine === 'undefined' || !engine) return;

    const catalog = engine.speciesCatalog || [];
    if (this.visibleSpecies === null) {
      this.visibleSpecies = new Set(catalog.map(s => s.name));
    } else {
      // Adiciona automaticamente novas espécies surgidas por especiação se já havia seleção ativa
      catalog.forEach(s => {
        if (!this._knownFilterSpecies) this._knownFilterSpecies = new Set();
        if (!this._knownFilterSpecies.has(s.name)) {
          this.visibleSpecies.add(s.name);
        }
      });
    }
    this._knownFilterSpecies = new Set(catalog.map(s => s.name));

    bar.innerHTML = '';

    const makeQuickBtn = (text, onClick) => {
      const b = document.createElement('button');
      b.className = 'btn btn-secondary btn-sm';
      b.style.padding = '2px 8px';
      b.style.fontSize = '10px';
      b.textContent = text;
      b.onclick = onClick;
      return b;
    };

    bar.appendChild(makeQuickBtn('Todas', () => {
      this.visibleSpecies = new Set((engine.speciesCatalog || []).map(s => s.name));
      this.populateSpeciesFilterBar();
      this.render();
    }));
    bar.appendChild(makeQuickBtn('🦊 Animais', () => {
      this.visibleSpecies = new Set((engine.speciesCatalog || []).filter(s => s.type === 'animal').map(s => s.name));
      this.populateSpeciesFilterBar();
      this.render();
    }));
    bar.appendChild(makeQuickBtn('🌿 Plantas', () => {
      this.visibleSpecies = new Set((engine.speciesCatalog || []).filter(s => s.type === 'plant').map(s => s.name));
      this.populateSpeciesFilterBar();
      this.render();
    }));
    bar.appendChild(makeQuickBtn('Limpar', () => {
      this.visibleSpecies = new Set();
      this.populateSpeciesFilterBar();
      this.render();
    }));

    const sep = document.createElement('span');
    sep.style.cssText = 'width:1px;height:16px;background:var(--border);margin:0 4px;';
    bar.appendChild(sep);

    catalog.forEach(sp => {
      const active = this.visibleSpecies.has(sp.name);
      const pill = document.createElement('label');
      pill.style.cssText = `
        display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:12px;
        font-size:11px;cursor:pointer;user-select:none;transition:all .15s;
        border:1px solid ${active ? sp.color : 'var(--border)'};
        background:${active ? 'rgba(255,255,255,0.08)' : 'transparent'};
        color:${active ? '#e6edf3' : 'var(--text-dim)'};
        opacity:${active ? '1' : '0.6'};
      `;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = active;
      cb.style.display = 'none';
      cb.onchange = () => {
        if (cb.checked) this.visibleSpecies.add(sp.name);
        else this.visibleSpecies.delete(sp.name);
        this.populateSpeciesFilterBar();
        this.render();
      };
      const dot = document.createElement('span');
      dot.style.cssText = `width:8px;height:8px;border-radius:50%;background:${sp.color};display:inline-block;`;
      const txt = document.createElement('span');
      txt.textContent = `${sp.type === 'plant' ? '🌿' : '🦊'} ${sp.name}`;
      pill.appendChild(cb);
      pill.appendChild(dot);
      pill.appendChild(txt);
      bar.appendChild(pill);
    });
  }

  populateGeneSpeciesSelect() {
    const sel = document.getElementById('analytics-gene-species-select');
    if (!sel || typeof engine === 'undefined' || !engine) return;

    sel.innerHTML = '';
    const allSpecies = engine.speciesCatalog || [];

    allSpecies.forEach(sp => {
      const opt = document.createElement('option');
      opt.value = sp.name;
      opt.textContent = `${sp.type === 'plant' ? '🌿' : '🦊'} ${sp.name}`;
      sel.appendChild(opt);
    });

    const exists = allSpecies.some(a => a.name === this.selectedGeneSpecies);
    if ((!this.selectedGeneSpecies || !exists) && allSpecies.length > 0) {
      this.selectedGeneSpecies = allSpecies[0].name;
    }
    sel.value = this.selectedGeneSpecies || '';
  }

  onGeneSpeciesChange(val) {
    this.selectedGeneSpecies = val;
    this.render();
  }

  render() {
    if (!this.canvas || !this.ctx) return;
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.clearRect(0, 0, W, H);

    // Fundo quadriculado de laboratório
    ctx.fillStyle = '#0a0e14';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#161f2c';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    if (this.currentTab === 'phylo') {
      this._updateTimelineUI([], 0, 0);
      this.renderPhylogeneticTree();
    } else if (this.currentTab === 'pop') {
      this.renderPopulationChart();
    } else if (this.currentTab === 'genes') {
      this.renderGeneTrajectoryChart();
    }
    ctx.restore();
  }

  // ── 1. RENDERIZADOR DA ÁRVORE FILOGENÉTICA (ANIMAIS + PLANTAS) ──
  renderPhylogeneticTree() {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;

    const catalog = (typeof engine !== 'undefined' && engine?.speciesCatalog) ? engine.speciesCatalog : [];
    if (catalog.length === 0) {
      ctx.save();
      ctx.fillStyle = '#8b949e';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Nenhuma espécie registrada ainda.', W / 2, H / 2);
      ctx.restore();
      return;
    }

    // Contagem de indivíduos vivos atuais (Animais + Plantas)
    const aliveCounts = {};
    (engine.animals || []).forEach(a => {
      const sp = a.speciesName || a.name;
      aliveCounts[sp] = (aliveCounts[sp] || 0) + 1;
    });
    (engine.plants || []).forEach(p => {
      const sp = p.name || p.speciesName;
      aliveCounts[sp] = (aliveCounts[sp] || 0) + 1;
    });

    const filtered = catalog.filter(s => {
      if (this.phyloFilter === 'animal') return s.type === 'animal';
      if (this.phyloFilter === 'plant') return s.type === 'plant';
      return true;
    });

    if (filtered.length === 0) {
      ctx.save();
      ctx.fillStyle = '#8b949e';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Nenhuma espécie encontrada para este filtro.', W / 2, H / 2);
      ctx.restore();
      return;
    }

    const nameFontSize = this.largeNames ? 15 : 13;
    const metaFontSize = this.largeNames ? 11 : 10;
    const traitFontSize = this.largeNames ? 11 : 10;
    const circleR = 7;
    const circleGap = 8;
    const padX = 14;
    const padY = 8;
    const lineGap = 5;
    const boxH = padY * 2 + nameFontSize + lineGap + metaFontSize;

    const nodeMap = new Map();
    filtered.forEach(sp => {
      const alive = aliveCounts[sp.name] || 0;
      const isExtinct = alive === 0;
      const icon = sp.type === 'plant' ? '🌿 ' : '🦊 ';
      const displayName = icon + sp.name;
      const statusText = isExtinct ? '✖ Extinta' : `● ${alive} vivos`;
      const metaText = `[G${sp.originGeneration ?? sp.generation ?? 1}] ${statusText}`;
      const traitText = sp.divergentTrait ? `+${sp.divergentTrait}` : '';

      ctx.font = `bold ${nameFontSize}px sans-serif`;
      const nameW = ctx.measureText(displayName).width;
      ctx.font = `${metaFontSize}px monospace`;
      const metaW = ctx.measureText(metaText).width;
      ctx.font = `bold ${traitFontSize}px monospace`;
      const traitW = traitText ? ctx.measureText(traitText).width : 0;

      const boxW = Math.ceil(Math.max(nameW, metaW)) + padX * 2 + 4;

      nodeMap.set(sp.name, {
        ...sp,
        children: [],
        alive,
        isExtinct,
        displayName,
        metaText,
        traitText,
        traitW,
        boxW,
        boxH,
        depth: 0
      });
    });

    const animalRoots = [];
    const plantRoots = [];
    filtered.forEach(sp => {
      const node = nodeMap.get(sp.name);
      if (sp.ancestor && nodeMap.has(sp.ancestor)) {
        nodeMap.get(sp.ancestor).children.push(node);
      } else if (sp.type === 'plant') {
        plantRoots.push(node);
      } else {
        animalRoots.push(node);
      }
    });

    // Atribui profundidade e calcula largura dinâmica por coluna para nunca sobrepor balões horizontalmente
    const maxBoxSpanByDepth = [];
    const maxTraitByDepth = [];
    function assignDepth(node, depth) {
      node.depth = depth;
      const span = circleR + circleGap + node.boxW;
      maxBoxSpanByDepth[depth] = Math.max(maxBoxSpanByDepth[depth] || 0, span);
      if (depth > 0 && node.traitW > 0) {
        maxTraitByDepth[depth - 1] = Math.max(maxTraitByDepth[depth - 1] || 0, node.traitW);
      }
      node.children.forEach(c => assignDepth(c, depth + 1));
    }
    animalRoots.forEach(r => assignDepth(r, 0));
    plantRoots.forEach(r => assignDepth(r, 0));

    const startX = 42;
    const colX = [startX];
    for (let d = 0; d < maxBoxSpanByDepth.length; d++) {
      const traitSpace = maxTraitByDepth[d] ? maxTraitByDepth[d] + 34 : 0;
      const branchGap = Math.max(this.largeNames ? 76 : 64, traitSpace + 24);
      colX[d + 1] = colX[d] + maxBoxSpanByDepth[d] + branchGap;
    }

    // Espaçamento vertical generoso: sempre maior que boxH para manter balões bem separados
    const minRowGap = this.largeNames ? 26 : 20;
    const rowSpacing = Math.max(
      boxH + minRowGap,
      Math.min(84, (H - 120) / Math.max(1, filtered.length))
    );
    const rootExtraGap = 14;
    let currentY = 64;

    function assignPositions(node) {
      node.x = colX[node.depth];
      node.boxX = node.x + circleR + circleGap;
      node.boxRight = node.boxX + node.boxW;
      if (node.children.length === 0) {
        node.y = currentY;
        currentY += rowSpacing;
      } else {
        node.children.forEach(c => assignPositions(c));
        const firstY = node.children[0].y;
        const lastY = node.children[node.children.length - 1].y;
        node.y = (firstY + lastY) / 2;
      }
    }

    function getTreeBoundsY(roots) {
      let minY = Infinity;
      let maxY = -Infinity;
      function walk(n) {
        minY = Math.min(minY, n.y - n.boxH / 2);
        maxY = Math.max(maxY, n.y + n.boxH / 2);
        n.children.forEach(walk);
      }
      roots.forEach(walk);
      return { minY, maxY };
    }

    animalRoots.forEach((r, idx) => {
      if (idx > 0) currentY += rootExtraGap;
      assignPositions(r);
    });
    const animalBounds = animalRoots.length > 0 ? getTreeBoundsY(animalRoots) : null;

    if (animalRoots.length > 0 && plantRoots.length > 0) {
      currentY += 46; // Espaço divisório amplo entre Reino Animal e Reino Vegetal
    }
    plantRoots.forEach((r, idx) => {
      if (idx > 0) currentY += rootExtraGap;
      assignPositions(r);
    });
    const plantBounds = plantRoots.length > 0 ? getTreeBoundsY(plantRoots) : null;

    let maxTreeRight = W - 20;
    nodeMap.forEach(n => {
      maxTreeRight = Math.max(maxTreeRight, n.boxRight + 24);
    });

    ctx.save();
    ctx.translate(this.phyloPanX, this.phyloPanY);
    ctx.scale(this.phyloZoom, this.phyloZoom);
    ctx.textAlign = 'left';

    // Cabeçalhos de Reino
    if (animalBounds && this.phyloFilter === 'all') {
      ctx.fillStyle = '#58a6ff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textBaseline = 'bottom';
      ctx.fillText('🦊 REINO ANIMAL', 18, animalBounds.minY - 12);
    }
    if (plantBounds && this.phyloFilter === 'all') {
      if (animalBounds) {
        const dividerY = (animalBounds.maxY + plantBounds.minY - 24) / 2;
        ctx.strokeStyle = 'rgba(255,255,255,0.10)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(18, dividerY);
        ctx.lineTo(maxTreeRight, dividerY);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = '#3fb950';
      ctx.font = 'bold 11px sans-serif';
      ctx.textBaseline = 'bottom';
      ctx.fillText('🌿 REINO VEGETAL', 18, plantBounds.minY - 12);
    }

    // Desenha os links ortogonais saindo da borda direita do balão pai até o círculo do filho
    function drawLinks(node) {
      const elbowX = node.boxRight + 18;
      node.children.forEach(child => {
        ctx.save();
        ctx.strokeStyle = child.alive > 0 ? child.color : '#484f58';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(node.boxRight, node.y);
        ctx.lineTo(elbowX, node.y);
        ctx.lineTo(elbowX, child.y);
        ctx.lineTo(child.x - circleR, child.y);
        ctx.stroke();

        if (child.traitText) {
          ctx.fillStyle = '#d2a8ff';
          ctx.font = `bold ${traitFontSize}px monospace`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';
          ctx.fillText(child.traitText, elbowX + 8, child.y - 6);
        }
        ctx.restore();
        drawLinks(child);
      });
    }

    animalRoots.forEach(r => drawLinks(r));
    plantRoots.forEach(r => drawLinks(r));

    // Desenha os nós e placas de identificação com texto centralizado dentro de cada balão
    nodeMap.forEach(node => {
      ctx.save();
      const { isExtinct, displayName, metaText, boxX, boxW } = node;
      const boxY = node.y - boxH / 2;

      // Círculo do Nó
      ctx.fillStyle = isExtinct ? '#21262d' : node.color;
      ctx.strokeStyle = isExtinct ? '#484f58' : '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(node.x, node.y, circleR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Balão de identificação
      ctx.fillStyle = isExtinct ? 'rgba(22, 27, 34, 0.90)' : 'rgba(13, 17, 23, 0.94)';
      ctx.strokeStyle = isExtinct ? 'rgba(139, 148, 158, 0.35)' : node.color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(boxX, boxY, boxW, boxH, 7);
      else ctx.rect(boxX, boxY, boxW, boxH);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      // Nome da Espécie dentro do balão
      ctx.font = `bold ${nameFontSize}px sans-serif`;
      ctx.fillStyle = isExtinct ? '#b1bac4' : '#ffffff';
      ctx.fillText(displayName, boxX + padX, boxY + padY + nameFontSize / 2);

      // Metadados (Geração & População) dentro do balão
      ctx.font = `${metaFontSize}px monospace`;
      ctx.fillStyle = isExtinct ? '#f78166' : node.color;
      ctx.fillText(metaText, boxX + padX, boxY + padY + nameFontSize + lineGap + metaFontSize / 2);

      ctx.restore();
    });

    ctx.restore();

    // Dica de navegação discreta no rodapé
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(139, 148, 158, 0.75)';
    ctx.font = '10px sans-serif';
    ctx.fillText('Arraste para mover a árvore • Roda do mouse para zoom', 14, H - 10);
    ctx.restore();
  }

  // ── 2. RENDERIZADOR DO GRÁFICO POPULACIONAL (LOTKA-VOLTERRA) ──
  renderPopulationChart() {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const history = (typeof engine !== 'undefined' && engine?.history) ? engine.history : [];

    if (history.length < 2) {
      this._updateTimelineUI(history, 0, Math.max(0, history.length - 1));
      ctx.fillStyle = '#8b949e';
      ctx.font = '14px sans-serif';
      ctx.fillText('Coletando dados temporais... aguarde alguns ticks.', W / 2 - 150, H / 2);
      return;
    }

    const total = history.length;
    const winCount = this._getEffectiveWindowCount(total);
    if (this.followLive) {
      this.chartStartIdx = Math.max(0, total - winCount);
    }
    const startIdx = Math.max(0, Math.min(total - winCount, this.chartStartIdx));
    const endIdx = Math.min(total - 1, startIdx + winCount - 1);
    const slice = history.slice(startIdx, endIdx + 1);

    this._updateTimelineUI(history, startIdx, endIdx);

    const catalog = engine.speciesCatalog || [];
    if (this.visibleSpecies === null) {
      this.visibleSpecies = new Set(catalog.map(s => s.name));
    }
    const activeSpecies = catalog.filter(sp => this.visibleSpecies.has(sp.name));

    const padL = 60, padR = 195, padT = 26, padB = 40;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const getCount = (h, sp) => {
      if (sp.type === 'plant') return h.plantSpecies?.[sp.name] ?? h.populations?.[sp.name] ?? 0;
      return h.animalSpecies?.[sp.name] ?? h.populations?.[sp.name] ?? 0;
    };

    // Encontra a população máxima registrada apenas entre espécies visíveis na janela
    let maxVal = 5;
    slice.forEach(h => {
      activeSpecies.forEach(sp => {
        const v = getCount(h, sp);
        if (v > maxVal) maxVal = v;
      });
    });
    maxVal = Math.ceil(maxVal * 1.15);

    // Eixos
    ctx.strokeStyle = '#30363d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT); ctx.lineTo(padL, H - padB); ctx.lineTo(W - padR, H - padB);
    ctx.stroke();

    // Grade Y
    ctx.fillStyle = '#8b949e';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 5; i++) {
      const y = padT + (plotH / 5) * i;
      const val = Math.round(maxVal - (maxVal / 5) * i);
      ctx.fillText(val, padL - 8, y + 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    }

    // Rótulos de Tick no eixo X
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8b949e';
    const xMarks = Math.min(5, slice.length - 1);
    for (let i = 0; i <= xMarks; i++) {
      const sIdx = Math.round((i / Math.max(1, xMarks)) * (slice.length - 1));
      const x = padL + (sIdx / Math.max(1, slice.length - 1)) * plotW;
      ctx.fillText(`t${slice[sIdx].tick}`, x, H - padB + 14);
    }

    if (activeSpecies.length === 0) {
      ctx.fillStyle = '#8b949e';
      ctx.font = '13px sans-serif';
      ctx.fillText('Nenhuma espécie selecionada no filtro acima.', padL + plotW / 2, H / 2);
      return;
    }

    // Curvas por espécie filtrada
    const rightLabels = [];
    activeSpecies.forEach((sp) => {
      ctx.save();
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();

      slice.forEach((h, idx) => {
        const count = getCount(h, sp);
        const x = padL + (idx / Math.max(1, slice.length - 1)) * plotW;
        const y = padT + plotH - (count / maxVal) * plotH;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Coleta rótulo à direita para evitar sobreposição
      const lastCount = getCount(slice[slice.length - 1], sp);
      const rawY = padT + plotH - (lastCount / maxVal) * plotH;
      const clampedY = Math.max(padT + 10, Math.min(padT + plotH - 6, rawY));
      const icon = sp.type === 'plant' ? '🌿' : '🦊';
      const shortName = sp.name.length > 20 ? sp.name.slice(0, 19) + '…' : sp.name;
      rightLabels.push({ y: clampedY, color: sp.color, text: `${icon} ${shortName} (${lastCount})` });
      ctx.restore();
    });

    // Desenha rótulos à direita sem sobreposição
    rightLabels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < rightLabels.length; i++) {
      if (rightLabels[i].y - rightLabels[i - 1].y < 14) {
        rightLabels[i].y = rightLabels[i - 1].y + 14;
      }
    }
    ctx.save();
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'left';
    rightLabels.forEach(lbl => {
      if (lbl.y <= padT + plotH + 6) {
        ctx.fillStyle = lbl.color;
        ctx.fillText(lbl.text, padL + plotW + 8, lbl.y + 3);
      }
    });
    ctx.restore();

    // Crosshair & tooltip interativo
    if (this._hoverX !== null && this._hoverX >= padL && this._hoverX <= padL + plotW && slice.length >= 2) {
      const ratio = (this._hoverX - padL) / plotW;
      const hIdx = Math.max(0, Math.min(slice.length - 1, Math.round(ratio * (slice.length - 1))));
      const snap = slice[hIdx];
      const cx = padL + (hIdx / Math.max(1, slice.length - 1)) * plotW;

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, padT);
      ctx.lineTo(cx, padT + plotH);
      ctx.stroke();
      ctx.restore();

      // Tooltip compacto no canto superior esquerdo do gráfico
      const lines = [`Tick ${snap.tick} (G${snap.generation})`];
      activeSpecies.slice(0, 6).forEach(sp => {
        lines.push(`${sp.name}: ${getCount(snap, sp)}`);
      });
      ctx.save();
      const boxW = 175;
      const boxH = 14 + lines.length * 14;
      ctx.fillStyle = 'rgba(13, 17, 23, 0.90)';
      ctx.strokeStyle = '#30363d';
      ctx.fillRect(padL + 10, padT + 8, boxW, boxH);
      ctx.strokeRect(padL + 10, padT + 8, boxW, boxH);
      ctx.textAlign = 'left';
      lines.forEach((line, i) => {
        ctx.font = i === 0 ? 'bold 10px monospace' : '10px sans-serif';
        ctx.fillStyle = i === 0 ? '#e6edf3' : (activeSpecies[i - 1]?.color || '#8b949e');
        ctx.fillText(line, padL + 18, padT + 22 + i * 14);
      });
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#8b949e';
    ctx.font = '11px sans-serif';
    ctx.fillText('Arraste o gráfico ou use a barra abaixo para navegar do início ao momento atual', padL + plotW / 2, H - 8);
  }

  // ── 3. RENDERIZADOR DA TRAJETÓRIA GÊNICA (SELEÇÃO NATURAL) ──
  renderGeneTrajectoryChart() {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const history = (typeof engine !== 'undefined' && engine?.history) ? engine.history : [];
    const targetSp = this.selectedGeneSpecies;

    if (!targetSp || history.length < 2) {
      this._updateTimelineUI(history, 0, Math.max(0, history.length - 1));
      ctx.fillStyle = '#8b949e';
      ctx.font = '14px sans-serif';
      ctx.fillText('Selecione uma espécie para visualizar a frequência alélica.', W / 2 - 160, H / 2);
      return;
    }

    const total = history.length;
    const winCount = this._getEffectiveWindowCount(total);
    if (this.followLive) {
      this.chartStartIdx = Math.max(0, total - winCount);
    }
    const startIdx = Math.max(0, Math.min(total - winCount, this.chartStartIdx));
    const endIdx = Math.min(total - 1, startIdx + winCount - 1);
    const slice = history.slice(startIdx, endIdx + 1);

    this._updateTimelineUI(history, startIdx, endIdx);

    const padL = 60, padR = 195, padT = 26, padB = 40;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    // Eixos
    ctx.strokeStyle = '#30363d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT); ctx.lineTo(padL, H - padB); ctx.lineTo(W - padR, H - padB);
    ctx.stroke();

    // Eixo Y (0% a 100%)
    ctx.fillStyle = '#8b949e';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
      const y = padT + (plotH / 4) * i;
      const pct = Math.round(100 - (100 / 4) * i) + '%';
      ctx.fillText(pct, padL - 8, y + 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    }

    // Eixo X (Ticks)
    ctx.textAlign = 'center';
    const xMarks = Math.min(5, slice.length - 1);
    for (let i = 0; i <= xMarks; i++) {
      const sIdx = Math.round((i / Math.max(1, xMarks)) * (slice.length - 1));
      const x = padL + (sIdx / Math.max(1, slice.length - 1)) * plotW;
      ctx.fillText(`t${slice[sIdx].tick}`, x, H - padB + 14);
    }

    const targetSpData = (engine.speciesCatalog || []).find(s => s.name === targetSp);
    const isPlant = targetSpData?.type === 'plant';

    const trackedGenes = isPlant ? [
      { key: 'height', name: 'Altura (Porte)', color: '#58a6ff' },
      { key: 'defense', name: 'Defesa (Espinhos)', color: '#f78166' },
      { key: 'rootEfficiency', name: 'Eficiência de Raiz', color: '#3fb950' },
      { key: 'thermal', name: 'Adaptação Térmica', color: '#ffa657' }
    ] : [
      { key: 'size', name: 'Porte (Massa)', color: '#58a6ff' },
      { key: 'speed', name: 'Velocidade', color: '#3fb950' },
      { key: 'dietMeat', name: 'Dieta Carnívora', color: '#f78166' },
      { key: 'sociability', name: 'Sociabilidade', color: '#d2a8ff' },
      { key: 'parentalCare', name: 'Cuidado Parental', color: '#79c0ff' },
      { key: 'thermal', name: 'Adaptação Térmica', color: '#ffa657' }
    ];

    const geneLabels = [];
    trackedGenes.forEach(tg => {
      ctx.save();
      ctx.strokeStyle = tg.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();

      let started = false;
      let lastVal = 0.5;

      slice.forEach((h, idx) => {
        const geneData = h.speciesGeneAverages?.[targetSp] || h.meanGenes?.[targetSp];
        let val = 0.5;
        if (geneData && geneData[tg.key] !== undefined) {
          val = geneData[tg.key];
          if (tg.key === 'thermal') val = (val + 1) / 2;
        }

        const x = padL + (idx / Math.max(1, slice.length - 1)) * plotW;
        const y = padT + plotH - val * plotH;

        if (!started) { ctx.moveTo(x, y); started = true; }
        else { ctx.lineTo(x, y); }
        lastVal = val;
      });
      ctx.stroke();

      const lastY = Math.max(padT + 10, Math.min(padT + plotH - 6, padT + plotH - lastVal * plotH));
      geneLabels.push({ y: lastY, color: tg.color, text: `${tg.name} (${Math.round(lastVal * 100)}%)` });
      ctx.restore();
    });

    geneLabels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < geneLabels.length; i++) {
      if (geneLabels[i].y - geneLabels[i - 1].y < 14) {
        geneLabels[i].y = geneLabels[i - 1].y + 14;
      }
    }
    ctx.save();
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'left';
    geneLabels.forEach(lbl => {
      ctx.fillStyle = lbl.color;
      ctx.fillText(lbl.text, padL + plotW + 8, lbl.y + 3);
    });
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#8b949e';
    ctx.font = '11px sans-serif';
    ctx.fillText(`Média Genética ao Longo do Tempo: ${targetSp} (Arraste para navegar)`, padL + plotW / 2, H - 8);
  }
}

const analyticsModal = new AnalyticsModal();

if (typeof window !== 'undefined') {
  window.analyticsModal = analyticsModal;
}
