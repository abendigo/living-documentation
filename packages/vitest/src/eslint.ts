// The lint rules are about given/when/then call syntax, not about Vitest —
// they live in core. Re-exported here so existing imports of
// '@abendigo/vitest-living-docs/eslint' keep working unchanged.
export { recommended, relaxed, default } from '@abendigo/living-docs/eslint'
