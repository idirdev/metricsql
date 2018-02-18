'use strict';

/**
 * @fileoverview Programmatic SQL query builder for metrics and analytics.
 * @module metricsql
 * @author idirdev
 */

/**
 * Wraps a raw SQL expression to prevent escaping or quoting.
 * @param {string} expr - Raw SQL expression string.
 * @returns {{ __raw: string }} Raw expression wrapper object.
 */
function Raw(expr) {
  return { __raw: expr };
}

/**
 * Checks if a value is a Raw expression wrapper.
 * @param {*} val - Value to check.
 * @returns {boolean}
 */
function isRaw(val) {
  return val !== null && typeof val === 'object' && '__raw' in val;
}

/**
 * Resolves a value to a SQL string, handling Raw expressions.
 * @param {string|Raw} val - Column name or raw expression.
 * @returns {string}
 */
function resolve(val) {
  return isRaw(val) ? val.__raw : val;
}

/**
 * Fluent SQL query builder for analytics and metrics use cases.
 * Supports aggregations, time functions, parameterized queries,
 * and PostgreSQL-style positional parameters.
 *
 * @example
 * const q = new MetricsQuery()
 *   .select('user_id', count('events'))
 *   .from('events')
 *   .where('created_at > $1', ['2024-01-01'])
 *   .groupBy('user_id')
 *   .orderBy('count', 'DESC')
 *   .limit(100)
 *   .build();
 */
class MetricsQuery {
  constructor() {
    /** @private */
    this._select = [];
    /** @private */
    this._from = null;
    /** @private */
    this._joins = [];
    /** @private */
    this._wheres = [];
    /** @private */
    this._groupBy = [];
    /** @private */
    this._orderBy = [];
    /** @private */
    this._having = null;
    /** @private */
    this._limit = null;
    /** @private */
    this._offset = null;
    /** @private */
    this._params = [];
  }

  /**
   * Specify columns to select.
   * @param {...(string|{ __raw: string })} cols - Column names or raw expressions.
   * @returns {MetricsQuery} this
   */
  select(...cols) {
    this._select.push(...cols.map(resolve));
    return this;
  }

  /**
   * Specify the FROM table or subquery.
   * @param {string|{ __raw: string }} table - Table name or raw expression.
   * @returns {MetricsQuery} this
   */
  from(table) {
    this._from = resolve(table);
    return this;
  }

  /**
   * Add a WHERE condition (AND-joined with existing conditions).
   * @param {string} condition - SQL condition string.
   * @param {Array} [params] - Positional parameter values for this condition.
   * @returns {MetricsQuery} this
   */
  where(condition, params = []) {
    this._wheres.push({ condition, logic: 'AND' });
    this._params.push(...params);
    return this;
  }

  /**
   * Add an AND WHERE condition.
   * @param {string} condition - SQL condition string.
   * @param {Array} [params] - Positional parameter values.
   * @returns {MetricsQuery} this
   */
  andWhere(condition, params = []) {
    return this.where(condition, params);
  }

  /**
   * Add an OR WHERE condition.
   * @param {string} condition - SQL condition string.
   * @param {Array} [params] - Positional parameter values.
   * @returns {MetricsQuery} this
   */
  orWhere(condition, params = []) {
    this._wheres.push({ condition, logic: 'OR' });
    this._params.push(...params);
    return this;
  }

  /**
   * Specify GROUP BY columns.
   * @param {...string} cols - Column names.
   * @returns {MetricsQuery} this
   */
  groupBy(...cols) {
    this._groupBy.push(...cols);
    return this;
  }

  /**
   * Specify ORDER BY column.
   * @param {string} col - Column name.
   * @param {'ASC'|'DESC'} [dir='ASC'] - Sort direction.
   * @returns {MetricsQuery} this
   */
  orderBy(col, dir = 'ASC') {
    const direction = dir.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
    this._orderBy.push(col + ' ' + direction);
    return this;
  }

  /**
   * Add a HAVING clause.
   * @param {string} condition - HAVING condition.
   * @returns {MetricsQuery} this
   */
  having(condition) {
    this._having = condition;
    return this;
  }

  /**
   * Set LIMIT.
   * @param {number} n - Row limit.
   * @returns {MetricsQuery} this
   */
  limit(n) {
    this._limit = n;
    return this;
  }

  /**
   * Set OFFSET.
   * @param {number} n - Row offset.
   * @returns {MetricsQuery} this
   */
  offset(n) {
    this._offset = n;
    return this;
  }

  /**
   * Build the WHERE clause string.
   * @private
   * @returns {string}
   */
  _buildWhere() {
    if (this._wheres.length === 0) return '';
    let clause = 'WHERE ' + this._wheres[0].condition;
    for (let i = 1; i < this._wheres.length; i++) {
      clause += ' ' + this._wheres[i].logic + ' ' + this._wheres[i].condition;
    }
    return clause;
  }

  /**
   * Build the complete SQL query string.
   * @returns {string} SQL query string.
   */
  build() {
    const parts = [];
    const cols = this._select.length > 0 ? this._select.join(', ') : '*';
    parts.push('SELECT ' + cols);
    if (this._from) parts.push('FROM ' + this._from);
    for (const j of this._joins) parts.push(j);
    const where = this._buildWhere();
    if (where) parts.push(where);
    if (this._groupBy.length > 0) parts.push('GROUP BY ' + this._groupBy.join(', '));
    if (this._having) parts.push('HAVING ' + this._having);
    if (this._orderBy.length > 0) parts.push('ORDER BY ' + this._orderBy.join(', '));
    if (this._limit !== null) parts.push('LIMIT ' + this._limit);
    if (this._offset !== null) parts.push('OFFSET ' + this._offset);
    return parts.join('\n');
  }

  /**
   * Build query and return it together with collected parameters.
   * @returns {{ sql: string, params: Array }} SQL and parameter array.
   */
  buildWithParams() {
    return { sql: this.build(), params: [...this._params] };
  }

  /**
   * Wrap this query as a subquery with an alias.
   * @param {string} alias - Subquery alias name.
   * @returns {{ __raw: string }} Raw SQL expression usable in another query's from().
   */
  toSubquery(alias) {
    return Raw('(' + this.build() + ') AS ' + alias);
  }

  /**
   * Create a deep clone of this query.
   * @returns {MetricsQuery} Cloned query builder.
   */
  clone() {
    const q = new MetricsQuery();
    q._select = [...this._select];
    q._from = this._from;
    q._joins = [...this._joins];
    q._wheres = this._wheres.map(w => ({ ...w }));
    q._groupBy = [...this._groupBy];
    q._orderBy = [...this._orderBy];
    q._having = this._having;
    q._limit = this._limit;
    q._offset = this._offset;
    q._params = [...this._params];
    return q;
  }
}

/**
 * Aggregation: COUNT(col) or COUNT(*).
 * @param {string} [col='*'] - Column name.
 * @returns {{ __raw: string }}
 */
function count(col) { return Raw('COUNT(' + (col || '*') + ')'); }

/**
 * Aggregation: SUM(col).
 * @param {string} col - Column name.
 * @returns {{ __raw: string }}
 */
function sum(col) { return Raw('SUM(' + col + ')'); }

/**
 * Aggregation: AVG(col).
 * @param {string} col - Column name.
 * @returns {{ __raw: string }}
 */
function avg(col) { return Raw('AVG(' + col + ')'); }

/**
 * Aggregation: MIN(col).
 * @param {string} col - Column name.
 * @returns {{ __raw: string }}
 */
function min(col) { return Raw('MIN(' + col + ')'); }

/**
 * Aggregation: MAX(col).
 * @param {string} col - Column name.
 * @returns {{ __raw: string }}
 */
function max(col) { return Raw('MAX(' + col + ')'); }

/**
 * Aggregation: PERCENTILE_CONT(p) WITHIN GROUP (ORDER BY col).
 * @param {string} col - Column to compute percentile on.
 * @param {number} p - Percentile fraction (0.0 to 1.0).
 * @returns {{ __raw: string }}
 */
function percentile(col, p) {
  return Raw('PERCENTILE_CONT(' + p + ') WITHIN GROUP (ORDER BY ' + col + ')');
}

/**
 * Time function: round a timestamp column to the nearest interval.
 * @param {string} col - Timestamp column name.
 * @param {string} interval - Interval string (e.g. '1 hour', '15 minutes').
 * @returns {{ __raw: string }}
 */
function dateRound(col, interval) {
  return Raw("DATE_TRUNC('" + interval + "', " + col + ")");
}

/**
 * Time function: truncate a timestamp to a calendar unit.
 * @param {string} col - Timestamp column name.
 * @param {string} unit - Unit: 'year', 'month', 'week', 'day', 'hour', 'minute'.
 * @returns {{ __raw: string }}
 */
function dateTrunc(col, unit) {
  return Raw("DATE_TRUNC('" + unit + "', " + col + ")");
}

/**
 * Time function: TimescaleDB-style time_bucket grouping.
 * @param {string} col - Timestamp column name.
 * @param {string} interval - Bucket interval (e.g. '1 hour').
 * @returns {{ __raw: string }}
 */
function timeBucket(col, interval) {
  return Raw("time_bucket('" + interval + "', " + col + ")");
}

module.exports = {
  MetricsQuery, Raw,
  count, sum, avg, min, max, percentile,
  dateRound, dateTrunc, timeBucket,
};
