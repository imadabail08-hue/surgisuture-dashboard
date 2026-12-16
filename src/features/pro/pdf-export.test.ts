import { describe, expect, it } from "vitest";
import { encodeJpegToA4Pdf } from "./pdf-export";

describe("pdf-export A4 encoder", () => {
  it("produces a structurally valid %PDF-1.4 A4 document with accurate xref byte offsets", async () => {
    // Minimal dummy JPEG SOI/EOI bytes
    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0xff, 0xd9]);
    const blob = encodeJpegToA4Pdf(fakeJpeg, 1240, 1754);
    expect(blob.type).toBe("application/pdf");

    const buf = new Uint8Array(await blob.arrayBuffer());
    const ascii = new TextDecoder("latin1").decode(buf);

    expect(ascii.startsWith("%PDF-1.4\n")).toBe(true);
    expect(ascii.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(ascii).toContain("/MediaBox [0 0 595.28 841.89]");
    expect(ascii).toContain("/Width 1240 /Height 1754");
    expect(ascii).toContain(`/Length ${fakeJpeg.byteLength}`);

    // Verify startxref points directly to "xref"
    const mStart = ascii.match(/startxref\n(\d+)\n%%EOF/);
    expect(mStart).not.toBeNull();
    const xrefOffset = Number(mStart![1]);
    expect(ascii.slice(xrefOffset, xrefOffset + 4)).toBe("xref");

    // Verify every object offset in xref points to "<id> 0 obj"
    const lines = ascii.slice(xrefOffset).split("\n");
    expect(lines[1]).toBe("0 6");
    for (let id = 1; id <= 5; id++) {
      const off = Number(lines[2 + id]!.slice(0, 10));
      expect(ascii.slice(off, off + `${id} 0 obj`.length)).toBe(`${id} 0 obj`);
    }
  });
});
