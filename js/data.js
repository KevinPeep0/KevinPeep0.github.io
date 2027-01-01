// Site content. In the Supabase phase this file is replaced by queries
// returning the same shapes, so the renderers stay untouched.

/** @typedef {'programacion'|'automatizacion'|'ia'} Area */

window.SiteData = Object.freeze({
  areas: Object.freeze({
    programacion: 'Programación',
    automatizacion: 'Automatización',
    ia: 'IA',
  }),

  /** Featured first: the first project is the lead card on the home page. */
  projects: Object.freeze([
    {
      slug: 'detector',
      code: 'PRJ-05',
      title: 'Detector de personas con cámara',
      summary: 'Visión artificial en tiempo real que detecta y reconoce personas con una cámara. Python, OpenCV y modelos de detección de objetos: el paso lógico de los sensores industriales a la percepción inteligente.',
      areas: ['ia', 'programacion'],
      status: 'wip',
      year: 2026,
      image: { src: 'Recursos/Deteccion_personas_objetos.jpg', w: 1600, h: 800, alt: 'El detector marcando personas y objetos en la imagen de la cámara' },
      tags: ['Python', 'OpenCV', 'Computer Vision'],
    },
    {
      slug: 'robot-ur',
      code: 'PRJ-04',
      title: 'Comunicación robot UR',
      summary: 'Integración de un robot Universal Robots con un PLC Siemens S7 vía TIA Portal: secuencias de movimiento y protocolo de datos.',
      areas: ['automatizacion', 'programacion'],
      status: 'done',
      year: 2026,
      image: { src: 'Recursos/Ur_Tia_portal.jpg', w: 1600, h: 914, alt: 'Programa del robot UR junto al proyecto de TIA Portal' },
      tags: ['UR Script', 'TIA Portal', 'S7-1200'],
    },
    {
      slug: 'gemma',
      code: 'PRJ-03',
      title: 'Guía GEMMA',
      summary: 'Metodología GEMMA para los modos de marcha y parada de un sistema automatizado, con periferia descentralizada y comunicación entre módulos.',
      areas: ['automatizacion'],
      status: 'done',
      year: 2026,
      image: { src: 'Recursos/Guia_gemma_Portada.jpg', w: 1376, h: 767, alt: 'Maqueta del proyecto Guía GEMMA' },
      tags: ['GEMMA', 'PLC S7', 'Ladder / SCL'],
    },
    {
      slug: 'formacion-plc-s7-1200',
      code: 'PRJ-06',
      title: 'Formación PLC S7-1200',
      summary: 'Prácticas personales de PLC Siemens S7-1200, de menos a más: de un marcha-paro con enclavamientos a contadores, temporizadores y máquinas de estados. Simulado con PLCSIM y Factory I/O, y documentado como en planta: problema, causa, solución y comprobación.',
      areas: ['automatizacion', 'programacion'],
      status: 'wip',
      year: 2026,
      image: null,
      tags: ['TIA Portal V16', 'S7-1200', 'Factory I/O'],
    },
    {
      slug: 'variador',
      code: 'PRJ-02',
      title: 'Convertidor estándar: variador',
      summary: 'Variadores de frecuencia integrados con PLC: rampas de aceleración, control de velocidad y Profibus.',
      areas: ['automatizacion'],
      status: 'done',
      year: 2026,
      image: null,
      tags: ['Variador', 'Profibus', 'TIA Portal'],
    },
    {
      slug: 'puerta',
      code: 'PRJ-01',
      title: 'Puerta automática 2.0',
      summary: 'Control de acceso con sensores de presencia, lógica de seguridad, control de motor, HMI y gestión de alarmas.',
      areas: ['automatizacion'],
      status: 'done',
      year: 2026,
      image: null,
      tags: ['Sensores', 'HMI', 'Seguridad'],
    },
  ]),

  /** Logbook posts, newest first. date: ISO string or null when unknown.
   *  The PLC practices are added by js/practicas.js, which is generated.
   *  media: list of { type: 'image'|'video'|'embed', src, w?, h?, alt?, poster? } */
  posts: Object.freeze([
    {
      project: 'detector',
      title: 'Detección funcionando con la webcam',
      body: 'Personas y objetos detectados en tiempo real con Python y OpenCV.',
      date: null,
      media: [{ type: 'image', src: 'Recursos/Deteccion_personas_objetos.jpg', w: 1600, h: 800, alt: 'Captura del detector con personas marcadas' }],
    },
    {
      project: 'robot-ur',
      title: 'Robot UR sincronizado con el PLC',
      body: 'Intercambio de datos entre el UR y el S7-1200 desde TIA Portal.',
      date: null,
      media: [{ type: 'image', src: 'Recursos/Ur_Tia_portal.jpg', w: 1600, h: 914, alt: 'Celda con el robot UR y el PLC' }],
    },
  ]),

  certifications: Object.freeze([
    { name: 'Técnico en Automatización y Robótica Industrial', issuer: null, kind: 'Título', year: null, url: null },
    { name: 'Curso de visión artificial', issuer: 'Udemy', kind: 'Curso', year: 2026, url: null },
  ]),
});
