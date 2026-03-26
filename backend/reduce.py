"""
Topology-aligned volume reduction using TTK when available, else VTK-only fallback.

TTK (Topology ToolKit): https://topology-tool-kit.github.io/
- Use conda: conda install -c conda-forge topologytoolkit
- Or build from source; then this module uses ttk for persistence-based simplification.
"""
from __future__ import annotations

from pathlib import Path
from typing import Optional

# VTK required for reading/writing VTI
try:
    import vtk
    _VTK_AVAILABLE = True
except ImportError:
    _VTK_AVAILABLE = False

# TTK optional: topology-aligned simplification (conda: topologytoolkit)
# Prefer 'topologytoolkit' to avoid conflict with Python's tkinter.ttk
_ttk_module = None
_TTK_AVAILABLE = False
for _mod_name in ("topologytoolkit", "ttk"):
    try:
        _ttk_module = __import__(_mod_name)
        if hasattr(_ttk_module, "ttkTopologicalSimplification") or hasattr(
            _ttk_module, "ttkTopologicalSimplificationByPersistence"
        ):
            _TTK_AVAILABLE = True
            break
    except ImportError:
        continue
if not _TTK_AVAILABLE:
    _ttk_module = None


def _read_vti(path: Path):
    """Read VTI file to vtkImageData."""
    if not _VTK_AVAILABLE:
        raise RuntimeError("VTK is required. Install with: pip install vtk")
    reader = vtk.vtkXMLImageDataReader()
    reader.SetFileName(str(path))
    reader.Update()
    image = reader.GetOutput()
    if image is None or image.GetNumberOfPoints() == 0:
        raise RuntimeError(f"Failed to read or empty image: {path}")
    return image


def _write_vti_to_bytes(image) -> bytes:
    """Write vtkImageData to VTI file in memory, return bytes."""
    writer = vtk.vtkXMLImageDataWriter()
    writer.SetInputData(image)
    writer.SetWriteToOutputString(True)
    writer.Write()
    out = writer.GetOutputString()
    if isinstance(out, bytes):
        return out
    return out.encode("latin-1")


def reduce_with_ttk(image, persistence_threshold: float):
    """
    Topology-aligned reduction using TTK's topological simplification.
    persistence_threshold: features with persistence below this are simplified away.
    Higher value = more simplification (fewer features).
    """
    if not _TTK_AVAILABLE or _ttk_module is None:
        return None
    try:
        # TTK filter: simplify scalar field by persistence threshold
        SimplFilter = getattr(_ttk_module, "ttkTopologicalSimplification", None) or getattr(
            _ttk_module, "ttkTopologicalSimplificationByPersistence", None
        )
        if SimplFilter is None:
            return None
        simpl = SimplFilter()
        simpl.SetInputData(image)
        simpl.SetPersistenceThreshold(persistence_threshold)
        simpl.Update()
        out = simpl.GetOutput()
        if out and out.GetNumberOfPoints() > 0:
            return out
    except Exception:
        pass
    return None


def reduce_with_vtk_shrink(image, level: str):
    """
    Fallback: spatial downsampling with vtkImageShrink3D.
    level: 'full' | 'high' | 'medium' | 'low' -> shrink factor 1, 1, 2, 4
    """
    dims = image.GetDimensions()
    n0 = dims[0]
    factors = {"full": 1, "high": 1, "medium": 2, "low": 4}
    factor = factors.get(level, 1)
    if factor <= 1:
        return image
    if n0 % factor != 0:
        factor = 1
    shrink = vtk.vtkImageShrink3D()
    shrink.SetInputData(image)
    shrink.SetShrinkFactors(factor, factor, factor)
    shrink.AveragingOn()
    shrink.Update()
    return shrink.GetOutput()


def reduce_volume(
    source_path: Path,
    level: str = "high",
    persistence_threshold: Optional[float] = None,
) -> bytes:
    """
    Load VTI from source_path, apply topology-aligned or spatial reduction, return VTI bytes.

    - If TTK is available and persistence_threshold is set (or level maps to a threshold),
      uses TTK topological simplification.
    - Otherwise uses VTK spatial shrink (full/high=no shrink, medium=2x, low=4x).

    level: 'full' | 'high' | 'medium' | 'low'
    persistence_threshold: optional; if None, level maps to a default (high=0.0, medium=5.0, low=15.0).
    """
    image = _read_vti(source_path)

    # Prefer TTK with persistence threshold
    if persistence_threshold is None:
        persistence_threshold = {"full": 0.0, "high": 0.0, "medium": 5.0, "low": 15.0}.get(
            level, 0.0
        )

    if _TTK_AVAILABLE and persistence_threshold is not None:
        reduced = reduce_with_ttk(image, persistence_threshold)
        if reduced is not None:
            return _write_vti_to_bytes(reduced)

    # Fallback: VTK spatial shrink
    reduced = reduce_with_vtk_shrink(image, level)
    return _write_vti_to_bytes(reduced)
