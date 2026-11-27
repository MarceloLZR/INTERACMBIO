# Intercambio Navideño (12 de diciembre)

Página estática (HTML, CSS y JS puros) para organizar las listas de regalos, la ronda de robo y el sorteo del amigo secreto del grupo.

## 1. Crear la base de datos gratuita en Firebase

1. Entra a [Firebase Console](https://console.firebase.google.com/) e inicia sesión con tu cuenta de Google.
2. Haz clic en **Crear un proyecto** (ponle por ejemplo `intercambio-navidad`), puedes desactivar Google Analytics si quieres ir más rápido y crea el proyecto.
3. En el menú izquierdo ve a **Compilación → Realtime Database** y haz clic en **Crear base de datos**.
4. Elige la ubicación por defecto y selecciona **Comenzar en modo de prueba** (test mode).
5. Copia la URL que aparece arriba de la tabla (se ve algo así: `https://intercambio-navidad-default-rtdb.firebaseio.com`).
6. Ve a la pestaña **Reglas** (Rules) dentro de Realtime Database y pega estas reglas para permitir leer y escribir solo en `listas` y `sorteo` (y que no caduquen a los 30 días del modo de prueba):

```json
{
  "rules": {
    "listas": {
      ".read": true,
      ".write": true
    },
    "sorteo": {
      ".read": true,
      ".write": true
    }
  }
}
```

7. Haz clic en **Publicar**.

> Nota: Si en algún momento necesitan repetir el sorteo, entra a Firebase Console → Realtime Database → pestaña **Datos**, pasa el mouse sobre la rama `sorteo` y haz clic en la **X** roja para borrarla. Al recargar la página, el botón de sortear volverá a estar activo.

## 2. Dónde pegar `DB_URL`

Abre el archivo `app.js` y en la **línea 7** pega tu URL dentro de las comillas:

```js
const DB_URL = "https://tu-proyecto-default-rtdb.firebaseio.com";
```

Mientras `DB_URL` esté vacía (`""`), la página funciona igual usando `localStorage` solo en el navegador donde la abras (útil para probar antes de subirla).

## 3. Cómo cambiar la fecha, hora, lugar y música

- **Hora, lugar y fecha:** abre `app.js` y edita el bloque `EVENTO` (líneas 10 a 15):
  - `hora`: reemplaza `"[COMPLETAR]"` por ejemplo por `"7:30 p.m."`.
  - `lugar`: reemplaza `"[COMPLETAR]"` por la dirección o casa donde será la parrillada.
  - `fechaObjetivoISO`: cambia la fecha/hora de la cuenta regresiva en formato `"AAAA-MM-DDTHH:MM:SS"`.
- **Participantes:** si se suma o sale alguien, edita la lista `PARTICIPANTES` en `app.js`.
- **Música:** consigue un archivo MP3 libre de derechos y guárdalo dentro de la carpeta `musica/` con el nombre exacto `navidad.mp3` (`musica/navidad.mp3`).
