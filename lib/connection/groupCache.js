// Compatibility cache for legacy broadcast plugins.
// Md-Bot-New still fetches live metadata from each socket; this map is only
// an optional fast path and is intentionally not used by the socket manager.
export const groupCache = new Map();
export default groupCache;
