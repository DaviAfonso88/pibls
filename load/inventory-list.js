// Lista do almoxarifado com volume (spec 002, T100, SC-006).
//
// Critério: com 2.000 itens e 50.000 movimentações, p95 <= 1 s na lista, na busca, nos filtros e no filtro "abaixo do
// mínimo". Os dados vêm de `load/inventory-seed.php`, num banco descartável (as instruções estão no topo dele).
//
// Uso local (k6 instalado, ou a imagem grafana/k6 na rede do Compose):
//   k6 run -e BASE_URL=http://localhost:8081 -e PASSWORD=<TEST_USERS_PASSWORD> load/inventory-list.js
//
// Variáveis:
//   BASE_URL   endereço do app (precisa estar em SANCTUM_STATEFUL_DOMAINS; padrão http://localhost:8080)
//   EMAIL      usuário com estoque.read (padrão consulta-estoque@pibls.test)
//   PASSWORD   senha dele (obrigatória; só usuários de teste, nunca de produção)
//   DURATION   duração da medição (padrão 2m)
//
// O ritmo é de 100 requisições por minuto, abaixo do limite `admin` (120 por minuto por usuário): o que se mede é o tempo
// de resposta com o volume, não a vazão.
import http from 'k6/http';
import exec from 'k6/execution';
import { check, fail } from 'k6';

const BASE_URL = (__ENV.BASE_URL || 'http://localhost:8080').replace(/\/$/, '');
const EMAIL = __ENV.EMAIL || 'consulta-estoque@pibls.test';
const PASSWORD = __ENV.PASSWORD;
const P95_LIMIT_MS = 1000;

if (!PASSWORD) {
  fail('Informe -e PASSWORD=<senha do usuário de teste>.');
}

const SEARCHES = ['papel', 'copo plastico', 'agua', 'cadeira', 'sofa', 'detergente', 'zzz'];
const QUERIES = {
  lista: (n) => `?page=${(n % 40) + 1}`,
  busca: (n) => `?q=${encodeURIComponent(SEARCHES[n % SEARCHES.length])}`,
  filtros: (n) =>
    n % 2 === 0
      ? '?category=MOBILIARIO&kind=PATRIMONIO&status=all'
      : `?location=${encodeURIComponent('Despensa da cozinha')}&page=2`,
  abaixo_do_minimo: (n) => `?below_minimum=1&page=${(n % 5) + 1}`,
};
const KINDS = Object.keys(QUERIES);

const thresholds = { http_req_failed: ['rate==0'], checks: ['rate==1'] };
for (const kind of KINDS) {
  thresholds[`http_req_duration{consulta:${kind}}`] = [`p(95)<${P95_LIMIT_MS}`];
}

export const options = {
  scenarios: {
    medicao: {
      executor: 'constant-arrival-rate',
      rate: 100,
      timeUnit: '1m',
      duration: __ENV.DURATION || '2m',
      preAllocatedVUs: 1,
      maxVUs: 4,
    },
  },
  thresholds,
  // A sessão do painel vive nos cookies: sem isto o k6 os descarta a cada iteração
  noCookiesReset: true,
  summaryTrendStats: ['avg', 'min', 'med', 'p(95)', 'max', 'count'],
};

const headers = { Accept: 'application/json', Origin: BASE_URL, Referer: `${BASE_URL}/` };

let signedIn = false;

function signIn() {
  http.get(`${BASE_URL}/sanctum/csrf-cookie`, { headers });
  const cookies = http.cookieJar().cookiesForURL(`${BASE_URL}/`);
  const token = cookies['XSRF-TOKEN'] && cookies['XSRF-TOKEN'][0];
  const response = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({ email: EMAIL, password: PASSWORD }), {
    headers: { ...headers, 'Content-Type': 'application/json', 'X-XSRF-TOKEN': decodeURIComponent(token || '') },
  });
  if (response.status !== 200) {
    exec.test.abort(`A entrada respondeu ${response.status}. Confira EMAIL, PASSWORD e SANCTUM_STATEFUL_DOMAINS.`);
  }
  signedIn = true;
}

export default function () {
  if (!signedIn) {
    signIn();
  }

  const n = exec.scenario.iterationInTest;
  const kind = KINDS[n % KINDS.length];
  const turn = Math.floor(n / KINDS.length);

  const response = http.get(`${BASE_URL}/api/admin/inventory/items${QUERIES[kind](turn)}`, {
    headers,
    tags: { consulta: kind, name: `GET /api/admin/inventory/items (${kind})` },
  });

  check(response, {
    'respondeu 200': (r) => r.status === 200,
    'trouxe a lista': (r) => Array.isArray(r.json('data')),
  });
}
