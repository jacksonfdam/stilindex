/**
 * The Python program the Hunyuan3D engine runs, as source. It is passed to the
 * user's Hunyuan3D-2.1 virtualenv python with `-c`, so STILINDEX ships no `.py`
 * on disk and there is no bundled-path to resolve at runtime: the install
 * (python, the Apple-Silicon port's `gradio_app`, and the shape weights) is the
 * user's, pointed at by `STILINDEX_HUNYUAN_DIR`.
 *
 * It reconstructs one look image into one `.glb` on Apple Silicon (MPS),
 * reusing the port's own backend/device setup and compatibility patches by
 * importing its `gradio_app` module (whose Gradio server only starts under
 * `__main__`, so importing it is side-effect-safe).
 *
 * With `--texture` it then runs the port's `hy3dpaint` pipeline over the shape
 * mesh (`paint.texture_mesh`), replacing the output with a PBR-textured `.glb`.
 * The engine passes `--texture` only when the paint weights are on disk; a
 * shape-only install leaves it off and the output stays untextured.
 *
 * `--paint-preset` picks the paint memory preset (`safe` by default on MPS, where
 * the port's own `suggest_paint_preset` would otherwise choose it). A preset above
 * `safe` (`low`, `normal`) needs more attention memory than MPS can map in one
 * tensor, so the driver opts that run into the port's chunked-attention path
 * (`HY3D_ALLOW_RISKY_TEXTURING`): slower, but a cleaner multiview texture.
 * `--render-size` and `--texture-size` raise the bake resolution without changing
 * the attention cost (they do not touch view count or diffusion resolution).
 *
 * `--segment upper|lower|full` isolates the garment before the build: it runs the
 * `u2net_cloth_seg` cloth matte (via `rembg`) over the input, keeps the chosen
 * category, trims it and lays it on white, so a product photo worn by a model
 * reconstructs as the garment alone instead of the model. The matte model is
 * fetched on first use.
 *
 * `--flat-color` paints the shape one solid colour — the mean colour of the
 * segmented garment — as a plain lit PBR material, instead of running the paint
 * pipeline. An isolated garment textures as multiview noise on MPS, so the app
 * uses this for a per-piece build and keeps `--texture` for the dressed look. It
 * needs `--segment` for the colour; with both flags `--flat-color` wins and the
 * paint pipeline is skipped.
 *
 * Arguments: `--image <png> --output <glb> --repo <dir> [--seed N] [--steps N]
 * [--octree N] [--texture] [--paint-preset safe|low|normal] [--render-size N]
 * [--texture-size N] [--segment upper|lower|full] [--flat-color]`. On success it exits 0 after
 * writing the `.glb`; on failure it prints a short reason to stderr and exits
 * non-zero, which the engine maps to a studio error code.
 */
export const HUNYUAN_DRIVER = String.raw`
import argparse, os, sys

p = argparse.ArgumentParser()
p.add_argument("--image", required=True)
p.add_argument("--output", required=True)
p.add_argument("--repo", required=True)
p.add_argument("--seed", type=int, default=0)
p.add_argument("--steps", type=int, default=30)
p.add_argument("--octree", type=int, default=192)
p.add_argument("--texture", action="store_true")
p.add_argument("--paint-preset", dest="paint_preset", default="")
p.add_argument("--render-size", dest="render_size", type=int, default=0)
p.add_argument("--texture-size", dest="texture_size", type=int, default=0)
p.add_argument("--segment", default="")
p.add_argument("--flat-color", dest="flat_color", action="store_true")
args = p.parse_args()

flat_rgb = None

if not os.path.isdir(args.repo):
    sys.stderr.write("hunyuan: STILINDEX_HUNYUAN_DIR is not a directory\n")
    sys.exit(2)
sys.path.insert(0, args.repo)

try:
    import torch
    import gradio_app as app
    from PIL import Image
except Exception as e:
    sys.stderr.write("hunyuan: cannot import the Hunyuan3D install: %s\n" % e)
    sys.exit(3)

if args.segment:
    _parts = {"upper": 0, "lower": 1, "full": 2}
    if args.segment not in _parts:
        sys.stderr.write("hunyuan: unknown --segment %r\n" % args.segment)
        sys.exit(1)
    try:
        import tempfile
        from rembg import remove, new_session
        cut = remove(
            Image.open(args.image).convert("RGB"),
            session=new_session("u2net_cloth_seg"),
            post_process_mask=True,
        )
        # The cloth matte stacks three category mattes vertically (upper, lower, full).
        band_h = cut.size[1] // 3
        top = _parts[args.segment] * band_h
        part = cut.crop((0, top, cut.size[0], top + band_h))
        box = part.getbbox()
        if box is None:
            sys.stderr.write("hunyuan: no %s garment found in the image\n" % args.segment)
            sys.exit(1)
        part = part.crop(box)
        import numpy as _np
        _arr = _np.asarray(part)
        _mask = _arr[:, :, 3] > 16
        if _mask.any():
            flat_rgb = tuple(int(v) for v in _arr[:, :, :3][_mask].mean(axis=0))
        flat = Image.new("RGBA", part.size, (255, 255, 255, 255))
        flat.alpha_composite(part)
        fd, seg_path = tempfile.mkstemp(prefix="hyseg_", suffix=".png")
        os.close(fd)
        flat.convert("RGB").save(seg_path)
        args.image = seg_path
    except SystemExit:
        raise
    except Exception as e:
        sys.stderr.write("hunyuan: segmentation failed: %s\n" % e)
        sys.exit(1)

try:
    img = app.preprocess_image(Image.open(args.image), remove_bg=True)
    pipe = app._load_pipeline()
    with torch.inference_mode():
        result = pipe(
            image=img,
            num_inference_steps=args.steps,
            guidance_scale=5.0,
            octree_resolution=args.octree,
            generator=torch.Generator().manual_seed(args.seed),
        )
    mesh = result[0] if isinstance(result, (list, tuple)) else result
    mesh = getattr(mesh, "mesh", mesh)
    os.makedirs(os.path.dirname(args.output) or ".", exist_ok=True)
    mesh.export(args.output)
except Exception as e:
    sys.stderr.write("hunyuan: build failed: %s\n" % e)
    sys.exit(1)

if not os.path.exists(args.output):
    sys.stderr.write("hunyuan: finished without writing a model\n")
    sys.exit(1)

if args.flat_color:
    # An isolated garment textures as noise on MPS (the multiview stage has too few
    # cues from a cut-out on a flat field), so paint it one solid colour instead: the
    # mean colour of the segmented garment, as a plain lit PBR material.
    try:
        import trimesh
        rgb = flat_rgb if flat_rgb is not None else (200, 200, 200)
        mat = trimesh.visual.material.PBRMaterial(
            baseColorFactor=[rgb[0] / 255.0, rgb[1] / 255.0, rgb[2] / 255.0, 1.0],
            metallicFactor=0.0,
            roughnessFactor=0.85,
        )
        mesh.visual = trimesh.visual.TextureVisuals(material=mat)
        mesh.export(args.output)
    except Exception as e:
        sys.stderr.write("hunyuan: flat-color failed: %s\n" % e)
        sys.exit(1)

if args.texture and not args.flat_color:
    try:
        import tempfile, shutil
        import backend as backend_mod
        import paint
        b = backend_mod.detect()
        paint.apply_patches(b)
        ok, reason = paint.availability()
        if not ok:
            sys.stderr.write("hunyuan: texturing unavailable: %s\n" % reason)
            sys.exit(4)
        preset = args.paint_preset or backend_mod.suggest_paint_preset(b)
        # A preset above "safe" asks for an attention matrix MPS cannot map whole;
        # choosing one here means accepting the port's slower chunked path.
        if preset != "safe":
            os.environ.setdefault("HY3D_ALLOW_RISKY_TEXTURING", "1")
        overrides = {}
        if args.render_size:
            overrides["render_size"] = args.render_size
        if args.texture_size:
            overrides["texture_size"] = args.texture_size
        tdir = tempfile.mkdtemp(prefix="hytex_")
        saved = paint.texture_mesh(
            mesh_path=args.output,
            image=args.image,
            b=b,
            preset=preset,
            overrides=overrides or None,
            use_remesh=True,
            output_dir=tdir,
            log=lambda m: sys.stderr.write("[paint] %s\n" % m),
        )
        glb = saved.get("glb") if isinstance(saved, dict) else None
        if not glb or not os.path.exists(glb):
            sys.stderr.write("hunyuan: texturing produced no model\n")
            sys.exit(1)
        shutil.copyfile(glb, args.output)
    except SystemExit:
        raise
    except Exception as e:
        sys.stderr.write("hunyuan: texturing failed: %s\n" % e)
        sys.exit(1)
`;
