'use client';

import { useGLTF } from '@react-three/drei';
import { useMemo } from 'react';
import { Box3, Vector3 } from 'three';

/** The height every model is scaled to, in scene units (about a person's height in metres). */
const TARGET_HEIGHT = 1.7;

/**
 * Loads the generated GLB and stands it on the floor at a fixed height.
 * Draco decoding is turned off: it would download a decoder from a CDN. A
 * Draco-compressed file then fails to load and the viewport offers a download.
 */
export function GlbModel({ url }: { url: string }) {
  const { scene } = useGLTF(url, false);

  const { scale, offset } = useMemo(() => {
    const box = new Box3().setFromObject(scene);
    const size = box.getSize(new Vector3());
    const centre = box.getCenter(new Vector3());
    const factor = size.y > 0 ? TARGET_HEIGHT / size.y : 1;
    return { scale: factor, offset: new Vector3(-centre.x * factor, -box.min.y * factor, -centre.z * factor) };
  }, [scene]);

  return <primitive object={scene} scale={scale} position={offset} />;
}
