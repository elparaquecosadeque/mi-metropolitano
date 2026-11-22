/**
 * Hardcoded on/off switches for features still being validated on staging.
 * Flip by hand and redeploy — no remote config, no per-user targeting.
 */

/** "No encuentro mi puerta, guíame": GPS-based locate-me inside the gate drawer's static map. */
export const GATE_LOCATION_ENABLED = false;

/** "Guíame": continuous real-time trip companion with arrival notifications. Independent of GATE_LOCATION_ENABLED. */
export const GUIAME_ENABLED = true;
