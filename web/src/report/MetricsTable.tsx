import { METRIC_TARGETS } from '@lp/shared';
import type { ComputedMetrics } from '@lp/shared';
import { formatMetric, metricStatus } from './format';
import { DIMENSION_LABELS, METRIC_GROUPS, METRIC_LABELS } from './labels';
import styles from './ReportPage.module.css';

export function MetricsTable({ metrics }: { metrics: ComputedMetrics }) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Metric</th>
          <th scope="col">Value</th>
          <th scope="col">Status</th>
        </tr>
      </thead>
      {METRIC_GROUPS.map((group) => (
        <tbody key={group.dimension}>
          <tr>
            <th scope="rowgroup" colSpan={3} className={styles.groupHeading}>
              {DIMENSION_LABELS[group.dimension]}
            </th>
          </tr>
          {group.keys.map((key) => {
            const value = metrics[key];
            const status = metricStatus(key, value);
            const target = METRIC_TARGETS[key];
            return (
              <tr key={key}>
                <th scope="row" className={styles.rowLabel}>
                  {METRIC_LABELS[key]}
                  {key === 'promptCount' && <span className={styles.muted}> (informational, not scored)</span>}
                </th>
                <td>{formatMetric(key, value)}</td>
                <td>
                  {status !== 'none' && (
                    <span
                      className={
                        status === 'ok' ? `chip chip-success ${styles.statusOk}` : `chip chip-danger ${styles.statusFlag}`
                      }
                      data-status={status}
                      title={target?.label}
                    >
                      {status === 'ok' ? 'OK' : 'Flag'}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      ))}
    </table>
  );
}
