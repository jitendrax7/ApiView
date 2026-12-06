# ApiView

ApiView is a lightweight API monitoring service. Your services send request metadata (endpoint, method, status code, latency) to ApiView, which stores the raw events, aggregates them into hourly metrics, and exposes analytics for a dashboard.

![Dashboard preview](docs/dashboard-preview.png)

<!-- Add a screenshot at docs/dashboard-preview.png, or remove this line -->

## Features

- **Asynchronous ingestion.** Hits are published to RabbitMQ, so your services never wait on the database.
- **Per-client API keys** with an `canIngest` permission flag.
- **Two-tier storage.** Raw hits go to MongoDB (auto-expire after 30 days). Hourly aggregates go to PostgreSQL for fast queries.
- **Role-based access** for super admins, client admins, and client viewers.
- **Email OTP verification** for accounts, backed by Redis and Resend.
- **Circuit breaker and retry logic** on the event producer, so ingest fails fast when the broker is down.
- **Rate limiting** on the ingest endpoint.
- **Docker Compose setup** for the full stack, including Postgres, MongoDB, RabbitMQ, Redis, and pgAdmin.

## Architecture

```
Your service ──(x-api-key)──► POST /api/hit ──► RabbitMQ (api_hits)
                                                      │
                                                      ▼
                                                 Consumer
                                                 │       │
                                                 ▼       ▼
                                             MongoDB   PostgreSQL
                                           (raw hits) (hourly metrics)
                                                      │
Dashboard ──(JWT cookie)──► /api/auth, /api/analytics ┘

![Dashboard preview](docs/images/dashboard-preview.png)
```

| Component | Technology |
|---|---|
| API server | Node.js, Express 5 |
| Raw event store | MongoDB (Mongoose) |
| Metrics store | PostgreSQL |
| Message queue | RabbitMQ |
| Cache and OTP store | Redis |
| Email | Resend |
| Dashboard | React, Vite |

## Project structure

```
ApiView/
├── server/           Express API, consumer, Docker setup
│   ├── src/
│   │   ├── services/
│   │   │   ├── auth/        Login, registration, OTP verification
│   │   │   ├── client/      Clients, users, API keys
│   │   │   ├── ingest/      Hit ingestion endpoint
│   │   │   ├── processor/   Consumer that persists events and metrics
│   │   │   └── analytics/   Stats, top endpoints, time series
│   │   └── shared/          Config, middleware, models, mail, events
│   ├── scripts/init-postgres.sql
│   └── docker-compose.yml
├── dashboard/        React dashboard (Vite)
└── demo/test_server/ Example service with monitoring middleware
```

## Getting started

### Prerequisites

- Node.js 22+
- Docker and Docker Compose (recommended)

### Run with Docker Compose

```bash
git clone https://github.com/jitendrax7/ApiView.git
cd ApiView/server
docker compose up -d
```

This starts PostgreSQL, MongoDB, RabbitMQ, Redis, pgAdmin, the API on port `5000`, and the consumer.

### Run locally

```bash
cd server
npm install
cp .env.example .env    # create this file, see Configuration below
node src/server.js
```

The dashboard:

```bash
cd dashboard
npm install
npm run dev
```

Set `VITE_API_BASE_URL` in the dashboard if the API isn't at `/api`.

## Configuration

The server reads `server/.env`. Main variables:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | API port |
| `NODE_ENV` | `development` | Enables secure cookies when `production` |
| `MONGO_URI` | `mongodb://localhost:27017/api_monitoring` | MongoDB connection |
| `PG_HOST`, `PG_PORT`, `PG_DATABASE`, `PG_USER`, `PG_PASSWORD` | `localhost`, `5432`, `api_monitoring`, `postgres` | PostgreSQL connection |
| `RABBITMQ_URL` | `amqp://localhost:5672` | RabbitMQ connection |
| `RABBITMQ_QUEUE` | `api_hits` | Queue name |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` | `localhost`, `6379` | Redis connection |
| `JWT_SECRET` | *(none, set this)* | Signs auth tokens |
| `JWT_EXPIRES_IN` | `24h` | Token lifetime |
| `RATE_LIMIT_WINDOW_MS` | `900000` | Ingest rate-limit window |
| `RATE_LIMIT_MAX_REQUESTS` | `1000` | Max ingest requests per window per IP |
| `RESEND_API_KEY` | | Needed for account emails |
| `RESEND_FROM_EMAIL` | `onboarding@resend.dev` | Sender address |

> **Set `JWT_SECRET` and the database passwords yourself.** The code has fallback values for development only.

## Quick start

1. **Create the super admin.** Call `POST /api/auth/onboard-super-admin` once.
2. **Log in.** `POST /api/auth/login` sets an `authToken` cookie.
3. **Onboard a client.** `POST /api/admin/clients/onboard`.
4. **Create an API key.** `POST /api/admin/clients/:clientId/api/keys`.
5. **Send a hit from your service:**

```bash
curl -X POST http://localhost:5000/api/hit \
  -H "x-api-key: YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "serviceName": "orders-service",
    "endpoint": "/api/orders/42",
    "method": "GET",
    "statusCode": 200,
    "latencyMs": 84,
    "ip": "203.0.113.10"
  }'
```

A successful request returns `202 Accepted`. If the broker is unavailable, it returns `503`.

### Node.js middleware

The `demo/test_server` folder has a monitoring middleware you can copy. It records each response and sends it to ApiView in the background, so it doesn't slow your responses down.

```js
app.use(monitoringMiddleware({
  apiKey: process.env.MONITORING_API_KEY,
  endpoint: 'http://localhost:5000/api/hit',
  serviceName: 'orders-service',
}));
```

## API reference

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/` | None | Service info |
| `GET` | `/health` | None | Health check and uptime |
| `POST` | `/api/auth/onboard-super-admin` | None | Create the first super admin |
| `POST` | `/api/auth/login` | None | Log in |
| `POST` | `/api/auth/register` | Super admin | Create a user |
| `GET` | `/api/auth/profile` | JWT | Current user |
| `GET` | `/api/auth/logout` | JWT | Log out |
| `GET` | `/api/auth/accountverifyotp` | JWT (unverified allowed) | Send verification OTP |
| `POST` | `/api/auth/verifyaccountotp` | JWT (unverified allowed) | Verify account with OTP |
| `POST` | `/api/hit` | `x-api-key` | Ingest one API hit |
| `POST` | `/api/admin/clients/onboard` | JWT | Create a client |
| `POST` | `/api/admin/clients/:clientId/users` | JWT | Add a user to a client |
| `POST` | `/api/admin/clients/:clientId/api/keys` | JWT | Create an API key |
| `GET` | `/api/admin/clients/:clientId/api/keys` | JWT | List API keys |
| `GET` | `/api/analytics/stats` | JWT | Totals, error rate, average latency |
| `GET` | `/api/analytics/dashboard` | JWT | Data for the dashboard |

### Hit payload

| Field | Type | Required | Notes |
|---|---|---|---|
| `serviceName` | string | Yes | Name of the monitored service |
| `endpoint` | string | Yes | Request path |
| `method` | string | Yes | `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS`, or `HEAD` |
| `statusCode` | number | Yes | Between 100 and 599 |
| `latencyMs` | number | Yes | Zero or greater |
| `ip` | string | No | Defaults to `unknown` |

### Analytics query parameters

`/api/analytics/stats` accepts `startTime`, `endTime` (Unix timestamp or date string), and `clientId` (super admins only). The default range is the last 24 hours.

## Roles

| Role | Permissions |
|---|---|
| `super_admin` | Manage all clients, users, and API keys. View all analytics. |
| `client_admin` | Manage their own client's users and API keys. |
| `client_viewer` | View analytics for their client when granted `canViewAnalytics`. |

## Development

```bash
cd server
npm run dev     # see Known issues below
```

Run the demo service to generate traffic:

```bash
cd demo/test_server
cp .env.sample .env
npm install
node server.js
```

## Security

Before deploying to production:

- Set `JWT_SECRET`, `PG_PASSWORD`, and RabbitMQ credentials from your environment. Don't use the values in `docker-compose.yml`.
- Restrict CORS. The server currently reflects any origin with credentials enabled (`origin: true`).
- Don't expose pgAdmin (port `8080`) or the RabbitMQ management UI (port `15672`) to the internet.
- Put the API behind HTTPS. Secure cookies are only enabled when `NODE_ENV=production`.

If you find a security issue, please open a private security advisory on GitHub instead of a public issue.

## Known issues

- `validateHitData` rejects a `latencyMs` of `0` because it checks for a falsy value.
- The `dev` script in `server/package.json` runs `nodemon server.js`, but the entry point is `src/server.js`.
- Publisher confirms are off by default (`RABBITMQ_PUBLISHER_CONFIRMS=false`), so a broker failure can drop messages.
- There are no automated tests yet. `npm test` is a placeholder.

## Contributing

Contributions are welcome. Open an issue to discuss larger changes, then send a pull request with a clear description of what changed and why.

## License

The server package is marked ISC in `server/package.json`. Add a `LICENSE` file at the repository root to make the terms explicit for the whole project.