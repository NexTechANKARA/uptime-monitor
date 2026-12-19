# Service Uptime Monitor

A full-stack app that checks your website URLs every minute and shows when
they go down, how fast they respond, and how reliable they have been.
Built as a placement assignment.

## 1. Features

- Register and log in with JWT
- Add, edit, pause, resume and delete URL monitors
- Cron-based checker that runs every minute
- Automatic incidents: opened when a monitor goes DOWN, closed when it recovers
- Stats for 24h and 7d: uptime % and average response time
- 7-day check history; old checks expire automatically (TTL index)

## 2. User workflow

Register → log in → add a monitor URL → see UP/DOWN within a minute → open
the monitor for stats and history → pause, resume or delete it.

## 3. Tech stack

- Database: MongoDB Atlas, Mongoose
- Backend: Node 24, Express 5, express-validator, jsonwebtoken, bcryptjs, node-cron, cors
- Frontend: React (Vite), axios, react-router-dom, recharts
- Testing: Jest, Supertest, mongodb-memory-server

## 4. Architecture

```
uptime-monitor/
├── client/                  # React (Vite) frontend
│   └── src/
│       ├── api/client.js    # axios instance (VITE_API_URL)
│       └── pages/           # Dashboard, MonitorDetail, etc.
└── server/                  # Express API
    ├── server.js            # entry point: connects DB, starts server + scheduler
    ├── tests/               # api.test.js, checker.test.js, setup.js
    └── src/
        ├── app.js           # Express app: middleware, routes, error handler
        ├── config/db.js     # MongoDB connection
        ├── controllers/     # authController, monitorController
        ├── jobs/scheduler.js # runs the checker every minute
        ├── middleware/      # auth, errorHandler, validate
        ├── models/          # Check, Incident, Monitor, User
        ├── routes/          # authRoutes, monitorRoutes
        ├── services/checker.js
        └── utils/AppError.js
```

- `routes` map URLs → `controllers` handle requests → `models` talk to MongoDB.
- `services/checker.js` pings a monitor's URL; `jobs/scheduler.js` runs it every minute.
- Data: User 1—n Monitor 1—n Check / Incident. Checks expire after 7 days (TTL index).

### API

| Method | Path | Description |
|---|---|---|
| GET | /api/health | Health check |
| POST | /api/auth/register | Create an account |
| POST | /api/auth/login | Log in, returns a JWT |
| GET | /api/monitors | List my monitors |
| POST | /api/monitors | Create a monitor |
| GET | /api/monitors/:id | Get one monitor |
| PATCH | /api/monitors/:id | Update, pause or resume a monitor |
| DELETE | /api/monitors/:id | Delete a monitor and its history |
| GET | /api/monitors/:id/stats?range=24h\|7d | Uptime % and average response time |

## 5. Setup

Prerequisites: Node 24, a MongoDB Atlas connection string.

```
git clone <repo-url>
cd uptime-monitor
```

Server:

```
cd server
npm install
```

Create `server/.env`:

```
PORT=5000
MONGO_URI=mongodb+srv://<your-atlas-user>:<your-atlas-password>@<your-cluster>.mongodb.net/uptime
JWT_SECRET=<your-jwt-secret>
CLIENT_URL=http://localhost:5173
```

Client:

```
cd client
npm install
```

Create `client/.env`:

```
VITE_API_URL=http://localhost:5000/api
```

## 6. Run

```
cd server && npm run dev
cd client && npm run dev
```

## 7. Screenshots

![Dashboard](docs/screenshots/dashboard.png)
![Monitor detail](docs/screenshots/monitor-detail.png)
![Validation error](docs/screenshots/validation-error.png)
![Incident](docs/screenshots/incident.png)

## Testing

Automated: `npm test` in `server` (Jest, Supertest, mongodb-memory-server). 15 of 15 tests pass.

Manual (run against a temporary test setup, not the production Atlas data):

| # | Action | Expected | Result |
|---|---|---|---|
| 1 | Register, then log out and log in | Lands on dashboard | Pass |
| 2 | Register with a short password | "Password must be at least 6 characters" | Pass |
| 3 | Add `https://example.com` | Shows PENDING, then UP within ~1 min | Pass |
| 4 | Add `https://httpbin.org/status/500` | Goes DOWN, incident appears as Ongoing | Pass |
| 5 | Add `http://localhost` | Rejected: "URL must be a public web address with a domain name, like https://example.com (localhost is not allowed)" | Pass |
| 6 | Pause a monitor | Badge shows PAUSED, no new checks | Pass |
| 7 | Delete a monitor | Disappears; its checks and incidents are removed | Pass |
| 8 | Stop the API, reload dashboard | "Network error: is the API running?" | Pass |
| 9 | Open `/monitors/<someone else's id>` | "Monitor not found" | Pass |
| 10 | Switch range to 7 days | Stats update | Pass |

Bugs found and fixed:

- **Short password showed the browser's tooltip, not the app's message.** Cause: `minLength={6}` on the register input blocked the form before it reached the API. Fix: removed it, so the server validates and returns the message.
- **URL error said "must start with http:// or https://" even for `http://localhost`.** Cause: the message described the protocol, but the real problem was the missing domain. Fix: the message now asks for a public address with a domain name.
- **The form's error message stayed on screen after the user changed the input.** Cause: the error state was only cleared on submit. Fix: the form clears the error in its `onChange` handler.

## Known limitations

- No rate limiting on login or registration.
- JWT is stored in localStorage (XSS risk).
- Internal and private addresses are refused at check time (the monitor shows DOWN), not when the URL is saved.
- Redirects are not followed, so any 3xx response counts as UP.
- Status updates by 30-second polling, not real-time.
- Checks run inside the API process, so they stop when the server is stopped.

## 8. AI development experience (Code0)

Code0 was used for three things in this project:

- **Explaining the project structure**, including how `app.js` and `server.js` are split.
- **Suggesting a clearer URL validation message.** Its first suggestion repeated the wording that wrongly said a URL must start with `http://` or `https://`, so I wrote the message myself.
- **Drafting this README.** Its first draft claimed things the project does not do, so I checked every section against the code and removed those claims.

Code0's output was never used on its own. Each change was checked by running the server and tests, or by sending requests in Postman.

## 9. Specific Code0 tasks

| # | When | Used Code0 to | Verified myself by |
|---|---|---|---|
| 1 | After Step 1 | Explain the project structure and the `app.js` / `server.js` split | Starting the server and reading the code it pointed to |
| 2 | Step 6 | Suggest a clearer URL validation message | Sending `http://localhost` in Postman and checking the new message |
| 3 | Final | Draft this README | Checking each claim against the code and removing the ones that were not true |