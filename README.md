# Nuestro álbum de amor 💜

HTML + CSS + JavaScript (frontend) · Node.js + Express (servidor) · MySQL (base de datos)

## Pasos
1. Instala **Node.js** y **MySQL** (o XAMPP/MySQL Workbench).
2. Crea la base de datos: en Workbench abre `database/schema.sql` y ejecútalo, o en la terminal:
   `mysql -u root -p < database/schema.sql`
3. Copia `.env.example` como `.env` y pon tu contraseña de MySQL.
4. En la terminal de VS Code, dentro de la carpeta: `npm install`
5. `npm start` y abre http://localhost:3000

## Notas
- Las fotos se guardan en `public/uploads/` y su registro en la tabla `fotos`.
- Los mensajes van en la tabla `mensajes` y se actualizan solos cada 5 segundos.
- El contador de tiempo juntos empieza el 24/12/2025 (cámbialo en `INICIO`, `public/app.js`).
- Las frases del encabezado se editan en el arreglo `frases` de `public/app.js`.
- Para que ella lo vea desde su celular, hay que publicarlo en un hosting con Node y MySQL (Railway, Render, etc.). En la misma red WiFi funciona con tu IP: `http://TU-IP:3000`.