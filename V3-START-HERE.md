# ColorMyHome V3 — Start Here

This folder is the V3 working baseline. The approved master requirements are in `MASTER-SPEC.md`.

## Important files

- `MASTER-SPEC.md` — product vision, scope, modules, acceptance criteria, architecture, and definition of done.
- `DEVELOPMENT-ROADMAP.md` — delivery order and execution rules.
- `QUALITY-GATES.md` — mandatory test and release gates.
- `MODULE-STATUS.md` — honest progress and current blocked checks.
- `README.md` — V2 implementation and local startup instructions.

## Recommended local setup (Windows)

1. Install Node.js 26 LTS from the official Node.js website.
2. Open PowerShell in this folder.
3. Run `npm install` (this creates `package-lock.json`; keep it with the source).
4. Copy `.env.example` to `.env` and set a private `JWT_SECRET`.
5. Run `npm start` and open `http://localhost:3000`.
6. Run `powershell -ExecutionPolicy Bypass -File .\scripts\test-all.ps1` before submitting changes.

The current V2 baseline has static checks passing, but the API suite remains unverified until dependencies are installed and `npm test` completes successfully. Do not treat the current state as production-ready.
