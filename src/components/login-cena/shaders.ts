import { ALTURA, CHAO_EXTRA, LARGURA } from './geometria'

/** `vista` é o pedaço da arte que aparece na janela: x, y, largura e altura em pixels da arte. */
const NA_TELA = '(x - vista.x) / vista.z * 2. - 1., 1. - (y - vista.y) / vista.w * 2.'

/** Retângulo `caixa` em pixels da arte, com folga em volta e giro opcional (cx, cy, cos, sen). */
export const VERTICE_CAMADA = `
attribute vec2 a;
uniform vec4 caixa, vista, giro;
uniform float folga;
varying vec2 p;
void main() {
  vec2 q = mix(caixa.xy - folga, caixa.zw + folga, a);
  p = q;
  vec2 d = q - giro.xy;
  float x = giro.x + d.x * giro.z - d.y * giro.w;
  float y = giro.y + d.x * giro.w + d.y * giro.z;
  gl_Position = vec4(${NA_TELA}, 0., 1.);
}`

/** `rajada` é a mesma onda de vento para tudo: ela atravessa a tela e mexe cada coisa na sua vez. */
const COMUM = `
precision highp float;
varying vec2 p;
uniform float t, vento;
uniform vec4 caixa;
uniform sampler2D img, mapa;
float onda(vec2 q) {
  return .5 * sin(q.x * .045 + q.y * .031 - t * 2.4)
    + .32 * sin(q.x * .083 - q.y * .061 - t * 3.3 + 1.7)
    + .22 * sin(q.x * .019 + q.y * .013 + t * 1.5);
}
float rajada(float x) { return .5 + .5 * sin(x * .0042 - t * 1.05 + 1.4 * sin(t * .21)); }`

/** Fundo. Canais do `mapa`: R folhagem, G terra (sem céu), B gramado e vidro da estufa. */
export const FRAGMENTO_FUNDO = `${COMUM}
uniform vec4 sol;
uniform vec3 solCor;
uniform float raios, sombra, brisa, noite, alta;
void main() {
  vec2 T = vec2(${LARGURA}., ${ALTURA}.);
  if (p.y < 0.) discard;
  vec4 m = texture2D(mapa, p / T);
  float perto = smoothstep(280., 900., p.y), r = rajada(p.x);
  vec2 d = vec2(onda(p) + .8 * sin(p.x * .010 - t * 1.35) * (.3 + r), .6 * onda(p.yx + 40.))
    * mix(1.7, 4.6, perto) * m.r * (.35 + r * .9) * vento;
  vec2 origem = p - d;
  // abaixo da arte, o gramado escuro do primeiro plano continua, espelhado em vaivem
  float passou = mod(origem.y - T.y, 104.);
  if (origem.y > T.y) origem.y = T.y - (passou < 52. ? passou : 104. - passou);
  vec3 c = texture2D(img, origem / T).rgb;

  // faixas de vento no gramado e sombra das nuvens
  float faixa = smoothstep(.45, 1., .5 + .5 * sin(p.x * .0105 + p.y * .022 - t * 1.3 + 1.5 * sin(p.x * .0036 + t * .22)));
  if (p.y > 380.) c *= 1. + faixa * m.b * brisa * vento;
  float nuvem = smoothstep(.15, 1.1, sin(p.x * .0040 - t * .20 + .9 * sin(p.y * .006 + t * .06))
    + .6 * sin(p.x * .0021 + p.y * .0065 - t * .13 + 2.));
  c *= 1. - nuvem * m.g * sombra * smoothstep(900., 760., p.y) * smoothstep(300., 380., p.y);

  // estufa do Jardim Botanico: reflexo passando de dia, luz acesa a noite
  if (p.y < 380.) {
    float l = p.x + p.y * .55 - mod(t * 210., 2300.) - 180.;
    c += m.b * (1. - noite) * vec3(1., .98, .88) * (exp(-l * l / 300.) * .42 + exp(-(l + 40.) * (l + 40.) / 60.) * .26);
    c *= 1. + noite * m.b * (.16 * sin(t * 1.6) + .06 * sin(t * 4.3));
  }

  // halo e raios do sol (ou da lua), atras dos predios e das arvores
  vec2 q = p - sol.xy;
  float D = length(q), A = atan(q.y, q.x);
  float raio = (.5 + .5 * sin(A * 6. + t * .22)) * (.5 + .5 * sin(A * 10. - t * .16)) + .35 * pow(.5 + .5 * sin(A * 17. + t * .11), 3.);
  float luz = exp(-pow(D / (sol.z * 4.2), 1.25)) * (.30 + .10 * sin(t * 1.1))
    + raios * raio * exp(-D / (sol.z * 6.5)) * smoothstep(sol.z * .9, sol.z * 1.9, D);
  c = 1. - (1. - c) * (1. - solCor * clamp(luz * sol.w * (1. - m.g * .72), 0., 1.));

  // na versao alta o ceu se funde com a cor da pagina e o chao escurece ate a borda
  c *= 1. - alta * .42 * smoothstep(955., T.y + ${CHAO_EXTRA}., p.y);
  float alfa = mix(1., smoothstep(0., 130., p.y), alta);
  gl_FragColor = vec4(c * alfa, alfa);
}`

/** Como cada camada solta se mexe (uniform `modo`). */
export const MODO = { parada: 0, arvore: 1, balao: 2, planta: 3, nuvem: 4, bicho: 5, lenco: 6 } as const

export const FRAGMENTO_CAMADA = `${COMUM}
uniform float modo, amp, fase, opacidade, espelho, enraiza;
uniform vec4 quadro, tinta;
uniform vec2 no, balanco;
void main() {
  vec2 T = caixa.zw - caixa.xy, d = vec2(0.), s = p;
  if (modo == ${MODO.arvore}.) {
    float h = clamp((612. - p.y) / 742., 0., 1.), galho = abs(p.x - 1830.) / 300., r = rajada(p.x);
    d.x = (sin(t * 1.05) * .65 + .35 * sin(t * 1.9 + 1.) + (r - .4) * .9) * 15. * pow(h, 1.6) * vento;
    d.y = sin(t * 1.45 - p.x * .011) * 8. * pow(galho, 1.4) * (.4 + r) * vento;
    d += vec2(onda(p * 1.1), onda(p.yx * 1.2 + 9.)) * 3.6 * smoothstep(.06, .45, galho + h * .3) * (.4 + r) * vento;
  }
  if (modo == ${MODO.balao}.) {
    // o cordao curva a partir do no do carrinho; a estrela gira inteira, sem esticar
    float q = clamp((645. + no.y - p.y) / 505., 0., 1.2), k = min(q, .806);
    d = no + vec2(balanco.x * pow(k, 1.55) * 1.4 + sin(k * 6.2 - t * 2.3) * 15. * k * (.95 - k), -5. * k * sin(t * 1.3));
    vec2 e = p - vec2(1500., 195.) - d;
    float a = -balanco.y;
    vec2 estrela = vec2(1500., 195.) + vec2(e.x * cos(a) - e.y * sin(a), e.x * sin(a) + e.y * cos(a));
    s = mix(p - d, estrela, smoothstep(.775, .825, q));
    d = vec2(0.);
  }
  if (modo == ${MODO.planta}.) {
    float q = clamp((caixa.w - p.y) / T.y, 0., 1.), r = rajada(p.x);
    d.x = amp * pow(q, 1.45) * (.55 * sin(t * 1.3 + fase) + .22 * sin(t * 2.6 + fase * 2. + q * 2.5) + (r - .35) * .95) * vento;
    d.y = abs(d.x) * .16 * q;
    d += vec2(onda(p * 1.5 + fase), onda(p.yx * 1.6)) * 3. * q * (.4 + r) * vento;
  }
  if (modo == ${MODO.nuvem}.) d = vec2(onda(p * .32 + fase * 30.), onda(p.yx * .30 + fase * 50.)) * 3.2;
  if (modo == ${MODO.lenco}.) {
    float k = clamp((1324. + no.x - p.x) / 54., 0., 1.), f = p.y - no.y > 691. ? 1.3 : 0.;
    d = no + pow(k, 1.35) * vec2(2.2 * sin(t * 2.6 + f * 2.), 7. * sin(t * 3.7 - k * 1.9 + f) + 2.5 * sin(t * 1.6 + f)) * vento;
  }
  vec2 uv = (s - d - caixa.xy) / T;
  // quem encosta na borda da tela se espelha para nao abrir um vao ao balancar
  if (espelho > 0. && uv.x > 1.) uv.x = 2. - uv.x;
  if (espelho < 0. && uv.x < 0.) uv.x = -uv.x;
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) discard;
  if (quadro.z < 0.) uv.x = 1. - uv.x;
  uv = quadro.xy + uv * vec2(abs(quadro.z), quadro.w);
  vec4 c = texture2D(img, uv);
  if (modo == ${MODO.nuvem}. && p.y > 0.) c *= 1. - texture2D(mapa, p / vec2(${LARGURA}., ${ALTURA}.)).g;
  if (modo == ${MODO.bicho}.) c.rgb = mix(c.rgb, tinta.rgb * c.a, tinta.a);
  // a base cortada da planta some no chao quando ha chao abaixo dela
  c *= 1. - enraiza * smoothstep(caixa.w - 38., caixa.w - 2., p.y);
  gl_FragColor = c * opacidade;
}`

/**
 * Capivara grande e carrinho. O corpo só inclina e respira como peça inteira
 * (sem ondas, que deformavam as costas). Canais de `pesos`: R carrinho, G cabeça.
 */
export const FRAGMENTO_MASCOTES = `${COMUM}
uniform sampler2D pesos;
uniform vec2 no, cabeca;
uniform float giroCarrinho, respira, giroCabeca, orelha;
vec2 gira(vec2 c, float a) { return a * vec2(-(p.y - c.y), p.x - c.x); }
float elipse(vec2 c, vec2 r) { return 1. - smoothstep(.5, 1., length((p - c) / r)); }
void main() {
  vec2 T = caixa.zw - caixa.xy;
  vec3 w = texture2D(pesos, (p - caixa.xy) / T).rgb;
  float h = clamp((893. - p.y) / 300., 0., 1.05);
  vec2 d = (1. - w.r) * vec2(no.x * .8, -respira) * h
    + w.r * (no + gira(vec2(1611., 865.), giroCarrinho) * smoothstep(900., 845., p.y))
    + w.g * (cabeca + gira(vec2(1372., 705.), giroCabeca));
  d += elipse(vec2(1360., 612.), vec2(27., 30.)) * gira(vec2(1369., 636.), orelha);
  vec2 uv = (p - d - caixa.xy) / T;
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) discard;
  gl_FragColor = texture2D(img, uv);
}`

/** Pontos: `a` = x, y, tamanho; `b` = cor e opacidade; `e` = forma e giro. */
export const VERTICE_PONTO = `
attribute vec4 a;
attribute vec4 b;
attribute vec2 e;
uniform vec4 vista;
uniform float escala;
varying vec4 cor;
varying vec2 f;
void main() {
  cor = b;
  f = e;
  float x = a.x, y = a.y;
  gl_Position = vec4(${NA_TELA}, 0., 1.);
  gl_PointSize = max(1., a.z * escala);
}`

export const FORMA = { brilho: 0, estrela: 1, petala: 2, vagalume: 3 } as const

export const FRAGMENTO_PONTO = `
precision highp float;
varying vec4 cor;
varying vec2 f;
void main() {
  vec2 q = (gl_PointCoord - .5) * 2.;
  float c = cos(f.y), s = sin(f.y), r = length(q);
  q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  float a = 0., soma = 1.;
  vec3 k = cor.rgb;
  if (f.x < ${FORMA.brilho}.5) {
    a = exp(-r * r * 4.5) * (1. - smoothstep(.75, 1., r));
  } else if (f.x < ${FORMA.estrela}.5) {
    a = smoothstep(1., .80, pow(abs(q.x), .58) + pow(abs(q.y), .58));
    soma = 0.;
  } else if (f.x < ${FORMA.petala}.5) {
    vec2 g = vec2(q.x / .92, (q.y + .18 * q.x * q.x) / .52);
    a = smoothstep(1., .86, length(g));
    k *= .86 + .2 * smoothstep(-.4, .5, q.y) + .10 * smoothstep(.12, .0, abs(q.y + .05));
    soma = 0.;
  } else {
    float n = smoothstep(.17, .09, r);
    a = max(n, exp(-r * r * 5.5) * .70 * (1. - smoothstep(.75, 1., r)));
    k = mix(k, vec3(1., .98, .70), n);
    soma = 1. - .75 * a;
  }
  a *= cor.a;
  gl_FragColor = vec4(k * a, a * (1. - soma));
}`
