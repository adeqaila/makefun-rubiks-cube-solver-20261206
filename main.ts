// Six-View Two-Phase Rubik's Cube solver — entry for rubiks-cube-solver-01-run-20261129.
//
// The house baseline (kit's two-phase 1.0.0, cubejs) solves each cube once, in
// one orientation, and stops at its first solution of at most 22 moves. This
// entry keeps searching for shorter solutions and runs the same search in six
// views of the cube — three phase-1 axes (U/D, F/B, R/L) times the cube and
// its inverse — keeping the shortest solution over all views. The views share
// one best length, so a short solution found early prunes the later views.
// Node 22 runs node /bot/main.ts. Deterministic: every search is cut by a
// fixed node count, never by the clock; no network, no environment input
// besides the harness's input/output directories. Two executions write the
// same bytes.
//
// Practice set (kit): 715,552 points — solutions of 16-20 moves against pars
// of 14-16 — against the house baseline's 564,967. The search core
// (cube.mjs, twophase.mjs) is the kit's own two-phase 1.0.0 (MIT, NOTICE);
// views.mjs (whole-cube rotations and inversion) and this driver are the
// entry's own work.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { rotateFacelets, unrotateMoves, invertCube, invertMoves } from './views.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
/** Search nodes spent per view per cube: 6 views x 5M nodes fits the 60 s wall. */
const NODES_PER_VIEW = 5000000;
/** Three phase-1 axes times the cube and its inverse. */
const VIEWS = ['id', 'inv', 'x', 'xinv', 'z', 'zinv'];

/** The cube as a view sees it, plus how to map that view's moves back. */
function viewCube(cube, spec) {
  let c = cube;
  let rot = 'id';
  let inv = false;
  let s = spec;
  if (s.endsWith('inv')) {
    inv = true;
    s = s.slice(0, -3);
  }
  if (s !== '' && s !== 'id') rot = s;
  if (rot !== 'id') c = Cube.fromFacelets(rotateFacelets(c.toFacelets(), rot));
  if (inv) c = invertCube(c);
  return {
    cube: c,
    mapBack(moves) {
      let m = moves;
      if (inv) m = invertMoves(m);
      if (rot !== 'id') m = unrotateMoves(m, rot);
      return m;
    },
  };
}

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  let best = null;
  let bestLen = 23;
  for (const spec of VIEWS) {
    const v = viewCube(cube, spec);
    const { moves } = solve(v.cube, { maxLength: bestLen - 1, nodes: NODES_PER_VIEW, first: false });
    if (moves !== null && moves.length < bestLen) {
      const mapped = v.mapBack(moves);
      // The mapped-back solution must solve the original cube; never trust a view blindly.
      if (!cube.clone().apply(mapped).isSolved()) throw new Error(`${id}: view ${spec} gave a solution that does not solve`);
      best = mapped;
      bestLen = moves.length;
    }
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (best ?? []).map(moveName).join(' ') + '\n');
}
