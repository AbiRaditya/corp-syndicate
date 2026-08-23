/**
 * Client-facing surface of the per-kind visual spec table. The canonical
 * pure data lives in shared/NodeVisualSpec.ts so the headless test runner
 * can require it (the compiler forbids isolated-container imports from
 * tests into client/). FactoryRenderer imports through this module.
 */

export { NODE_VISUALS, SILHOUETTE_IDS } from "shared/NodeVisualSpec";
export type { NodeVisualDef, RGB, SilhouetteId } from "shared/NodeVisualSpec";
