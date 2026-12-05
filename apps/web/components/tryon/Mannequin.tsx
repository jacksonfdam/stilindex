'use client';

/** A plain stand-in figure built from primitives, shown before a model exists so the controls can be tried. */
export function Mannequin() {
  const material = <meshStandardMaterial color="#9a9aa5" roughness={0.6} metalness={0.05} />;
  return (
    <group position={[0, 0, 0]}>
      <mesh position={[0, 1.62, 0]} castShadow>
        <sphereGeometry args={[0.11, 32, 32]} />
        {material}
      </mesh>
      <mesh position={[0, 1.47, 0]} castShadow>
        <cylinderGeometry args={[0.045, 0.05, 0.08, 16]} />
        {material}
      </mesh>
      <mesh position={[0, 1.18, 0]} castShadow>
        <capsuleGeometry args={[0.16, 0.36, 8, 24]} />
        {material}
      </mesh>
      {[-1, 1].map((side) => (
        <group key={`arm-${side}`}>
          <mesh position={[side * 0.24, 1.15, 0]} rotation={[0, 0, side * 0.08]} castShadow>
            <capsuleGeometry args={[0.045, 0.5, 6, 16]} />
            {material}
          </mesh>
          <mesh position={[side * 0.09, 0.5, 0]} castShadow>
            <capsuleGeometry args={[0.065, 0.72, 6, 16]} />
            {material}
          </mesh>
          <mesh position={[side * 0.09, 0.03, 0.05]} castShadow>
            <boxGeometry args={[0.1, 0.06, 0.24]} />
            {material}
          </mesh>
        </group>
      ))}
    </group>
  );
}
