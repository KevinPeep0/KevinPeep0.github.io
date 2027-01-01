# CLAUDE.md

Guía para Claude Code en este repositorio: portfolio de Eduardo (Kevin) Gómez, técnico en automatización y robótica industrial. Web estática en HTML, CSS y JavaScript sin frameworks ni compilación.

**El repositorio es público.** Subir cualquier rama ya es publicar, y lo subido queda en el historial de git aunque se borre después.

## Reglas obligatorias

1. Nunca usar ni pedir la clave `service_role` de Supabase. Solo se escribe con sesión de administrador o desde `/admin`.
2. `evidencias/` siempre en `.gitignore`.
3. No publicar nunca claves, contraseñas, emails, datos personales ni material con copyright. Los documentos de Siemens SCE o del instituto se enlazan, no se copian.
4. Antes de publicar una práctica, enseñar una vista previa (texto final y lista de archivos) y esperar el «sí» de Kevin. El «sí» va antes del push.
5. Trabajar en una rama nueva, nunca directamente en `main`. Las fusiones las hace Kevin.

## Publicación

GitHub Pages publica la raíz de `main`. `.nojekyll` hace que sirva los archivos tal cual. `LandingPage2.0` es la web antigua y se conserva como vuelta atrás.

## Previsualizar

Abrir `index.html` o `proyectos.html` en el navegador. No hay servidor ni linter. Solo tienen tests las herramientas de prácticas:

`node --test "herramientas/practicas/*.test.mjs"`

## Estructura

| Ruta | Contenido |
|---|---|
| `index.html`, `proyectos.html` | Portada y lista completa de proyectos con su bitácora |
| `css/styles.css` | Estilos de las dos páginas |
| `js/data.js` | Contenido: áreas, proyectos, posts y certificaciones. Se edita a mano |
| `js/practicas.js` | Prácticas publicadas. **Generado** por `publicar.mjs`: no editar a mano |
| `js/store.js` | Carga los datos: Supabase si está configurado; si no, `data.js` |
| `js/config.js` | URL y clave pública de Supabase. Ahora vacías |
| `js/render.js` | Crea tarjetas, bitácora, filtros y visor de imágenes |
| `js/home.js`, `js/proyectos.js` | Arranque de cada página |
| `js/practica.js` | Índice y clips de la página de una práctica. Opcional: la página funciona sin él |
| `js/site.js`, `js/motion.js` | Menú y cabecera; animaciones con GSAP |
| `Recursos/` | Imágenes, logos y CV |
| `plantillas/ficha.md` | Plantilla de la ficha de una práctica de PLC |
| `plantillas/practica.html` | Plantilla de la página de una práctica |
| `practicas/<slug>/` | Página y datos de cada práctica. Generado: no editar a mano |
| `herramientas/practicas/` | Validar, preparar y publicar prácticas. Node 24 sin dependencias, y Chrome |
| `admin/`, `supabase/` | Panel de edición y esquema SQL. Sin uso por ahora |

## Flujo de datos

`js/data.js` → `window.SiteData` → `js/practicas.js` añade las prácticas → `Store.load()` → `js/render.js`

- Un post apunta a su proyecto con `project: '<slug>'`.
- El primer proyecto de `data.js` es la tarjeta destacada de la portada.
- En `render.js`, todo texto entra por `textContent` y toda URL por `safeUrl()`. No usar `innerHTML` con contenido.
- Límites: título de proyecto 120, título de post 160, resumen 1200, cuerpo de post 4000 caracteres.

## Prácticas de PLC

Cada práctica se prepara en local, en `evidencias/<slug>/`:

- `ficha.md`, copiada de `plantillas/ficha.md`
- `capturas/`: PNG o JPG, todas con texto alternativo en la ficha
- `clips/`: MP4 sin sonido, de 5 a 60 s (mejor de 5 a 15) y menos de 50 MB (mejor menos de 10)

Herramientas, en este orden:

1. `node herramientas/practicas/validar.mjs evidencias/<slug>`: lista todos los errores y avisos.
2. `node herramientas/practicas/preparar.mjs evidencias/<slug>`: crea `.preparado/` con los archivos finales, `vista-previa.html` (textos y lista de archivos), `pagina.html` (la página con su diseño) y la huella.
3. `node herramientas/practicas/publicar.mjs evidencias/<slug> --huella <sha>`: copia al repo solo lo aprobado y regenera `js/practicas.js`. No hace commit ni push.

`evidencias/.privado.txt` es la lista local de nombres que deben dar aviso, uno por línea.

En las listas, una primera frase corta (hasta 45 caracteres) seguida de más texto sale en negrita.

Para publicar, Kevin lanza `/publicar-practica evidencias/<slug>`: encadena las tres herramientas, la revisión de capturas y textos, la vista previa, su «sí» y el pull request. Con `--local` hace una prueba sin subir nada. El subagente `revisor-fichas` propone cambios de redacción, pero no edita.

No publicar prácticas por otra vía.

## Supabase (opción futura)

Sin uso: `js/config.js` está vacío y `/admin` no puede guardar nada. Si se rellena `config.js`, `store.js` sustituye todo el contenido de `data.js` por el de la base de datos. Instrucciones en `supabase/README.md`.

## Convenciones

- Textos de la web en español; código y comentarios en inglés.
- Commits: `tipo: descripción` (`feat`, `fix`, `docs`, `chore`…).
- Los rediseños visuales se proponen en Figma y se aprueban antes de programar.
- De `.claude/` solo se versionan `skills/publicar-practica/` y `agents/revisor-fichas.md`.
