/*
 * Checks reserved for closed bundles: a distribution artifact must have no
 * surviving @import, since nothing upstream would resolve it. An adopter's
 * own bundle may deliberately preserve a remote import, so this is not part
 * of the bundler.
 */

export function bundleIssues(css) {
  const issues = [];

  if (css.includes("@import")) issues.push("contains unresolved @import");

  return issues;
}
