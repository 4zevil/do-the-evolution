// ====================================================
//  ANIMAL.JS — Organismo Animal (Lei de Kleiber, termorregulação e IA)
// ====================================================

import { Organism } from './Organism.js';
import { Genome } from '../core/Genome.js';
import { Plant } from './Plant.js';

const BIOME_BASE_HUES = {
  fertile: 138,
  wetland: 163,
  arid: 36,
  dry: 36,
  desert: 36,
  savanna: 42,
  tundra: 207,
  frozen: 207,
  water: 210,
  rocky: 32,
  random: 138,
  islands: 138
};

/**
 * Organismo Animal regido pela Lei de Kleiber, termorregulação e IA de caça/fuga.
 */
export class Animal extends Organism {
  constructor(id, name, speciesName, x, y, genes = {}, customImages = {}) {
    const genome = genes instanceof Genome ? genes : new Genome(genes);
    const meatRatio = genome.diet?.meat || 0.0;
    const sizeScale = 0.80 + (genome.size ?? 0.5) * 0.45;
    const maxEnergy = (100.0 + meatRatio * 80.0) * sizeScale;
    const initialEnergy = maxEnergy * (0.78 + Math.random() * 0.14);

    super(id, name, speciesName, x, y, initialEnergy, maxEnergy, genome, customImages);

    this.vx = (Math.random() - 0.5) * 1.5;
    this.vy = (Math.random() - 0.5) * 1.5;

    this.state = 'wandering';
    this.stateLabel = 'Forrageando';
    this.mateCooldown = 30;
    this.isSeekingMate = false;
    this.attackCooldown = 0;
    this.isDiseased = false;
    this.diseaseTimer = 0;
    this.isPregnant = false;
    this.gestationTicks = 0;
    this.pregnantGenes = null;
    this.pregnantSpeciesName = null;
    this.pregnantBaseSpecies = null;
    this.pregnantRootName = null;
    this.pregnantSpeciation = null;
    this.pregnantClutchSize = 1;
    this.carriedSeed = null;
    this.fleeTicks = 0;
    this.carcassEnergy = null;
    this.parentId = null;

    const baseLifespan = meatRatio > 0.45 ? (950 + (genome.size || 0.5) * 300) : (700 + (genome.size || 0.5) * 150);
    this.maxLifespan = Math.round(baseLifespan * (0.82 + Math.random() * 0.36));

    // Camada 1: Camuflagem & Percepção Efetiva
    this.camouflageFactor = 0.0;
    this._camouflageEvaluated = false;
    this.effectivePerception = (45 + (genome.perception ?? 0.5) * 130) * (meatRatio > 0.45 ? 1.4 : 1.0);

    // Camada 2: Ciclo de Vida Completo ('juvenile' | 'adult' | 'elder')
    this.adultAge = Math.round(40 + (genome.size ?? 0.5) * 20);
    const healthRatio = Math.max(0.05, Math.min(1.0, genome.health ?? 0.5));
    this.elderAge = Math.round(this.maxLifespan * (0.50 + healthRatio * 0.32));
    this.lifeStage = 'juvenile';
    this.growthProgress = 0.45;
    this.currentSize = this.getEffectiveSize();
    this.ageSpeedFactor = 0.88 + 0.12 * this.growthProgress;
    this.fertilityFactor = 0.0;
    this._lastTickAge = 0;

    // Camada 3: Stamina & Fadiga (Cruzeiro vs Sprint)
    this.maxStamina = 100.0;
    this.stamina = 100.0;
    this.isSprinting = false;
    this.isExhausted = false;
    this.cruiseSpeed = 0.0;
    this.sprintSpeed = 0.0;
  }

  // ── Utilitários de Camuflagem ────────────────────────────────────────
  static hexToHueAndSaturation(hex) {
    if (typeof hex !== 'string' || !hex.startsWith('#')) return null;
    let clean = hex.slice(1);
    if (clean.length === 3) {
      clean = clean.split('').map(ch => ch + ch).join('');
    }
    if (clean.length !== 6) return null;
    const num = parseInt(clean, 16);
    if (Number.isNaN(num)) return null;

    const r = ((num >> 16) & 255) / 255;
    const g = ((num >> 8) & 255) / 255;
    const b = (num & 255) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    const l = (max + min) / 2;
    const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));

    let h = 0;
    if (delta > 0) {
      if (max === r) h = ((g - b) / delta) % 6;
      else if (max === g) h = (b - r) / delta + 2;
      else h = (r - g) / delta + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return { h, s, l };
  }

  static getCellBaseHue(cell) {
    if (!cell) return { hue: 138, saturation: 0.4 };
    const parsed = Animal.hexToHueAndSaturation(cell.cachedColor);
    if (parsed && parsed.s >= 0.08) {
      return { hue: parsed.h, saturation: parsed.s };
    }
    const fallbackHue = BIOME_BASE_HUES[cell.biome] ?? 138;
    const fallbackSat = cell.biome === 'rocky' ? 0.25 : 0.45;
    return { hue: fallbackHue, saturation: fallbackSat };
  }

  calculateCamouflage(cell) {
    if (!cell) {
      this.camouflageFactor = 0.0;
      this._camouflageEvaluated = false;
      return 0.0;
    }
    const animalHue = (((this.genes?.colorHue ?? 120) % 360) + 360) % 360;
    const { hue: cellHue, saturation: cellSat } = Animal.getCellBaseHue(cell);
    const rawDiff = Math.abs(animalHue - cellHue);
    const hueDiff = Math.min(rawDiff, 360 - rawDiff);

    const hueMatch = Math.max(0.0, 1.0 - (hueDiff / 90.0));
    const biomeChromaScale = cell.biome === 'rocky' && cellSat < 0.30 ? 0.65 : 1.0;

    this.camouflageFactor = parseFloat(
      Math.max(0.0, Math.min(1.0, hueMatch * biomeChromaScale)).toFixed(4)
    );
    this._camouflageEvaluated = true;
    return this.camouflageFactor;
  }

  computeEffectivePerception(baseViewDist, targetAnimal = null) {
    const targetCamo = targetAnimal ? (targetAnimal.camouflageFactor ?? 0.0) : 0.0;
    const clampedCamo = Math.max(0.0, Math.min(1.0, targetCamo));
    // Camuflagem reduz visão em até 50% (audição e movimento ainda entregam a presa a curta/média distância)
    const camoReduction = clampedCamo * 0.50;
    return baseViewDist * (1.0 - camoReduction);
  }

  // ── Ciclo de Vida e Crescimento Somático ─────────────────────────────
  getEffectiveSize() {
    const geneticSize = this.genes?.size ?? 0.5;
    return Math.max(0.05, geneticSize * (this.growthProgress ?? 1.0));
  }

  syncGrowthWithExternalAge() {
    if (this.age >= this.adultAge) {
      this.growthProgress = 1.0;
    } else {
      this.growthProgress = Math.min(1.0, 0.45 + 0.55 * (this.age / Math.max(1, this.adultAge)));
    }
    this.currentSize = this.getEffectiveSize();
  }

  updateLifeStage(lifespanMul = 1.0) {
    const effElderAge = Math.round(this.elderAge * lifespanMul);
    const effMaxLifespan = Math.round(this.maxLifespan * lifespanMul);
    if (this.age >= effElderAge) {
      this.lifeStage = 'elder';
      const span = Math.max(1, effMaxLifespan - effElderAge);
      const senescenceProgress = Math.max(0.0, Math.min(1.0, (this.age - effElderAge) / span));
      this.ageSpeedFactor = parseFloat((1.0 - 0.45 * senescenceProgress).toFixed(4));
      this.fertilityFactor = parseFloat(Math.max(0.25, 1.0 - 0.75 * senescenceProgress).toFixed(4));
    } else if (this.age >= this.adultAge && this.growthProgress >= 0.99) {
      this.growthProgress = 1.0;
      this.lifeStage = 'adult';
      this.ageSpeedFactor = 1.0;
      this.fertilityFactor = 1.0;
    } else {
      this.lifeStage = 'juvenile';
      this.ageSpeedFactor = 0.88 + 0.12 * this.growthProgress;
      this.fertilityFactor = 0.0;
    }
    this.currentSize = this.getEffectiveSize();
    return this.lifeStage;
  }

  gainEnergy(amount) {
    if (amount <= 0) return;
    if (this.lifeStage === 'juvenile' && this.growthProgress < 1.0) {
      const growthAllocation = 0.30;
      const energyToGrowth = amount * growthAllocation;
      const energyToPool = amount - energyToGrowth;
      const growthRequiredEnergy = 24.0 * (0.6 + (this.genes.size ?? 0.5) * 0.8);

      this.growthProgress = Math.min(1.0, this.growthProgress + (energyToGrowth / growthRequiredEnergy));
      this.currentSize = this.getEffectiveSize();
      super.gainEnergy(energyToPool);
      return;
    }
    super.gainEnergy(amount);
  }

  // ── Stamina e Fadiga ─────────────────────────────────────────────────
  updateStamina(wantsSprint, curSpeed = 0) {
    const health = this.genes.health ?? 0.5;
    if (wantsSprint && !this.isExhausted && this.stamina > 0) {
      this.isSprinting = true;
      const isCarnivore = (this.genes?.diet?.meat || 0) > 0.45;
      const sizeTax = (0.7 + this.getEffectiveSize() * 0.7) * (isCarnivore ? 0.72 : 1.0);
      const drain = (2.4 * sizeTax) / (0.8 + health * 0.4);
      this.stamina = Math.max(0.0, this.stamina - drain);
      if (this.stamina <= 0.0) {
        this.stamina = 0.0;
        this.isExhausted = true;
        this.isSprinting = false;
      }
    } else {
      this.isSprinting = false;
      const isResting = curSpeed < 0.35;
      const baseRecovery = isResting ? 3.4 : 1.8;
      const energyScale = this.energy < 15.0 ? 0.45 : 1.0;
      const recovery = baseRecovery * (0.75 + health * 0.6) * energyScale;
      this.stamina = Math.min(this.maxStamina, this.stamina + recovery);
      if (this.isExhausted && this.stamina >= this.maxStamina * 0.35) {
        this.isExhausted = false;
      }
    }
  }

  // ── Metabolismo (Equação base de Kleiber preservada) ─────────────────
  calculateMetabolicCost(curSeason, inWater, cell = null, engine = null) {
    const g = this.genes;
    const curSpeed = Math.hypot(this.vx || 0, this.vy || 0);
    const massKg = 5.0 + this.getEffectiveSize() * 70.0;
    const basalMetabolism = 0.06 * Math.pow(massKg / 40.0, 0.75);
    const locomotionCost = 0.04 * Math.pow(curSpeed / 2.0, 1.5);

    const meatRatio = g.diet?.meat || 0.0;
    const sizeScale = 0.80 + (g.size ?? 0.5) * 0.45;
    this.maxEnergy = (100.0 + meatRatio * 80.0) * sizeScale;
    const fastingEfficiency = 1.0 - meatRatio * 0.15;

    const localTemp = engine?.climate?.getCellTemperature
      ? engine.climate.getCellTemperature(cell, curSeason)
      : (curSeason.temp + (cell?.localTempOffset ?? 0.0));
    const tempDiff = Math.abs((g.thermal || 0.0) - localTemp);
    const thermalFactor = 1.0 + (tempDiff > 0.4 ? 0.3 : 0.0) * curSeason.thermalCost;

    let totalCost = (basalMetabolism * fastingEfficiency + locomotionCost) * thermalFactor;

    const aquatic = g.aquatic ?? 0.15;
    if (inWater) {
      if (aquatic < 0.35) {
        totalCost += (0.35 - aquatic) * 0.30;
        this.vx *= 0.65;
        this.vy *= 0.65;
        this.stateLabel = 'Nadando com Esforço!';
      } else {
        totalCost *= 0.80;
      }
    } else {
      if (aquatic > 0.70) {
        totalCost += (aquatic - 0.70) * 0.25;
        this.vx *= 0.75;
        this.vy *= 0.75;
        this.stateLabel = 'Rastejando em Terra!';
      }
    }

    if (this.isDiseased) {
      this.diseaseTimer--;
      totalCost += 0.12;
      if (this.diseaseTimer <= 0) this.isDiseased = false;
    }

    if (this.isPregnant) {
      this.gestationTicks--;
      totalCost += 0.08;
    }

    if (this.isSprinting) {
      totalCost += 0.03;
    }

    if (meatRatio > 0.45 && this.energy < 24.0 && this.state !== 'hunting') {
      totalCost *= 0.78;
    }

    const metabolismMul = engine?.equilibriumSettings?.metabolismMultiplier ?? 1.0;
    return totalCost * metabolismMul;
  }

  tick(curSeason, engine, newOffspring, deadAnimals, currentCell = null) {
    this.ageOneTick();

    const lifespanMul = engine?.equilibriumSettings?.lifespanMultiplier ?? 1.0;

    // Sincroniza crescimento caso a idade tenha sido ajustada externamente no spawn inicial
    if (this.age - this._lastTickAge > 1) {
      this.syncGrowthWithExternalAge();
    }
    this._lastTickAge = this.age;
    this.updateLifeStage(lifespanMul);

    // Conversão suave de reservas em crescimento se o juvenil estiver bem alimentado
    if (this.lifeStage === 'juvenile' && this.growthProgress < 1.0 && this.energy > 50.0) {
      const growthRequiredEnergy = 24.0 * (0.6 + (this.genes.size ?? 0.5) * 0.8);
      const passiveGrowthEnergy = 0.10;
      this.energy = Math.max(0, this.energy - passiveGrowthEnergy);
      this.growthProgress = Math.min(1.0, this.growthProgress + (passiveGrowthEnergy / growthRequiredEnergy));
      this.updateLifeStage(lifespanMul);
    }

    if (this.mateCooldown > 0) this.mateCooldown--;
    if (this.attackCooldown > 0) this.attackCooldown--;

    const gridRows = engine?.gridRows ?? (engine?.grid?.length || 22);
    const gridCols = engine?.gridCols ?? (engine?.grid?.[0]?.length || 32);
    const cellSize = engine?.cellSize ?? 26;
    const curR = Math.max(0, Math.min(gridRows - 1, Math.floor(this.y / cellSize)));
    const curC = Math.max(0, Math.min(gridCols - 1, Math.floor(this.x / cellSize)));
    const cell = currentCell || engine?.grid?.[curR]?.[curC] || null;
    const inWater = cell?.biome === 'water';

    // Atualiza camuflagem com base na GridCell atual
    this.calculateCamouflage(cell);

    const cost = this.calculateMetabolicCost(curSeason, inWater, cell, engine);

    // Gestação, abortos e partos
    if (this.isPregnant) {
      if (this.energy < 22.0) {
        this.isPregnant = false;
        this.pregnantGenes = null;
        this.pregnantSpeciesName = null;
        this.pregnantBaseSpecies = null;
        this.pregnantRootName = null;
        this.pregnantSpeciation = null;
        this.stateLabel = '⚠️ Aborto por Inanição';
        if (typeof toast === 'function' && Math.random() < 0.18) {
          toast(`⚠️ ${this.name} sofreu aborto espontâneo por falta de comida!`);
        }
      } else if (this.gestationTicks <= 0) {
        this.isPregnant = false;
        const clutch = this.pregnantClutchSize || 1;
        const babyGenes = this.pregnantGenes || this.genes;
        const babySpeed = (0.5 + (babyGenes.speed || 0.5) * 1.5);

        const spec = this.pregnantSpeciation;
        if (spec?.diverged && engine) {
          const isNew = engine.registerSpecies(
            this.pregnantSpeciesName,
            'animal',
            babyGenes,
            this.pregnantBaseSpecies,
            this.pregnantRootName,
            spec.traitName + ' ' + spec.desc,
            {
              parentSpeciesId: spec.parentSpeciesId,
              originTick: engine.tickCount,
              originBiome: cell?.biome || spec.originBiome,
              geneticDistance: spec.distance,
              speciationThreshold: spec.threshold
            }
          );

          if (isNew) {
            const fn = typeof notifyNewSpecies === 'function' ? notifyNewSpecies : (typeof toast === 'function' ? toast : null);
            if (fn) fn(`🧬 Nova Espécie: "${this.pregnantSpeciesName}" surgiu por adaptação de ${spec.traitName}!`);
          }
        }

        for (let b = 0; b < clutch; b++) {
          const baby = new Animal(
            'anim_' + Math.random().toString(36).substr(2, 9),
            this.pregnantSpeciesName || this.speciesName,
            this.pregnantSpeciesName || this.speciesName,
            Math.max(10, Math.min((gridCols * cellSize) - 10, this.x + (Math.random() * 14 - 7))),
            Math.max(10, Math.min((gridRows * cellSize) - 10, this.y + (Math.random() * 14 - 7))),
            babyGenes,
            this.customImages
          );
          baby.vx = (Math.random() - 0.5) * babySpeed;
          baby.vy = (Math.random() - 0.5) * babySpeed;
          baby.energy = (babyGenes.diet?.meat || 0) > 0.45 ? 64.0 : 42.0;
          baby.stateLabel = 'Recém-nascido (Frágil)';
          baby.mateCooldown = 60;
          baby.parentId = this.id;
          newOffspring.push(baby);
        }
        this.pregnantGenes = null;
        this.pregnantSpeciesName = null;
        this.pregnantBaseSpecies = null;
        this.pregnantRootName = null;
        this.pregnantSpeciation = null;
        this.stateLabel = 'Deu à luz!';
      }
    }

    this.consumeEnergy(cost);

    const g = this.genes;
    const baseMaxLifespan = this.maxLifespan || ((g.diet?.meat || 0) > 0.45 ? (950 + (g.size || 0.5) * 300) : (700 + (g.size || 0.5) * 150));
    const effectiveMaxLifespan = Math.round(baseMaxLifespan * lifespanMul);

    if (this.energy <= 0 || this.age > effectiveMaxLifespan) {
      if (engine?.animalMetrics) {
        if (this.energy <= 0) engine.animalMetrics.energyDeaths++;
        else engine.animalMetrics.ageDeaths++;

        if (this.age < 50) engine.animalMetrics.juvenileDeaths++;
        else engine.animalMetrics.adultDeaths++;

        if (this.isDiseased) engine.animalMetrics.sickDeaths++;
        else engine.animalMetrics.healthyDeaths++;
      }

      this.alive = false;
      deadAnimals.push(this);
      return;
    }

    // Execução da IA e tomada de decisão
    this.updateAI(engine, newOffspring, cell);

    // Impede que inércia faça animais terrestres invadirem água involuntariamente na margem
    const aquaticGene = g.aquatic ?? 0.15;
    if (aquaticGene < 0.35 && !inWater && engine?.grid) {
      const nextR = Math.max(0, Math.min(gridRows - 1, Math.floor((this.y + this.vy) / cellSize)));
      const nextC = Math.max(0, Math.min(gridCols - 1, Math.floor((this.x + this.vx) / cellSize)));
      if (engine.grid[nextR]?.[nextC]?.biome === 'water') {
        const curSpd = Math.hypot(this.vx, this.vy);
        const safeAng = this._steerForTerrain(engine, Math.atan2(this.vy, this.vx), false);
        this.vx = Math.cos(safeAng) * curSpd;
        this.vy = Math.sin(safeAng) * curSpd;
      }
    }

    this.x += this.vx;
    this.y += this.vy;

    // Dispersão zoocórica de sementes ingeridas
    if (this.carriedSeed) {
      this.carriedSeed.dropTimer--;
      if (this.carriedSeed.dropTimer <= 0) {
        const ar = Math.floor(this.y / cellSize);
        const ac = Math.floor(this.x / cellSize);
        const targetCell = engine?.grid?.[ar]?.[ac];

        if (targetCell && targetCell.biome !== 'water' && !targetCell.plant && engine.plants.length < gridCols * gridRows * 0.70) {
          const baseName = this.carriedSeed.speciesName;
          const speciesData = engine.speciesRegistry[baseName] || {};
          const founderGenes = speciesData.founderGenes || this.carriedSeed.genes;
          const rootName = speciesData.rootName || baseName.replace(/\s*(Espinhosa|Indefesa|Gigante|Rasteira|Árida|Aquática|Pioneira|Tardia|Tropical|Boreal)/g, '').trim();

          const speciation = Genome.evaluatePlantSpeciation(this.carriedSeed.genes, founderGenes, {
            parentSpeciesId: speciesData.id || baseName,
            originTick: engine.tickCount,
            originBiome: targetCell.biome || engine.worldConfig?.biome || null
          });
          let childSpeciesName = baseName;

          if (speciation.diverged) {
            Genome.applyPlantSpeciationBoost(this.carriedSeed.genes, founderGenes, speciation);
            childSpeciesName = rootName + ' ' + speciation.desc;
            if (childSpeciesName === baseName) {
              childSpeciesName = `${rootName} ${speciation.desc} II`;
            }
            const isNew = engine.registerSpecies(
              childSpeciesName,
              'plant',
              this.carriedSeed.genes,
              baseName,
              rootName,
              speciation.traitName + ' ' + speciation.desc,
              {
                parentSpeciesId: speciation.parentSpeciesId,
                originTick: speciation.originTick,
                originBiome: speciation.originBiome,
                geneticDistance: speciation.distance,
                speciationThreshold: speciation.threshold
              }
            );
            if (isNew) {
              const fn = typeof notifyNewSpecies === 'function' ? notifyNewSpecies : (typeof toast === 'function' ? toast : null);
              if (fn) fn('🌿 Nova Linhagem Vegetal (Zoocoria): "' + childSpeciesName + '" germinou após dispersão animal!');
            }
          }

          const seedPlant = new Plant(
            'plant_' + Math.random().toString(36).substr(2, 9),
            childSpeciesName,
            ar, ac,
            cellSize,
            this.carriedSeed.genes || {},
            this.carriedSeed.customImages || {}
          );
          seedPlant.growth = 0.22;
          seedPlant.energy = 40.0;
          targetCell.plant = seedPlant;
          targetCell.addOrganicBiomass(5.0);
          engine.plants.push(seedPlant);
          if (engine.plantMetrics) engine.plantMetrics.reproduced++;
        }
        this.carriedSeed = null;
      }
    }

    const margin = 12;
    const maxX = gridCols * cellSize - margin;
    const maxY = gridRows * cellSize - margin;
    this.clampToBounds(margin, maxX, maxY);
  }

  static getBreedingSeasonInfo(val = 0.0) {
    const v = val ?? 0.0;
    if (v <= 0.20) return { targetSeason: -1, label: '🗓️ Todas (Oportunista)' };
    if (v <= 0.40) return { targetSeason: 0, label: '🌸 Primavera' };
    if (v <= 0.60) return { targetSeason: 1, label: '☀️ Verão' };
    if (v <= 0.80) return { targetSeason: 2, label: '🍂 Outono' };
    return { targetSeason: 3, label: '❄️ Inverno' };
  }

  /**
   * Regulação reprodutiva orgânica baseada em Lotka-Volterra e capacidade de suporte (K):
   * todo animal (carnívoro, herbívoro ou onívoro) reduz ou interrompe a reprodução quando faltam recursos.
   */
  computeResourceReproductionFactor(engine, isCarnivore) {
    if (!engine) return 1.0;

    const carnList = engine._carnivores || engine.animals.filter(a => a.alive && (a.genes?.diet?.meat || 0) > 0.45);
    const herbList = engine._herbivores || engine.animals.filter(a => a.alive && (a.genes?.diet?.meat || 0) <= 0.45);
    const carnCount = Math.max(1, carnList.length);
    const herbCount = Math.max(0, herbList.length);

    // Resposta numérica de carnívoros (razão presa/predador - Lei de Lindeman ~10% / Lotka-Volterra)
    const ppp = herbCount / carnCount;
    let carnResourceFactor;
    if (carnCount <= 3 && herbCount >= 8) {
      carnResourceFactor = Math.min(0.85, 1.0 / (1.0 + Math.exp(-0.75 * (ppp - 6.0))));
    } else if (ppp <= 4.0 || herbCount < 6) {
      carnResourceFactor = 0.0;
    } else {
      carnResourceFactor = 1.0 / (1.0 + Math.exp(-0.75 * (ppp - 9.0)));
    }

    // Resposta logística de herbívoros (biomassa vegetal efetiva vs densidade de herbívoros)
    // No modo Econômico/Longevo, limita a densidade de suporte (~42%) para manter populações enxutas e poupar CPU
    const plantBiomass = engine._effectivePlantBiomass ?? ((engine.plants?.length || 0) * 0.5);
    const carcassBonus = (engine.carcasses?.length || 0) * 0.25;
    const ecoCapacityScale = engine.equilibriumSettings?.ecoLongevityMode ? 0.42 : 1.0;
    const effectivePlantUnits = Math.max(0.25, plantBiomass * ecoCapacityScale);
    const herbPerPlant = herbCount / effectivePlantUnits;

    let herbResourceFactor;
    if (plantBiomass < 1.5 || herbPerPlant >= 4.0) {
      herbResourceFactor = 0.0;
    } else {
      herbResourceFactor = 1.0 / (1.0 + Math.exp(1.6 * (herbPerPlant - 2.0)));
    }

    const meatAffinity = this.genes?.diet?.meat || 0;
    const plantAffinity = this.genes?.diet?.plant || 0;
    const carcassAffinity = this.genes?.diet?.carcass || 0;
    const niche = engine._nicheSignals;

    let baseFactor;
    if (isCarnivore) {
      const scavengerRelief = Math.min(0.15, carcassBonus * 0.03);
      baseFactor = Math.max(0.0, Math.min(1.0, carnResourceFactor + (carnResourceFactor > 0 ? scavengerRelief : 0)));
    } else if (meatAffinity > 0.15 && plantAffinity > 0.15) {
      const wMeat = meatAffinity / (meatAffinity + plantAffinity);
      baseFactor = Math.max(0.0, Math.min(1.0, herbResourceFactor * (1 - wMeat) + carnResourceFactor * wMeat));
    } else {
      baseFactor = Math.max(0.0, Math.min(1.0, herbResourceFactor));
    }

    // Liberação ecológica (Adaptive Radiation): quem já explora um nicho vago abundante sofre menos bloqueio
    if (niche) {
      if (niche.vacantPredator && meatAffinity >= 0.18) {
        baseFactor = Math.max(baseFactor, Math.min(0.92, Math.max(0.55, carnResourceFactor)));
      }
      if (niche.vacantHerbivore && plantAffinity >= 0.10) {
        const plantFloor = plantAffinity >= 0.22 ? 0.60 : 0.38;
        baseFactor = Math.max(baseFactor, Math.min(0.92, Math.max(plantFloor, herbResourceFactor)));
      }
      if (niche.vacantScavenger && carcassAffinity >= 0.18) {
        baseFactor = Math.max(baseFactor, 0.72);
      }
    }

    return baseFactor;
  }

  /**
   * Busca parceiro reprodutivo e gerencia acasalamento/especiação.
   * Regulação natural por reservas energéticas, recursos ecológicos (Lotka-Volterra), estação e densidade.
   * Juvenis não podem entrar em seekMate().
   */
  seekMate(engine, viewDist, isCarnivore, currentCell = null) {
    if (this.lifeStage === 'juvenile' || this.growthProgress < 1.0) {
      this.isSeekingMate = false;
      return null;
    }

    const g = this.genes;

    // Fator de recursos disponíveis (Lotka-Volterra para predadores e capacidade de suporte para herbívoros)
    const resourceFactor = this.computeResourceReproductionFactor(engine, isCarnivore);
    if (resourceFactor <= 0.02) {
      this.isSeekingMate = false;
      return null;
    }

    // Fator sazonal natural baseado no gene breedingSeason
    const curSeasonIdx = engine?.seasonIndex ?? 0;
    const { targetSeason } = Animal.getBreedingSeasonInfo(g.breedingSeason ?? 0.0);
    let seasonMultiplier = 1.0;
    if (targetSeason !== -1) {
      if (curSeasonIdx === targetSeason) {
        seasonMultiplier = 1.35;
      } else {
        const diff = Math.abs(curSeasonIdx - targetSeason);
        seasonMultiplier = (diff === 1 || diff === 3) ? 0.55 : 0.22;
      }
    }

    // Densidade local suave (competição espacial natural sem bloqueio global repentino)
    let localConspecifics = 0;
    const crowdingRadius = Math.max(60, viewDist * 0.85);
    for (let i = 0; i < engine.animals.length; i++) {
      const other = engine.animals[i];
      if (other !== this && other.alive && other.speciesName === this.speciesName) {
        const dist = Math.hypot(other.x - this.x, other.y - this.y);
        if (dist < crowdingRadius) localConspecifics++;
      }
    }
    const localDensityFactor = 1.0 / (1.0 + Math.max(0, localConspecifics - 4) * 0.14);

    // Excedente energético natural: quanto mais bem alimentado, maior o ímpeto reprodutivo
    const energyRatio = this.energy / Math.max(1, this.maxEnergy);
    const energyDrive = Math.max(0.05, (energyRatio - 0.45) * 1.8);

    // Senescência ('elder'), escassez de recursos e modo econômico reduzem diretamente a probabilidade de acasalamento
    const reproMul = engine.equilibriumSettings?.reproductionMultiplier ?? 1.0;
    const reproductionFactor = energyDrive * seasonMultiplier * localDensityFactor * resourceFactor * (this.fertilityFactor ?? 1.0) * reproMul;

    if (this.isSeekingMate && (this.energy < this.maxEnergy * 0.45 || this.mateCooldown > 0)) {
      this.isSeekingMate = false;
    }

    const canStartReproduction = this.isSeekingMate || Math.random() < Math.min(0.95, reproductionFactor);
    const carnCountNow = engine._carnivores?.length ?? 0;
    const herbCountNow = engine._herbivores?.length ?? 0;
    const isCarnBottleneckRecovery = isCarnivore && carnCountNow <= 4 && herbCountNow >= 16;
    const isVacantHerbRecovery = Boolean(engine._nicheSignals?.vacantHerbivore && (g.diet?.plant || 0) >= 0.10);
    const ecoThresBoost = engine.equilibriumSettings?.ecoLongevityMode ? 0.08 : 0.0;
    const reproEnergyThreshold = isCarnivore
      ? (this.maxEnergy * ((isCarnBottleneckRecovery || isVacantHerbRecovery) ? 0.50 : (0.62 + ecoThresBoost)))
      : (this.maxEnergy * (0.65 + ecoThresBoost));

    if (
      !canStartReproduction ||
      this.energy <= reproEnergyThreshold ||
      this.age <= 40 ||
      this.mateCooldown !== 0 ||
      this.isDiseased ||
      this.isPregnant
    ) {
      return null;
    }

    const mateSearchRadius = isCarnivore
      ? (carnCountNow <= 4 ? Math.max(viewDist * 6.0, 1400) : Math.max(viewDist * 4.0, 820))
      : (viewDist * 1.25);
    let bestMate = null, minMDist = mateSearchRadius, bestMateScore = Infinity;
    const myMeat = g.diet?.meat ?? 0.05;
    const myPlant = g.diet?.plant ?? 0.85;
    const myCarcass = g.diet?.carcass ?? 0.10;
    const isNicheMutant = (myMeat >= 0.18 && myMeat <= 0.50) || myCarcass >= 0.22;

    engine.animals.forEach(other => {
      if (
        other === this ||
        !other.alive ||
        other.lifeStage === 'juvenile' ||
        (other.growthProgress ?? 1.0) < 1.0 ||
        other.mateCooldown > 0 ||
        other.isDiseased ||
        other.isPregnant
      ) {
        return;
      }

      const otherIsCarnivore = (other.genes.diet?.meat || 0) > 0.45;
      const otherReproThreshold = otherIsCarnivore ? (other.maxEnergy * 0.50) : (other.maxEnergy * 0.50);
      if (other.energy <= otherReproThreshold) return;

      const genDist = Genome.getGeneticDistance(this.genes, other.genes);
      let isCompatible = false;
      if (other.speciesName === this.speciesName || genDist < Genome.MATE_COMPATIBILITY_THRESHOLD) {
        isCompatible = true;
      }
      if (genDist >= Genome.MATE_INCOMPATIBILITY_THRESHOLD) {
        isCompatible = false;
      }

      if (isCompatible) {
        const d = Math.hypot(other.x - this.x, other.y - this.y);
        if (d <= mateSearchRadius) {
          // Acasalamento assortativo leve: mutantes de nicho priorizam parceiros de dieta semelhante (evita diluição)
          const otherDiet = other.genes?.diet || {};
          const dietDiff = Math.abs(myMeat - (otherDiet.meat ?? 0.05))
            + Math.abs(myPlant - (otherDiet.plant ?? 0.85))
            + Math.abs(myCarcass - (otherDiet.carcass ?? 0.10));
          const assortativePenalty = isNicheMutant ? dietDiff * 240 : dietDiff * 45;
          const score = d + assortativePenalty;
          if (score < bestMateScore) {
            bestMateScore = score;
            minMDist = d;
            bestMate = other;
          }
        }
      }
    });

    if (!bestMate) return null;

    this.isSeekingMate = true;
    this.stateLabel = 'Buscando Parceiro';

    if (minMDist < 16) {
      this.vx *= 0.1; this.vy *= 0.1;
      this.isSeekingMate = false;
      bestMate.isSeekingMate = false;

      // Falha de concepção proporcional à fertilidade em senescência (custo leve de cortejo se infértil)
      const pairFertility = ((this.fertilityFactor ?? 1.0) + (bestMate.fertilityFactor ?? 1.0)) / 2;
      if (pairFertility < 1.0 && Math.random() > pairFertility) {
        const courtshipCost = isCarnivore ? 6.0 : 5.0;
        this.energy -= courtshipCost;
        bestMate.energy -= courtshipCost;
        this.mateCooldown = 25;
        bestMate.mateCooldown = 25;
        this.stateLabel = 'Acasalamento Infértil (Senescência)';
        return { mated: true };
      }

      const metCostScale = Math.max(0.55, engine.equilibriumSettings?.metabolismMultiplier ?? 1.0);
      const mateCost = (isCarnivore ? 24.0 : 20.0) * metCostScale;
      this.energy -= mateCost;
      bestMate.energy -= mateCost;

      // Cooldown de acasalamento aumenta quando recursos estão escassos ou em modo econômico
      const baseCooldown = isCarnivore
        ? (90 + (1.0 - resourceFactor) * 95)
        : (70 + (1.0 - resourceFactor) * 85);
      const mateCooldownVal = Math.round(baseCooldown / Math.max(0.22, reproMul));
      this.mateCooldown = mateCooldownVal;
      bestMate.mateCooldown = mateCooldownVal;

      const baseSpecies = this.speciesName;
      const speciesData = engine.speciesRegistry[baseSpecies] || {};
      const founderGenes = speciesData.founderGenes || g;
      const rootName = speciesData.rootName || baseSpecies.replace(/\s*(Gigante|Pigmeu|Tropical|Polar|Veloz|Robusto|Predador|Herbívoro|Necrófago|Aquático|Terrestre|Gregário|Solitário|Protetor|Independente|Superior|Reduzido)/g, '').trim();

      const childGenes = {};
      const allGeneKeys = new Set([
        ...Object.keys(g),
        ...Object.keys(bestMate.genes)
      ]);

      const mutMul = engine.equilibriumSettings?.mutationRateMultiplier ?? 1.0;
      const nicheSignals = engine._nicheSignals || null;

      allGeneKeys.forEach(k => {
        if (k === 'diet') {
          const dietA = g.diet || {};
          const dietB = bestMate.genes.diet || {};
          const avgDiet = {
            meat: ((dietA.meat ?? 0.05) + (dietB.meat ?? 0.05)) / 2,
            plant: ((dietA.plant ?? 0.85) + (dietB.plant ?? 0.85)) / 2,
            carcass: ((dietA.carcass ?? 0.10) + (dietB.carcass ?? 0.10)) / 2,
          };
          childGenes.diet = Genome.mutateAndNormalizeDiet(avgDiet, mutMul, nicheSignals);
        } else {
          const geneA = g[k] ?? bestMate.genes[k] ?? 0.5;
          const geneB = bestMate.genes[k] ?? g[k] ?? 0.5;
          const avg = (geneA + geneB) / 2;

          if (k === 'colorHue') {
            childGenes[k] = Math.round((avg + (Math.random() * 20 - 10) * mutMul + 360) % 360);
          } else if (k === 'thermal') {
            childGenes[k] = parseFloat(
              Math.max(-1.0, Math.min(1.0, avg + (Math.random() * 0.1 - 0.05) * mutMul)).toFixed(2)
            );
          } else {
            childGenes[k] = parseFloat(
              Math.max(0.05, Math.min(1.0, avg + (Math.random() * 0.12 - 0.06) * mutMul)).toFixed(2)
            );
          }
        }
      });

      // Co-adaptação leve de agressividade quando uma linhagem passa a explorar predação em nicho vago
      if (nicheSignals?.vacantPredator && (childGenes.diet?.meat ?? 0) > (g.diet?.meat ?? 0) + 0.03) {
        childGenes.aggression = parseFloat(Math.min(1.0, (childGenes.aggression ?? 0.25) + 0.04 * mutMul).toFixed(2));
      }

      const speciationCheck = Genome.evaluateAnimalSpeciation(childGenes, founderGenes, {
        parentSpeciesId: speciesData.id || baseSpecies,
        originTick: engine.tickCount,
        originBiome: currentCell?.biome || engine.worldConfig?.biome || null
      });
      let finalSpeciesName = baseSpecies;

      if (speciationCheck.diverged) {
        Genome.applyAnimalSpeciationBoost(childGenes, founderGenes, speciationCheck);
        finalSpeciesName = `${rootName} ${speciationCheck.desc}`;
        if (finalSpeciesName === baseSpecies) {
          finalSpeciesName = `${rootName} ${speciationCheck.desc} II`;
        }
      }

      const gestA = g.gestation ?? 0.45;
      const gestB = bestMate.genes?.gestation ?? 0.45;
      const avgOffspring = ((g.offspringCount ?? 0.4) + (bestMate.genes?.offspringCount ?? 0.4)) / 2;

      let clutchSize;
      if (reproMul < 0.70) {
        // Modo Econômico/Longevo: ninhadas reduzidas para manter população enxuta e poupar CPU
        clutchSize = (!isCarnivore && avgOffspring > 0.75 && resourceFactor >= 0.75 && Math.random() < 0.28) ? 2 : 1;
      } else if (isCarnivore) {
        clutchSize = (avgOffspring > 0.55 && resourceFactor >= 0.55 && Math.random() < 0.65) ? 2 : 1;
      } else {
        if (resourceFactor < 0.45) {
          clutchSize = 1;
        } else {
          clutchSize = avgOffspring > 0.72
            ? (Math.random() < 0.5 * resourceFactor ? 3 : 2)
            : (avgOffspring > 0.45 && Math.random() < 0.65 * resourceFactor ? 2 : 1);
        }
      }
      if (this.lifeStage === 'elder' && pairFertility < 0.6) {
        clutchSize = 1;
      } else if (reproMul >= 0.70 && speciationCheck.diverged && clutchSize < 2 && resourceFactor >= 0.50) {
        clutchSize = 2;
      }

      this.isPregnant = true;
      const gestFactor = isCarnivore ? 1.15 : 0.90;
      this.gestationTicks = Math.max(15, Math.round((28 + ((gestA + gestB) / 2) * 35) * gestFactor));
      this.pregnantGenes = childGenes;
      this.pregnantSpeciesName = finalSpeciesName;
      this.pregnantBaseSpecies = baseSpecies;
      this.pregnantRootName = rootName;
      this.pregnantSpeciation = speciationCheck;
      this.pregnantClutchSize = clutchSize;
      this.stateLabel = 'Iniciou Gestação';

      return { mated: true };
    }

    return {
      mated: false,
      targetX: bestMate.x,
      targetY: bestMate.y,
      desiredSpeed: this.cruiseSpeed * 1.35
    };
  }

  updateAI(engine, newOffspring, currentCell = null) {
    const g = this.genes;
    const isCarnivore = (g.diet?.meat || 0) > 0.45;
    const curSpeed = Math.hypot(this.vx || 0, this.vy || 0);

    const hungerRatio = Math.max(0, 1.0 - (this.energy / this.maxEnergy));
    const hungerVisionBonus = isCarnivore ? (1.0 + hungerRatio * 0.5) : 1.0;
    const viewDist = (45 + g.perception * 130) * (isCarnivore ? 1.4 : 1.0) * hungerVisionBonus;
    this.effectivePerception = viewDist;

    const speedPenalty = this.isDiseased ? 0.65 : (this.isPregnant ? 0.82 : 1.0);
    const gridRows = engine?.gridRows ?? (engine?.grid?.length || 22);
    const gridCols = engine?.gridCols ?? (engine?.grid?.[0]?.length || 32);
    const cellSize = engine?.cellSize ?? 26;
    const curR = Math.max(0, Math.min(gridRows - 1, Math.floor(this.y / cellSize)));
    const curC = Math.max(0, Math.min(gridCols - 1, Math.floor(this.x / cellSize)));
    const cell = currentCell || engine?.grid?.[curR]?.[curC] || null;
    const inWater = cell?.biome === 'water';
    const aquatic = g.aquatic ?? 0.15;

    const terrainSpeedFactor = inWater
      ? (0.30 + aquatic * 0.90)
      : (1.10 - aquatic * 0.55);

    const maxSpeed = (0.7 + g.speed * 2.2) * speedPenalty * terrainSpeedFactor * (this.ageSpeedFactor ?? 1.0);
    this.cruiseSpeed = maxSpeed * 0.48;
    this.sprintSpeed = maxSpeed * 1.12;

    let targetX = null, targetY = null;
    let desiredSpeed = this.cruiseSpeed;
    let wantsSprint = false;

    this.state = 'wandering';
    this.stateLabel = this.isDiseased
      ? `☣️ Infectado (${this.diseaseTimer}t)`
      : (this.isPregnant ? `🤰 Gestante (${this.gestationTicks}t)` : 'Forrageando');

    // 1. Fuga de Predadores (Sprint consome Stamina)
    if (!isCarnivore) {
      const fleePerceptionBonus = (g.perception ?? 0.5) * 60.0 * (engine.equilibriumSettings?.fleePerceptionFactor ?? 1.0);
      const maxFleeDist = Math.min(viewDist, 32.0 + fleePerceptionBonus);
      let threat = null, minTDist = maxFleeDist;
      const myEffectiveSize = this.getEffectiveSize();

      engine.animals.forEach(other => {
        if (other !== this && other.alive && (other.genes.diet?.meat || 0) > 0.45) {
          const otherEffectiveSize = typeof other.getEffectiveSize === 'function'
            ? other.getEffectiveSize()
            : (other.genes.size || 0.5);
          if (otherEffectiveSize * (1.0 + (other.genes.aggression || 0.3) * 0.5) > myEffectiveSize) {
            const d = Math.hypot(other.x - this.x, other.y - this.y);
            const effectiveDetect = this.computeEffectivePerception(maxFleeDist, other);
            if (d <= effectiveDetect && d < minTDist) { minTDist = d; threat = other; }
          }
        }
      });

      if (threat) {
        if (engine.aiMetrics) engine.aiMetrics.fleeEvents++;
        this.state = 'fleeing';
        this.isSeekingMate = false;
        this.fleeTicks = (this.fleeTicks || 0) + 1;
        wantsSprint = true;

        if (!this.isExhausted && this.stamina > 0) {
          const staminaBoost = this.stamina < 20 ? (this.stamina / 20) : 1.0;
          desiredSpeed = this.cruiseSpeed + (this.sprintSpeed - this.cruiseSpeed) * staminaBoost;
          this.stateLabel = 'Fugindo de Predador!';
        } else {
          desiredSpeed = this.cruiseSpeed * 0.85;
          this.stateLabel = 'Fugindo (Exausto!)';
        }

        this.updateStamina(wantsSprint, curSpeed);

        const rawFleeAngle = Math.atan2(this.y - threat.y, this.x - threat.x);
        const safeFleeAngle = this._steerForTerrain(engine, rawFleeAngle, inWater);
        this.vx = this.vx * 0.50 + Math.cos(safeFleeAngle) * desiredSpeed * 0.50;
        this.vy = this.vy * 0.50 + Math.sin(safeFleeAngle) * desiredSpeed * 0.50;
        return;
      } else if (this.fleeTicks > 0) {
        this.fleeTicks = Math.max(0, this.fleeTicks - 2);
      }
    }

    // 2. Busca por Alimento
    const satietyRatio = engine.equilibriumSettings?.predatorSatietyThreshold ?? 0.72;
    const hungerThreshold = isCarnivore
      ? (this.maxEnergy * Math.max(0.2, satietyRatio))
      : (this.maxEnergy * 0.78);
    if (this.energy < hungerThreshold) {
      // A. Necrofagia (olfato de carniça + prioridade inteligente vs caça)
      const carcassDiet = g.diet?.carcass || 0;
      const isScavenger = carcassDiet >= 0.30;
      const minCarcassFloor = engine._nicheSignals?.vacantScavenger ? 0.04 : 0.06;
      const carcassHungerThreshold = (isCarnivore || isScavenger || carcassDiet >= 0.15)
        ? (this.maxEnergy * 0.80)
        : (this.maxEnergy * 0.42);
      let bestCarcass = null, minCDist = (isCarnivore || isScavenger) ? Math.max(viewDist * 1.35, 220) : viewDist;
      if (carcassDiet >= minCarcassFloor && this.energy < carcassHungerThreshold) {
        engine.carcasses.forEach(c => {
          if (!c || c.remainingEnergy <= 0) return;
          const isConspecificCarcass = (c.speciesName === this.speciesName);
          if (isConspecificCarcass && (!isCarnivore || this.energy >= this.maxEnergy * 0.18)) return;

          const d = Math.hypot(c.x - this.x, c.y - this.y);
          if (d < minCDist) { minCDist = d; bestCarcass = c; }
        });
      }

      // B. Predação Contínua (Carnívoros e Onívoros oportunistas com meat >= 0.18, sem degrau binário)
      const meatRatio = g.diet?.meat || 0;
      const satietyThreshold = this.maxEnergy * (isCarnivore ? satietyRatio : Math.min(0.76, 0.45 + meatRatio * 0.45));
      const canHuntAgent = meatRatio >= 0.18;
      const huntEfficiency = Math.min(1.0, 0.40 + meatRatio * 0.80);
      let bestPrey = null, minPDist = viewDist;
      let matchedEffectivePerception = viewDist;
      const mySize = this.getEffectiveSize();

      if (canHuntAgent && this.energy < satietyThreshold) {
        const sizeAdvantage = 0.78 + meatRatio * 0.45 + (g.aggression || 0.3) * 0.55;
        // Resposta Funcional Holling Tipo III: quando presas ficam raras, refúgio espacial reduz detecção por predadores não famintos
        const herbCountNow = engine._herbivores?.length ?? 20;
        const carnCountNow = Math.max(1, engine._carnivores?.length ?? 1);
        const pppNow = herbCountNow / carnCountNow;
        let preyRefugeScale = 1.0;
        if (herbCountNow <= 10 && this.energy >= this.maxEnergy * 0.40) {
          preyRefugeScale = 0.06;
        } else if ((herbCountNow < 20 || (pppNow < 3.0 && herbCountNow < 32)) && this.energy >= this.maxEnergy * 0.36) {
          preyRefugeScale = Math.max(0.14, Math.min(1.0, Math.pow(herbCountNow / 22.0, 1.8)));
        }

        engine.animals.forEach(other => {
          if (other === this || !other.alive) return;
          const isSameSpecies = (other.speciesName === this.speciesName);
          // Evita fratricídio autodestrutivo de matilha (só ataca coespecífico se doente ou muito canibal)
          if (isSameSpecies && !other.isDiseased && (g.diet?.cannibalism ?? 0) < 0.35) return;

          // Garante avaliação inicial da camuflagem da presa mesmo no tick 1
          if (!other._camouflageEvaluated && engine?.grid && typeof other.calculateCamouflage === 'function') {
            const or = Math.max(0, Math.min(gridRows - 1, Math.floor(other.y / cellSize)));
            const oc = Math.max(0, Math.min(gridCols - 1, Math.floor(other.x / cellSize)));
            other.calculateCamouflage(engine.grid[or]?.[oc] || null);
          }

          const preySize = typeof other.getEffectiveSize === 'function'
            ? other.getEffectiveSize()
            : (other.genes.size || 0.5);
          const isTargetVulnerable = (mySize * sizeAdvantage) > preySize;

          if (isTargetVulnerable || (isCarnivore && this.energy < this.maxEnergy * 0.25)) {
            const effectivePerception = this.computeEffectivePerception(viewDist, other) * preyRefugeScale;
            const d = Math.hypot(other.x - this.x, other.y - this.y);
            if (d <= effectivePerception && d < minPDist) {
              minPDist = d;
              bestPrey = other;
              matchedEffectivePerception = effectivePerception;
            }
          }
        });
      }

      // Onívoro com alta afinidade vegetal prefere planta próxima se não estiver faminto e não houver nicho predador vago
      const preferPlantAsOmnivore = !isCarnivore && (g.diet?.plant || 0) > meatRatio * 1.6 && !engine._nicheSignals?.vacantPredator && this.energy > this.maxEnergy * 0.45 && minPDist > 45;
      if (preferPlantAsOmnivore) {
        bestPrey = null;
      }

      // Prioriza carcaça se ela estiver mais próxima do que a presa viva (ou se carnívoro estiver faminto e sem presa ao alcance imediato)
      const preferCarcass = bestCarcass && (
        !bestPrey ||
        minCDist < minPDist * 1.15 ||
        (this.energy < this.maxEnergy * 0.45 && minPDist > 70)
      );

      if (preferCarcass) {
        if (engine.aiMetrics) {
          engine.aiMetrics.carcassTargets++;
          engine.aiMetrics.carcassDistanceTotal += minCDist;
          if (minCDist >= 18) engine.aiMetrics.carcassFarTargets++;
          engine.aiMetrics.carcassMaxDistance = Math.max(engine.aiMetrics.carcassMaxDistance, minCDist);
        }
        targetX = bestCarcass.x;
        targetY = bestCarcass.y;
        desiredSpeed = this.cruiseSpeed * 1.25;
        this.stateLabel = minCDist < 26 ? 'Comendo Carcaça' : 'Farejando Carcaça';

        if (minCDist < 18) {
          if (engine.aiMetrics) {
            engine.aiMetrics.carcassMeals++;
            if (isCarnivore) engine.aiMetrics.carnivoreCarcassMeals++;
            else engine.aiMetrics.herbivoreCarcassMeals++;
          }
          this.vx *= 0.1; this.vy *= 0.1;
          const carcassCell = engine.grid[bestCarcass.r]?.[bestCarcass.c] || cell;
          const bite = bestCarcass.consumeBite(4.5, carcassCell);

          if (bestCarcass.speciesName === this.speciesName && Math.random() < 0.15) {
            if (engine.aiMetrics) engine.aiMetrics.prionInfections++;
            this.isDiseased = true;
            this.diseaseTimer = Math.min(180, (this.diseaseTimer || 0) + 100);
            this.stateLabel = '☣️ Canibalismo (Infectado por Príon!)';
            if (typeof toast === 'function' && Math.random() < 0.25) {
              toast(`☣️ ${this.name} contraiu Príon por necro-canibalismo!`);
            }
          }

          this.gainEnergy(bite * 0.85);
          this.updateStamina(false, 0);
          return;
        }
      } else if (bestPrey) {
        this.effectivePerception = matchedEffectivePerception;
        // Predição leve de trajetória para interceptar presa em movimento
        const leadFactor = Math.min(4.0, minPDist / Math.max(1.0, this.sprintSpeed * 6.0));
        targetX = bestPrey.x + (bestPrey.vx || 0) * leadFactor;
        targetY = bestPrey.y + (bestPrey.vy || 0) * leadFactor;
        this.state = 'hunting';

        // Stalking (trote econômico) quando longe (>95px) para guardar stamina pro bote final
        const inSprintZone = minPDist <= 95;
        wantsSprint = inSprintZone;

        if (inSprintZone && !this.isExhausted && this.stamina > 0) {
          const staminaBoost = this.stamina < 20 ? (this.stamina / 20) : 1.0;
          desiredSpeed = this.cruiseSpeed + (this.sprintSpeed - this.cruiseSpeed) * staminaBoost;
          this.stateLabel = 'Caçando Presa!';
        } else if (!inSprintZone) {
          desiredSpeed = this.cruiseSpeed * 1.32;
          this.stateLabel = 'Espreitando Presa';
        } else {
          // Quando exausto durante a perseguição, mantém trote sustentável recuperando stamina em vez de abandonar e girar aleatoriamente
          desiredSpeed = this.cruiseSpeed * 0.92;
          this.stateLabel = 'Caçando (Fôlego)';
          wantsSprint = false;
          if (minPDist > viewDist * 0.85) {
            targetX = null;
            targetY = null;
            this.state = 'wandering';
            desiredSpeed = this.cruiseSpeed;
          }
        }

        if (targetX !== null && minPDist < 22 && this.attackCooldown === 0) {
          this.attackCooldown = 14;
          this.vx *= 0.2; this.vy *= 0.2;

          const predAggro = (g.aggression || 0.3);
          const preySize = typeof bestPrey.getEffectiveSize === 'function'
            ? bestPrey.getEffectiveSize()
            : (bestPrey.genes.size || 0.5);

          const damage = (28.0 + predAggro * 35.0) * (mySize / Math.max(0.2, preySize)) * huntEfficiency;
          bestPrey.energy -= damage;

          if (bestPrey.energy <= 0) {
            bestPrey.alive = false;
            if (engine.aiMetrics) {
              if (bestPrey.speciesName === this.speciesName) engine.aiMetrics.cannibalAttacks++;
              else engine.aiMetrics.otherSpeciesKills++;
              if ((bestPrey.genes.diet?.meat || 0) > 0.45) engine.aiMetrics.carnivorePreyKills++;
              else engine.aiMetrics.nonCarnivorePreyKills++;
            }

            const meatGain = (42.0 + preySize * 52.0) * 0.72 * huntEfficiency;
            this.gainEnergy(meatGain);
            bestPrey.carcassEnergy = (42.0 + preySize * 52.0) * 0.28;
            this.stateLabel = 'Abateu Presa!';
            this.updateStamina(true, 0);
            return;
          } else {
            this.stateLabel = 'Atacando Presa!';
            bestPrey.vx += (this.vx * 1.2);
            bestPrey.vy += (this.vy * 1.2);
          }
        }
      }

      // C. Herbivoria Contínua (escala com diet.plant; plasticidade alimentar quando faltam presas)
      const plantDiet = g.diet?.plant || 0;
      const vacantHerbBoost = engine._nicheSignals?.vacantHerbivore ? 0.30 : 0.0;
      const plantHungerThreshold = this.maxEnergy * Math.min(0.78, Math.max(0.20, 0.14 + plantDiet * 1.10 + vacantHerbBoost));
      if (!targetX && plantDiet >= 0.10 && this.energy < plantHungerThreshold && engine.plants.length > 0) {
        let bestPlant = null, minPlDist = viewDist;
        engine.plants.forEach(p => {
          if (!p || p.growth < 0.15) return;
          const d = Math.hypot(p.x - this.x, p.y - this.y);
          if (d < minPlDist) { minPlDist = d; bestPlant = p; }
        });

        if (bestPlant) {
          if (engine.aiMetrics) engine.aiMetrics.plantTargets = (engine.aiMetrics.plantTargets || 0) + 1;
          targetX = bestPlant.x;
          targetY = bestPlant.y;
          desiredSpeed = this.cruiseSpeed * 1.15;
          this.stateLabel = 'Pastando';

          if (minPlDist < 16) {
            if (engine.aiMetrics) {
              engine.aiMetrics.plantApproaches++;
              engine.aiMetrics.herbivoreMeals++;
            }
            this.vx *= 0.1; this.vy *= 0.1;

            const plantDef = bestPlant.genes?.defense || 0;
            const defenseFactor = Math.max(0.18, 1.0 - plantDef * 0.75);
            const biteAmount = Math.min(bestPlant.growth * 0.65, 0.30) * defenseFactor;

            if (plantDef > 0.40) {
              const thornDamage = (plantDef - 0.40) * 14.0;
              this.energy = Math.max(1.0, this.energy - thornDamage);
              this.stateLabel = 'Repelido por Espinhos/Toxina!';
            }

            const calories = (Math.max(0.06, biteAmount) / 0.20) * (bestPlant.hasFruit ? 26.0 : 18.0);
            const plantAffinityScale = Math.min(1.0, Math.max(0.20, plantDiet / 0.55));
            this.gainEnergy(calories * 0.85 * plantAffinityScale);

            bestPlant.energy -= biteAmount * 16.0;

            if (bestPlant.hasFruit && Math.random() < (bestPlant.genes?.fruitAttraction || 0.4)) {
              const mutMul = engine.equilibriumSettings?.mutationRateMultiplier ?? 1.0;
              const seedGenes = {};
              const bg = bestPlant.genes || {};
              const allGeneKeys = ['height', 'rootEfficiency', 'growthSpeed', 'defense', 'fruitAttraction', 'parasiteResistance', 'thermal', 'colorHue'];

              allGeneKeys.forEach(k => {
                const val = bg[k] ?? (k === 'colorHue' ? 110 : (k === 'thermal' ? 0.0 : 0.5));
                if (k === 'colorHue') {
                  seedGenes[k] = Math.round((val + (Math.random() * 26 - 13) * mutMul + 360) % 360);
                } else if (k === 'thermal') {
                  seedGenes[k] = parseFloat(Math.max(-1.0, Math.min(1.0, val + (Math.random() * 0.12 - 0.06) * mutMul)).toFixed(2));
                } else {
                  seedGenes[k] = parseFloat(Math.max(0.05, Math.min(1.0, val + (Math.random() * 0.12 - 0.06) * mutMul)).toFixed(2));
                }
              });

              this.carriedSeed = {
                speciesName: bestPlant.name,
                genes: seedGenes,
                customImages: bestPlant.customImages,
                dropTimer: Math.round(20 + Math.random() * 35)
              };
            }

            const remainingGrowth = bestPlant.growth - biteAmount;
            if (remainingGrowth < 0.08 || bestPlant.energy <= 4.0) {
              const autoHomeo = engine.equilibriumSettings?.autoHomeostasis ?? true;
              const resilience = engine.equilibriumSettings?.grazingResilience ?? 0.85;
              if (autoHomeo && Math.random() < resilience) {
                bestPlant.growth = 0.08;
                bestPlant.energy = Math.max(8.0, bestPlant.energy);
                bestPlant.hasFruit = false;
                this.stateLabel = 'Pastando (Raiz Preservada)';
              } else {
                const plantCell = engine.grid[bestPlant.r]?.[bestPlant.c];
                if (plantCell && plantCell.plant === bestPlant) plantCell.plant = null;
                if (engine.plantMetrics) engine.plantMetrics.grazingDeaths++;
                if (plantCell) {
                  plantCell.addOrganicBiomass(Math.max(0, remainingGrowth) * 8.0);
                }
                bestPlant.alive = false;
                const pIdx = engine.plants.indexOf(bestPlant);
                if (pIdx !== -1) engine.plants.splice(pIdx, 1);
                this.stateLabel = 'Arrancou raiz (Overgrazing)!';
              }
            } else {
              bestPlant.growth = Math.max(0.06, remainingGrowth);
              bestPlant.hasFruit = false;
            }
            this.updateStamina(false, 0);
            return;
          }
        }
      }
    }

    // 3. REPRODUÇÃO SEXUADA COM INÍCIO DE GESTAÇÃO (Juvenis não entram em seekMate)
    if (this.lifeStage !== 'juvenile' && this.growthProgress >= 1.0 && this.state !== 'hunting') {
      const matePlan = this.seekMate(engine, viewDist, isCarnivore, cell);
      if (matePlan) {
        if (matePlan.mated) {
          this.updateStamina(false, 0);
          return;
        }
        if (matePlan.targetX !== null && matePlan.targetY !== null) {
          targetX = matePlan.targetX;
          targetY = matePlan.targetY;
          desiredSpeed = matePlan.desiredSpeed;
          wantsSprint = false;
        }
      }
    }

    // 3.5 CUIDADO PARENTAL (Pais protegem e alimentam filhotes; filhotes seguem pais)
    const careTarget = this._applyParentalCare(engine, viewDist, desiredSpeed, targetX !== null);
    if (careTarget) {
      targetX = careTarget.x;
      targetY = careTarget.y;
      desiredSpeed = careTarget.desiredSpeed;
    }

    // 4. SOCIABILIDADE (Andar em grupo/bando vs solitário quando não há alvo prioritário)
    if (targetX === null) {
      this._applySociability(engine, viewDist, desiredSpeed);
    }

    if (targetX !== null && targetY !== null) {
      const rawAngle = Math.atan2(targetY - this.y, targetX - this.x);
      const safeAngle = this._steerForTerrain(engine, rawAngle, inWater);
      this.vx = this.vx * 0.55 + Math.cos(safeAngle) * desiredSpeed * 0.45;
      this.vy = this.vy * 0.55 + Math.sin(safeAngle) * desiredSpeed * 0.45;
    } else {
      // Ao retornar para forrageio/cruzeiro, desacelera suavemente do sprint
      const spd = Math.hypot(this.vx, this.vy);
      if (spd > this.cruiseSpeed * 1.05) {
        const damp = this.cruiseSpeed / spd;
        this.vx = this.vx * 0.60 + (this.vx * damp) * 0.40;
        this.vy = this.vy * 0.60 + (this.vy * damp) * 0.40;
      }
      if (Math.random() < 0.07) {
        const randAngle = Math.random() * Math.PI * 2;
        const safeRandAngle = this._steerForTerrain(engine, randAngle, inWater);
        this.vx = Math.cos(safeRandAngle) * desiredSpeed;
        this.vy = Math.sin(safeRandAngle) * desiredSpeed;
      } else {
        const curAngle = Math.atan2(this.vy || 0.01, this.vx || 0.01);
        const steeredAngle = this._steerForTerrain(engine, curAngle, inWater);
        if (Math.abs(steeredAngle - curAngle) > 0.05) {
          const moveSpd = Math.max(desiredSpeed * 0.85, spd);
          this.vx = Math.cos(steeredAngle) * moveSpd;
          this.vy = Math.sin(steeredAngle) * moveSpd;
        }
      }
    }

    this.updateStamina(wantsSprint, curSpeed);
  }

  /**
   * Evita que animais terrestres fiquem presos na água (ou aquáticos em terra seca)
   * ajustando o ângulo de direção para a célula habitável mais próxima.
   */
  _steerForTerrain(engine, desiredAngle, currentlyInWater) {
    if (!engine?.grid) return desiredAngle;
    const aquatic = this.genes?.aquatic ?? 0.15;
    const isAquatic = aquatic > 0.65;
    const isLandBound = aquatic < 0.35;
    if (!isAquatic && !isLandBound) return desiredAngle;

    const gridRows = engine.gridRows ?? engine.grid.length;
    const gridCols = engine.gridCols ?? (engine.grid[0]?.length || 0);
    const cellSize = engine.cellSize ?? 26;
    const curR = Math.max(0, Math.min(gridRows - 1, Math.floor(this.y / cellSize)));
    const curC = Math.max(0, Math.min(gridCols - 1, Math.floor(this.x / cellSize)));

    const isCellSuitable = (r, c) => {
      const cell = engine.grid[r]?.[c];
      if (!cell) return false;
      return isAquatic ? (cell.biome === 'water') : (cell.biome !== 'water');
    };

    // Se já está em terreno inadequado, busca imediatamente a célula adequada mais próxima
    const stuckInBadTerrain = isLandBound ? currentlyInWater : !currentlyInWater;
    if (stuckInBadTerrain) {
      let bestAngle = desiredAngle;
      let bestDist = Infinity;
      for (let radius = 1; radius <= 3; radius++) {
        for (let dr = -radius; dr <= radius; dr++) {
          for (let dc = -radius; dc <= radius; dc++) {
            const nr = curR + dr;
            const nc = curC + dc;
            if (!isCellSuitable(nr, nc)) continue;
            const cx = (nc + 0.5) * cellSize;
            const cy = (nr + 0.5) * cellSize;
            const d = Math.hypot(cx - this.x, cy - this.y);
            if (d < bestDist) {
              bestDist = d;
              bestAngle = Math.atan2(cy - this.y, cx - this.x);
            }
          }
        }
        if (bestDist < Infinity) return bestAngle;
      }
      return desiredAngle;
    }

    // Verifica um passo à frente para não entrar à toa em terreno inadequado
    const lookDist = cellSize * 1.1;
    const checkPos = (ang) => {
      const nx = this.x + Math.cos(ang) * lookDist;
      const ny = this.y + Math.sin(ang) * lookDist;
      if (nx < 12 || ny < 12 || nx > gridCols * cellSize - 12 || ny > gridRows * cellSize - 12) return false;
      const nr = Math.floor(ny / cellSize);
      const nc = Math.floor(nx / cellSize);
      return isCellSuitable(nr, nc);
    };

    if (checkPos(desiredAngle)) return desiredAngle;

    const offsets = [0.55, -0.55, 1.1, -1.1, 1.65, -1.65, 2.3, -2.3, Math.PI];
    for (let i = 0; i < offsets.length; i++) {
      const cand = desiredAngle + offsets[i];
      if (checkPos(cand)) return cand;
    }
    return desiredAngle;
  }

  /**
   * Comportamento POO de cuidado parental: transferência de energia e proteção de filhotes.
   */
  _applyParentalCare(engine, viewDist, desiredSpeed, hasPriorityTarget) {
    const parentalCare = this.genes?.parentalCare ?? 0.35;
    if (parentalCare < 0.40) return null;

    if (this.lifeStage !== 'juvenile') {
      let needyOffspring = null;
      let minOffDist = viewDist * 1.5;
      for (let i = 0; i < engine.animals.length; i++) {
        const other = engine.animals[i];
        if (other.alive && other.parentId === this.id && other.lifeStage === 'juvenile') {
          const d = Math.hypot(other.x - this.x, other.y - this.y);
          if (d < minOffDist) {
            minOffDist = d;
            needyOffspring = other;
          }
        }
      }
      if (!needyOffspring) return null;

      if (minOffDist < 32 && needyOffspring.energy < needyOffspring.maxEnergy * 0.65 && this.energy > this.maxEnergy * 0.50) {
        const transfer = Math.min(0.65 * parentalCare, (this.energy - this.maxEnergy * 0.45) * 0.15);
        if (transfer > 0.05) {
          needyOffspring.gainEnergy(transfer);
          this.energy -= transfer * 0.85;
          this.stateLabel = '🍼 Alimentando Filhote';
        }
      }

      if (!hasPriorityTarget && minOffDist > 28) {
        this.stateLabel = '🛡️ Protegendo Filhote';
        return { x: needyOffspring.x, y: needyOffspring.y, desiredSpeed: this.cruiseSpeed * 1.05 };
      }
      return null;
    }

    if (this.parentId && !hasPriorityTarget) {
      for (let i = 0; i < engine.animals.length; i++) {
        const parent = engine.animals[i];
        if (parent.alive && parent.id === this.parentId && (parent.genes?.parentalCare ?? 0) >= 0.40) {
          const d = Math.hypot(parent.x - this.x, parent.y - this.y);
          if (d > 24 && d < viewDist * 1.5) {
            this.stateLabel = '🐣 Seguindo os Pais';
            return { x: parent.x, y: parent.y, desiredSpeed: this.cruiseSpeed * 1.05 };
          }
          break;
        }
      }
    }
    return null;
  }

  /**
   * Comportamento POO de sociabilidade: coesão/alinhamento de bando ou afastamento solitário.
   */
  _applySociability(engine, viewDist, desiredSpeed) {
    const sociability = this.genes?.sociability ?? 0.40;
    let groupX = 0, groupY = 0, groupVx = 0, groupVy = 0, groupCount = 0;
    let sepX = 0, sepY = 0;
    const flockRadius = viewDist * 1.15;

    for (let i = 0; i < engine.animals.length; i++) {
      const other = engine.animals[i];
      if (other === this || !other.alive || other.speciesName !== this.speciesName) continue;
      const dx = other.x - this.x;
      const dy = other.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < flockRadius) {
        groupX += other.x;
        groupY += other.y;
        groupVx += other.vx;
        groupVy += other.vy;
        groupCount++;
        if (d < 18) {
          sepX -= dx / d;
          sepY -= dy / d;
        }
      }
    }

    if (groupCount === 0) return;

    const cx = groupX / groupCount;
    const cy = groupY / groupCount;
    const distToCenter = Math.hypot(cx - this.x, cy - this.y);

    if (sociability >= 0.45) {
      if (distToCenter > 26) {
        const cohWeight = (sociability - 0.35) * 0.55;
        const cohAngle = Math.atan2(cy - this.y, cx - this.x);
        this.vx += Math.cos(cohAngle) * desiredSpeed * cohWeight * 0.25;
        this.vy += Math.sin(cohAngle) * desiredSpeed * cohWeight * 0.25;
        if (this.stateLabel === 'Forrageando') this.stateLabel = '🦌 Em Bando';
      }
      this.vx += ((groupVx / groupCount) * 0.08 + sepX * 0.15) * sociability;
      this.vy += ((groupVy / groupCount) * 0.08 + sepY * 0.15) * sociability;
    } else if (sociability < 0.25 && distToCenter < 42) {
      const awayAngle = Math.atan2(this.y - cy, this.x - cx);
      this.vx += Math.cos(awayAngle) * desiredSpeed * 0.25;
      this.vy += Math.sin(awayAngle) * desiredSpeed * 0.25;
    }
  }
}
