'use client';

import { ContactShadows, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Component, Suspense, useId, useState, useSyncExternalStore, type ReactNode } from 'react';
import { GlbModel } from './GlbModel';
import { Mannequin } from './Mannequin';
import { LIGHTING_PRESETS, createWebglCheck, lightingPreset, viewerContent, type LightingId } from './viewport-support';

const subscribeMotion = (onChange: () => void) => {
  const query = window.matchMedia('(prefers-reduced-motion: reduce)');
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const subscribeNever = () => () => {};
// Checked once per page: each check makes a WebGL context, and browsers keep only a few alive.
const webglSupported = createWebglCheck();

function Lights({ id }: { id: LightingId }) {
  const setup = lightingPreset(id);
  return (
    <>
      <ambientLight intensity={setup.ambient} />
      {setup.lights.map((light, index) => (
        <directionalLight key={index} position={light.position} intensity={light.intensity} color={light.color} castShadow={index === 0} />
      ))}
    </>
  );
}

/**
 * The orbitable 3D stage. Shows the generated model when there is one, a
 * plain mannequin before that, and a message with a download link when the
 * model cannot be shown here.
 */
export default function Viewport({ glbUrl }: { glbUrl: string | null }) {
  const uid = useId();
  const [lighting, setLighting] = useState<LightingId>('studio');
  // The address of the model that failed to load; a new model gets a fresh try.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const supported = useSyncExternalStore(subscribeNever, webglSupported, () => true);
  const content = viewerContent(glbUrl, failedUrl);
  const calm = useSyncExternalStore(subscribeMotion, reducedMotion, () => false);

  const unavailable = (message: string) => (
    <div role="status" className="flex flex-col gap-2 rounded-md border border-dashed p-4 text-sm">
      <p>{message}</p>
      {glbUrl && (
        <a href={glbUrl} target="_blank" rel="noopener noreferrer" className="w-fit underline underline-offset-4 hover:text-primary">
          Download the 3D model <span aria-hidden="true">↗</span>
        </a>
      )}
    </div>
  );

  if (!supported) return unavailable('This browser cannot show 3D here (WebGL is off or unavailable).');

  const failure = unavailable('The 3D model could not be loaded here.');

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <legend className="mb-1 text-sm font-medium">Lighting</legend>
        {LIGHTING_PRESETS.map((preset) => (
          <label key={preset.id} className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="radio"
              name={`${uid}-lighting`}
              value={preset.id}
              checked={lighting === preset.id}
              onChange={() => setLighting(preset.id)}
              className="size-5 accent-primary"
            />
            {preset.label}
          </label>
        ))}
      </fieldset>

      {content === 'failed' ? (
        failure
      ) : (
        <div
          role="img"
          aria-label={glbUrl ? 'The generated 3D model. Drag to turn it, scroll or pinch to zoom.' : 'A stand-in figure. Drag to turn it, scroll or pinch to zoom.'}
          className="relative aspect-[4/5] w-full max-w-xl overflow-hidden rounded-lg border bg-[#1a1a20] sm:aspect-[4/3]"
        >
          <Canvas shadows camera={{ position: [0, 1.2, 3.2], fov: 40 }} dpr={[1, 2]}>
            <color attach="background" args={['#1a1a20']} />
            <Lights id={lighting} />
            <Suspense fallback={<Mannequin />}>
              {content === 'model' && glbUrl ? <ReportingModel key={glbUrl} url={glbUrl} onError={() => setFailedUrl(glbUrl)} /> : <Mannequin />}
            </Suspense>
            <ContactShadows position={[0, 0, 0]} opacity={0.5} scale={4} blur={2.4} far={2} />
            <OrbitControls
              target={[0, 0.9, 0]}
              enablePan={false}
              enableDamping={!calm}
              minDistance={1.2}
              maxDistance={6}
              maxPolarAngle={Math.PI / 2 - 0.05}
            />
          </Canvas>
          <p className="pointer-events-none absolute bottom-2 left-3 text-xs text-muted-foreground">Drag to turn, scroll to zoom</p>
        </div>
      )}
    </div>
  );
}

/** The model inside its own boundary, so a failed load replaces the stage with a message instead of breaking it. */
function ReportingModel({ url, onError }: { url: string; onError: () => void }) {
  return (
    <LoadBoundary onError={onError}>
      <GlbModel url={url} />
    </LoadBoundary>
  );
}

class LoadBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
