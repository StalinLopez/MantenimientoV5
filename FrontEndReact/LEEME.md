# Portal de Mantenimiento en React

Versión en React y Tailwind del portal, con ingreso por Clerk. Usa la misma API (`Backend`) y la misma base de Neon. La página anterior sigue en `FrontEnd` y no cambia.

## Ponerlo en marcha

### 1. Base de datos

En Neon, ejecute una sola vez `Backend/usuarios/tablas.sql`. Crea la tabla `usuarios`, donde queda cada persona que ingresa.

### 2. Clerk

- En **API keys** están las dos claves: la pública (`pk_...`) y la secreta (`sk_...`).
- En **User Authentication > Access mode** elija **Invite-only**. Si queda abierto, cualquier persona puede crear una cuenta y ver los datos.

### 3. Backend

Variables, en el `.env` de la carpeta principal del proyecto y en su proyecto de Vercel:

| Variable | Valor |
| --- | --- |
| `CLERK_SECRET_KEY` | La clave secreta de Clerk. No va en el código ni en GitHub. |
| `FRONTEND_URL` | Las direcciones que pueden usar la API, separadas por coma. Agregue la de esta versión sin quitar la actual. |
| `EXIGIR_LOGIN` | `1` para que toda la API pida sesión. Actívela cuando ya nadie use la página anterior, porque esa página no tiene login y dejará de mostrar datos. |

Mientras `EXIGIR_LOGIN` no valga `1`, la API responde también sin sesión, como hasta ahora.

### 4. Probar en su computadora

Necesita Node.js 20.19 o posterior.

1. En `Backend`: `pip install -r requirements.txt` y luego `python app.py`.
2. En `FrontEndReact`, copie `.env.example` como `.env`, escriba la clave pública y ponga `VITE_API_URL=http://127.0.0.1:5002`.
3. En `FrontEndReact`: `npm install` y luego `npm run dev`. Se abre en http://localhost:5173.

### 5. Publicar en Vercel

Cree un proyecto nuevo con este repositorio y elija `FrontEndReact` como **Root Directory**. Agregue `VITE_CLERK_PUBLISHABLE_KEY` y, si cambia, `VITE_API_URL`. Después agregue la dirección nueva a `FRONTEND_URL` en el backend y vuelva a desplegarlo.

## Dónde está cada cosa

- `src/paginas`: una carpeta por módulo.
- `src/comun`: menú, botones, tablas, gráficos, filtro de fecha y llamadas a la API.
- `src/sesion`: ingreso con Clerk.
- `src/index.css`: colores del portal.
