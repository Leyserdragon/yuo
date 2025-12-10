# Perfumería Doña Su — Realtime Backend

Instalación y ejecución local (Windows PowerShell):

1. Abrir PowerShell en la carpeta del proyecto (donde está `server.js`):

```powershell
cd 'C:\Users\Admin\Desktop\doñaSu - copia (2)'
npm install
npm start
```

2. Abrir en el navegador: `http://localhost:3000`

Qué hace:
- `server.js` sirve los archivos estáticos (tu `index.html`) y expone una API REST en `/api/products`.
- Los cambios (crear/editar/eliminar productos) se guardan en `data.db` (SQLite) y se emiten en tiempo real con Socket.io.

Notas:
- El frontend ya incluye `socket.io` y tratará de conectarse automáticamente.
- Si no quieres usar la base de datos, el frontend sigue funcionando en modo local (localStorage) como fallback.
