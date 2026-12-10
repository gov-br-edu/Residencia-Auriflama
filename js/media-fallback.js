/**
 * ============================================================================
 * GERADORES DE MÍDIA FALLBACK PROCEDURAL - CASA AURIFLAMA
 * 
 * Permite que a aplicação funcione imediatamente "out-of-the-box" com visuais
 * arquitetônicos de alto padrão antes mesmo do desenvolvedor inserir suas
 * mídias finais reais ([SUA_FOTO_360.jpg], etc.).
 * ============================================================================
 */

/**
 * Gera um panorama 360° equirretangular (2:1) com gradiente atmosférico de luxo,
 * horizonte dourado e silhueta arquitetônica da casa alinhada ao ponto de zoom.
 */
export function generateSkyline360Canvas() {
  const width = 2048;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // 1. Céu e Atmosfera (Zênite ao Horizonte)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, '#040711');      // Zênite espacial profundo
  skyGrad.addColorStop(0.35, '#0d1527');   // Azul crepúsculo
  skyGrad.addColorStop(0.5, '#2b2125');    // Linha do horizonte quente
  skyGrad.addColorStop(0.52, '#d4af37');   // Faixa dourada no horizonte
  skyGrad.addColorStop(0.58, '#14181f');   // Relevo do terreno
  skyGrad.addColorStop(1.0, '#06080b');    // Nadir (chão inferior)
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Linhas de Relevo e Iluminação de Condomínio de Alto Padrão
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.15)';
  ctx.lineWidth = 1;
  for (let y = height * 0.52; y < height * 0.9; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(width * 0.25, y - 20, width * 0.75, y + 20, width, y);
    ctx.stroke();
  }

  // 3. Silhueta Arquitetônica Central (A Casa / Telhado)
  const houseX = width * 0.5;
  const houseY = height * 0.55;

  ctx.fillStyle = '#0a0d14';
  ctx.beginPath();
  // Geometria contemporânea com linhas retas e telhado plano/balanço
  ctx.moveTo(houseX - 120, houseY);
  ctx.lineTo(houseX + 120, houseY);
  ctx.lineTo(houseX + 110, houseY - 40);
  ctx.lineTo(houseX - 110, houseY - 40);
  ctx.closePath();
  ctx.fill();

  // Vidros e iluminação interna acolhedora
  ctx.fillStyle = 'rgba(244, 232, 193, 0.4)';
  ctx.fillRect(houseX - 80, houseY - 30, 160, 25);

  // Iluminação na piscina em balanço
  ctx.fillStyle = 'rgba(78, 172, 232, 0.35)';
  ctx.fillRect(houseX - 100, houseY + 5, 200, 15);

  // 4. Marca d'água sutil indicando estado de preview
  ctx.font = '22px sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.textAlign = 'center';
  ctx.fillText('• AMBIENTE 360° DE DEMONSTRAÇÃO (SUBSTITUA POR [SUA_FOTO_360.jpg]) •', width * 0.5, height * 0.4);

  return canvas;
}

/**
 * Gera uma imagem SVG da fachada contemporânea da casa de luxo
 */
export function generateFacadeFallbackDataUrl() {
  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0b101d"/>
        <stop offset="60%" stop-color="#192033"/>
        <stop offset="100%" stop-color="#2d2833"/>
      </linearGradient>
      <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="rgba(244, 232, 193, 0.45)"/>
        <stop offset="50%" stop-color="rgba(212, 175, 55, 0.2)"/>
        <stop offset="100%" stop-color="rgba(20, 30, 48, 0.6)"/>
      </linearGradient>
      <linearGradient id="pool" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#144265"/>
        <stop offset="100%" stop-color="#0a1c2e"/>
      </linearGradient>
      <linearGradient id="concrete" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#22262f"/>
        <stop offset="100%" stop-color="#15171d"/>
      </linearGradient>
    </defs>

    <!-- Céu Crepúsculo -->
    <rect width="1920" height="1080" fill="url(#sky)"/>

    <!-- Vegetação e Paisagismo de Fundo -->
    <path d="M0 650 Q 480 620, 960 640 T 1920 630 L 1920 1080 L 0 1080 Z" fill="#0d1117"/>

    <!-- Deck e Espelho D'água / Piscina Borda Infinita -->
    <polygon points="200,880 1720,880 1860,1080 60,1080" fill="url(#pool)"/>
    <rect x="250" y="860" width="1420" height="20" fill="#2d251e"/>

    <!-- Estrutura Principal da Casa (Arquitetura Contemporânea Brutalista/Minimalista) -->
    <!-- Bloco Térreo -->
    <rect x="360" y="520" width="1200" height="340" rx="4" fill="url(#concrete)" stroke="rgba(255,255,255,0.08)" stroke-width="2"/>

    <!-- Grandes Painéis de Vidro Térreo (Salas Integradas) -->
    <rect x="420" y="550" width="500" height="290" fill="url(#glass)" stroke="rgba(212,175,55,0.3)" stroke-width="1.5"/>
    <rect x="960" y="550" width="540" height="290" fill="url(#glass)" stroke="rgba(212,175,55,0.3)" stroke-width="1.5"/>

    <!-- Bloco Superior em Balanço -->
    <rect x="460" y="320" width="1000" height="220" rx="4" fill="#181c24" stroke="rgba(212,175,55,0.4)" stroke-width="2"/>
    <rect x="520" y="350" width="880" height="160" fill="url(#glass)"/>

    <!-- Iluminação Linear de LED Arquitetônica -->
    <line x1="460" y1="540" x2="1460" y2="540" stroke="#d4af37" stroke-width="4" filter="drop-shadow(0 0 8px #d4af37)"/>
    <line x1="360" y1="860" x2="1560" y2="860" stroke="#d4af37" stroke-width="3" filter="drop-shadow(0 0 6px #d4af37)"/>

    <!-- Vegetação Frontal e Palmeiras Ornamentais -->
    <circle cx="340" cy="800" r="90" fill="#091512" opacity="0.8"/>
    <circle cx="1580" cy="780" r="110" fill="#091512" opacity="0.8"/>

    <!-- Indicação de Placeholder -->
    <text x="960" y="240" fill="rgba(255,255,255,0.45)" font-family="sans-serif" font-size="28" letter-spacing="6" text-anchor="middle">
      FACHADA FRONTAL DE DEMONSTRAÇÃO (SUBSTITUA POR [SUA_FOTO_FACHADA.jpg])
    </text>
  </svg>
  `;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

/**
 * Cria uma stream de vídeo animada via Canvas (MediaStream)
 * para demonstrar o player caso o arquivo .mp4 ainda não exista.
 */
export function createSimulatedVideoCanvasStream(title, category) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');

  let frame = 0;

  function draw() {
    frame++;

    // Fundo dinâmico com gradiente simulando voo de drone
    const t = frame * 0.015;
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    const c1 = Math.sin(t) * 15 + 20;
    const c2 = Math.cos(t) * 15 + 30;
    grad.addColorStop(0, `rgb(${Math.floor(c1)}, ${Math.floor(c2)}, 50)`);
    grad.addColorStop(1, '#05070a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Grade de horizonte em perspectiva 3D simulada
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.2)';
    ctx.lineWidth = 1.5;
    const horizon = canvas.height * 0.55 + Math.sin(t * 0.5) * 20;

    for (let i = 0; i < canvas.width; i += 80) {
      ctx.beginPath();
      ctx.moveTo(canvas.width / 2, horizon);
      ctx.lineTo(i * 2 - canvas.width / 2, canvas.height);
      ctx.stroke();
    }

    // HUD de Telemetria de Drone
    ctx.fillStyle = '#d4af37';
    ctx.font = '16px monospace';
    ctx.fillText(`ALT: ${(120 + Math.sin(t) * 15).toFixed(1)}m   SPD: 34.2 km/h   BAT: 94%`, 40, 50);
    ctx.fillText(`GPS: 20°18'44.2"S 40°17'31.8"W   FPS: 60`, 40, 75);

    // Retículo Central de Drone
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, 40, 0, Math.PI * 2);
    ctx.moveTo(canvas.width / 2 - 55, canvas.height / 2);
    ctx.lineTo(canvas.width / 2 - 25, canvas.height / 2);
    ctx.moveTo(canvas.width / 2 + 25, canvas.height / 2);
    ctx.lineTo(canvas.width / 2 + 55, canvas.height / 2);
    ctx.stroke();

    // Título do Vídeo em Reprodução
    ctx.fillStyle = '#ffffff';
    ctx.font = '24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, canvas.width / 2, canvas.height - 120);

    ctx.fillStyle = '#d4af37';
    ctx.font = '16px sans-serif';
    ctx.fillText(`[${category}] • VÍDEO DE DEMONSTRAÇÃO DINÂMICO`, canvas.width / 2, canvas.height - 90);

    requestAnimationFrame(draw);
  }

  draw();
  return canvas.captureStream(30);
}
