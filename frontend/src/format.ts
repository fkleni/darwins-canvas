import type { ParameterInfo } from "./api/types";

/** A world value the way the backend writes it: ratios with 2 decimals, amounts rounded. */
export function formatValue(parameter: ParameterInfo, value: number): string {
  const digits = parameter.kind === "ratio" ? 2 : 0;
  return `${value.toFixed(digits)}${parameter.unit}`;
}

/** "bone_density" -> "Bone density" */
export function humanize(identifier: string): string {
  const words = identifier.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}