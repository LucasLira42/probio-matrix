# 🧬 ProbioMatrix (TypeScript + Node.js)

Intelligent probiotic & sensory food matrix recommendation system built with **TypeScript**, **Node.js**, **Express**, **Zod**, and **Gemini AI**.

## Data Sources
- **BacDive** (`bacdive.dsmz.de`): Bacterial metadata & growth conditions
- **Probio-Ichnos**: Curated probiotic strains, clinical evidence, QPS/GRAS status
- **Amazon Reviews 2023** (`McAuley-Lab/Amazon-Reviews-2023` via Hugging Face API): Consumer sensory & texture signals
- **NotCo Concept**: Plant-based & APLV-safe matrices
- **Brazilian Literature Benchmarks**: Moratoya et al. (2013), Buehrmann & Werlang (2016), Vasconcelos et al. (2013)
- **Faker (`@faker-js/faker`)**: Isolated synthetic consumer generator strictly for API testing

## Quick Start

```powershell
cd C:\Users\Lira\.gemini\antigravity\scratch\probio-matrix-ts
npm install
copy .env.example .env
# Optional: add your GEMINI_API_KEY in .env
npm run dev
```

Then open **http://localhost:3000** in your browser!

## Scripts
- `npm run dev` — Start development server with hot reload (`tsx watch`)
- `npm run typecheck` — Run TypeScript type checking (`tsc --noEmit`)
- `npm run build` — Compile to `dist/`
- `npm start` — Run compiled production server

## API Endpoints
- `GET /api/health` — Service & source status
- `POST /api/recommendations` — Personalized strain × matrix × sensory recommendations + AI synthesis
- `POST /api/search/strains` — Search probiotic strains
- `GET /api/search/foods` — List food matrices & sensory profiles
- `GET /api/consumers/insights` — Real consumer reviews (Amazon Reviews 2023) & Brazilian benchmarks
- `GET /api/consumers/synthetic-test` — Synthetic test payloads via Faker (testing only)
