# PROTOTYPE for #1402: can the official A2UI React renderer live here?

Throwaway. Page: `apps/web/app/prototype-a2ui`. Check: build, `next start -p 3947`, `node a2ui-check.mjs`.
Tried @a2ui/react 0.17.1 with web_core 0.18.0 (Zod 3), and 0.17.2 with 0.19.0 (Zod 4).

- Works: custom catalog, two-way binding, actions, roles and names, keyboard choice of a radio. Markup in text stays text.
- Refused: unknown component, extra property, broken bounds. A missing child renders nothing and reports nothing.
- Cost: 250 kB gzip of script against 149 kB for an empty page, with no basic catalog imported.
- Types: 0.17.2 mistypes props under this repo's settings; 0.17.1 needs `any` because its zod peer resolves to Zod 4.
- Zod 3 carries GHSA-mrhx-c7xc-m3w5 in `pnpm audit`. 0.17.2 moved to Zod 4 and 0.17.3 moved back.
- Not tested: whether a model writes valid surfaces. No API key was available.
