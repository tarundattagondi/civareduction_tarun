# CIVA Reduction

A modern, engineering-focused web project built with Vite, React, and TypeScript.

## Engineering Standards

This project enforces strict engineering discipline:

- **ESM-only**: No CommonJS
- **Type Safety**: TypeScript with strict mode, no `any` types
- **Code Quality**: ESLint with strict rules, Prettier for formatting
- **Node Version**: Enforced via `.nvmrc` and `package.json` engines
- **Build Validation**: Zero-warning builds required

## Quick Start

### Prerequisites

- Node.js 18+ (see `.nvmrc`)
- npm 9+

### Installation

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

## Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint (zero-warning enforcement)
- `npm run format` - Format code with Prettier
- `npm run format:check` - Check code formatting
- `npm run type-check` - Run TypeScript type checking
- `npm run test` - Run tests

## Dynamic topology-aligned reduction (backend + TTK)

The app uses **dynamic reduction** via a Python backend. When the backend is running, volume levels (Full / High / Medium / Low) are computed on demand using the [Topology ToolKit (TTK)](https://topology-tool-kit.github.io/) when available, otherwise VTK-based spatial reduction.

### Backend setup

1. **From the project root**, create a virtualenv and install dependencies:
   ```bash
   cd backend
   python -m venv .venv
   source .venv/bin/activate   # or .venv\Scripts\activate on Windows
   pip install -r requirements.txt
   ```
   **Important:** Run uvicorn with this venv active (or use `backend/.venv/bin/uvicorn`). Using system/Anaconda Python without these packages will cause `ModuleNotFoundError: No module named 'fastapi'`.

2. **Install TTK** (so the dashboard shows "Reduction: Topology ToolKit (TTK)" instead of "VTK fallback"):
   TTK is not on PyPI; use **conda** (Anaconda or Miniconda).
   ```bash
   # Option A: one-time setup script (from repo root)
   chmod +x backend/setup_ttk.sh && ./backend/setup_ttk.sh

   # Option B: manual
   conda create -n civa-backend -c conda-forge topologytoolkit python=3.11 -y
   conda activate civa-backend
   pip install fastapi "uvicorn[standard]"
   ```
   Then run the backend with this env: `conda activate civa-backend`, then from `backend/`: `uvicorn main:app --reload --port 8000`.  
   If you skip TTK, the backend still runs with the venv and uses **VTK-only reduction** (spatial shrink); the app will show "Reduction: VTK fallback (TTK not installed)" and work normally.  
   **Apple Silicon (M1/M2/M3, osx-arm64):** The conda package `topologytoolkit` has no osx-arm64 build. Use the venv and VTK fallback, or run TTK in **Docker** (see below).

2b. **TTK via Docker (Linux container, e.g. on Apple Silicon)**  
   Run the backend in a Linux container where conda-forge has a TTK build; the frontend on your machine talks to `http://localhost:8000`.
   ```bash
   # From project root (where docker-compose.yml and data/datasets live)
   docker compose up --build
   ```
   Keep that running; in another terminal run `npm run dev` and open the app. The dashboard should show "Reduction: Topology ToolKit (TTK)".  
   Or without compose: `docker build -t civa-backend ./backend` then  
   `docker run -p 8000:8000 -v "$(pwd)/data/datasets:/data/datasets:ro" civa-backend`

3. **Run the backend** (use the run script so the correct Python/venv is used):
   ```bash
   ./backend/run.sh
   ```
   Or manually with the venv: `cd backend && source .venv/bin/activate && uvicorn main:app --reload --port 8000`  
   **Do not** run `uvicorn` from the system or Anaconda prompt without activating the venv first—you'll get `ModuleNotFoundError: No module named 'fastapi'`.
   Set `DATA_DIR` to the folder containing source VTI files (e.g. `../data/datasets`). Default is `backend/../data/datasets`.

4. **Point the frontend at the API** (e.g. in `.env`):
   ```
   VITE_REDUCTION_API_URL=http://localhost:8000
   ```
   Then run the app (`npm run dev`). Volume loading will use the backend for dynamic reduction.

### API

- `POST /api/reduce` — Body: `{ "datasetId": "ctBones", "level": "high" }` (level: `full` | `high` | `medium` | `low`). Returns reduced VTI bytes.
- `GET /api/health` — Returns `{ ok, vtk, ttk, dataDir }`.

## Project Structure

```
├── src/              # Source code (TypeScript/TSX)
├── backend/          # Python FastAPI server (TTK-based dynamic reduction)
├── public/           # Static assets
├── docs/             # Documentation
├── data/             # Data files (source VTI in data/datasets/)
├── dist/             # Production build output
├── .eslintrc.json    # ESLint configuration
├── .prettierrc.json  # Prettier configuration
├── tsconfig.json     # TypeScript configuration
├── vite.config.ts    # Vite configuration
└── .nvmrc            # Node version specification
```

## Code Guidelines

### TypeScript

- Always include explicit return types on functions
- No implicit `any` types
- Use `unknown` before narrowing types
- Prefer `const` over `let` and `var`

### Formatting

- Prettier handles all formatting (semi-colons, quotes, line width)
- ESLint ensures consistency and catches errors
- Run `npm run format` before committing

### No Hardcoded Paths

Dataset and file paths must be:
- Loaded from environment variables
- Defined in configuration files
- Never hardcoded in source files

## License

MIT - See [LICENSE](LICENSE) for details
