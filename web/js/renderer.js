// ====================================================
//  RENDERER.JS — Desenho de Criaturas, Plantas e Biomas
//  Alinhado com a arte vetorial paramétrica do motor (systems/Renderer.js)
//  Suporta renderização vetorial atualizada e imagens customizadas
// ====================================================

const ImageCache = {
  _cache: new Map(),

  /**
   * Obtém ou cria uma instância de Image a partir de uma URL/DataURL.
   * @param {string} src
   * @param {Function} [onLoadCallback]
   * @returns {HTMLImageElement|null}
   */
  get(src, onLoadCallback) {
    if (!src) return null;
    if (this._cache.has(src)) {
      const img = this._cache.get(src);
      if (img.complete && img.naturalWidth > 0) return img;
      if (onLoadCallback) img.addEventListener('load', onLoadCallback, { once: true });
      return null;
    }
    const img = new Image();
    img.src = src;
    this._cache.set(src, img);
    if (onLoadCallback) {
      img.addEventListener('load', onLoadCallback, { once: true });
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  }
};

function _drawEyePair(ctx, ex, ey, eyeR, scleraColor, pupilColor) {
  for (let s = -1; s <= 1; s += 2) {
    const yPos = s * ey;
    ctx.fillStyle = scleraColor;
    ctx.beginPath();
    ctx.arc(ex, yPos, eyeR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pupilColor;
    ctx.beginPath();
    ctx.arc(ex + eyeR * 0.28, yPos, eyeR * 0.56, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + eyeR * 0.42, yPos - eyeR * 0.22, eyeR * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Desenha uma criatura (Animal) no Canvas (Preview de Criação & Miniaturas de Seleção).
 * Usa a mesma morfologia vetorial paramétrica do motor (systems/Renderer.js)
 * e suporta imagens customizadas por camada quando fornecidas.
 */
function drawCreature(ctx, genes = {}, cx = 0, cy = 0, scale = 1, customImages = {}, onImgLoaded = null) {
  if (!ctx) return;
  genes = genes || {};
  customImages = customImages || {};

  const size = genes.size ?? 0.5;
  const speed = genes.speed ?? 0.5;
  const perception = genes.perception ?? 0.5;
  const health = genes.health ?? 0.5;
  const aggression = genes.aggression ?? 0.3;
  const aquatic = genes.aquatic ?? 0.15;
  const thermal = genes.thermal ?? 0.0;
  const hue = genes.colorHue ?? 120;

  const diet = genes.diet;
  const meat = diet ? (diet.meat ?? 0.05) : 0.05;
  const plant = diet ? (diet.plant ?? 0.85) : 0.85;
  const carcass = diet ? (diet.carcass ?? 0.10) : 0.10;

  const isScavenger = (carcass >= 0.35) || (carcass > meat && carcass > plant);
  const isCarnivore = !isScavenger && (meat > 0.45 || (meat > plant && meat >= 0.35));

  const baseSat = (62 + meat * 26) | 0;
  const baseLight = (36 + health * 16) | 0;
  const bodyColor = `hsl(${hue}, ${baseSat}%, ${baseLight}%)`;
  const limbColor = `hsl(${hue}, ${Math.max(14, baseSat - 10)}%, ${Math.max(16, baseLight - 14)}%)`;
  const plateColor = `hsl(${hue}, ${Math.max(12, baseSat - 14)}%, ${Math.max(14, baseLight - 19)}%)`;
  const armored = health > 0.55 || aggression > 0.50;
  const outlineColor = armored
    ? `hsl(${hue}, ${baseSat}%, ${Math.max(11, baseLight - 24)}%)`
    : `hsl(${hue}, ${baseSat}%, ${Math.max(15, baseLight - 16)}%)`;

  const baseR = (6.0 + size * 6.5) * 3.1 * scale;
  const elongation = 1.02 + speed * 0.58;
  const rx = baseR * elongation;
  const ry = baseR * (0.90 - speed * 0.18);

  const limbsImg = ImageCache.get(customImages.limbs, onImgLoaded);
  const bodyImg = ImageCache.get(customImages.body, onImgLoaded);
  const jawImg = ImageCache.get(customImages.jaw, onImgLoaded);
  const eyesImg = ImageCache.get(customImages.eyes, onImgLoaded);
  const detailImg = ImageCache.get(customImages.detail, onImgLoaded);

  ctx.save();
  ctx.translate(cx, cy);

  // ── CAMADA 1: Locomoção (Nadadeiras/Cauda ou Patas) ──
  if (limbsImg) {
    const limbW = baseR * (0.7 + speed * 0.5);
    const limbH = baseR * (0.65 + speed * 0.45);
    const offsets = [
      { x: rx * 0.45, y: -ry * 0.72, rot: -0.5 },
      { x: rx * 0.45, y:  ry * 0.72, rot:  0.5 },
      { x: -rx * 0.45, y: -ry * 0.72, rot: -2.6 },
      { x: -rx * 0.45, y:  ry * 0.72, rot:  2.6 }
    ];
    offsets.forEach(pos => {
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(pos.rot);
      ctx.drawImage(limbsImg, -limbW / 2, 0, limbW, limbH);
      ctx.restore();
    });
  } else if (aquatic > 0.5) {
    const tailLen = baseR * (0.72 + speed * 0.38);
    const tailTipX = -rx - tailLen;
    const flukeSpan = baseR * 0.44;

    ctx.fillStyle = limbColor;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.72, -ry * 0.30);
    ctx.quadraticCurveTo(-rx * 1.10, 0, tailTipX - flukeSpan * 0.35, -flukeSpan);
    ctx.lineTo(tailTipX + baseR * 0.18, 0);
    ctx.lineTo(tailTipX - flukeSpan * 0.35, flukeSpan);
    ctx.quadraticCurveTo(-rx * 1.10, 0, -rx * 0.72, ry * 0.30);
    ctx.closePath();
    ctx.fill();

    const finLen = baseR * (0.55 + speed * 0.22);
    const finWid = baseR * 0.25;
    for (let s = -1; s <= 1; s += 2) {
      const bx = rx * 0.15;
      const by = s * ry * 0.78;
      const tipX = bx - finLen * 0.65;
      const tipY = by + s * finLen * 0.72;
      ctx.beginPath();
      ctx.moveTo(bx + finWid * 0.4, by);
      ctx.quadraticCurveTo(bx - finLen * 0.15, tipY, tipX, tipY);
      ctx.quadraticCurveTo(bx - finLen * 0.45, by + s * finWid * 0.3, bx - finWid * 0.5, by);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = limbColor;
    ctx.lineWidth = Math.max(1.4, baseR * 0.22);
    ctx.lineCap = 'round';
    if (!isScavenger && !isCarnivore) {
      ctx.fillStyle = limbColor;
      ctx.beginPath();
      ctx.arc(-rx * 0.96, 0, baseR * 0.24, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const tLen = baseR * (0.50 + speed * 0.32);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.85, 0);
      ctx.quadraticCurveTo(-rx - tLen * 0.5, baseR * 0.12, -rx - tLen, baseR * 0.18);
      ctx.stroke();
    }

    const legReach = baseR * (0.34 + speed * 0.24);
    const pawR = Math.max(1.2, baseR * 0.16);
    ctx.strokeStyle = limbColor;
    ctx.fillStyle = limbColor;
    ctx.lineWidth = Math.max(1.3, baseR * 0.20);
    for (let s = -1; s <= 1; s += 2) {
      const fx = rx * 0.40;
      const fy = s * ry * 0.72;
      const fex = fx + baseR * 0.18;
      const fey = fy + s * legReach;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fex, fey);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fex, fey, pawR, 0, Math.PI * 2);
      ctx.fill();

      const hx = -rx * 0.44;
      const hy = s * ry * 0.70;
      const hex = hx - baseR * 0.22;
      const hey = hy + s * legReach;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hex, hey);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hex, hey, pawR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ── CAMADA 2: Corpo & Placas Dorsais ──
  if (bodyImg) {
    ctx.drawImage(bodyImg, -rx, -ry, rx * 2, ry * 2);
  } else {
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = armored ? Math.max(1.6, (1.8 + (health + aggression) * 0.85) * scale) : Math.max(1.1, 1.15 * scale);

    ctx.beginPath();
    ctx.moveTo(rx, 0);
    ctx.bezierCurveTo(rx * 0.95, -ry * 0.85, rx * 0.15, -ry * 1.05, -rx * 0.42, -ry * 0.86);
    ctx.bezierCurveTo(-rx * 0.88, -ry * 0.65, -rx * 1.02, -ry * 0.25, -rx, 0);
    ctx.bezierCurveTo(-rx * 1.02, ry * 0.25, -rx * 0.88, ry * 0.65, -rx * 0.42, ry * 0.86);
    ctx.bezierCurveTo(rx * 0.15, ry * 1.05, rx * 0.95, ry * 0.85, rx, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (armored) {
      const plateCount = (health > 0.72 || aggression > 0.72) ? 4 : 3;
      const plateW = rx * 0.18;
      const plateH = ry * (0.42 + Math.max(health, aggression) * 0.18);
      ctx.fillStyle = plateColor;
      for (let p = 0; p < plateCount; p++) {
        const px = -rx * 0.48 + p * (rx * 0.26);
        ctx.beginPath();
        ctx.moveTo(px + plateW, 0);
        ctx.lineTo(px - plateW * 0.4, -plateH);
        ctx.lineTo(px - plateW * 0.9, 0);
        ctx.lineTo(px - plateW * 0.4, plateH);
        ctx.closePath();
        ctx.fill();
      }
    }

    if (Math.abs(thermal) > 0.35) {
      ctx.strokeStyle = thermal > 0 ? 'rgba(255, 178, 86, 0.45)' : 'rgba(145, 208, 255, 0.50)';
      ctx.lineWidth = Math.max(1.2, 1.4 * scale);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.45, 0);
      ctx.lineTo(rx * 0.18, 0);
      ctx.stroke();
    }
  }

  // ── CAMADA 3: Cabeça, Boca e Olhos ──
  if (jawImg) {
    const jSize = baseR * 0.85;
    ctx.drawImage(jawImg, rx * 0.65, -jSize / 2, jSize, jSize);
  } else if (isScavenger) {
    const beakBaseX = rx * 0.84;
    const beakTipX = rx * 1.30;
    ctx.fillStyle = '#b7976b';
    ctx.strokeStyle = '#5c462f';
    ctx.lineWidth = Math.max(0.9, 0.9 * scale);
    ctx.beginPath();
    ctx.moveTo(beakBaseX, -ry * 0.26);
    ctx.quadraticCurveTo(beakTipX, -ry * 0.05, beakTipX * 1.02, ry * 0.16);
    ctx.quadraticCurveTo(beakBaseX + baseR * 0.18, ry * 0.20, beakBaseX, ry * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = Math.max(1.0, 1.05 * scale);
    for (let s = -1; s <= 1; s += 2) {
      ctx.beginPath();
      ctx.moveTo(rx * 0.62, s * ry * 0.35);
      ctx.quadraticCurveTo(rx * 0.96, s * ry * 0.72, rx * 1.12, s * ry * 0.88);
      ctx.stroke();
      ctx.fillStyle = '#e3b341';
      ctx.beginPath();
      ctx.arc(rx * 1.12, s * ry * 0.88, Math.max(1.0, baseR * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (isCarnivore) {
    ctx.fillStyle = limbColor;
    ctx.beginPath();
    ctx.moveTo(rx * 0.78, -ry * 0.34);
    ctx.lineTo(rx * 1.12, -ry * 0.14);
    ctx.lineTo(rx * 1.12, ry * 0.14);
    ctx.lineTo(rx * 0.78, ry * 0.34);
    ctx.closePath();
    ctx.fill();

    const fangL = baseR * 0.24;
    ctx.fillStyle = '#f0f6fc';
    for (let s = -1; s <= 1; s += 2) {
      ctx.beginPath();
      ctx.moveTo(rx * 0.98, s * ry * 0.16);
      ctx.lineTo(rx * 0.98 + fangL, s * ry * 0.21);
      ctx.lineTo(rx * 0.94, s * ry * 0.27);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillStyle = limbColor;
    ctx.beginPath();
    ctx.ellipse(rx * 0.88, 0, baseR * 0.24, ry * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#161b22';
    ctx.beginPath();
    ctx.arc(rx * 0.98, -ry * 0.10, Math.max(0.8, baseR * 0.06), 0, Math.PI * 2);
    ctx.arc(rx * 0.98, ry * 0.10, Math.max(0.8, baseR * 0.06), 0, Math.PI * 2);
    ctx.fill();
  }

  const eyeR = Math.max(1.4, (1.35 + perception * 1.35) * 2.4 * scale);
  if (eyesImg) {
    ctx.drawImage(eyesImg, rx * 0.35, -eyeR * 2, eyeR * 2.2, eyeR * 4);
  } else if (isScavenger) {
    _drawEyePair(ctx, rx * 0.46, ry * 0.54, eyeR, '#f6f8fa', '#161b22');
  } else if (isCarnivore) {
    _drawEyePair(ctx, rx * 0.58, ry * 0.30, eyeR, '#fff8e6', '#161b22');
  } else {
    _drawEyePair(ctx, rx * 0.30, ry * 0.74, eyeR, '#ffffff', '#161b22');
  }

  if (detailImg) {
    ctx.drawImage(detailImg, -rx * 0.6, -ry * 0.6, rx * 1.2, ry * 1.2);
  }

  ctx.restore();
}

/**
 * Desenha uma Planta no Canvas (Preview de Criação & Miniaturas de Seleção).
 * Alinhado com a morfologia vetorial paramétrica do motor (systems/Renderer.js).
 */
function drawPlant(ctx, genes = {}, cx = 0, cy = 0, scale = 1, customImages = {}, onImgLoaded = null) {
  if (!ctx) return;
  genes = genes || {};
  customImages = customImages || {};

  const height = genes.height ?? 0.5;
  const defense = genes.defense ?? 0.3;
  const fruitAttr = genes.fruitAttraction ?? 0.4;
  const baseHue = genes.colorHue ?? 110;

  const leafColor = `hsl(${baseHue}, 68%, 40%)`;
  const highlightLeaf = `hsl(${baseHue + 8}, 74%, 49%)`;
  const stemColor = `hsl(${Math.max(20, baseHue - 26)}, 40%, 26%)`;

  const s = 3.2 * scale;
  const sizeMod = 0.96;
  const stemH = (5.5 + height * 13.0) * sizeMod * s;
  const stemW = (1.2 + height * 2.1) * s;
  const canopyR = (4.0 + height * 6.0) * sizeMod * s;
  const topY = cy - stemH;

  const rootsImg = ImageCache.get(customImages.roots, onImgLoaded);
  const stemImg = ImageCache.get(customImages.stem, onImgLoaded);
  const leavesImg = ImageCache.get(customImages.leaves, onImgLoaded);
  const thornsImg = ImageCache.get(customImages.thorns, onImgLoaded);
  const fruitImg = ImageCache.get(customImages.fruit, onImgLoaded);

  ctx.save();

  // Sombra na base
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 1, canopyR * 0.85, canopyR * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();

  if (rootsImg) {
    ctx.drawImage(rootsImg, cx - canopyR * 0.7, cy - 2, canopyR * 1.4, canopyR * 0.7);
  }

  // Caule
  if (stemImg) {
    ctx.drawImage(stemImg, cx - stemW * 1.5, topY, stemW * 3, stemH);
  } else {
    ctx.fillStyle = stemColor;
    ctx.beginPath();
    ctx.moveTo(cx - stemW, cy);
    ctx.lineTo(cx - stemW * 0.55, topY);
    ctx.lineTo(cx + stemW * 0.55, topY);
    ctx.lineTo(cx + stemW, cy);
    ctx.closePath();
    ctx.fill();
  }

  // Espinhos defensivos quando defense > 0.35
  if (thornsImg && defense > 0.2) {
    ctx.drawImage(thornsImg, cx - stemW * 2.5, topY + stemH * 0.2, stemW * 5, stemH * 0.6);
  } else if (defense > 0.35) {
    const thornCount = Math.min(5, Math.round(1 + defense * 4));
    const thornLen = (2.0 + defense * 3.5) * s;
    ctx.strokeStyle = '#c94c4c';
    ctx.lineWidth = Math.max(1.2, 1.2 * scale);
    ctx.beginPath();
    for (let t = 1; t <= thornCount; t++) {
      const ty = cy - stemH * (t / (thornCount + 1));
      const side = (t & 1) ? 1 : -1;
      ctx.moveTo(cx + side * stemW * 0.6, ty);
      ctx.lineTo(cx + side * (stemW * 0.6 + thornLen), ty - 1.5 * s);
    }
    ctx.stroke();
  }

  // Copa foliar (lóbulos orgânicos)
  if (leavesImg) {
    ctx.drawImage(leavesImg, cx - canopyR * 1.2, topY - canopyR * 1.1, canopyR * 2.4, canopyR * 2.2);
  } else {
    ctx.fillStyle = leafColor;
    ctx.beginPath();
    ctx.arc(cx - canopyR * 0.48, topY, canopyR * 0.68, 0, Math.PI * 2);
    ctx.arc(cx + canopyR * 0.48, topY, canopyR * 0.68, 0, Math.PI * 2);
    ctx.arc(cx, topY - canopyR * 0.25, canopyR * 0.78, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = highlightLeaf;
    ctx.beginPath();
    ctx.arc(cx - canopyR * 0.12, topY - canopyR * 0.28, canopyR * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }

  // Frutos
  if (fruitAttr > 0.15) {
    if (fruitImg) {
      const fSize = (3 + fruitAttr * 3) * s;
      ctx.drawImage(fruitImg, cx - fSize * 0.8, topY - fSize * 0.5, fSize, fSize);
    } else {
      const fruitHue = (baseHue + 150) % 360;
      const fruitR = (1.45 + fruitAttr * 1.25) * s;
      const fruitCount = Math.min(4, Math.max(2, Math.round(1.5 + fruitAttr * 2.5)));

      ctx.fillStyle = `hsl(${fruitHue}, 88%, 58%)`;
      ctx.beginPath();
      for (let f = 0; f < fruitCount; f++) {
        const angle = (f / fruitCount) * Math.PI * 2 + 0.4;
        const fx = cx + Math.cos(angle) * canopyR * 0.58;
        const fy = (topY - canopyR * 0.08) + Math.sin(angle) * canopyR * 0.48;
        ctx.moveTo(fx + fruitR, fy);
        ctx.arc(fx, fy, fruitR, 0, Math.PI * 2);
      }
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      for (let f = 0; f < fruitCount; f++) {
        const angle = (f / fruitCount) * Math.PI * 2 + 0.4;
        const fx = cx + Math.cos(angle) * canopyR * 0.58 - fruitR * 0.25;
        const fy = (topY - canopyR * 0.08) + Math.sin(angle) * canopyR * 0.48 - fruitR * 0.25;
        ctx.moveTo(fx + 0.65 * s, fy);
        ctx.arc(fx, fy, 0.65 * s, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Desenha a miniatura do mapa/bioma no Canvas.
 */
function drawWorldPreview(ctx, type, w, h) {
  const rand = (seed, min, max) => {
    let s = Math.sin(seed * 9301 + 49297) * 233280;
    return min + (s - Math.floor(s)) * (max - min);
  };

  ctx.clearRect(0, 0, w, h);

  const BIOME_COLORS = {
    water:   '#183a66',
    fertile: '#1a521a',
    dry:     '#756128',
    rocky:   '#3e4347',
  };

  const WORLD_CONFIGS = {
    random:   { water: 0.22, fertile: 0.38, dry: 0.22, rocky: 0.18 },
    islands:  { water: 0.58, fertile: 0.28, dry: 0.08, rocky: 0.06 },
    savanna:  { water: 0.06, fertile: 0.16, dry: 0.64, rocky: 0.14 },
    fertile:  { water: 0.14, fertile: 0.68, dry: 0.08, rocky: 0.10 },
    desert:   { water: 0.02, fertile: 0.06, dry: 0.78, rocky: 0.14 },
    frozen:   { water: 0.28, fertile: 0.05, dry: 0.07, rocky: 0.60 },
  };

  const cfg = WORLD_CONFIGS[type] || WORLD_CONFIGS.random;
  const biomes = Object.keys(cfg);
  const CELL = 12;
  const cols = Math.ceil(w / CELL);
  const rows = Math.ceil(h / CELL);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const v = rand(idx + type.charCodeAt(0) * 88, 0, 1);
      let cum = 0, chosen = biomes[0];
      for (const b of biomes) {
        cum += cfg[b];
        if (v < cum) { chosen = b; break; }
      }
      ctx.fillStyle = BIOME_COLORS[chosen];
      ctx.fillRect(c * CELL, r * CELL, CELL, CELL);
    }
  }

  // Gradiente vinheta
  const grad = ctx.createRadialGradient(w/2, h/2, h*0.2, w/2, h/2, h*0.75);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}
