/* The letter map. In: how much of each dot the letter covers, 0 to 255.
   Out: how far every dot is from the nearest edge (positive inside, in font
   sizes) and which way that edge is, as 16 bit floats ready for the
   graphics chip.

   Exact distances, Felzenszwalb and Huttenlocher. The columns are done after
   turning the picture on its side, so memory is always read in order. */
#include <wasm_simd128.h>
typedef unsigned char u8; typedef unsigned short u16; typedef unsigned int u32;
#define INF 1e12f
extern u8 __heap_base;
__attribute__((export_name("need"))) u32 need(int W, int H) { u32 n = W * H, m = (W > H ? W : H) + 16; return n * 1 + n * 4 * 4 + n * 2 + n * 4 + m * 16 + 256 + (u32)&__heap_base; }
static inline float sq(float x) { return __builtin_sqrtf(x); }
static void line(const float *g, float *o, int n, int *v, float *z, const float *rec) {
  /* A run of zeros is its own answer. Most lines start and end with one. */
  int k = 0, q; v[0] = 0; z[0] = -INF; z[1] = INF;
  for (q = 1; q < n; q++) {
    float fq = g[q] + (float)q * q, s; int r;
    for (;;) { r = v[k]; s = (fq - (g[r] + (float)r * r)) * rec[q - r]; if (s > z[k] || k == 0) break; k--; }
    if (s <= z[k]) { v[0] = q; z[0] = -INF; z[1] = INF; k = 0; continue; }
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  for (q = 0, k = 0; q < n;) {
    int r = v[k]; float e = z[k + 1], gr = g[r]; int to = e >= n ? n : (int)e + 1; if (to > n) to = n;
    for (; q < to; q++) { float d = (float)(q - r); o[q] = d * d + gr; }
    k++;
  }
}
static void flip(const float *a, float *b, int W, int H) {  /* on its side, 4 by 4 at a time */
  int x, y;
  for (y = 0; y + 4 <= H; y += 4) {
    for (x = 0; x + 4 <= W; x += 4) {
      v128_t r0 = wasm_v128_load(a + y * W + x), r1 = wasm_v128_load(a + (y + 1) * W + x), r2 = wasm_v128_load(a + (y + 2) * W + x), r3 = wasm_v128_load(a + (y + 3) * W + x);
      v128_t t0 = wasm_i32x4_shuffle(r0, r1, 0, 4, 1, 5), t1 = wasm_i32x4_shuffle(r0, r1, 2, 6, 3, 7), t2 = wasm_i32x4_shuffle(r2, r3, 0, 4, 1, 5), t3 = wasm_i32x4_shuffle(r2, r3, 2, 6, 3, 7);
      wasm_v128_store(b + x * H + y, wasm_i64x2_shuffle(t0, t2, 0, 2)); wasm_v128_store(b + (x + 1) * H + y, wasm_i64x2_shuffle(t0, t2, 1, 3));
      wasm_v128_store(b + (x + 2) * H + y, wasm_i64x2_shuffle(t1, t3, 0, 2)); wasm_v128_store(b + (x + 3) * H + y, wasm_i64x2_shuffle(t1, t3, 1, 3));
    }
    for (; x < W; x++) for (int j = 0; j < 4; j++) b[x * H + y + j] = a[(y + j) * W + x];
  }
  for (; y < H; y++) for (x = 0; x < W; x++) b[x * H + y] = a[y * W + x];
}
/* Box blur down the columns, four columns at once. Three of these, both
   ways, come out as good as a Gaussian. */
static void blurDown(const float *a, float *b, int W, int H, int r) {
  float inv = 1.f / (2 * r + 1); v128_t vi = wasm_f32x4_splat(inv); int x, y;
  for (x = 0; x < W; x += 4) {
    int X = x + 4 <= W ? x : W - 4; const float *p = a + X; float *o = b + X; v128_t s = wasm_f32x4_splat(0);
    for (y = -r; y <= r; y++) s = wasm_f32x4_add(s, wasm_v128_load(p + (y < 0 ? 0 : y > H - 1 ? H - 1 : y) * W));
    for (y = 0; y < H; y++) {
      wasm_v128_store(o + y * W, wasm_f32x4_mul(s, vi)); int i = y + r + 1, j = y - r;
      s = wasm_f32x4_add(s, wasm_f32x4_sub(wasm_v128_load(p + (i > H - 1 ? H - 1 : i) * W), wasm_v128_load(p + (j < 0 ? 0 : j) * W)));
    }
  }
}
static inline u16 half(float f) {
  union { float f; u32 u; } v = { f }; u32 s = (v.u >> 16) & 0x8000, a = v.u & 0x7fffffff;
  if (a < 0x38800000) { union { float f; u32 u; } d; d.u = a; d.f += 0.5f; return s | (u16)(d.u - 0x3f000000); }
  return s | (u16)((a - 0x38000000 + 0xfff + ((a >> 13) & 1)) >> 13);
}
__attribute__((export_name("run"))) u32 run(int W, int H, float em, int r) {
  u32 N = W * H, m = (W > H ? W : H) + 8, i; int x, y;
  u8 *a = &__heap_base; float *A = (float *)(((u32)a + N + 15) & ~15u), *B = A + N, *C = B + N, *D = C + N;
  u16 *oD = (u16 *)(D + N), *oN = oD + ((N + 1) & ~1u); float *z = (float *)(oN + 2 * N), *rec = z + m; int *v = (int *)(rec + m);
  for (i = 1; i < m; i++) rec[i] = 0.5f / (float)i;
  for (i = 0; i < N; i++) { u8 c = a[i]; float d = 0.5f - c / 255.f; A[i] = c == 255 ? 0 : c == 0 ? INF : d > 0 ? d * d : 0; B[i] = c == 255 ? INF : c == 0 ? 0 : d < 0 ? d * d : 0; }
  /* rows, on its side, columns, and the answer while still on its side */
  for (y = 0; y < H; y++) line(A + y * W, C + y * W, W, v, z, rec);
  flip(C, A, W, H);
  for (y = 0; y < H; y++) line(B + y * W, C + y * W, W, v, z, rec);
  flip(C, B, W, H);
  for (x = 0; x < W; x++) { line(A + x * H, C + x * H, H, v, z, rec); line(B + x * H, D + x * H, H, v, z, rec); }
  for (i = 0; i + 4 <= N; i += 4) wasm_v128_store(C + i, wasm_f32x4_sub(wasm_f32x4_sqrt(wasm_v128_load(D + i)), wasm_f32x4_sqrt(wasm_v128_load(C + i))));
  for (; i < N; i++) C[i] = sq(D[i]) - sq(C[i]);
  blurDown(C, A, H, W, r); blurDown(A, B, H, W, r); blurDown(B, C, H, W, r);
  flip(C, D, H, W);
  blurDown(D, A, W, H, r); blurDown(A, B, W, H, r); blurDown(B, D, W, H, r);
  float ie = 1.f / em;
  for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
    i = y * W + x; int l = x > 0, q = x < W - 1, u = y > 0, d = y < H - 1;
    oD[i] = half(D[i] * ie);
    oN[2 * i] = half((D[i + q] - D[i - l]) * (l + q == 2 ? .5f : 1.f));
    oN[2 * i + 1] = half((D[i - (u ? W : 0)] - D[i + (d ? W : 0)]) * (u + d == 2 ? .5f : 1.f));
  }
  return (u32)oD;
}
