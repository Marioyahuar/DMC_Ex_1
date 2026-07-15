# Cómo crear y usar tu propio bot de Telegram

Esta guía te muestra cómo crear un bot de Telegram y conectarlo a este proyecto para
recibir notificaciones cuando se crea o completa una tarea.

> **Nota:** en la versión actual (multiusuario) las llamadas a `notifyTelegram` están
> comentadas en `src/routes/tasks.js`. Esta guía te sirve para levantar tu propio bot
> y probarlo en local, tal como funcionaba cuando el proyecto era single-user.

## 1. Crear el bot con BotFather

1. Abre Telegram y busca el usuario **@BotFather** (tiene el check azul de verificado).
2. Inicia una conversación y envia el comando `/newbot`.
3. BotFather te va a pedir:
   - Un **nombre** para el bot (puede tener espacios, ej: `Mi Todo App`).
   - Un **username** único que termine en `bot` (ej: `mi_todo_app_bot`).
4. Si el username está disponible, BotFather responde con un mensaje que incluye tu
   **token**, algo así:

   ```
   Use this token to access the HTTP API:
   123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw
   ```

   Ese token es tu `TELEGRAM_BOT_TOKEN`. **Trátalo como una contraseña**: quien lo
   tenga puede mandar mensajes en nombre de tu bot.

## 2. Obtener tu chat_id

El bot necesita saber a qué chat mandarte los mensajes. Para eso hace falta el
`chat_id` de la conversación (puede ser tu chat personal con el bot, o un grupo).

1. Busca tu bot por su username en Telegram y envíale cualquier mensaje (ej: `hola`).
   Esto es obligatorio: Telegram no deja que un bot le escriba primero a un usuario.
2. Desde tu navegador (o con `curl`), acceda a:

   ```
   https://api.telegram.org/bot<TU_TOKEN>/getUpdates
   ```

   Reemplazando `<TU_TOKEN>` por el token que te dio BotFather.

3. En la respuesta JSON busca el campo `message.chat.id`:

   ```json
   {
     "ok": true,
     "result": [
       {
         "message": {
           "chat": { "id": 987654321, "first_name": "Mario", "type": "private" }
         }
       }
     ]
   }
   ```

   Ese número (`987654321` en el ejemplo) es tu `TELEGRAM_CHAT_ID`.

   > Si usas el bot en un grupo, agrégalo al grupo, manda un mensaje en el grupo y
   > repite el paso: el `chat.id` de un grupo suele ser negativo (ej: `-123456789`).

## 3. Configurar el proyecto

Agregá estas dos variables a tu archivo `.env` (no está versionado, así que cada
alumno tiene el suyo):

```
TELEGRAM_BOT_TOKEN=123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw
TELEGRAM_CHAT_ID=987654321
```

Si alguna de las dos variables falta, `src/services/telegram.js` no rompe la app:
`notifyTelegram` simplemente no hace nada (no-op) y sigue de largo.

## 4. Probarlo

`src/services/telegram.js` ya expone `notifyTelegram(message)`, que hace un POST a
la API de Telegram (`sendMessage`) sin depender de ninguna librería externa.

Para probarlo manualmente sin tocar el código de rutas, podés abrir una consola de
Node en la raíz del proyecto:

```bash
node -e "require('dotenv').config(); require('./src/services/telegram').notifyTelegram('Probando mi bot!').then(() => console.log('enviado'))"
```

Si todo está bien configurado, te va a llegar el mensaje "Probando mi bot!" en el
chat de Telegram que usaste para obtener el `chat_id`.

## 5. Re-activar las notificaciones en tareas (opcional, solo para pruebas locales)

En `src/routes/tasks.js` vas a encontrar las líneas comentadas:

```js
// await notifyTelegram(`Nueva tarea creada: "${task.title}"`);
```

```js
// await notifyTelegram(`Tarea completada: "${updated.title}"`);
```

Están deshabilitadas a propósito porque el proyecto pasó a ser **multiusuario**: si
las descomentás tal cual, todos los usuarios de la app le van a mandar mensajes al
mismo `chat_id` fijo del `.env`, sin importar quién creó la tarea. Para un ejercicio
personal en tu máquina (un solo usuario probando) podés descomentarlas sin problema.
Para una versión multiusuario real, cada usuario necesitaría guardar su propio
`chat_id` en la base de datos — eso queda como ejercicio para pensar la relación
`users` → `telegram_chat_id`.

## Errores comunes

- **No me llega nada y no hay error**: revisá que `TELEGRAM_BOT_TOKEN` y
  `TELEGRAM_CHAT_ID` estén bien seteados en `.env` — si falta alguno, la función es
  un no-op silencioso.
- **`getUpdates` devuelve `"result": []`**: le escribiste al bot? Tiene que haber al
  menos un mensaje tuyo hacia el bot antes de que aparezca en `getUpdates`.
- **401 Unauthorized**: el token está mal copiado o tiene espacios de más.
- **400 Bad Request: chat not found**: el `chat_id` está mal, o el bot todavía no
  tiene una conversación abierta con ese chat.
