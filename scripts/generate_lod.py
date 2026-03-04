#!/usr/bin/env python3
"""Generate LOD (Level of Detail) VTI volumes from a single source VTI.

Uses VTK's vtkImageShrink3D to produce 256³, 128³, and 64³ versions.
Outputs: volume_256.vti, volume_128.vti, volume_64.vti (or custom base name).

Requires: pip install vtk

Usage:
  python scripts/generate_lod.py path/to/source.vti
  python scripts/generate_lod.py path/to/source.vti --output-dir data/datasets --base-name ctBones
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

# Target grid sizes (same along each axis)
TARGET_SIZES = (256, 128, 64)


def get_image_dimensions(image):  # vtk.vtkImageData
    dims = image.GetDimensions()
    return (dims[0], dims[1], dims[2])


def generate_lod(
    source_path: Path,
    output_dir: Path,
    base_name: str = "volume",
) -> None:
    """Read source VTI, generate 256³, 128³, 64³ VTIs with vtkImageShrink3D."""
    try:
        import vtk
    except ImportError:
        raise RuntimeError("VTK is required. Install with: pip install vtk") from None

    reader = vtk.vtkXMLImageDataReader()
    reader.SetFileName(str(source_path))
    reader.Update()
    image = reader.GetOutput()
    if image is None or image.GetNumberOfPoints() == 0:
        raise RuntimeError(f"Failed to read or empty image: {source_path}")

    dims = get_image_dimensions(image)
    if dims[0] != dims[1] or dims[1] != dims[2]:
        print(f"Warning: source is not cubic ({dims[0]}x{dims[1]}x{dims[2]}). Shrink factors use first dimension.", file=sys.stderr)
    n0 = dims[0]

    output_dir.mkdir(parents=True, exist_ok=True)

    for target in TARGET_SIZES:
        if n0 % target != 0:
            print(f"Skipping {target}³: source dimension {n0} is not divisible by {target}", file=sys.stderr)
            continue
        factor = n0 // target
        shrink = vtk.vtkImageShrink3D()
        shrink.SetInputData(image)
        shrink.SetShrinkFactors(factor, factor, factor)
        shrink.AveragingOn()
        shrink.Update()
        out = shrink.GetOutput()

        out_path = output_dir / f"{base_name}_{target}.vti"
        writer = vtk.vtkXMLImageDataWriter()
        writer.SetFileName(str(out_path))
        writer.SetInputData(out)
        writer.Write()
        print(f"Wrote {out_path} ({target}³)")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Generate LOD VTI files (256³, 128³, 64³) from a source VTI using VTK vtkImageShrink3D.",
    )
    parser.add_argument(
        "source",
        type=Path,
        help="Path to the source .vti file (e.g. 256³ volume).",
    )
    parser.add_argument(
        "--output-dir",
        "-o",
        type=Path,
        default=Path("data/datasets"),
        help="Directory to write output VTI files (default: data/datasets).",
    )
    parser.add_argument(
        "--base-name",
        "-n",
        default="volume",
        help="Base name for output files: <base_name>_256.vti, etc. (default: volume).",
    )
    args = parser.parse_args()

    if not args.source.exists():
        print(f"Source file not found: {args.source}", file=sys.stderr)
        return 1
    if args.source.suffix.lower() != ".vti":
        print("Warning: source path does not have .vti extension.", file=sys.stderr)

    try:
        generate_lod(args.source, args.output_dir, args.base_name)
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
