/**
 * ============================================================================
 * CONFIGURAÇÃO GERAL, PLANTA 3D & MÍDIAS - RESIDÊNCIA AURIFLAMA 3.0
 * ============================================================================
 * Dados oficiais extraídos da planta aprovada (Auriflama - SP):
 *  - Terreno de esquina: 1.201,00 m² (R. Vitório Federice × R. Clemente A. Costa)
 *  - Área Construída Total: 301,45 m² (Residência 242,65 m² + Edícula 44,45 m² + Despejo 14,35 m²)
 *  - Área Livre / Jardim: 913,90 m²
 * ============================================================================
 */

export const APP_CONFIG = {
  property: {
    title: "Residência Auriflama",
    subtitle: "Arquitetura em Arcos & Jardim Privativo de 913 m²",
    location: "R. Vitório Federice • Esquina • Auriflama, SP",
    specs: [
      { label: "Terreno", value: "1.201 m²" },
      { label: "Construída", value: "301,45 m²" },
      { label: "Área Livre", value: "913,90 m²" },
      { label: "Dormitórios", value: "3 (1 Suíte + Closet)" }
    ]
  },

  media: {
    photo360Aerial: "assets/images/SUA_FOTO_360.jpg",
    photo360Porch: "assets/images/VARANDA_360.jpg?v=4.6",
    facadeImage: "assets/images/SUA_FOTO_FACHADA.jpg?v=4.7",
    model3D: "assets/models/casa_auriflama.glb",

    // Vídeos reais otimizados para web (carregados sob demanda / Lazy Loading)
    videos: {
      fachada_varanda: {
        id: "fachada_varanda",
        category: "Fachada Principal",
        title: "Fachada de Esquina em Arcos",
        description: "Vista real tratada da fachada clássica de esquina com arcos e amplo recuo arborizado.",
        src: "assets/videos/fachada_varanda.mp4?v=9.3"
      },
      varanda_360: {
        id: "varanda_360",
        type: "pano360",
        category: "Foto 360° Interativa",
        title: "Varanda Principal 360°",
        description: "Arraste a tela para explorar em 360° a varanda coberta, o jardim e a edícula.",
        src: "assets/images/VARANDA_360_CLEAN.jpg?v=9.5",
        initialYaw: 180,
        initialPitch: -2
      },
      ref1: {
        id: "ref1",
        category: "Localização & Lazer • YouTube",
        title: "Ponto de Referência 1: Poliesportivo & Parque",
        description: "Voo de drone editado saindo da residência até o parque e complexo poliesportivo.",
        src: "https://youtu.be/IeK6wDYoEDU"
      },
      ref_restaurante: {
        id: "ref_restaurante",
        category: "Gastronomia & Lazer • 2 min da Casa",
        title: "Ponto de Referência 2: Restaurante & Pesqueiro Laguna",
        description: "Voo de drone saindo da Chácara Arara Azul até o Restaurante e Pesqueiro Laguna (650 m • 2 min de carro • Nota 4,9).",
        src: "assets/videos/drone_restaurante.mp4?v=9.4",
        hasOwnAudio: true,
        defaultRate: 1
      },
      ref2: {
        id: "ref2",
        category: "Entorno & Natureza",
        title: "Jardim & Garagem em Arcos",
        description: "Vista real da varanda principal, jardim arborizado e garagem em arcos.",
        src: "assets/videos/room_jardim.mp4?v=4.9"
      },
      terrain: {
        id: "terrain",
        category: "Volume & Terreno 1.201 m²",
        title: "Visão Geral do Terreno & Varandas",
        description: "Apresentação aérea e externa tratada do lote de esquina, jardim e corredor em arcos.",
        src: "assets/videos/drone_terreno.mp4?v=9.3"
      },
      tour: {
        id: "tour",
        category: "Experiência 3D Interativa",
        title: "Tour 3D pelos Cômodos",
        description: "Navegação interativa em 3D com opção Mobiliado/Vazio e comparação com o vídeo real.",
        open3D: true,
        src: "assets/videos/room_salas.mp4?v=4.9"
      },
      // Vídeos reais individuais por cômodo (usados dentro do Explorador 3D!)
      room_varanda: {
        id: "room_varanda",
        category: "Vídeo Real • Varanda",
        title: "Varanda Principal & Jardim",
        src: "assets/videos/room_varanda.mp4?v=4.9"
      },
      room_salas: {
        id: "room_salas",
        category: "Vídeo Real • Área Social",
        title: "Salas Integradas Estar 1 & 2 com Arco",
        src: "assets/videos/room_salas.mp4?v=4.9"
      },
      room_cozinha: {
        id: "room_cozinha",
        category: "Vídeo Real • Gastronomia",
        title: "Copa & Cozinha com Blocos de Vidro",
        src: "assets/videos/room_cozinha.mp4?v=4.8"
      },
      room_dorm1: {
        id: "room_dorm1",
        category: "Vídeo Real • Área Íntima",
        title: "Dormitório 1 (4,65 × 3,50 m)",
        src: "assets/videos/room_dorm1.mp4?v=5.0"
      },
      room_banh_social: {
        id: "room_banh_social",
        category: "Vídeo Real • Área Íntima",
        title: "Banheiro Social (3,70 × 2,45 m)",
        src: "assets/videos/room_banh_social.mp4?v=5.0"
      },
      room_dorm2: {
        id: "room_dorm2",
        category: "Vídeo Real • Área Íntima",
        title: "Dormitório 2 (3,70 × 3,05 m)",
        src: "assets/videos/room_dorm2.mp4?v=5.0"
      },
      room_suite: {
        id: "room_suite",
        category: "Vídeo Real • Suíte Master",
        title: "Suíte Master + Closet + Banheiro Privativo",
        src: "assets/videos/room_suite.mp4?v=5.0"
      }
    },

    // Ordem lógica do Tour Contínuo em Vídeo (da Fachada e Varanda 360° até a Suíte + Terreno & Drone Parque)
    videoPlaylist: [
      { id: "fachada_varanda", shortLabel: "Fachada" },
      { id: "varanda_360", shortLabel: "Varanda 360°" },
      { id: "room_salas", shortLabel: "Salas & Arco" },
      { id: "room_cozinha", shortLabel: "Copa & Cozinha" },
      { id: "room_dorm1", shortLabel: "Dormitório 1" },
      { id: "room_banh_social", shortLabel: "Banh. Social" },
      { id: "room_dorm2", shortLabel: "Dormitório 2" },
      { id: "room_suite", shortLabel: "Suíte Master" },
      { id: "ref2", shortLabel: "Jardim & Garagem" },
      { id: "terrain", shortLabel: "Terreno & Área Verde" },
      { id: "ref1", shortLabel: "Drone Parque" },
      { id: "ref_restaurante", shortLabel: "Drone Laguna" }
    ]
  },

  // ==========================================================================
  // CÔMODOS DO EXPLORADOR 3D (Coordenadas Three.js Y-up: x=Bx, y=Bz, z=-By)
  // ==========================================================================
  rooms3D: [
    {
      id: "dollhouse",
      shortName: "Planta 3D",
      title: "Planta Baixa 3D",
      dimensions: "301,45 m² Construídos • 1.201 m² Terreno",
      subtitle: "Gire a maquete ou toque em qualquer ambiente",
      thumb: "assets/images/rooms/thumb_dollhouse.jpg",
      isDollhouse: true,
      orbitMode: true,
      roofVisible: false,
      camPos: [25.5, 21.5, 5.5],
      camTarget: [6.0, 0.5, -12.2],
      realVideoId: "terrain",
      portals: []
    },
    {
      id: "varanda",
      shortName: "Varanda",
      title: "Varanda Principal",
      dimensions: "Pórtico em Concreto • Acesso Blindex 4 Folhas",
      subtitle: "Integração direta com o jardim e acesso à copa",
      thumb: "assets/images/rooms/thumb_varanda.jpg",
      isDollhouse: false,
      roofVisible: true,
      pinPos: [12.1, 1.3, -11.05],
      camPos: [13.5, 1.58, -11.05],
      camTarget: [9.0, 1.35, -11.05],
      realVideoId: "room_varanda",
      portals: [
        { targetRoom: "copa", label: "Entrar na Copa", pos: [9.15, 1.15, -11.05] },
        { targetRoom: "salas", label: "Salas & Arco", pos: [10.4, 1.15, -7.2] }
      ]
    },
    {
      id: "salas",
      shortName: "Salas & Arco",
      title: "Salas & Grande Arco",
      dimensions: "Estar 1 (4,60 × 5,50 m) • Estar 2 (3,95 × 5,50 m)",
      subtitle: "Dois ambientes amplos com janela lateral, painel ripado e arco central",
      thumb: "assets/images/rooms/thumb_salas.jpg",
      isDollhouse: false,
      roofVisible: true,
      pinPos: [5.5, 1.5, -5.3],
      camPos: [7.15, 1.56, -7.35],
      camTarget: [2.4, 1.28, -5.45],
      realVideoId: "room_salas",
      portals: [
        { targetRoom: "copa", label: "Ir para a Copa", pos: [6.8, 1.15, -8.35] },
        { targetRoom: "dollhouse", label: "Planta 3D", pos: [4.22, 1.35, -5.4] }
      ]
    },
    {
      id: "copa",
      shortName: "Copa",
      title: "Copa & Jantar",
      dimensions: "3,80 × 5,40 m • Integração Varanda & Cozinha",
      subtitle: "Portas Blindex para o jardim e balcão de granito com blocos de vidro",
      thumb: "assets/images/rooms/thumb_copa.jpg",
      isDollhouse: false,
      roofVisible: true,
      pinPos: [7.1, 1.5, -10.8],
      camPos: [7.75, 1.55, -9.15],
      camTarget: [7.15, 1.22, -13.2],
      realVideoId: "room_cozinha",
      portals: [
        { targetRoom: "cozinha", label: "Entrar na Cozinha", pos: [7.4, 1.15, -13.9] },
        { targetRoom: "varanda", label: "Varanda", pos: [8.95, 1.15, -11.05] },
        { targetRoom: "salas", label: "Salas & Arco", pos: [6.8, 1.15, -8.2] },
        { targetRoom: "dorm1", label: "Área Íntima", pos: [5.05, 1.15, -12.45] }
      ]
    },
    {
      id: "cozinha",
      shortName: "Cozinha",
      title: "Cozinha Gourmet",
      dimensions: "4,65 × 4,65 m • 21,62 m²",
      subtitle: "Ampla bancada sob a janela, torre quente, cooktop e coifa",
      thumb: "assets/images/rooms/thumb_cozinha.jpg",
      isDollhouse: false,
      roofVisible: true,
      pinPos: [7.6, 1.5, -16.1],
      camPos: [6.35, 1.54, -14.45],
      camTarget: [8.55, 1.20, -17.35],
      realVideoId: "room_cozinha",
      portals: [
        { targetRoom: "copa", label: "Voltar à Copa", pos: [7.4, 1.15, -13.5] },
        { targetRoom: "dorm1", label: "Corredor", pos: [5.2, 1.15, -14.0] }
      ]
    },
    {
      id: "dorm1",
      shortName: "Dormitório 1",
      title: "Dormitório 1",
      dimensions: "4,65 × 3,50 m • 16,28 m²",
      subtitle: "Dormitório espaçoso com janela veneziana ampla para o jardim oeste",
      thumb: "assets/images/rooms/thumb_dorm1.jpg",
      isDollhouse: false,
      roofVisible: true,
      pinPos: [2.5, 1.4, -10.1],
      camPos: [4.10, 1.55, -11.05],
      camTarget: [1.65, 1.15, -9.55],
      realVideoId: "room_dorm1",
      portals: [
        { targetRoom: "banh_social", label: "Banheiro Social", pos: [4.45, 1.15, -11.95] },
        { targetRoom: "copa", label: "Voltar à Copa", pos: [4.85, 1.15, -11.95] }
      ]
    },
    {
      id: "banh_social",
      shortName: "Banh. Social",
      title: "Banheiro Social",
      dimensions: "3,70 × 2,45 m • 9,06 m²",
      subtitle: "Box Blindex amplo com chuveiro, bancada em mármore e espelheira em madeira",
      thumb: "assets/images/rooms/thumb_banh_social.jpg",
      isDollhouse: false,
      roofVisible: true,
      pinPos: [2.0, 1.4, -13.2],
      camPos: [2.15, 1.48, -12.35],
      camTarget: [2.85, 1.15, -13.75],
      realVideoId: "room_banh_social",
      portals: [
        { targetRoom: "dorm2", label: "Dormitório 2", pos: [3.85, 1.15, -12.65] },
        { targetRoom: "dorm1", label: "Dormitório 1", pos: [3.85, 1.15, -12.22] }
      ]
    },
    {
      id: "dorm2",
      shortName: "Dormitório 2",
      title: "Dormitório 2",
      dimensions: "3,70 × 3,05 m • 11,28 m²",
      subtitle: "Quarto iluminado com estação de home office sob a janela",
      thumb: "assets/images/rooms/thumb_dorm2.jpg",
      isDollhouse: false,
      roofVisible: true,
      pinPos: [2.0, 1.4, -16.1],
      camPos: [3.15, 1.54, -15.15],
      camTarget: [1.35, 1.15, -16.35],
      realVideoId: "room_dorm2",
      portals: [
        { targetRoom: "suite", label: "Suíte Master", pos: [3.85, 1.15, -15.3] },
        { targetRoom: "banh_social", label: "Banh. Social", pos: [3.85, 1.15, -14.85] }
      ]
    },
    {
      id: "suite",
      shortName: "Suíte Master",
      title: "Suíte Master",
      dimensions: "4,65 × 3,20 m • Acesso ao Closet & Banheiro",
      subtitle: "Painel ripado com LED e acesso privativo ao closet e banheiro da suíte",
      thumb: "assets/images/rooms/thumb_suite.jpg",
      isDollhouse: false,
      roofVisible: true,
      pinPos: [2.6, 1.4, -19.4],
      camPos: [4.15, 1.55, -18.45],
      camTarget: [1.85, 1.18, -20.05],
      realVideoId: "room_suite",
      portals: [
        { targetRoom: "closet", label: "Entrar no Closet", pos: [4.95, 1.15, -18.6] },
        { targetRoom: "dorm2", label: "Corredor", pos: [4.45, 1.15, -17.8] }
      ]
    },
    {
      id: "closet",
      shortName: "Closet",
      title: "Closet da Suíte",
      dimensions: "2,10 × 3,20 m • Planejado em U",
      subtitle: "Armários abertos, cabideiros duplos, prateleiras e espelho de corpo inteiro",
      thumb: "assets/images/rooms/thumb_closet.jpg",
      isDollhouse: false,
      roofVisible: true,
      pinPos: [6.08, 1.4, -19.45],
      camPos: [6.08, 1.50, -20.55],
      camTarget: [6.05, 1.18, -18.30],
      realVideoId: "room_suite",
      portals: [
        { targetRoom: "banh_suite", label: "Banheiro da Suíte", pos: [7.08, 1.15, -19.50] },
        { targetRoom: "suite", label: "Voltar à Suíte", pos: [5.12, 1.15, -18.60] }
      ]
    },
    {
      id: "banh_suite",
      shortName: "Banh. Suíte",
      title: "Banheiro da Suíte",
      dimensions: "2,65 × 1,95 m • Privativo",
      subtitle: "Revestimento azul e branco, box Blindex completo e bancada em granito preto",
      thumb: "assets/images/rooms/thumb_banh_suite.jpg",
      isDollhouse: false,
      roofVisible: true,
      pinPos: [8.55, 1.4, -19.50],
      camPos: [7.72, 1.48, -19.52],
      camTarget: [9.25, 1.14, -19.25],
      realVideoId: "room_suite",
      portals: [
        { targetRoom: "closet", label: "Voltar ao Closet", pos: [7.28, 1.15, -19.50] }
      ]
    },
    {
      id: "edicula_horta",
      shortName: "Edícula & Horta",
      title: "Edícula, Despensa & Horta",
      dimensions: "Despensa • Banheiro Externo • Horta Orgânica",
      subtitle: "Despensa equipada, banheiro externo de apoio e canteiros de horta ao lado",
      thumb: "assets/images/rooms/thumb_edicula_horta.jpg",
      isDollhouse: false,
      orbitMode: true,
      roofVisible: false,
      pinPos: [5.8, 1.5, -24.4],
      camPos: [6.5, 9.2, -16.8],
      camTarget: [6.0, 0.5, -24.4],
      realVideoId: "ref2",
      portals: []
    }
  ],

  // Hotspots calibrados da Fachada (mantidos intactos!)
  hotspots: [
    {
      videoId: "tour",
      icon: "door-open",
      label: "Tour 3D pelos Cômodos",
      tagline: "Planta 3D + Interior Interativo",
      desktop: { x: 67, y: 48 },
      mobile: { x: 85, y: 47 }
    },
    {
      videoId: "terrain",
      icon: "compass",
      label: "Visão Geral do Terreno",
      tagline: "Voo Drone 1.201 m²",
      desktop: { x: 49, y: 77 },
      mobile: { x: 25, y: 40 }
    },
    {
      videoId: "ref1",
      icon: "navigation",
      label: "Ponto de Referência 1",
      tagline: "Poliesportivo",
      desktop: { x: 12, y: 46 },
      mobile: { x: 15, y: 61 }
    },
    {
      videoId: "ref2",
      icon: "map-pin",
      label: "Ponto de Referência 2",
      tagline: "Jardim & Garagem",
      desktop: { x: 83, y: 73 },
      mobile: { x: 86, y: 67 }
    }
  ],

  camera360: {
    // Abertura (3º print): vista aérea ampla sobre a casa e esquina (sem efeito Little Planet)
    introStartYaw: 12,
    introStartPitch: -82,
    introStartFov: 102,
    introStartFovMobile: 108,
    introHoldMs: 420,
    introDurationMs: 4000,

    // Vista panorâmica de espera (4º print): giro no sentido inverso (-178°) + elevação mirando Poliesportivo e horizonte
    targetYaw: -166,
    targetPitch: -36,
    targetFov: 95,
    targetFovMobile: 102,

    // Mergulho ao clicar em "Começar Visita" (5º print -> mescla exata com 6º print 3D)
    diveYaw: 12,
    divePitch: -88.8,
    diveFov: 54,
    diveFovMobile: 66,
    diveDurationMs: 1750
  }
};
