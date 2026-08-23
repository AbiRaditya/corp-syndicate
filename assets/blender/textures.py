"""Procedural PBR texture generation for machine families.

Deterministic numpy-generated 256px PNGs: tinted panel base color plus matching
roughness/metalness variation and a flat normal map — enough for SurfaceAppearance
without shipping bitmap art. All maps other than base color are Non-Color.
"""

import os

import bpy
import numpy as np

SIZE = 256
SHELL_SRGB = (56, 61, 69)


def _save(name, arr, path, srgb):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img = bpy.data.images.new(name, arr.shape[1], arr.shape[0], alpha=False)
    img.pixels.foreach_set(np.flipud(arr).astype(np.float32).ravel())
    img.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def _grid(size=SIZE):
    v = np.linspace(0.0, 1.0, size)
    return np.tile(v[:, None], (1, size)), np.tile(v[None, :], (size, 1))


def basecolor(accent_srgb, seed=11, size=SIZE):
    rng = np.random.default_rng(seed)
    yy, xx = _grid(size)
    shell = np.array([c / 255.0 for c in SHELL_SRGB])[None, None, :]
    accent = np.array([c / 255.0 for c in accent_srgb])[None, None, :]

    band = ((np.floor(yy * 6.0) % 2.0) * 0.10 - 0.05)[..., None]
    noise = rng.normal(0.0, 0.022, (size, size))[..., None]
    col = shell * (1.0 + band + noise)
    seam = (np.abs((yy * 6.0) % 1.0 - 0.5) < 0.035)[..., None]
    col *= 1.0 - 0.30 * seam

    stripe = (((yy > 0.44) & (yy < 0.54)) | ((yy > 0.14) & (yy < 0.185)))[..., None]
    stripe &= ((xx > 0.07) & (xx < 0.93))[..., None]
    col = col * (1.0 - stripe) + accent * stripe

    rgba = np.concatenate([np.clip(col, 0.0, 1.0), np.ones((size, size, 1))], axis=-1)
    return rgba


def roughness(seed=23, size=SIZE):
    rng = np.random.default_rng(seed)
    yy, _ = _grid(size)
    band = ((np.floor(yy * 6.0) % 2.0) * 0.08)[..., None]
    val = 0.55 + band + rng.normal(0.0, 0.05, (size, size))[..., None]
    val = np.clip(val.repeat(3, axis=-1), 0.0, 1.0)
    return np.concatenate([val, np.ones((size, size, 1))], axis=-1)


def metalness(size=SIZE):
    yy, _ = _grid(size)
    seam = (np.abs((yy * 6.0) % 1.0 - 0.5) < 0.035)[..., None]
    val = np.clip(0.72 - seam * 0.35, 0.0, 1.0).repeat(3, axis=-1)
    return np.concatenate([val, np.ones((size, size, 1))], axis=-1)


def normal_flat(size=SIZE):
    val = np.stack(
        [np.full((size, size), 0.5005), np.full((size, size), 0.5005),
         np.ones((size, size))], axis=-1
    )
    return np.concatenate([val, np.ones((size, size, 1))], axis=-1)


def write_set(out_dir, accent_srgb):
    """Write the 4-map PBR set; returns {slot: filename}."""
    maps = {
        "baseColor": (basecolor(accent_srgb), True),
        "normal": (normal_flat(), False),
        "roughness": (roughness(), False),
        "metalness": (metalness(), False),
    }
    written = {}
    for slot, (arr, srgb) in maps.items():
        fname = f"{slot}.png"
        _save(f"tex_{os.path.basename(out_dir)}_{slot}", arr, os.path.join(out_dir, fname), srgb)
        written[slot] = fname
    return written
