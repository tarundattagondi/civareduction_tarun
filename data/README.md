# Data Directory

This directory contains datasets and data files.

**Note:** Do NOT hardcode dataset paths in source code. Use environment variables or configuration files to reference data locations.

## Dataset layout

- `datasets/` — VTK ImageData (`.vti`) volumes used by the app.

## Verified datasets (`data/datasets/`)

| File               | Dimensions | Spacing   | Format   | Notes                    |
|--------------------|------------|-----------|----------|--------------------------|
| `ctBones.vti`      | 256×256×256| 1 1 1     | Float64  | Default volume (app loads this) |
| `ctBones_high.vti` | 256×256×256| 1 1 1     | Float64  | Same res as ctBones       |
| `ctBones_medium.vti`| 128×128×128| 2 2 2     | Float64  | LOD medium                |
| `ctBones_low.vti`  | 64×64×64   | 4 4 4     | Float64  | LOD low                   |

All files are valid **VTK ImageData** XML with:
- `PointData` scalars (Float64)
- `appended` data, `vtkZLibDataCompressor`
- Origin `0 0 0`; scalar range 0–255 (suitable for bone/grayscale presets)

The app loads the default from config: base path `/data/datasets`, default ID `ctBones` → `/data/datasets/ctBones.vti`. In dev, the Vite plugin serves `data/datasets/` at that URL.

## Generating LOD files (256³, 128³, 64³)

From the **project root**, run:

```bash
pip install vtk
python scripts/generate_lod.py data/datasets/ctBones.vti --output-dir data/datasets --base-name ctBones
```

This produces `ctBones_256.vti`, `ctBones_128.vti`, `ctBones_64.vti` in `data/datasets/`. See the main [README](../README.md#generating-lod-volumes-python) for more options.
