-- Current site content, so the database starts where js/data.js is today.
-- Run once after schema.sql. Image paths are relative to the site root.

insert into public.areas (slug, name, sort) values
  ('programacion', 'Programación', 1),
  ('automatizacion', 'Automatización', 2),
  ('ia', 'IA', 3)
on conflict (slug) do nothing;

insert into public.projects (slug, code, title, summary, areas, status, year, image, tags, sort) values
  ('detector', 'PRJ-05', 'Detector de personas con cámara',
   'Visión artificial en tiempo real que detecta y reconoce personas con una cámara. Python, OpenCV y modelos de detección de objetos: el paso lógico de los sensores industriales a la percepción inteligente.',
   '{ia,programacion}', 'wip', 2026,
   '{"src":"Recursos/Deteccion_personas_objetos.jpg","w":1600,"h":800,"alt":"El detector marcando personas y objetos en la imagen de la cámara"}',
   '{Python,OpenCV,"Computer Vision"}', 1),
  ('robot-ur', 'PRJ-04', 'Comunicación robot UR',
   'Integración de un robot Universal Robots con un PLC Siemens S7 vía TIA Portal: secuencias de movimiento y protocolo de datos.',
   '{automatizacion,programacion}', 'done', 2026,
   '{"src":"Recursos/Ur_Tia_portal.jpg","w":1600,"h":914,"alt":"Programa del robot UR junto al proyecto de TIA Portal"}',
   '{"UR Script","TIA Portal",S7-1200}', 2),
  ('gemma', 'PRJ-03', 'Guía GEMMA',
   'Metodología GEMMA para los modos de marcha y parada de un sistema automatizado, con periferia descentralizada y comunicación entre módulos.',
   '{automatizacion}', 'done', 2026,
   '{"src":"Recursos/Guia_gemma_Portada.jpg","w":1376,"h":767,"alt":"Maqueta del proyecto Guía GEMMA"}',
   '{GEMMA,"PLC S7","Ladder / SCL"}', 3),
  ('variador', 'PRJ-02', 'Convertidor estándar: variador',
   'Variadores de frecuencia integrados con PLC: rampas de aceleración, control de velocidad y Profibus.',
   '{automatizacion}', 'done', 2026, null, '{Variador,Profibus,"TIA Portal"}', 4),
  ('puerta', 'PRJ-01', 'Puerta automática 2.0',
   'Control de acceso con sensores de presencia, lógica de seguridad, control de motor, HMI y gestión de alarmas.',
   '{automatizacion}', 'done', 2026, null, '{Sensores,HMI,Seguridad}', 5)
on conflict (slug) do nothing;

insert into public.posts (project_id, title, body, date, media)
select p.id, v.title, v.body, null, v.media::jsonb
from (values
  ('detector', 'Detección funcionando con la webcam', 'Personas y objetos detectados en tiempo real con Python y OpenCV.',
   '[{"type":"image","src":"Recursos/Deteccion_personas_objetos.jpg","w":1600,"h":800,"alt":"Captura del detector con personas marcadas"}]'),
  ('robot-ur', 'Robot UR sincronizado con el PLC', 'Intercambio de datos entre el UR y el S7-1200 desde TIA Portal.',
   '[{"type":"image","src":"Recursos/Ur_Tia_portal.jpg","w":1600,"h":914,"alt":"Celda con el robot UR y el PLC"}]')
) as v(slug, title, body, media)
join public.projects p on p.slug = v.slug
where not exists (select 1 from public.posts);

insert into public.certifications (name, issuer, kind, year, sort)
select * from (values
  ('Técnico en Automatización y Robótica Industrial', null, 'Título', null::int, 1),
  ('Curso de visión artificial', 'Udemy', 'Curso', 2026, 2)
) as v(name, issuer, kind, year, sort)
where not exists (select 1 from public.certifications);
