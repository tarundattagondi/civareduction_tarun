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

## Generating LOD volumes (Python)

The app can use multiple resolutions of the same volume (256³, 128³, 64³) for level-of-detail rendering. To generate these from a single source VTI:

1. **Install VTK for Python:**
   ```bash
   pip install vtk
   ```

2. **Run the LOD generator** (from the project root):
   ```bash
   python scripts/generate_lod.py path/to/source.vti
   ```
   This writes `volume_256.vti`, `volume_128.vti`, and `volume_64.vti` under `data/datasets/` by default.

3. **Optional arguments:**
   - `--output-dir`, `-o` — Output directory (default: `data/datasets`).
   - `--base-name`, `-n` — Base name for files (default: `volume` → `volume_256.vti`, etc.).

   **Example:** generate from `data/datasets/ctBones.vti` and name outputs like the existing LOD set:
   ```bash
   python scripts/generate_lod.py data/datasets/ctBones.vti --output-dir data/datasets --base-name ctBones
   ```
   This creates `ctBones_256.vti`, `ctBones_128.vti`, `ctBones_64.vti` (overwrites or adds to existing).

The script uses VTK’s `vtkImageShrink3D` with averaging to downsample the source volume. The source dimension must be divisible by 256, 128, and 64 (e.g. 256³ or 512³).

## Project Structure

```
├── src/              # Source code (TypeScript/TSX)
├── public/           # Static assets
├── scripts/          # Build/data scripts (e.g. generate_lod.py)
├── docs/             # Documentation
├── data/             # Data files (use config, not hardcoded paths)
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
