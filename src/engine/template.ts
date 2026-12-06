const VAR_RE = /\{\{\s*([a-zA-Z_][\w-]*)\s*\}\}/g;

/** Names of {{variables}} used in a template, in first-seen order. */
export function extractVars(template: string): string[] {
  const seen = new Set<string>();
  for (const m of template.matchAll(VAR_RE)) seen.add(m[1]);
  return [...seen];
}

/** Replace {{name}} with values; missing variables become an empty string. */
export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(VAR_RE, (_, name: string) => vars[name] ?? '');
}

/** Variables used by the template that a test case does not define. */
export function missingVars(template: string, vars: Record<string, string>): string[] {
  return extractVars(template).filter((n) => !(n in vars));
}
