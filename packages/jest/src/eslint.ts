// The lint rules are about given/when/then call syntax, not about Jest —
// they live in core. Re-exported here so consumers only ever import from
// this package.
export { recommended, relaxed, default } from '@abendigo/living-docs/eslint'
