import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildCurvedScreenGeometry, fitCurvedMonitorScreen } from "./curved-screen";

function createCurvedMonitorBody(): THREE.Mesh {
  const geom = new THREE.PlaneGeometry(0.6, 0.35, 16, 8);
  const pos = geom.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Concave screen curvature in Z + backward tilt
    const z = 0.04 * (x / 0.3) * (x / 0.3) - 0.12 * y;
    pos.setZ(i, z);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial());
  mesh.position.set(3.47, 1.03, -2.41);
  return mesh;
}

describe("curved-screen projection", () => {
  it("hugs a curved monitor surface vertex-by-vertex with outward winding and clean UVs", () => {
    const root = new THREE.Group();
    const plateau = new THREE.Group();
    plateau.position.set(3.88, 0, -1.83);
    root.add(plateau);

    const body = createCurvedMonitorBody();
    root.add(body);

    const geom = buildCurvedScreenGeometry(body, plateau, {
      xMin: 3.211,
      xMax: 3.729,
      yTopLeft: 1.17,
      yTopRight: 1.16,
      yBot: 0.895,
      normalOffset: 0.0007,
      cols: 12,
      rows: 6,
    });

    const pos = geom.attributes.position!;
    const uv = geom.attributes.uv!;
    const index = geom.index!;
    expect(pos.count).toBe(13 * 7);
    expect(index.count).toBe(12 * 6 * 6);

    // Top-left UV should be (0, 0) and bottom-right UV should be (1, 1)
    expect(uv.getX(0)).toBe(0);
    expect(uv.getY(0)).toBe(0);
    expect(uv.getX(pos.count - 1)).toBe(1);
    expect(uv.getY(pos.count - 1)).toBe(1);

    // Curved Z: edge vertices sit further forward (+Z) than center vertex at mid-row
    const midRow = 3;
    const leftZ = pos.getZ(midRow * 13 + 0);
    const centerZ = pos.getZ(midRow * 13 + 6);
    const rightZ = pos.getZ(midRow * 13 + 12);
    expect(leftZ).toBeGreaterThan(centerZ + 0.015);
    expect(rightZ).toBeGreaterThan(centerZ + 0.015);

    // Check first triangle faces +Z (front-facing camera)
    const a = new THREE.Vector3().fromBufferAttribute(pos, index.getX(0));
    const b = new THREE.Vector3().fromBufferAttribute(pos, index.getX(1));
    const c = new THREE.Vector3().fromBufferAttribute(pos, index.getX(2));
    const crossZ = b.clone().sub(a).cross(c.clone().sub(a)).z;
    expect(crossZ).toBeGreaterThan(0);
  });

  it("resets flat card transform and preserves geometry across repeated calls", () => {
    const parent = new THREE.Group();
    const body = createCurvedMonitorBody();
    parent.add(body);

    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.2), new THREE.MeshBasicMaterial());
    screen.position.set(1, 2, 3);
    screen.rotation.set(0.2, 0.3, 0.4);
    screen.scale.set(2, 2, 2);
    parent.add(screen);

    fitCurvedMonitorScreen(screen, body);
    const firstGeom = screen.geometry;
    expect(screen.position.length()).toBe(0);
    expect(screen.scale.x).toBe(1);
    expect(firstGeom.attributes.position!.count).toBe(41 * 25);

    fitCurvedMonitorScreen(screen, body);
    expect(screen.geometry).toBe(firstGeom);
  });
});
