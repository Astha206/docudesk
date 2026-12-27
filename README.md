# DocuDesk

Document ingestion, Gemini-powered invoice extraction, validation routing, human review UI, audit trail, and JWT authentication.

## Setup

### Backend
```bash
cd backend
npm install
node server.js
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

## Environment Variables (`backend/.env`)

- `MONGODB_URI` — MongoDB connection string
- `GEMINI_API_KEY` — Google Gemini API key
- `GEMINI_MODEL` — Gemini model ID (e.g. `gemini-2.5-flash`)
- `JWT_SECRET` — Secret key for signing and verifying JWT auth tokens

## V1 Smoke Commands

Register and log in to obtain `<TOKEN>`, then run the smoke checks:

```bash
curl -s http://localhost:3000/documents | head -c 500
curl -s -X POST http://localhost:3000/documents/<ID>/extract -H "Authorization: Bearer <TOKEN>"
curl -s -X POST http://localhost:3000/documents/<ID>/approve -H "Authorization: Bearer <TOKEN>"
```
