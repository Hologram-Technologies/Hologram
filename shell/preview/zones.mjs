// The preview zones @holospace/api uses when a page names none (`preview: { zones }`), in order: the first whose
// files hold to the pins (manifest.mjs) and whose relay answers is used. Empty until the owner names the zone of
// decision D2 (docs/qortara/governance-actions/webcontainers-parity-decisions.json); until then a page names its own,
// or its ports' URLs are the loopback's. Any host serving preview/site at every address of a wildcard name can be one.
export const DEFAULT_ZONES = Object.freeze([]);
