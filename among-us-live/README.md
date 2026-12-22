# Among Us Live

Juego multijugador en persona inspirado en Among Us. Los jugadores se reúnen en una misma sala, leen sus pulseras NFC para registrarse y usar el asesinato, y completan minijuegos en su móvil mientras el impostor intenta pasar desapercibido.

## Cómo funciona

1. Un jugador crea una sala y elige la duración de las reuniones (entre 1 y 10 minutos, 5 por defecto).
2. Los demás entran con el código de la sala.
3. Cada jugador registra su pulsera NFC en el lobby. Se necesitan entre 4 y 10 jugadores.
4. El anfitrión inicia la partida. Un jugador es el impostor y el resto son tripulantes con 8 tareas.
5. Los tripulantes completan tareas en sus móviles o convocan una reunión de emergencia una vez por partida. En una reunión, todos los jugadores vivos votan para expulsar a alguien o votan en blanco.
6. El impostor elimina a tripulantes acercando la pulsera de la víctima al lector NFC.
7. Gana la tripulación si completa todas las tareas o elimina al último impostor. Gana el impostor si iguala o supera en número a la tripulación.

Si un jugador pierde la conexión durante la partida, tiene 10 minutos para volver. Mientras está desconectado no puede votar y sus votos no cuentan.

## Tecnologías

- **Cliente** (`among-us-live/`): React 19, TypeScript, Vite, React Router y socket.io-client.
- **Servidor** (`server/`): Node.js, Express, Socket.IO y TypeScript.
- **NFC:** Web NFC del navegador.

## Estructura

```
.
├── among-us-live/            Cliente (React + Vite)
│   └── src/
│       ├── pages/            Pantallas: inicio, lobby, partida, resultados
│       ├── components/       Componentes de la partida y minijuegos
│       │   └── minigames/    Un componente por tipo de tarea
│       ├── services/         Conexión con el servidor y lectura NFC
│       └── styles/           Estilos de la partida y responsividad
└── server/                   Servidor (Express + Socket.IO)
    └── src/
        ├── index.ts          Salas, partidas, reuniones y reconexión
        └── game/tasks.ts     Catálogo de tareas y reparto aleatorio
```

## Puesta en marcha

Necesitas Node.js 20 o superior.

**Servidor** (puerto 3000 por defecto):

```bash
cd server
npm install
npm run dev
```

**Cliente** (en otra terminal):

```bash
cd among-us-live
npm install
npm run dev
```

Abre la dirección que muestre Vite en el navegador.

## Lectura NFC

La lectura real usa Web NFC, que solo funciona en **Chrome para Android** y en un contexto seguro (HTTPS o `localhost`). En otros dispositivos, como iPhone o escritorio, el sistema pide el identificador de la pulsera en un cuadro de texto. Ese modo sirve para probar sin hardware.

## Configuración

Los valores principales están en el servidor, en `server/src/index.ts`:

| Constante | Valor | Descripción |
| --- | --- | --- |
| `DEFAULT_MEETING_SECONDS` | 300 | Duración por defecto de las reuniones |
| `MIN_MEETING_SECONDS` / `MAX_MEETING_SECONDS` | 60 / 600 | Límites que puede elegir el anfitrión |
| `RECONNECT_GRACE_MS` | 600000 | Tiempo para volver a la partida tras desconectarse |
| `MAX_PLAYERS` | 10 | Jugadores máximos por sala |

La dirección del servidor está fija en `among-us-live/src/services/socket.ts` (`http://localhost:3000`). Antes de desplegar, habrá que moverla a una variable de entorno.

## Limitaciones conocidas

- El servidor confía en que el minijuego se completó: recibe el evento `completeTask` del cliente sin verificar el resultado.
- El aviso de desconectados en la partida menciona los 10 minutos fijos, aunque el valor sale de `RECONNECT_GRACE_MS`.
- No hay pruebas automáticas todavía.

## Próximos pasos

- Probar la lectura NFC con pulseras físicas en Chrome para Android.
- Desplegar el servidor y configurar la dirección del socket por variable de entorno.
