import * as THREE from 'three'

const XRAY_COLOR = new THREE.Color('#22c55e')
type Saved = { emissive: number; intensity: number }

/** Turns every lit mesh under `root` into a green wireframe, except the CRT face; returns the way back */
export function applyXray(root: THREE.Object3D): () => void {
  // Keyed by material: meshes share them, and a second visit must not save the green as the original
  const touched = new Map<THREE.MeshStandardMaterial, Saved>()
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh || mesh.name === 'PC_M_Screen_0') return
    const materials = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]
    materials.forEach((material) => {
      if (!('wireframe' in material) || !material.emissive || touched.has(material)) return
      touched.set(material, { emissive: material.emissive.getHex(), intensity: material.emissiveIntensity })
      material.wireframe = true
      material.emissive.copy(XRAY_COLOR)
      material.emissiveIntensity = 0.9
    })
  })
  return () =>
    touched.forEach((saved, material) => {
      material.wireframe = false
      material.emissive.setHex(saved.emissive)
      material.emissiveIntensity = saved.intensity
    })
}
