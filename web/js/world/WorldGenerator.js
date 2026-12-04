// ====================================================
//  WORLDGENERATOR.JS — Geração planetária híbrida (gradiente + ruído 2D) e população
// ====================================================

import { GridCell, BIOME_PROFILES } from './GridCell.js';
import { Plant } from '../entities/Plant.js';
import { Animal } from '../entities/Animal.js';

export const WORLD_GENERATION_PRESETS = {
  temperate: {
    uniform: true,
    latStrength: 0.08,
    heatBias: 0.0,
    moistBias: 0.08,
    waterThreshold: -0.54,
    rockyThreshold: 0.68
  },
  random: {
    latStrength: 1.0,
    heatBias: 0.0,
    moistBias: 0.0,
    waterThreshold: -0.43,
    rockyThreshold: 0.62
  },
  islands: {
    latStrength: 0.40,
    heatBias: 0.10,
    moistBias: 0.25,
    waterThreshold: 0.02,
    rockyThreshold: 0.70
  },
  savanna: {
    latStrength: 0.30,
    heatBias: 0.42,
    moistBias: -0.12,
    waterThreshold: -0.58,
    rockyThreshold: 0.62
  },
  fertile: {
    latStrength: 0.25,
    heatBias: 0.08,
    moistBias: 0.28,
    waterThreshold: -0.45,
    rockyThreshold: 0.72
  },
  desert: {
    latStrength: 0.25,
    heatBias: 0.72,
    moistBias: -0.38,
    waterThreshold: -0.72,
    rockyThreshold: 0.54
  },
  frozen: {
    latStrength: 0.25,
    heatBias: -0.72,
    moistBias: 0.05,
    waterThreshold: -0.50,
    rockyThreshold: 0.58
  }
};

export class WorldGenerator {
  constructor(engine) {
    this.engine = engine; // referência ao SimulationEngine para grid/animals/plants arrays
  }

  _getWorldPreset(biomeType) {
    if (WORLD_GENERATION_PRESETS[biomeType]) {
      return WORLD_GENERATION_PRESETS[biomeType];
    }
    if (biomeType === 'tundra') return WORLD_GENERATION_PRESETS.frozen;
    if (biomeType === 'arid' || biomeType === 'dry') return WORLD_GENERATION_PRESETS.desert;
    if (biomeType === 'wetland') {
      return {
        latStrength: 0.40,
        heatBias: 0.05,
        moistBias: 0.45,
        waterThreshold: -0.34,
        rockyThreshold: 0.72
      };
    }
    return WORLD_GENERATION_PRESETS.temperate;
  }

  _createNoiseSeeds() {
    const randSeed = () => Math.floor(Math.random() * 1000000) + 1;
    return {
      temp: randSeed(),
      moist: randSeed(),
      water: randSeed(),
      elev: randSeed(),
      pocket: randSeed(),
      phaseA: Math.random() * Math.PI * 2,
      phaseB: Math.random() * Math.PI * 2,
      phaseC: Math.random() * Math.PI * 2
    };
  }

  _hash2D(ix, iy, seed) {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) | 0;
    n = Math.imul(n, 1274126177);
    n = n ^ (n >>> 16);
    return ((n >>> 0) / 2147483647.5) - 1.0;
  }

  _fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  _lerp(a, b, t) {
    return a + (b - a) * t;
  }

  _valueNoise2D(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;

    const u = this._fade(fx);
    const v = this._fade(fy);

    const n00 = this._hash2D(ix, iy, seed);
    const n10 = this._hash2D(ix + 1, iy, seed);
    const n01 = this._hash2D(ix, iy + 1, seed);
    const n11 = this._hash2D(ix + 1, iy + 1, seed);

    const nx0 = this._lerp(n00, n10, u);
    const nx1 = this._lerp(n01, n11, u);
    return this._lerp(nx0, nx1, v);
  }

  fbm2D(x, y, seed, octaves = 3, persistence = 0.5, lacunarity = 2.0) {
    let total = 0.0;
    let amplitude = 1.0;
    let frequency = 1.0;
    let maxAmplitude = 0.0;

    for (let i = 0; i < octaves; i++) {
      total += this._valueNoise2D(x * frequency, y * frequency, seed + i * 101) * amplitude;
      maxAmplitude += amplitude;
      amplitude *= persistence;
      frequency *= lacunarity;
    }

    return maxAmplitude > 0 ? total / maxAmplitude : 0.0;
  }

  _resolveCellBiome(r, c, rows, cols, preset, seeds) {
    // 1. Gradiente latitudinal planetário (0 no equador central, 1 nos polos superior/inferior)
    const normY = rows > 1 ? (r + 0.5) / rows : 0.5;
    const polarDistance = Math.abs(normY - 0.5) * 2.0;
    const latThermal = (1.0 - 2.0 * polarDistance) * preset.latStrength;

    // 2. Ruído 2D multi-frequência + perturbações senoidais para bordas orgânicas e bolsões
    const macroTempNoise = this.fbm2D(c * 0.14, r * 0.14, seeds.temp, 3);
    const microPocketNoise = this.fbm2D(c * 0.38, r * 0.38, seeds.pocket, 2);
    const harmonicMicro =
      0.55 * Math.sin(c * 0.35 + seeds.phaseA) * Math.cos(r * 0.33 + seeds.phaseB) +
      0.45 * Math.sin(c * 0.72 - r * 0.64 + seeds.phaseC);

    const normX = cols > 1 ? (c + 0.5) / cols : 0.5;
    const edgeProximity = Math.max(polarDistance, Math.abs(normX - 0.5) * 2.0);
    const borderBoost = 0.08 + 0.14 * edgeProximity;
    const noiseScale = preset.uniform ? 0.28 : 1.0;
    const thermalPerturb = (
      macroTempNoise * 0.24 +
      microPocketNoise * (0.14 + borderBoost * 0.5) +
      harmonicMicro * 0.08
    ) * noiseScale;

    const regionalHeat = latThermal + preset.heatBias + thermalPerturb;

    // 3. Umidade regional e elevação/hidrologia 2D
    const moistMacro = this.fbm2D(c * 0.15, r * 0.15, seeds.moist, 3);
    const moistDetail = this.fbm2D(c * 0.36, r * 0.36, seeds.moist + 97, 2);
    const latDryness = preset.uniform ? 0.0 : Math.max(0, 0.25 - polarDistance) * 0.35;
    const regionalMoisture = Math.max(
      0.05,
      Math.min(1.0, 0.56 + (moistMacro * 0.38 + moistDetail * 0.14) * noiseScale + preset.moistBias - latDryness)
    );

    const elevMacro = this.fbm2D(c * 0.17, r * 0.17, seeds.elev, 3);
    const elevDetail = this.fbm2D(c * 0.42, r * 0.42, seeds.elev + 53, 2);
    const elevationNoise = elevMacro * 0.78 + elevDetail * 0.22;
    const normalizedElevation = Math.max(0, Math.min(1, (elevationNoise + 1) * 0.5));

    const waterNoise = this.fbm2D(c * 0.18, r * 0.18, seeds.water, 3) * 0.8 + elevDetail * 0.2;

    // 4. Classificação regional do bioma
    let chosenBiome;
    if (waterNoise < preset.waterThreshold) {
      chosenBiome = 'water';
    } else if (elevationNoise > preset.rockyThreshold) {
      chosenBiome = 'rocky';
    } else if (preset.uniform) {
      chosenBiome = 'temperate';
    } else if (regionalHeat < -0.34) {
      if (regionalHeat > -0.40 && regionalMoisture > 0.82 && waterNoise < preset.waterThreshold + 0.14) {
        chosenBiome = 'wetland';
      } else {
        chosenBiome = 'tundra';
      }
    } else if (regionalHeat <= 0.34) {
      if (regionalMoisture > 0.72 || (waterNoise < preset.waterThreshold + 0.13 && regionalMoisture > 0.54)) {
        chosenBiome = 'wetland';
      } else if (regionalMoisture < 0.25 && regionalHeat > 0.15) {
        chosenBiome = 'savanna';
      } else {
        chosenBiome = 'temperate';
      }
    } else {
      if (regionalMoisture > 0.80 && waterNoise < preset.waterThreshold + 0.12) {
        chosenBiome = 'wetland';
      } else if (regionalHeat > 0.58 && regionalMoisture < 0.55) {
        chosenBiome = 'desert';
      } else if (regionalMoisture < 0.30) {
        chosenBiome = 'desert';
      } else {
        chosenBiome = 'savanna';
      }
    }

    return {
      chosenBiome,
      latThermal,
      microPocketNoise,
      regionalMoisture,
      normalizedElevation
    };
  }

  _ensureMinimumHabitableLand(grid, rows, cols, preset) {
    let habitableCount = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c].isHabitable()) habitableCount++;
      }
    }

    const minRequired = Math.max(12, Math.floor(rows * cols * 0.22));
    if (habitableCount >= minRequired) return;

    const centerR = (rows - 1) / 2;
    const centerC = (cols - 1) / 2;
    const candidates = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!grid[r][c].isHabitable()) {
          const dist = Math.hypot((r - centerR) / Math.max(1, rows), (c - centerC) / Math.max(1, cols));
          candidates.push({ r, c, dist });
        }
      }
    }

    candidates.sort((a, b) => a.dist - b.dist);
    const needed = minRequired - habitableCount;

    for (let i = 0; i < Math.min(needed, candidates.length); i++) {
      const { r, c } = candidates[i];
      const normY = rows > 1 ? (r + 0.5) / rows : 0.5;
      const polarDistance = Math.abs(normY - 0.5) * 2.0;
      const heat = (1.0 - 2.0 * polarDistance) * preset.latStrength + preset.heatBias;

      let landBiome = 'temperate';
      if (heat < -0.34) landBiome = 'tundra';
      else if (heat > 0.55) landBiome = 'desert';
      else if (heat > 0.34) landBiome = 'savanna';

      const cell = grid[r][c];
      cell.applyBiome(landBiome);
      const lum = Math.floor((Math.random() - 0.5) * 18);
      cell.cachedColor = this.adjustColor(cell.biomeColor, lum);
    }
  }

  buildGrid(biomeType = 'random') {
    const engine = this.engine;
    engine.grid = [];

    const rows = engine.gridRows;
    const cols = engine.gridCols;
    const preset = this._getWorldPreset(biomeType);
    const seeds = this._createNoiseSeeds();

    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        const {
          chosenBiome,
          latThermal,
          microPocketNoise,
          regionalMoisture,
          normalizedElevation
        } = this._resolveCellBiome(r, c, rows, cols, preset, seeds);

        const profile = GridCell.resolveBiomeProfile(chosenBiome);
        const localTempMicro = preset.uniform
          ? Math.max(-0.03, Math.min(0.03, latThermal * 0.03 + microPocketNoise * 0.02))
          : Math.max(-0.08, Math.min(0.08, latThermal * 0.08 + microPocketNoise * 0.04));
        const localTempOffset = parseFloat((profile.localTempOffset + localTempMicro).toFixed(3));
        const initialNitrogen = chosenBiome === 'water'
          ? 0
          : (preset.uniform
            ? parseFloat((profile.fertilityCap * (0.64 + Math.random() * 0.12)).toFixed(2))
            : parseFloat((profile.fertilityCap * (0.50 + Math.random() * 0.40)).toFixed(2)));
        const initialMoisture = chosenBiome === 'water'
          ? 1.0
          : parseFloat(Math.max(0.10, Math.min(1.0, profile.baseMoisture * 0.7 + regionalMoisture * 0.3)).toFixed(3));
        const lum = Math.floor((Math.random() - 0.5) * 18);
        const cachedColor = this.adjustColor(profile.biomeColor, lum);

        const cell = new GridCell(r, c, engine.cellSize, chosenBiome, {
          biomeType: profile.biomeType,
          localTempOffset,
          waterRetention: profile.waterRetention,
          fertilityCap: profile.fertilityCap,
          biomeColor: profile.biomeColor,
          elevation: parseFloat(normalizedElevation.toFixed(3)),
          moisture: initialMoisture,
          soilNitrogen: initialNitrogen,
          organicBiomass: chosenBiome === 'water' ? 0.0 : parseFloat((Math.random() * 5.0).toFixed(2)),
          cachedColor
        });

        row.push(cell);
      }
      engine.grid.push(row);
    }

    this._ensureMinimumHabitableLand(engine.grid, rows, cols, preset);
  }

  adjustColor(hex, amt) {
    if (!hex || typeof hex !== 'string' || !hex.startsWith('#')) {
      return '#2d6a3f';
    }
    const num = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.max(0, (num >> 16) + amt));
    const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00FF) + amt));
    const b = Math.min(255, Math.max(0, (num & 0x0000FF) + amt));
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
  }

  createTerrainCache() {
    const engine = this.engine;
    if (!engine.canvas) return;
    if (!engine.terrainCanvas) {
      engine.terrainCanvas = document.createElement('canvas');
    }
    engine.terrainCanvas.width = engine.canvas.width;
    engine.terrainCanvas.height = engine.canvas.height;
    const tctx = engine.terrainCanvas.getContext('2d');
    if (!tctx) return;

    for (let r = 0; r < engine.gridRows; r++) {
      for (let c = 0; c < engine.gridCols; c++) {
        const cell = engine.grid[r][c];
        if (!cell) continue;

        // Sincroniza caso algum sistema externo (ex: Meteoro ou slider) tenha alterado cell.biome diretamente
        if (cell.biome && cell.biome !== cell._appliedBiome && typeof cell.applyBiome === 'function') {
          const normalized = (cell.biome === 'random' || cell.biome === 'islands') ? 'temperate' : cell.biome;
          cell.applyBiome(normalized, { preservePhysicalState: true });
          const lum = Math.floor((Math.random() - 0.5) * 18);
          cell.cachedColor = this.adjustColor(cell.biomeColor, lum);
        }

        const fallbackColor = BIOME_PROFILES[cell.biomeType]?.biomeColor || '#2d6a3f';
        tctx.fillStyle = cell.cachedColor || cell.biomeColor || fallbackColor;
        tctx.fillRect(c * engine.cellSize, r * engine.cellSize, engine.cellSize, engine.cellSize);

        if (engine.showGridLines) {
          tctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
          tctx.lineWidth = 1;
          tctx.strokeRect(c * engine.cellSize, r * engine.cellSize, engine.cellSize, engine.cellSize);
        }
      }
    }
  }

  spawnInitialPlants(count) {
    const engine = this.engine;
    engine.plants = [];
    const speciesList = engine.worldConfig?.speciesCounts?.plants;

    if (speciesList && speciesList.length > 0) {
      speciesList.forEach(sp => {
        const n = sp.count || 10;
        for (let i = 0; i < n; i++) {
          const r = Math.floor(Math.random() * engine.gridRows);
          const c = Math.floor(Math.random() * engine.gridCols);
          this.spawnSinglePlant(sp.name, sp.genes, sp.customImages || {}, r, c);
        }
      });
      return;
    }

    const targetCount = count || 40;
    for (let i = 0; i < targetCount; i++) {
      const r = Math.floor(Math.random() * engine.gridRows);
      const c = Math.floor(Math.random() * engine.gridCols);
      this.spawnSinglePlant('Grama Comum', { growthSpeed: 0.6, height: 0.4, defense: 0.25, rootEfficiency: 0.6 }, {}, r, c);
    }
  }

  spawnSinglePlant(name, genes, customImages, targetR, targetC) {
    const engine = this.engine;
    const r = (targetR !== undefined) ? targetR : Math.floor(Math.random() * engine.gridRows);
    const c = (targetC !== undefined) ? targetC : Math.floor(Math.random() * engine.gridCols);
    const cell = engine.grid[r]?.[c];
    if (!cell || cell.biome === 'water' || cell.plant) return null;

    engine.registerSpecies(name, 'plant', genes);
    const plant = new Plant(
      'plant_' + Math.random().toString(36).substr(2, 9),
      name || 'Vegetal',
      r, c,
      engine.cellSize,
      genes,
      customImages
    );
    if (engine.tickCount === 0) {
      plant.age = Math.floor(Math.random() * 120);
      plant.growth = 0.25 + Math.random() * 0.45;
    }
    cell.plant = plant;
    engine.plants.push(plant);
    return plant;
  }

  /**
   * Retorna células alcançáveis no mesmo tipo de terreno a partir de um ponto (BFS leve na grade).
   */
  _getReachableTerrainKeys(startX, startY, isAquatic) {
    const engine = this.engine;
    const rows = engine.gridRows;
    const cols = engine.gridCols;
    const sr = Math.max(0, Math.min(rows - 1, Math.floor(startY / engine.cellSize)));
    const sc = Math.max(0, Math.min(cols - 1, Math.floor(startX / engine.cellSize)));
    const visited = new Set();
    const startCell = engine.grid[sr]?.[sc];
    if (!startCell) return visited;

    const matches = (cell) => isAquatic ? (cell.biome === 'water') : (cell.biome !== 'water');
    if (!matches(startCell)) return visited;

    const queue = [[sr, sc]];
    visited.add(sr * cols + sc);
    let head = 0;

    while (head < queue.length) {
      const [r, c] = queue[head++];
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let i = 0; i < dirs.length; i++) {
        const nr = r + dirs[i][0];
        const nc = c + dirs[i][1];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const key = nr * cols + nc;
        if (visited.has(key)) continue;
        if (matches(engine.grid[nr][nc])) {
          visited.add(key);
          queue.push([nr, nc]);
        }
      }
    }
    return visited;
  }

  _countMatchingNeighbors(r, c, isAquatic) {
    const engine = this.engine;
    let count = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const cell = engine.grid[r + dr]?.[c + dc];
        if (!cell) continue;
        const isWater = cell.biome === 'water';
        if (isAquatic ? isWater : !isWater) count++;
      }
    }
    return count;
  }

  spawnSpeciesInClusters(name, genes, customImages, count, clusterCount = 3) {
    const engine = this.engine;
    const isAquatic = (genes?.aquatic ?? 0.15) > 0.65;
    const isCarnivore = (genes?.diet?.meat || 0) > 0.45;
    const cols = engine.gridCols;
    const validCells = [];

    for (let r = 0; r < engine.gridRows; r++) {
      for (let c = 0; c < cols; c++) {
        const isWater = engine.grid[r][c].biome === 'water';
        if (isAquatic ? isWater : !isWater) {
          validCells.push({
            r, c,
            key: r * cols + c,
            x: (c + 0.5) * engine.cellSize,
            y: (r + 0.5) * engine.cellSize,
            neighbors: this._countMatchingNeighbors(r, c, isAquatic)
          });
        }
      }
    }

    if (validCells.length === 0 && isAquatic) {
      for (let r = 0; r < engine.gridRows; r++) {
        for (let c = 0; c < cols; c++) {
          if (engine.grid[r][c].biome !== 'water') {
            validCells.push({
              r, c,
              key: r * cols + c,
              x: (c + 0.5) * engine.cellSize,
              y: (r + 0.5) * engine.cellSize,
              neighbors: this._countMatchingNeighbors(r, c, false)
            });
          }
        }
      }
    }

    if (validCells.length === 0) return;

    engine.spawnGroupCenters ??= [];
    engine.preySpawnCenters ??= [];
    const mapW = engine.canvas?.width ?? (cols * engine.cellSize);
    const mapH = engine.canvas?.height ?? (engine.gridRows * engine.cellSize);
    const minCenterDist = Math.max(120, Math.min(mapW, mapH) * 0.28);
    const centers = [];
    const actualClusters = Math.min(clusterCount, Math.max(1, Math.floor(count / 2)));

    if (isCarnivore && engine.preySpawnCenters.length > 0) {
      // Posiciona matilhas em terreno conectado às presas, dentro de um anel de forrageio seguro
      // (longe o suficiente para não gerar spawn-kill imediato, perto o bastante para detectar presas antes de definhar)
      const viewDist = (45 + (genes?.perception ?? 0.7) * 130) * 1.4;
      const minPreyDist = Math.max(engine.cellSize * 3.5, 90);
      const maxPreyDist = Math.max(minPreyDist + 45, Math.min(viewDist * 0.92, 195));
      const idealPreyDist = (minPreyDist + maxPreyDist) * 0.5;

      const preyPools = engine.preySpawnCenters.map(pc => ({
        center: pc,
        reachable: this._getReachableTerrainKeys(pc.x, pc.y, isAquatic)
      }));

      for (let k = 0; k < actualClusters; k++) {
        const preyPool = preyPools[k % preyPools.length];
        const reachableCells = validCells.filter(vc => preyPool.reachable.has(vc.key));
        const candidatePool = reachableCells.length > 0 ? reachableCells : validCells;

        let bestCell = null;
        let bestScore = -Infinity;

        for (let i = 0; i < candidatePool.length; i++) {
          const cand = candidatePool[i];
          let nearestPreyDist = Infinity;
          for (let j = 0; j < engine.preySpawnCenters.length; j++) {
            const pc = engine.preySpawnCenters[j];
            const d = Math.hypot(cand.x - pc.x, cand.y - pc.y);
            if (d < nearestPreyDist) nearestPreyDist = d;
          }

          // Prefere distância dentro do anel [minPreyDist, maxPreyDist]
          let distScore;
          if (nearestPreyDist < minPreyDist) {
            distScore = -200 - (minPreyDist - nearestPreyDist) * 3;
          } else if (nearestPreyDist > maxPreyDist) {
            distScore = -Math.abs(nearestPreyDist - maxPreyDist) * 1.5;
          } else {
            distScore = 120 - Math.abs(nearestPreyDist - idealPreyDist);
          }

          // Separação moderada entre matilhas diferentes
          let packSepBonus = 0;
          for (let j = 0; j < centers.length; j++) {
            const dp = Math.hypot(cand.x - centers[j].x, cand.y - centers[j].y);
            packSepBonus += Math.min(90, dp) * 0.25;
          }

          const terrainBonus = cand.neighbors * 8;
          const score = distScore + packSepBonus + terrainBonus + Math.random() * 6;
          if (score > bestScore) {
            bestScore = score;
            bestCell = cand;
          }
        }

        const finalCenter = bestCell || candidatePool[0];
        centers.push(finalCenter);
        engine.spawnGroupCenters.push(finalCenter);
      }
    } else {
      for (let k = 0; k < actualClusters; k++) {
        let chosen = null, maxDistToOthers = -1;
        for (let attempt = 0; attempt < 30; attempt++) {
          const candidate = validCells[Math.floor(Math.random() * validCells.length)];
          if (candidate.neighbors < 2 && attempt < 20) continue;
          let minDist = Infinity;
          const allExisting = [...engine.spawnGroupCenters, ...centers];
          allExisting.forEach(existing => {
            const d = Math.hypot(candidate.x - existing.x, candidate.y - existing.y);
            if (d < minDist) minDist = d;
          });

          if (minDist >= minCenterDist) { chosen = candidate; break; }
          if (minDist > maxDistToOthers) { maxDistToOthers = minDist; chosen = candidate; }
        }
        const finalCenter = chosen || validCells[Math.floor(Math.random() * validCells.length)];
        centers.push(finalCenter);
        engine.spawnGroupCenters.push(finalCenter);
        if (!isCarnivore) engine.preySpawnCenters.push(finalCenter);
      }
    }

    const basePerCluster = Math.floor(count / centers.length);
    const remainder = count % centers.length;

    centers.forEach((center, idx) => {
      const clusterSize = basePerCluster + (idx < remainder ? 1 : 0);
      for (let i = 0; i < clusterSize; i++) {
        let targetX = center.x;
        let targetY = center.y;
        const scatterR = isCarnivore ? 28 : 42;
        for (let tries = 0; tries < 8; tries++) {
          const angle = Math.random() * Math.PI * 2;
          const radius = Math.random() * scatterR;
          const candX = Math.max(15, Math.min((cols * engine.cellSize) - 15, center.x + Math.cos(angle) * radius));
          const candY = Math.max(15, Math.min((engine.gridRows * engine.cellSize) - 15, center.y + Math.sin(angle) * radius));
          const cr = Math.max(0, Math.min(engine.gridRows - 1, Math.floor(candY / engine.cellSize)));
          const cc = Math.max(0, Math.min(cols - 1, Math.floor(candX / engine.cellSize)));
          const cellWater = engine.grid[cr]?.[cc]?.biome === 'water';
          if (isAquatic ? cellWater : !cellWater) {
            targetX = candX;
            targetY = candY;
            break;
          }
        }
        this.spawnAnimal(name, genes, customImages, targetX, targetY);
      }
    });
  }

  spawnInitialAnimals(count) {
    const engine = this.engine;
    engine.animals = [];
    engine.carcasses = [];
    engine.spawnGroupCenters = [];
    engine.preySpawnCenters = [];
    const speciesList = engine.worldConfig?.speciesCounts?.animals;

    if (speciesList && speciesList.length > 0) {
      // Garante que presas (herbívoros/onívoros) spawnem antes para carnívoros orbitarem áreas com comida
      const ordered = [...speciesList].sort((a, b) => {
        const aCarn = (a.genes?.diet?.meat || 0) > 0.45 ? 1 : 0;
        const bCarn = (b.genes?.diet?.meat || 0) > 0.45 ? 1 : 0;
        return aCarn - bCarn;
      });
      ordered.forEach(sp => {
        const n = sp.count || 6;
        const isCarnivore = (sp.genes?.diet?.meat || 0) > 0.45;
        const clusters = isCarnivore ? Math.max(1, Math.min(3, Math.round(n / 3))) : Math.max(2, Math.round(n / 6));
        this.spawnSpeciesInClusters(sp.name, sp.genes, sp.customImages || {}, n, clusters);
      });
      return;
    }

    const defaultGenesHerb = {
      size: 0.4, diet: { meat: 0.05, plant: 0.85, carcass: 0.10 },
      speed: 0.6, perception: 0.6, health: 0.6, thermal: 0.0, colorHue: 120
    };
    const defaultGenesCarn = {
      size: 0.65, diet: { meat: 0.80, plant: 0.05, carcass: 0.15 },
      speed: 0.7, perception: 0.8, aggression: 0.7, health: 0.6, thermal: 0.0, colorHue: 15
    };

    const predCount = Math.max(1, Math.round((count || 20) * 0.15));
    const herbCount = Math.max(4, (count || 20) - predCount);

    this.spawnSpeciesInClusters('Lebre Saltadora', defaultGenesHerb, {}, herbCount, 3);
    this.spawnSpeciesInClusters('Lobo Caçador', defaultGenesCarn, {}, predCount, 2);
  }

  findLandCenter() {
    const engine = this.engine;
    let sumX = 0, sumY = 0, count = 0;
    for (let r = 0; r < engine.gridRows; r++) {
      for (let c = 0; c < engine.gridCols; c++) {
        if (engine.grid[r][c].biome !== 'water') {
          sumX += (c + 0.5) * engine.cellSize;
          sumY += (r + 0.5) * engine.cellSize;
          count++;
        }
      }
    }
    if (count > 0) return { x: sumX / count, y: sumY / count };
    return { x: (engine.gridCols * engine.cellSize) / 2, y: (engine.gridRows * engine.cellSize) / 2 };
  }

  findWaterCenter() {
    const engine = this.engine;
    let sumX = 0, sumY = 0, count = 0;
    for (let r = 0; r < engine.gridRows; r++) {
      for (let c = 0; c < engine.gridCols; c++) {
        if (engine.grid[r][c].biome === 'water') {
          sumX += (c + 0.5) * engine.cellSize;
          sumY += (r + 0.5) * engine.cellSize;
          count++;
        }
      }
    }
    if (count > 0) return { x: sumX / count, y: sumY / count };
    return this.findLandCenter();
  }

  spawnAnimal(name, genes, customImages, targetX = null, targetY = null) {
    const engine = this.engine;
    const isAquatic = (genes?.aquatic ?? 0.15) > 0.65;
    let rx, ry;
    if (targetX !== null && targetY !== null) {
      rx = targetX;
      ry = targetY;
      const cr = Math.floor(ry / engine.cellSize);
      const cc = Math.floor(rx / engine.cellSize);
      const inWater = engine.grid[cr]?.[cc]?.biome === 'water';
      if (!isAquatic && inWater) {
        const { x: centerX, y: centerY } = this.findLandCenter();
        rx = centerX;
        ry = centerY;
      } else if (isAquatic && !inWater) {
        const { x: centerX, y: centerY } = this.findWaterCenter();
        rx = centerX;
        ry = centerY;
      }
    } else {
      const spawnCenter = isAquatic ? this.findWaterCenter() : this.findLandCenter();
      rx = spawnCenter.x;
      ry = spawnCenter.y;
    }

    const animalGenes = {
      ...genes,
      diet: genes.diet ? { ...genes.diet } : { meat: 0.05, plant: 0.85, carcass: 0.10 }
    };

    engine.registerSpecies(name, 'animal', genes);

    const animal = new Animal(
      'anim_' + Math.random().toString(36).substr(2, 9),
      name || 'Criatura',
      name || 'Criatura',
      rx, ry,
      animalGenes,
      customImages
    );

    if (engine.tickCount === 0) {
      animal.age = Math.floor(Math.random() * 260);
      animal.syncGrowthWithExternalAge();
      animal.updateLifeStage();
      animal.energy = animal.maxEnergy * (0.80 + Math.random() * 0.14);
      animal.stamina = animal.maxStamina;
    }
    engine.animals.push(animal);
    return animal;
  }
}
