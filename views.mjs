// views.mjs — whole-cube rotations and inversion for multi-view two-phase solving.
//
// A "view" re-expresses the same physical cube with a different face as U (a
// different phase-1 axis) and/or inverted (solving the inverse cube). The
// two-phase solver is axis-bound, so different views find different-length
// solutions; the driver keeps the shortest over all views.
//
// Geometry: each facelet index has a 3D position derived from the net in
// cube.mjs's header (faces U,R,F,D,L,B; within a face rows read as seen from
// outside, U up for R,F,L,B, F at the bottom of U's picture and at the top of
// D's). A rotation R maps position p -> R.p; the sticker at p moves to R.p and
// its letter relabels by the rotation's action on face normals. A move of face
// f in the rotated frame is a move of face R^-1(f) in the original frame.

import { Cube, FACES } from './cube.mjs';

const FACE_NORMAL = {
  U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1],
  D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1],
};
// (right, up) in 3D for each face, as the face is seen from outside.
const FACE_AXES = {
  U: [[1, 0, 0], [0, 0, -1]],
  R: [[0, 0, -1], [0, 1, 0]],
  F: [[1, 0, 0], [0, 1, 0]],
  D: [[1, 0, 0], [0, 0, 1]],
  L: [[0, 0, 1], [0, 1, 0]],
  B: [[-1, 0, 0], [0, 1, 0]],
};

const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vscale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vkey = (v) => v.join(',');

// Facelet index -> 3D position and face normal. A position alone does not
// identify a facelet (a corner position holds three); the key is position+normal.
const POS = new Array(54);
const NORMAL = new Array(54);
const IDX = new Map();
for (let f = 0; f < 6; f++) {
  const face = FACES[f];
  const n = FACE_NORMAL[face];
  const [right, up] = FACE_AXES[face];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const p = vadd(vadd(n, vscale(right, c - 1)), vscale(up, 1 - r));
      const i = 9 * f + 3 * r + c;
      POS[i] = p;
      NORMAL[i] = n;
      IDX.set(vkey(p) + '/' + vkey(n), i);
    }
  }
}

const NORMAL_TO_FACE = new Map();
for (const [face, n] of Object.entries(FACE_NORMAL)) NORMAL_TO_FACE.set(vkey(n), face);

/** Rotation as a function on [x,y,z]. Right-hand rule, +90 degrees. */
export const ROT = {
  id: (p) => p,
  // About +x (R axis): y -> z, z -> -y. New U = old B, new D = old F (axis FB).
  x: (p) => [p[0], -p[2], p[1]],
  // x twice: U <-> D, F <-> B (axis UD, swapped).
  x2: (p) => [p[0], -p[1], -p[2]],
  // x three times: axis FB, swapped.
  x3: (p) => [p[0], p[2], -p[1]],
  // About +z (F axis): x -> y, y -> -x. New U = old R, new D = old L (axis RL).
  z: (p) => [-p[1], p[0], p[2]],
  // z twice: U <-> D, R <-> L (axis UD, swapped).
  z2: (p) => [-p[0], -p[1], p[2]],
  // z three times: axis RL, swapped.
  z3: (p) => [p[1], -p[0], p[2]],
};
export const ROT_INV = {
  id: (p) => p,
  x: (p) => [p[0], p[2], -p[1]],
  x2: (p) => [p[0], -p[1], -p[2]],
  x3: (p) => [p[0], -p[2], p[1]],
  z: (p) => [p[1], -p[0], p[2]],
  z2: (p) => [-p[0], -p[1], p[2]],
  z3: (p) => [-p[1], p[0], p[2]],
};

/** The facelet string of the cube as seen after whole-cube rotation `rot`. */
export function rotateFacelets(s, rot) {
  const R = ROT[rot];
  const out = new Array(54);
  for (let i = 0; i < 54; i++) {
    const p = POS[i];
    const np = R(p);
    // The sticker's letter relabels by the rotation's action on ITS face
    // (the face whose centre colour the sticker has), not the position's.
    const oldLetter = s[i];
    // Destination facelet: rotated position, rotated normal of the facelet's
    // own face. The letter relabels separately, by the rotation's action on
    // the face whose centre colour the sticker has.
    const newNormal = R(NORMAL[i]);
    const newFace = NORMAL_TO_FACE.get(vkey(R(FACE_NORMAL[oldLetter])));
    out[IDX.get(vkey(np) + '/' + vkey(newNormal))] = newFace;
  }
  return out.join('');
}

/** Map one move number from the rotated frame back to the original frame. */
export function unrotateMove(m, rot) {
  const face = (m / 3) | 0;
  const pow = m % 3;
  const oldFace = NORMAL_TO_FACE.get(vkey(ROT_INV[rot](FACE_NORMAL[FACES[face]])));
  return FACES.indexOf(oldFace) * 3 + pow;
}
export const unrotateMoves = (moves, rot) => moves.map((m) => unrotateMove(m, rot));

/** The inverse cube: the state whose solution is the inverse of this cube's. */
export function invertCube(cube) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) {
    const j = cube.cp[i];
    inv.cp[j] = i;
    inv.co[j] = (3 - cube.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    const j = cube.ep[i];
    inv.ep[j] = i;
    inv.eo[j] = (2 - cube.eo[i]) % 2;
  }
  return inv;
}

/** Invert a move list: reverse order, each move inverted (quarter <-> counter, half stays). */
export function invertMoves(moves) {
  return moves.slice().reverse().map((m) => {
    const face = (m / 3) | 0;
    const pow = m % 3;
    return face * 3 + (pow === 1 ? 1 : 2 - pow);
  });
}
