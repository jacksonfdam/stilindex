/**
 * The Python program the Hunyuan3D engine runs, as source. It is passed to the
 * user's Hunyuan3D-2.1 virtualenv python with `-c`, so STILINDEX ships no `.py`
 * on disk and there is no bundled-path to resolve at runtime: the install
 * (python, the Apple-Silicon port's `gradio_app`, and the shape weights) is the
 * user's, pointed at by `STILINDEX_HUNYUAN_DIR`.
 *
 * It reconstructs one look image into one shape-only `.glb` on Apple Silicon
 * (MPS), reusing the port's own backend/device setup and compatibility patches
 * by importing its `gradio_app` module (whose Gradio server only starts under
 * `__main__`, so importing it is side-effect-safe). Texturing is not attempted:
 * a shape-only install has no paint weights.
 *
 * Arguments: `--image <png> --output <glb> --repo <dir> [--seed N] [--steps N]
 * [--octree N]`. On success it exits 0 after writing the `.glb`; on failure it
 * prints a short reason to stderr and exits non-zero, which the engine maps to a
 * studio error code.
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
args = p.parse_args()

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
`;
