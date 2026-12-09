import { h } from '../core/runtime.js';
export function Button({ children, variant = 'secondary', className = '', ...props }) {
  return h(
    'button',
    {
      type: 'button',
      ...props,
      className: `${variant === 'primary' ? 'primary' : 'pillbtn'} ${className}`.trim(),
    },
    ...children
  );
}
export function Card({ title, children = [], className = '', ...props }) {
  return h(
    'div',
    { ...props, className: `card api-card ${className}`.trim() },
    title && h('h3', null, title),
    ...children
  );
}
export function Badge({ children, tone = 'neutral' }) {
  return h('span', { className: `ui-badge ui-badge--${tone}` }, ...children);
}
export function EmptyState({ title, description, action, onAction }) {
  return h(
    'div',
    { className: 'ui-empty' },
    h('h3', null, title),
    h('p', null, description),
    action && h(Button, { onClick: onAction }, action)
  );
}
export function StatGrid({ items = [], className = 'api-stat-grid' }) {
  return h(
    'div',
    { className },
    ...items.map(({ key, label, value, action }) => {
      const stat = h('strong', null, value ?? '—');
      return h(
        'div',
        { key: key || label },
        h('small', null, label),
        action ? h('div', { className: 'api-stat-value' }, stat, action) : stat
      );
    })
  );
}
export function DataTable({ headers = [], rows = [] }) {
  return h(
    'div',
    { className: 'api-table-scroll' },
    h(
      'table',
      { className: 'standtable' },
      h(
        'thead',
        null,
        h('tr', null, ...headers.map((header, i) => h('th', { key: i, scope: 'col' }, header)))
      ),
      h(
        'tbody',
        null,
        ...rows.map((row, i) =>
          h('tr', { key: i }, ...row.map((value, j) => h('td', { key: j }, value ?? '—')))
        )
      )
    )
  );
}
export function Field({ label, id, children = [], hint }) {
  return h(
    'label',
    { className: 'ui-field', htmlFor: id },
    h('span', null, label),
    ...children,
    hint && h('small', null, hint)
  );
}
export function Tabs({ items, value, onChange, label = 'Options' }) {
  return h(
    'div',
    { className: 'ui-tabs', 'aria-label': label },
    ...items.map((item) =>
      h(
        Button,
        {
          key: item.value,
          'aria-pressed': value === item.value,
          onClick: () => onChange(item.value),
        },
        item.label
      )
    )
  );
}
