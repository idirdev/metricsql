'use strict';

/**
 * @fileoverview Tests for metricsql.
 * @author idirdev
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MetricsQuery, Raw,
  count, sum, avg, min, max, percentile,
  dateRound, dateTrunc, timeBucket,
} = require('../src/index.js');

test('select and from: basic query', () => {
  const sql = new MetricsQuery().select('id', 'name').from('users').build();
  assert.ok(sql.includes('SELECT id, name'));
  assert.ok(sql.includes('FROM users'));
});

test('select *: default when no cols specified', () => {
  const sql = new MetricsQuery().from('events').build();
  assert.ok(sql.includes('SELECT *'));
});

test('where: single condition', () => {
  const sql = new MetricsQuery().select('id').from('users').where('id > 5').build();
  assert.ok(sql.includes('WHERE id > 5'));
});

test('andWhere / orWhere: multiple conditions', () => {
  const sql = new MetricsQuery()
    .select('id')
    .from('events')
    .where('user_id = $1', [42])
    .orWhere('admin = true')
    .build();
  assert.ok(sql.includes('WHERE user_id = $1'));
  assert.ok(sql.includes('OR admin = true'));
});

test('buildWithParams: returns sql and params', () => {
  const result = new MetricsQuery()
    .select('id')
    .from('events')
    .where('created_at > $1', ['2024-01-01'])
    .where('status = $2', ['active'])
    .buildWithParams();
  assert.ok(result.sql.includes('SELECT id'));
  assert.deepEqual(result.params, ['2024-01-01', 'active']);
});

test('groupBy: generates GROUP BY clause', () => {
  const sql = new MetricsQuery()
    .select('user_id', count())
    .from('events')
    .groupBy('user_id')
    .build();
  assert.ok(sql.includes('GROUP BY user_id'));
});

test('orderBy: ASC and DESC', () => {
  const sql = new MetricsQuery()
    .select('id')
    .from('users')
    .orderBy('created_at', 'DESC')
    .build();
  assert.ok(sql.includes('ORDER BY created_at DESC'));
});

test('having: generates HAVING clause', () => {
  const sql = new MetricsQuery()
    .select('user_id', count())
    .from('events')
    .groupBy('user_id')
    .having('COUNT(*) > 10')
    .build();
  assert.ok(sql.includes('HAVING COUNT(*) > 10'));
});

test('limit and offset', () => {
  const sql = new MetricsQuery().select('id').from('users').limit(10).offset(20).build();
  assert.ok(sql.includes('LIMIT 10'));
  assert.ok(sql.includes('OFFSET 20'));
});

test('aggregations: count, sum, avg, min, max', () => {
  const q = new MetricsQuery()
    .select(count('id'), sum('amount'), avg('score'), min('price'), max('views'))
    .from('data')
    .build();
  assert.ok(q.includes('COUNT(id)'));
  assert.ok(q.includes('SUM(amount)'));
  assert.ok(q.includes('AVG(score)'));
  assert.ok(q.includes('MIN(price)'));
  assert.ok(q.includes('MAX(views)'));
});

test('percentile: generates PERCENTILE_CONT expression', () => {
  const expr = percentile('response_time', 0.95);
  assert.ok(expr.__raw.includes('PERCENTILE_CONT(0.95)'));
  assert.ok(expr.__raw.includes('response_time'));
});

test('dateRound and dateTrunc: return raw expressions', () => {
  const r = dateRound('ts', 'hour');
  assert.ok(r.__raw.includes('DATE_TRUNC'));
  const t = dateTrunc('ts', 'day');
  assert.ok(t.__raw.includes('DATE_TRUNC'));
  assert.ok(t.__raw.includes('day'));
});

test('timeBucket: returns raw time_bucket expression', () => {
  const tb = timeBucket('created_at', '1 hour');
  assert.ok(tb.__raw.includes('time_bucket'));
  assert.ok(tb.__raw.includes('1 hour'));
  assert.ok(tb.__raw.includes('created_at'));
});

test('toSubquery: wraps query as subquery', () => {
  const inner = new MetricsQuery().select('id').from('users');
  const sub = inner.toSubquery('u');
  assert.ok(sub.__raw.includes('SELECT id'));
  assert.ok(sub.__raw.includes('FROM users'));
  assert.ok(sub.__raw.includes('AS u'));
});

test('clone: independent copy', () => {
  const original = new MetricsQuery().select('id').from('users').limit(10);
  const cloned = original.clone();
  cloned.limit(999).select('name');
  const origSql = original.build();
  const cloneSql = cloned.build();
  assert.ok(origSql.includes('LIMIT 10'));
  assert.ok(cloneSql.includes('LIMIT 999'));
  assert.ok(!origSql.includes('name'));
});

test('Raw: passes expression through unmodified', () => {
  const expr = Raw('NOW()');
  assert.equal(expr.__raw, 'NOW()');
  const q = new MetricsQuery().select(expr).from('t').build();
  assert.ok(q.includes('NOW()'));
});
