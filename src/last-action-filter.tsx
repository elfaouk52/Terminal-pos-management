import { useId } from 'react';
import { t } from './i18n';
import { actionDateRange, type ActionPeriod } from './last-action-date';

export type ActionDateFilter = { period: ActionPeriod; from: string; to: string };
export const noActionDateFilter: ActionDateFilter = { period: 'all', from: '', to: '' };

export default function LastActionFilter({ value, onChange, label='Last action date' }: {
  value: ActionDateFilter;
  onChange: (next: ActionDateFilter) => void;
  label?: string;
}) {
  const id = useId();
  const invalid = !!(value.from && value.to) && !actionDateRange('custom', value.from, value.to, 0);

  return <div className="toolbar action-date-filter" role="group" aria-label={t(label)}>
    <label htmlFor={id}>{t(label)}
      <select id={id} value={value.period} onChange={event => onChange({
        ...value, period: event.target.value as ActionPeriod
      })}>
        <option value="all">{t('All dates')}</option>
        <option value="day">{t('Last day')}</option>
        <option value="week">{t('Last week')}</option>
        <option value="month">{t('Last month')}</option>
        <option value="custom">{t('Custom date range')}</option>
      </select>
    </label>
    {value.period === 'custom' && <div className="custom-date-range">
      <label htmlFor={id + '-from'}>{t('From date and time')}
        <input id={id + '-from'} type="datetime-local" dir="ltr" value={value.from}
          onChange={event => onChange({ ...value, from: event.target.value })} />
      </label>
      <label htmlFor={id + '-to'}>{t('To date and time')}
        <input id={id + '-to'} type="datetime-local" dir="ltr" value={value.to}
          aria-invalid={invalid || undefined} aria-describedby={invalid ? id + '-error' : undefined}
          onChange={event => onChange({ ...value, to: event.target.value })} />
      </label>
      <small>{t('Riyadh time')}</small>
      {invalid && <span id={id + '-error'} className="error" role="alert">{t('The end date must be on or after the start date.')}</span>}
    </div>}
  </div>;
}
