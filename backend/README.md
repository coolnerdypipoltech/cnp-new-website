# Leaderboard backend

Top 10 de puntajes (`nombre` + `puntaje`) guardado en SQLite. Sin dependencias:
usa `node:sqlite` (incluido en Node) y `node:http`.

**Requiere Node >= 22.13.**

```
cd backend
npm start        # http://127.0.0.1:3001/leaderboard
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
// -> [{ rank: 1, id: 7, name: "ANA", score: 1200 }, ...]   (máx. 10)

lb.addScore("ana", 1200);
// -> { added: true, rank: 1, entry: { rank, id, name, score }, leaderboard: [...] }
// -> { added: false, rank: null, entry: null, leaderboard: [...] }  si no entró
// lanza ValidationError si el puntaje no es un número >= 0 o pasa del tope
```

## API HTTP

| Método | Ruta           | Body                      | Respuesta |
| ------ | -------------- | ------------------------- | --------- |
| GET    | `/leaderboard` | —                         | `200 { leaderboard }` |
| POST   | `/leaderboard` | `{ "name": "ANA", "score": 1200 }` | `201` si entró, `200` con `added: false` si no; `400` si el body es inválido |

Variables de entorno: `PORT` (3001), `DB_FILE` (ruta del `.db`), `MAX_SCORE`
(500000, lo que pase de ahí se rechaza con `400`) y `CORS_ORIGIN` (sin valor por
defecto).

## Solo localhost

El servidor escucha únicamente en `127.0.0.1`: desde fuera del equipo no se puede
conectar al puerto.

El juego corre en el navegador del jugador, así que ese navegador tampoco puede
llegar directo. En el droplet, el servidor web que sirve el sitio debe reenviar
las peticiones y limitar cuántos puntajes puede mandar cada IP. Con nginx son
dos partes.

1. Un archivo nuevo, `/etc/nginx/conf.d/leaderboard-limit.conf`:

```nginx
# Solo se cuentan los POST (con la llave vacía nginx no limita).
map $request_method $leaderboard_key {
    default "";
    POST    $binary_remote_addr;
}
limit_req_zone $leaderboard_key zone=leaderboard:1m rate=10r/m;
```

2. Dentro del `server { }` del sitio:

```nginx
location = /api/leaderboard {
    limit_req zone=leaderboard burst=5 nodelay;
    limit_req_status 429;
    client_max_body_size 1k;
    proxy_pass http://127.0.0.1:3001/leaderboard;
}
```

Con esto una IP puede mandar 6 puntajes seguidos y después uno cada 6 segundos;
lo que pase de ahí recibe `429`. Para aplicarlo:

```
sudo nginx -t && sudo systemctl reload nginx
```

El juego (`src/game/leaderboard.js`) llama a la ruta `/api/leaderboard` (mismo
origen, sin CORS). Esa ruta sí es pública: cualquiera puede llamarla a través de
nginx.

En desarrollo no hace falta configurar nada: corre `npm start` aquí y también en
la raíz del proyecto, y `src/setupProxy.js` reenvía `/api/leaderboard` a este
servidor (usa el puerto 3001). Si el juego ya estaba corriendo, reinícialo.

`CORS_ORIGIN` solo sirve si algún día se llama a la API desde otro dominio.
