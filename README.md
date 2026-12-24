# Motion-Node-Web

Next.js App Router + TypeScript + Tailwind CSS + shadcn/ui frontend for MotionNode.

## Local Setup

1. Copy `.env.example` to `.env.local`.
2. Install dependencies and start the dev server:

```bash
npm ci
npm run dev
```

Open `http://localhost:3000`.

## Quality Gate

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
```
