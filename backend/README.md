# Leaderboard backend

Top 10 de puntajes (`nombre` + `puntaje`) guardado en SQLite. Sin dependencias:
usa `node:sqlite` (incluido en Node) y `node:http`.

**Requiere Node >= 22.13.**

```
cd backend
npm start        # http://localhost:3001/leaderboard
npm test
```

La base de datos se crea sola en `backend/data/leaderboard.db`.

## Cómo funciona

- La tabla `scores` solo guarda `name` y `score` (más un `id` interno).
- El lugar (`rank`) no se guarda: se calcula al leer, ordenando por puntaje de
  mayor a menor. Si hay empate, queda arriba el que llegó primero.
- `addScore` mete el puntaje solo si entra al top 10 (o si aún hay menos de 10).
  Al entrar, todo lo que quede fuera del top 10 se borra, así que el que estaba
  en el lugar 10 sale cuando alguien lo supera. Todo ocurre en una transacción.
- Un puntaje igual o menor al décimo lugar (con el tablero lleno) no entra, y un
  puntaje de 0 nunca entra.
- El nombre se limpia con las mismas reglas del juego: mayúsculas, `A-Z 0-9 . _ -`
  y espacio, máximo 8 caracteres, y `???` si queda vacío.

## Funciones (`src/leaderboard.js`)

```js
import { createLeaderboard } from "./src/leaderboard.js";

const lb = createLeaderboard({ file: "data/leaderboard.db" }); // o ":memory:"

lb.getLeaderboard();
// -> [{ rank: 1, name: "ANA", score: 1200 }, ...]   (máx. 10)

lb.addScore("ana", 1200);
// -> { added: true, rank: 1, entry: { rank, name, score }, leaderboard: [...] }
// -> { added: false, rank: null, entry: null, leaderboard: [...] }  si no entró
// lanza ValidationError si el puntaje no es un número >= 0
```

## API HTTP

| Método | Ruta           | Body                      | Respuesta |
| ------ | -------------- | ------------------------- | --------- |
| GET    | `/leaderboard` | —                         | `200 { leaderboard }` |
| POST   | `/leaderboard` | `{ "name": "ANA", "score": 1200 }` | `201` si entró, `200` con `added: false` si no; `400` si el body es inválido |

Variables de entorno: `PORT` (3001), `DB_FILE` (ruta del `.db`),
`CORS_ORIGIN` (`*` por defecto; ponle el dominio del juego en producción).
