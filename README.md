# metricsql

> **[EN]** In-process metrics collection with counters, gauges, and histograms — export to JSON or Prometheus format without any external monitoring infrastructure.
> **[FR]** Collecte de métriques en mémoire avec compteurs, jauges et histogrammes — exportez en JSON ou format Prometheus sans infrastructure de monitoring externe.

---

## Features / Fonctionnalités

**[EN]**
- Three metric types: `Counter` (monotonically increasing), `Gauge` (up/down), `Histogram` (value distribution)
- Label support on all metric types for multi-dimensional data
- Histogram percentiles: P50, P95, P99 computed on demand
- Central `Registry` to manage and enumerate all metrics
- Export to structured JSON for dashboards and logging
- Export to Prometheus text format for scraping by Prometheus/Grafana
- Zero dependencies — pure in-memory, no network calls

**[FR]**
- Trois types de métriques : `Counter` (croissant monotone), `Gauge` (hausse/baisse), `Histogram` (distribution de valeurs)
- Support des labels sur tous les types de métriques pour des données multi-dimensionnelles
- Percentiles d'histogramme : P50, P95, P99 calculés à la demande
- `Registry` central pour gérer et énumérer toutes les métriques
- Export en JSON structuré pour les tableaux de bord et le logging
- Export au format texte Prometheus pour le scraping par Prometheus/Grafana
- Aucune dépendance — purement en mémoire, pas d'appels réseau

---

## Installation

```bash
npm install @idirdev/metricsql
```

---

## API (Programmatic) / API (Programmation)

```js
const { Counter, Gauge, Histogram, Registry } = require('@idirdev/metricsql');

// ── Using a Registry (recommended) ─────────────────────────────────────────
// ── Utiliser un Registry (recommandé) ──────────────────────────────────────

const registry = new Registry();

// Counter: always goes up
// Counter : monte toujours
const reqCount = registry.counter('http_requests_total', 'Total HTTP requests');
reqCount.inc();                          // +1
reqCount.inc(5);                         // +5
reqCount.inc(1, { method: 'GET', status: '200' });  // with labels / avec labels

// Gauge: can go up or down
// Gauge : peut monter ou descendre
const activeConn = registry.gauge('active_connections', 'Open connections');
activeConn.set(42);
activeConn.inc();    // 43
activeConn.dec(3);   // 40
activeConn.set(0, { region: 'eu-west' });  // labeled / avec label

// Histogram: observe response times
// Histogram : observer les temps de réponse
const latency = registry.histogram('response_time_ms', 'Response latency', [10, 50, 100, 250, 500, 1000]);
latency.observe(143);
latency.observe(87);
latency.observe(512);

latency.percentile(50);  // => P50 value / valeur P50
latency.percentile(95);  // => P95 value / valeur P95
latency.percentile(99);  // => P99 value / valeur P99

// Retrieve a metric by name
// Récupérer une métrique par nom
registry.get('http_requests_total').get(); // => 6

// Export to JSON
// Exporter en JSON
console.log(registry.toJSON());
// {
//   http_requests_total: { type: 'counter', value: 6, labels: { '{"method":"GET","status":"200"}': 1 } },
//   active_connections:  { type: 'gauge', value: 40, labels: { ... } },
//   response_time_ms:    { type: 'histogram', count: 3, sum: 742, p50: 143, p95: 512, p99: 512 }
// }

// Export to Prometheus text format
// Exporter au format texte Prometheus
console.log(registry.toPrometheus());
// # HELP http_requests_total Total HTTP requests
// # TYPE http_requests_total counter
// http_requests_total 6
// http_requests_total{method="GET",status="200"} 1
// # HELP response_time_ms Response latency
// # TYPE response_time_ms histogram
// response_time_ms_count 3
// response_time_ms_sum 742

// ── Express endpoint for Prometheus scraping ────────────────────────────────
// ── Endpoint Express pour le scraping Prometheus ────────────────────────────

// app.get('/metrics', (req, res) => {
//   res.set('Content-Type', 'text/plain');
//   res.send(registry.toPrometheus());
// });

// ── Standalone metric instances ─────────────────────────────────────────────
// ── Instances de métriques autonomes ────────────────────────────────────────

const errors = new Counter('errors_total', 'Error count');
errors.inc();
errors.get(); // => 1
errors.reset();

const cpuUsage = new Gauge('cpu_percent');
cpuUsage.set(73.2);

const hist = new Histogram('db_query_ms', 'DB query time', [5, 10, 25, 50, 100]);
hist.observe(12);
hist.observe(38);
hist.percentile(50); // => 25 (nearest bucket)
```

---

## License

MIT © idirdev
