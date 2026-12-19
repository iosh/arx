import * as Hex from "ox/Hex";
import { z } from "zod";

const CANONICAL_HEX_QUANTITY_PATTERN = /^0x(?:0|[1-9a-f][0-9a-f]*)$/i;
const HEX_QUANTITY_PATTERN = /^0x[0-9a-f]+$/i;

export const canonicalHexQuantity = z
  .string()
  .regex(CANONICAL_HEX_QUANTITY_PATTERN, "Expected a 0x-prefixed hexadecimal quantity without leading zeros.")
  .transform((value) => value.toLowerCase() as Hex.Hex);

export const hexQuantity = z
  .string()
  .regex(HEX_QUANTITY_PATTERN, "Expected a 0x-prefixed hexadecimal quantity.")
  .transform((value) => Hex.fromNumber(BigInt(value)));
