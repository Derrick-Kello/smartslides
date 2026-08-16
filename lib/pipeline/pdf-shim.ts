/**
 * Server-side browser-global shim for pdfjs-dist.
 *
 * pdfjs-dist's legacy build references DOM geometry classes (DOMMatrix,
 * Path2D, ImageData) at module top-level — e.g. `const SCALE_MATRIX =
 * new DOMMatrix()` — so importing it in a Node-only runtime like Vercel's
 * serverless functions throws `ReferenceError: DOMMatrix is not defined`.
 *
 * Defining these globals before pdf-parse is imported fixes two things:
 *   1. The module-scope constructor calls resolve.
 *   2. pdfjs's node_utils skips its `@napi-rs/canvas` polyfill path entirely
 *      (it only tries that when `globalThis.DOMMatrix` is missing), so no
 *      native canvas module needs to ship with the bundle.
 *
 * We only ever extract text, never render, so functional-but-minimal stubs
 * are enough. This module must be imported BEFORE pdf-parse in the import
 * order of any server module that uses it (see extract.ts).
 */

type MatrixTuple = [number, number, number, number, number, number];

/** Minimal 2D affine matrix implementing the operations pdfjs uses. */
class DOMMatrixShim {
  a = 1;
  b = 0;
  c = 0;
  d = 1;
  e = 0;
  f = 0;

  constructor(init?: MatrixTuple | Partial<DOMMatrixShim> | null) {
    if (Array.isArray(init)) {
      [this.a, this.b, this.c, this.d, this.e, this.f] = init;
    } else if (init) {
      this.a = init.a ?? 1;
      this.b = init.b ?? 0;
      this.c = init.c ?? 0;
      this.d = init.d ?? 1;
      this.e = init.e ?? 0;
      this.f = init.f ?? 0;
    }
  }

  translate(tx: number, ty: number): DOMMatrixShim {
    return new DOMMatrixShim([
      this.a,
      this.b,
      this.c,
      this.d,
      this.e + tx * this.a + ty * this.c,
      this.f + tx * this.b + ty * this.d,
    ]);
  }

  scale(sx: number, sy: number = sx): DOMMatrixShim {
    return new DOMMatrixShim([
      this.a * sx,
      this.b * sx,
      this.c * sy,
      this.d * sy,
      this.e,
      this.f,
    ]);
  }

  multiply(other: DOMMatrixShim): DOMMatrixShim {
    return new DOMMatrixShim([
      this.a * other.a + this.c * other.b,
      this.b * other.a + this.d * other.b,
      this.a * other.c + this.c * other.d,
      this.b * other.c + this.d * other.d,
      this.a * other.e + this.c * other.f + this.e,
      this.b * other.e + this.d * other.f + this.f,
    ]);
  }

  multiplySelf(other: DOMMatrixShim): DOMMatrixShim {
    return Object.assign(this, this.multiply(other));
  }

  preMultiplySelf(other: DOMMatrixShim): DOMMatrixShim {
    return Object.assign(this, other.multiply(this));
  }

  invertSelf(): DOMMatrixShim {
    const { a, b, c, d, e, f } = this;
    const det = a * d - b * c;
    if (det === 0) return this;
    this.a = d / det;
    this.b = -b / det;
    this.c = -c / det;
    this.d = a / det;
    this.e = (c * f - d * e) / det;
    this.f = (b * e - a * f) / det;
    return this;
  }
}

/** pdfjs only calls addPath in the rendering path; no-ops are fine for text. */
class Path2DShim {
  addPath(): void {}
}

class ImageDataShim {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }
}

function installGlobal(key: string, value: unknown): void {
  const g = globalThis as unknown as Record<string, unknown>;
  if (g[key] === undefined) {
    g[key] = value;
  }
}

installGlobal("DOMMatrix", DOMMatrixShim);
installGlobal("Path2D", Path2DShim);
installGlobal("ImageData", ImageDataShim);

// pdfjs reads navigator.language / platform / userAgent when running under
// Node; older runtimes lack navigator entirely, so provide it only when
// absent (Node 22+ ships a real read-only Navigator).
const g = globalThis as unknown as Record<string, unknown>;
if (!g.navigator || typeof g.navigator !== "object") {
  g.navigator = { language: "en-US", platform: "", userAgent: "" };
}

export {};
