import * as THREE from "three";

/**
 * Exact Blender-calibrated inner glass bounds (in Three.js world space: X = X_b, Y = Z_b, Z = -Y_b)
 * measured directly via BVHTree raycast on `Mesh_0` in `SURGISUTURE_V21_WebExport.blend`.
 */
export const DESK_SCREEN_GLASS_BOUNDS = {
  xMin: 3.211,
  xMax: 3.729,
  yTopLeft: 1.1715,
  yTopRight: 1.159,
  yBot: 0.8935,
  normalOffset: 0.0007,
  cols: 40,
  rows: 24,
} as const;

/**
 * Builds a subdivided curved `BufferGeometry` that hugs `bodyMesh`'s curved front glass (`Mesh_0`)
 * flush inside the monitor bezel (with UV orientation `v=0` at top, `v=1` at bottom matching glTF/tableFeed).
 */
export function buildCurvedScreenGeometry(
  bodyMesh: THREE.Mesh,
  targetParent: THREE.Object3D | null,
  bounds: {
    xMin: number;
    xMax: number;
    yTopLeft: number;
    yTopRight: number;
    yBot: number;
    normalOffset: number;
    cols: number;
    rows: number;
  } = DESK_SCREEN_GLASS_BOUNDS,
): THREE.BufferGeometry {
  bodyMesh.updateWorldMatrix(true, true);
  targetParent?.updateWorldMatrix(true, true);

  const { xMin, xMax, yTopLeft, yTopRight, yBot, normalOffset, cols, rows } = bounds;
  const vertCount = (cols + 1) * (rows + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const bodyBox = new THREE.Box3().setFromObject(bodyMesh);
  const rayStartZ = bodyBox.max.z + 0.3;
  const fallbackZ = (bodyBox.min.z + bodyBox.max.z) * 0.5;
  const raycaster = new THREE.Raycaster();
  const origin = new THREE.Vector3();
  const dir = new THREE.Vector3(0, 0, -1);
  const worldNormal = new THREE.Vector3();
  const worldPos = new THREE.Vector3();
  const localPos = new THREE.Vector3();

  // Temporarily force DoubleSide during raycast so backface-culled triangles never miss
  const origMaterials = bodyMesh.material;
  const matList = Array.isArray(origMaterials) ? origMaterials : [origMaterials];
  const prevSides = matList.map((m) => (m ? m.side : THREE.FrontSide));
  for (const m of matList) {
    if (m) m.side = THREE.DoubleSide;
  }

  let lastGoodZ = fallbackZ;
  try {
    for (let iy = 0; iy <= rows; iy++) {
      const v = iy / rows; // 0 = top, 1 = bottom
      for (let ix = 0; ix <= cols; ix++) {
        const u = ix / cols; // 0 = left, 1 = right
        const xW = xMin + u * (xMax - xMin);
        const yTop = yTopLeft + u * (yTopRight - yTopLeft);
        const yW = yTop * (1 - v) + yBot * v;

        origin.set(xW, yW, rayStartZ);
        raycaster.set(origin, dir);
        const hits = raycaster.intersectObject(bodyMesh, false);

        if (hits.length > 0) {
          const hit = hits[0]!;
          if (hit.face) {
            worldNormal.copy(hit.face.normal).transformDirection(bodyMesh.matrixWorld).normalize();
            if (worldNormal.z < 0) worldNormal.negate();
          } else {
            worldNormal.set(0, 0, 1);
          }
          worldPos.copy(hit.point).addScaledVector(worldNormal, normalOffset);
          lastGoodZ = worldPos.z;
        } else {
          worldPos.set(xW, yW, lastGoodZ);
        }

        if (targetParent) {
          localPos.copy(worldPos);
          targetParent.worldToLocal(localPos);
        } else {
          localPos.copy(worldPos);
        }

        const idx = iy * (cols + 1) + ix;
        positions[idx * 3] = localPos.x;
        positions[idx * 3 + 1] = localPos.y;
        positions[idx * 3 + 2] = localPos.z;
        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = v;
      }
    }
  } finally {
    for (let i = 0; i < matList.length; i++) {
      const m = matList[i];
      if (m) m.side = prevSides[i] ?? THREE.FrontSide;
    }
  }

  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const a = iy * (cols + 1) + ix; // top-left
      const b = (iy + 1) * (cols + 1) + ix; // bottom-left
      const c = a + 1; // top-right
      const d = b + 1; // bottom-right
      // CCW when looking from +Z toward -Z
      indices.push(a, b, c, b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Replaces `screenMesh`'s flat 4-vertex card with the curved glass mesh projected directly
 * onto `bodyMesh`, resetting its transform to match `screenMesh.parent` space exactly.
 */
export function fitCurvedMonitorScreen(screenMesh: THREE.Mesh, bodyMesh: THREE.Mesh): void {
  let geom = screenMesh.userData.__curvedScreenGeom as THREE.BufferGeometry | undefined;
  if (!geom) {
    geom = buildCurvedScreenGeometry(bodyMesh, screenMesh.parent);
    screenMesh.userData.__curvedScreenGeom = geom;
    if (screenMesh.geometry && screenMesh.geometry !== geom) {
      screenMesh.geometry.dispose();
    }
  }
  screenMesh.geometry = geom;
  screenMesh.position.set(0, 0, 0);
  screenMesh.rotation.set(0, 0, 0);
  screenMesh.quaternion.identity();
  screenMesh.scale.set(1, 1, 1);
  screenMesh.updateMatrix();
}
