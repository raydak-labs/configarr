import { z } from "zod";
import { acceptsAnyKeys, isRecord } from "../validation";

/** Passthrough API key (camelCase) → the curated config key that owns it. */
export type OwnedKeys = Readonly<Record<string, string>>;

export type PassthroughError = { path: (string | number)[]; message: string };

export type PassthroughResult = { ok: true; value: Record<string, unknown> } | { ok: false; errors: PassthroughError[] };

const toCamel = (key: string): string => key.replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase());

const convert = (value: unknown, path: (string | number)[], errors: PassthroughError[]): unknown => {
  if (Array.isArray(value)) {
    return value.map((item, index) => convert(item, [...path, index], errors));
  }
  return isRecord(value) ? convertObject(value, path, errors) : value;
};

const convertObject = (value: Record<string, unknown>, path: (string | number)[], errors: PassthroughError[]): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  const sourceKeys = new Map<string, string>();
  for (const [key, child] of Object.entries(value)) {
    const camel = toCamel(key);
    const previous = sourceKeys.get(camel);
    if (previous !== undefined) {
      const [first, second] = previous.includes("_") ? [previous, key] : [key, previous];
      errors.push({ path: [...path, camel], message: `'${first}' and '${second}' are the same key; set it once.` });
      continue;
    }
    sourceKeys.set(camel, key);
    out[camel] = convert(child, [...path, camel], errors);
  }
  return out;
};

/**
 * Convert a passthrough map to Seerr's camelCase API names (keys may be written in either casing)
 * and reject top-level keys a curated config key owns. Errors are values so Zod can report them all.
 */
export const normalizePassthrough = (input: Record<string, unknown>, owned: OwnedKeys): PassthroughResult => {
  const errors: PassthroughError[] = [];
  const value = convertObject(input, [], errors);

  for (const key of Object.keys(value)) {
    const curated = Object.hasOwn(owned, key) ? owned[key] : undefined;
    if (curated !== undefined) {
      errors.push({ path: [key], message: `'${key}' is managed by configarr; set '${curated}' instead.` });
    }
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, value };
};

/** For a Zod transform: the camelCase passthrough map, or `z.NEVER` after adding one issue per error to `ctx`. */
export const parsePassthrough = (input: Record<string, unknown>, owned: OwnedKeys, ctx: z.RefinementCtx): Record<string, unknown> => {
  const result = normalizePassthrough(input, owned);
  if (!result.ok) {
    for (const error of result.errors) {
      ctx.addIssue({ code: "custom", path: error.path, message: error.message });
    }
    return z.NEVER;
  }
  return acceptsAnyKeys(result.value);
};

/** Zod schema for a passthrough map: parses to the camelCase map, or fails with one issue per error. */
export const passthroughSchema = (owned: OwnedKeys) =>
  z.record(z.string(), z.unknown()).transform((input, ctx) => parsePassthrough(input, owned, ctx));
