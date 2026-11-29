import { describe, expect, it } from "vitest";
import { resolvePhotoUrl } from "../../src/ecoledirecte/api/photo.js";

describe("resolvePhotoUrl", () => {
  it("resolves protocol-relative, root-relative and absolute EcoleDirecte URLs", () => {
    const expected = "https://doc1.ecoledirecte.com/PhotoEleves/0381733C_abc/def.jpg";
    expect(resolvePhotoUrl("//doc1.ecoledirecte.com/PhotoEleves/0381733C_abc/def.jpg")).toBe(expected);
    expect(resolvePhotoUrl("/PhotoEleves/0381733C_abc/def.jpg")).toBe(expected);
    expect(resolvePhotoUrl(expected)).toBe(expected);
  });

  it("rejects empty values, other hosts, plain http and embedded credentials", () => {
    expect(resolvePhotoUrl(undefined)).toBeUndefined();
    expect(resolvePhotoUrl("  ")).toBeUndefined();
    expect(resolvePhotoUrl("https://evil.example/photo.jpg")).toBeUndefined();
    expect(resolvePhotoUrl("https://ecoledirecte.com.evil.example/photo.jpg")).toBeUndefined();
    expect(resolvePhotoUrl("http://doc1.ecoledirecte.com/photo.jpg")).toBeUndefined();
    expect(resolvePhotoUrl("https://user:pw@doc1.ecoledirecte.com/photo.jpg")).toBeUndefined();
    expect(resolvePhotoUrl("not a url")).toBeUndefined();
  });
});
