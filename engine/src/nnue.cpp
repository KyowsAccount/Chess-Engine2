#include "nnue.h"

#include <algorithm>
#include <cstring>
#include <fstream>
#include <iterator>

#if defined(__AVX2__)
#include <immintrin.h>
#elif defined(__wasm_simd128__)
#include <wasm_simd128.h>
#endif

namespace chess::nnue {

namespace {

constexpr uint32_t VERSION = 1;
constexpr size_t HEADER = 28;   // mágico, versão, entradas, N, QA, QB, SCALE
constexpr size_t TRAILER = 12;  // viés de saída (i32) e soma de verificação (u64)
// Com |peso| e |viés| até 990, o acumulador (viés + até 32 colunas) cabe em int16.
constexpr int MAX_FEATURE_WEIGHT = 990;
// Com |peso de saída| até 127, v*w (v <= 255) cabe em int16 e a soma de 256 termos cabe em int32.
constexpr int MAX_OUTPUT_WEIGHT = 127;

uint64_t fnv1a(const uint8_t* p, size_t n) {
  uint64_t h = 0xcbf29ce484222325ULL;
  for (size_t i = 0; i < n; ++i) h = (h ^ p[i]) * 0x100000001b3ULL;
  return h;
}

// Característica de uma peça vista de um lado: as dele primeiro, e o tabuleiro espelhado para as pretas.
int feature(Color persp, Piece pc, Square s) {
  const int rel = color_of(pc) == persp ? 0 : 1;
  const int sq = persp == WHITE ? s : s ^ 56;
  return rel * 384 + (type_of(pc) - 1) * 64 + sq;
}

// Soma de screlu(acc)·peso, com screlu(v) = clamp(v, 0, QA)².
int32_t screlu_dot(const int16_t* acc, const int16_t* w, int n, int qa) {
#ifdef __AVX2__
  const __m256i zero = _mm256_setzero_si256(), top = _mm256_set1_epi16(int16_t(qa));
  __m256i sum = zero;
  for (int i = 0; i < n; i += 16) {
    __m256i v = _mm256_load_si256(reinterpret_cast<const __m256i*>(acc + i));
    v = _mm256_min_epi16(_mm256_max_epi16(v, zero), top);
    const __m256i weights = _mm256_loadu_si256(reinterpret_cast<const __m256i*>(w + i));
    sum = _mm256_add_epi32(sum, _mm256_madd_epi16(_mm256_mullo_epi16(v, weights), v));  // (v*w)*v
  }
  __m128i half = _mm_add_epi32(_mm256_castsi256_si128(sum), _mm256_extracti128_si256(sum, 1));
  half = _mm_add_epi32(half, _mm_shuffle_epi32(half, 0x4E));
  half = _mm_add_epi32(half, _mm_shuffle_epi32(half, 0xB1));
  return _mm_cvtsi128_si32(half);
#elif defined(__wasm_simd128__)  // o mesmo cálculo no navegador, 8 números por vez
  const v128_t zero = wasm_i16x8_splat(0), top = wasm_i16x8_splat(int16_t(qa));
  v128_t sum = zero;
  for (int i = 0; i < n; i += 8) {
    const v128_t v = wasm_i16x8_min(wasm_i16x8_max(wasm_v128_load(acc + i), zero), top);
    const v128_t vw = wasm_i16x8_mul(v, wasm_v128_load(w + i));
    sum = wasm_i32x4_add(sum, wasm_i32x4_dot_i16x8(vw, v));  // (v*w)*v
  }
  return wasm_i32x4_extract_lane(sum, 0) + wasm_i32x4_extract_lane(sum, 1) + wasm_i32x4_extract_lane(sum, 2) +
         wasm_i32x4_extract_lane(sum, 3);
#else
  int32_t sum = 0;
  for (int i = 0; i < n; ++i) {
    const int32_t v = std::clamp<int32_t>(acc[i], 0, qa);
    sum += v * w[i] * v;
  }
  return sum;
#endif
}

template <class T>
T read_le(const uint8_t* p) {  // x86 e WebAssembly são little-endian
  T value;
  std::memcpy(&value, p, sizeof(T));
  return value;
}

std::vector<int16_t> read_i16(const uint8_t*& p, size_t count) {
  std::vector<int16_t> out(count);
  std::memcpy(out.data(), p, count * 2);
  p += count * 2;
  return out;
}

bool within(const std::vector<int16_t>& values, int limit) {
  return std::all_of(values.begin(), values.end(), [limit](int16_t v) { return v >= -limit && v <= limit; });
}

}  // namespace

#if !defined(__wasm__)
std::string Network::load(const std::string& path) {
  std::ifstream in(path, std::ios::binary | std::ios::ate);
  if (!in) return "arquivo nao abre";
  // um arquivo errado de gigabytes não entra na memória só para ser recusado depois
  if (in.tellg() > std::streamoff(HEADER + 2 * size_t(INPUTS + 3) * MAX_HIDDEN + TRAILER)) return "grande demais para uma rede";
  in.seekg(0);
  const std::vector<uint8_t> bytes{std::istreambuf_iterator<char>(in), std::istreambuf_iterator<char>()};
  return load_bytes(bytes.data(), bytes.size());
}

#endif
std::string Network::load_bytes(const uint8_t* data, size_t size) {
  if (size < HEADER + TRAILER || std::memcmp(data, "MNUE", 4) != 0) return "nao e um arquivo MNUE";
  if (read_le<uint32_t>(data + 4) != VERSION) return "versao desconhecida";
  if (read_le<uint32_t>(data + 8) != INPUTS) return "numero de entradas diferente de 768";
  const uint32_t n = read_le<uint32_t>(data + 12);
  if (n < 16 || n > MAX_HIDDEN || n % 16 != 0) return "N deve ser multiplo de 16, de 16 a 256";
  const int32_t qa = read_le<int32_t>(data + 16), qb = read_le<int32_t>(data + 20), scale = read_le<int32_t>(data + 24);
  if (qa < 1 || qa > 255 || qb < 1 || qb > 1024 || scale < 1 || scale > 4000) return "quantizacao fora do intervalo";
  if (size != HEADER + 2 * size_t(INPUTS + 3) * n + TRAILER) return "tamanho errado para o N do cabecalho";
  if (read_le<uint64_t>(data + size - 8) != fnv1a(data, size - 8)) return "soma de verificacao nao confere";

  const uint8_t* p = data + HEADER;
  auto feature_weights = read_i16(p, size_t(INPUTS) * n);
  auto feature_bias = read_i16(p, n);
  auto output_weights = read_i16(p, 2 * size_t(n));
  if (!within(feature_weights, MAX_FEATURE_WEIGHT) || !within(feature_bias, MAX_FEATURE_WEIGHT) ||
      !within(output_weights, MAX_OUTPUT_WEIGHT))
    return "peso fora do limite da quantizacao";

  hidden_ = int(n);
  qa_ = qa;
  qb_ = qb;
  scale_ = scale;
  feature_weights_ = std::move(feature_weights);
  feature_bias_ = std::move(feature_bias);
  output_weights_ = std::move(output_weights);
  output_bias_ = read_le<int32_t>(p);
  return "";
}

void Network::reset(Accumulator& acc) const {
  std::memset(acc.v, 0, sizeof(acc.v));
  for (int c = 0; c < 2; ++c) std::copy(feature_bias_.begin(), feature_bias_.end(), acc.v[c]);
}

void Network::add(Accumulator& acc, Piece pc, Square s) const {
  for (int c = 0; c < 2; ++c) {
    const int16_t* column = &feature_weights_[size_t(feature(Color(c), pc, s)) * hidden_];
    for (int i = 0; i < hidden_; ++i) acc.v[c][i] = int16_t(acc.v[c][i] + column[i]);
  }
}

void Network::sub(Accumulator& acc, Piece pc, Square s) const {
  for (int c = 0; c < 2; ++c) {
    const int16_t* column = &feature_weights_[size_t(feature(Color(c), pc, s)) * hidden_];
    for (int i = 0; i < hidden_; ++i) acc.v[c][i] = int16_t(acc.v[c][i] - column[i]);
  }
}

void Network::move(Accumulator& acc, Piece pc, Square from, Square to) const {
  for (int c = 0; c < 2; ++c) {
    const int16_t* out = &feature_weights_[size_t(feature(Color(c), pc, from)) * hidden_];
    const int16_t* in = &feature_weights_[size_t(feature(Color(c), pc, to)) * hidden_];
    int16_t* __restrict v = acc.v[c];
    for (int i = 0; i < hidden_; ++i) v[i] = int16_t(v[i] - out[i] + in[i]);
  }
}

void Network::copy(Accumulator& dst, const Accumulator& src) const {
  for (int c = 0; c < 2; ++c) std::memcpy(dst.v[c], src.v[c], size_t(hidden_) * sizeof(int16_t));
}

int Network::evaluate(const Accumulator& acc, Color stm) const {
  const int64_t sum = int64_t(screlu_dot(acc.v[stm], output_weights_.data(), hidden_, qa_)) +
                      screlu_dot(acc.v[~stm], output_weights_.data() + hidden_, hidden_, qa_);
  const int64_t out = (sum / qa_ + output_bias_) * scale_ / (qa_ * qb_);  // divisões truncadas para zero
  return int(std::clamp<int64_t>(out, -20000, 20000));  // longe da faixa de mate da busca
}

}  // namespace chess::nnue
