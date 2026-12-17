# Conectar el panel de edición (Supabase)

Una sola vez, unos 10 minutos. Todo gratis.

## 1. Crear el proyecto

1. Entra en https://supabase.com y crea una cuenta.
2. **New project**. Nombre: `portfolio`. Región: la más cercana (por ejemplo, Frankfurt o París). Guarda la contraseña de la base de datos.
3. Espera a que termine de crearse (1 o 2 minutos).

## 2. Crear las tablas

1. Menú lateral **SQL Editor** > **New query**.
2. Pega todo `supabase/schema.sql` y pulsa **Run**.
3. Nueva query: pega `supabase/seed.sql` y pulsa **Run**. Esto carga tus proyectos y publicaciones actuales.

## 3. Crear tu usuario

1. **Authentication** > **Users** > **Add user** > **Create new user**.
2. Tu email y una contraseña larga. Marca **Auto Confirm User**.
3. **Authentication** > **Sign In / Providers** > desactiva **Allow new users to sign up**. Así nadie más puede registrarse.

## 4. Hacerte administrador

1. Abre la web en `/admin/` e inicia sesión.
2. Te dirá que no eres administrador y te mostrará una línea SQL con tu id.
3. Cópiala, ejecútala en el **SQL Editor** y recarga el panel.

## 5. Pegar las claves en la web

1. **Project Settings** > **API** (o **Data API**).
2. Copia **Project URL** y la clave **anon public**.
3. Pégalas en `js/config.js`:

```js
window.SUPABASE_CONFIG = Object.freeze({
  url: 'https://TU-PROYECTO.supabase.co',
  anonKey: 'eyJ...',
});
```

La clave `anon` es pública por diseño: solo permite lo que dejan las reglas de seguridad (leer lo publicado). Escribir exige tu sesión de administrador. **Nunca** pegues la clave `service_role`.

## 6. Mantenerlo despierto

El plan gratis pausa el proyecto tras 7 días sin uso. En GitHub: repositorio > **Settings** > **Secrets and variables** > **Actions** > **New repository secret**:

- `SUPABASE_URL`: la Project URL.
- `SUPABASE_ANON_KEY`: la clave anon.

La tarea `.github/workflows/supabase-keepalive.yml` hará una lectura dos veces por semana.

## Límites del plan gratis

- 500 MB de base de datos y 1 GB de archivos.
- Vídeos de hasta 50 MB por archivo. Para vídeos largos, súbelos a YouTube y pega el enlace en la publicación.
- Las imágenes se comprimen en el navegador (WebP, máx. 1920 px) antes de subirse.
