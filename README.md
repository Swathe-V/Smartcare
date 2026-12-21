# SmartCare — Healthcare Appointment & Queue Management

React + Tailwind + React Router + Axios + Recharts (client) · Node + Express + Mongoose + JWT/bcrypt (server) · MongoDB · one LLM (Gemini **or** OpenAI).

Workflow: **book → token → check in → live queue + waiting time → doctor calls → consult → queue updates**, with late-arrival, no-show, slot-reallocation, dashboards and two AI features.

## 1. Prerequisites
- Node.js 18+ (uses built-in `fetch`)
- MongoDB running locally (`mongodb://127.0.0.1:27017`) or a MongoDB Atlas URI

## 2. Run it (3 terminals)

```bash
# Terminal 1 — API
cd server
npm install
cp .env.example .env          # Windows: copy .env.example .env
npm run seed                  # loads demo data (safe to re-run; it wipes and reloads)
npm run dev                   # http://localhost:5000

# Terminal 2 — Web app
cd client
npm install
npm run dev                   # http://localhost:5173
```
Open **http://localhost:5173**.

### Demo logins (seeded)
| Role | Email | Password | Sign-in page |
|---|---|---|---|
| Patient (demo, already checked in) | patient1@smartcare.com | patient123 | /login |
| Doctor (Dr. Priya Sharma) | priya@smartcare.com | doctor123 | /doctor/login |
| Admin / staff | admin@smartcare.com | admin123 | /admin/login |

Other doctors: arjun@ · meera@ · rahul@ · anita@ `smartcare.com` (password `doctor123`). Patients 2–18: `patientN@smartcare.com` / `patient123`.
Every login page has a **"Fill demo account"** button.

### Optional: AI
Edit `server/.env`, set `AI_PROVIDER=gemini` + `GEMINI_API_KEY=...` (or `AI_PROVIDER=openai` + `OPENAI_API_KEY=...`) and restart the server.
Without a key both AI features still work using a built-in keyword/statistics fallback (the UI labels which one produced the answer).

## 3. Date & time correctness (how it is guaranteed)
- **One timezone.** Every date/time is a `YYYY-MM-DD` / `HH:mm` string in the hospital timezone (`HOSPITAL_TZ`, default `Asia/Kolkata`). The server never uses its own local zone.
- **Server clock is the source of truth.** The web app reads `/api/meta` (today, hospital time, last bookable date), so a wrong laptop clock cannot break booking.
- **Booking rules enforced on the server:** real calendar date · not in the past · at most `BOOKING_WINDOW_DAYS` ahead · doctor works that weekday · time is on the doctor's slot grid · slot starts at least 5 min from now · not already taken · patient has no other appointment at that time.
- **Double booking is impossible**, even with two simultaneous requests (unique index on the active slot; tested).
- Slots shown to patients are only the available ones (no past, taken, or off-day slots). The list refreshes every 30 s.
- **Check-in timeline** (per appointment, slot start = S):
  `S − 60 min` check-in opens → until `S + grace (10)` = **CHECKED_IN** → until `S + grace + 20` = **LATE** (admin decides: rejoin / reschedule / cancel) → after that **NO_SHOW** (record kept, slot released). A background job checks every 30 s and also sends the appointment/check-in reminders.
  All values are configurable in `server/.env`.

## 4. Demo script (the hackathon scenario)
1. **Patient** → *Find a doctor* → Dr. Priya → pick a slot → Book → token shown (e.g. `A47`, slot number based, so tokens are always in time order).
2. Home page already shows demo patient's **ticket: token, position, estimated wait** (`patients ahead × avg consultation`). Check-in opens 60 min before a slot, so for a fresh booking pick a slot within the next hour, or use the seeded checked-in patient.
3. **Doctor** (Priya) → *Complete consultation* → next patient is auto-called → *Start consultation*. Patient's page updates within ~6 s.
4. **Late patient:** in Admin dashboard → *Late arrivals* → **Rejoin queue** (goes behind everyone waiting) / Reschedule / Cancel.
5. **No-show:** doctor/admin *Mark no-show*, or leave a booked patient un-checked-in past the window → auto NO_SHOW. Appointment stays in history and analytics.
6. **Slot reallocation:** Admin dashboard → *Released slots* (created by cancellations/reschedules; patient cancels from *My appointments*) → **Offer slot** → choose a later-booked patient → they are moved and notified.
7. **AI:** patient home → type *"I need a doctor for fever tomorrow morning"*; admin → **Generate AI Insight**.

Tip: to see automatic no-show quickly set `GRACE_PERIOD_MINUTES=1` and `LATE_WINDOW_MINUTES=2` in `.env`.

## 5. Project structure
```
server/  config.js · server.js · seed.js
  models/       User, Doctor, Appointment, Notification   (only the 4 required collections)
  routes/       auth, doctors, appointments, queue, admin, ai, notifications
  services/     appointments (slots + booking rules), queue (engine + wait time), stats, sweeper, ai
  utils/        time.js (timezone-safe date/time), notify.js, http.js
client/src/
  pages/        Login, Register, Notifications · patient/* · doctor/* · admin/*
  components/   Layout, SlotPicker, TokenTicket, LiveQueuePanel, AiAssistant, AiInsight, Charts, ui
```

## 6. Design notes / assumptions
- **Tokens** = doctor letter + slot number (`A1…`), so token order equals time order.
- **Queue order** = slot time among checked-in patients; *Skip* and late *Rejoin* put the patient at the back.
- **Statuses:** `CHECKED_IN` = in the waiting line; `WAITING` = called by the doctor (shown as "Called"); `IN_CONSULTATION`. Completing a consultation auto-calls the next patient.
- **Estimated wait** = (patients ahead, incl. the one in consultation) × average consultation. Average uses today's real completed consultations (≥3), otherwise the doctor's slot length.
- **Reschedule** keeps the old record as `RESCHEDULED` and creates a new booking. Released slots can be re-offered only while still in the future.
- **Departments** are derived from doctors (no extra collection). Add via *New department* in the doctor form; rename from the Doctors page.
- `bcryptjs` (pure-JS bcrypt) is used to avoid native build problems on Windows.
- Only the AI *extracts* department/date/time and *summarises* stats. It never diagnoses and never decides late-arrival outcomes.
- Seed data is generated relative to the current hospital time, so the queue looks live whenever you seed. Best results between the doctors' working hours (Dr. Priya 08:00–20:00). Dr. Rahul does not work Sundays (shows the day-off rule).

## 7. API
`POST /api/auth/register|login` · `GET /api/doctors[/:id[/slots?date=]]` · `POST /api/appointments` · `GET /api/appointments/my|:id` · `PUT /api/appointments/:id/cancel|reschedule|check-in` · `GET /api/queue/:doctorId` · `PUT /api/queue/:doctorId/next` · `PUT /api/queue/:appointmentId/start|complete|skip|no-show|late` · `GET /api/admin/dashboard|analytics|appointments|queues|released-slots` · `PUT /api/admin/reallocate-slot` · `PUT /api/admin/late/:id/resolve` · admin doctor/department CRUD · `POST /api/ai/appointment-assistant|queue-insight` · `GET|PUT /api/notifications` · `GET /api/meta`
