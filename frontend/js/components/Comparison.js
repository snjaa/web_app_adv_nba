import { LoadingIndicator } from './LoadingIndicator.js';
import { h, useState, useMemo } from '../core/runtime.js';
import { PlayerSearch } from './PlayerSearch.js';
import { Card } from './ui.js';
import { comparisonGroups, summarize } from '../../pages/data-explorer/comparison-model.js';

function SideSelector({ side, options, other, onSelect, index, kind }) {
  const logo = useMemo(() => side.logo(), [side.id]);
  return h(
    'div',
    { className: 'hc-side' },
    h(
      'div',
      { key: side.id, className: 'hc-identity' },
      side.onOpen
        ? h(
            'button',
            {
              type: 'button',
              className: 'hc-portrait',
              onClick: side.onOpen,
              'aria-label': 'View ' + side.name + ' profile',
            },
            logo
          )
        : logo,
      kind === 'player'
        ? h(PlayerSearch, { side, options, other, index, onSelect })
        : h(
            'div',
            { className: 'hc-select' },
            h('span', null, side.name),
            h(
              'select',
              {
                'aria-label': 'Select ' + kind + ' ' + (index ? 'B' : 'A'),
                value: side.id,
                onChange: (e) => {
                  if (e.target.value === other) e.target.value = side.id;
                  else onSelect(index, e.target.value);
                },
              },
              options.map((option) =>
                h(
                  'option',
                  { key: option.id, value: option.id, disabled: option.id === other },
                  option.name
                )
              )
            )
          ),
      h(
        'div',
        { className: 'hc-record' },
        h('b', null, side.club || side.alias),
        side.record && h('span', null, side.record)
      )
    )
  );
}

export function MatchupHeader({ sides, options, season, onSelect, onSwap, kind }) {
  const selector = (index) =>
    h(SideSelector, {
      side: sides[index],
      other: sides[1 - index].id,
      index,
      options,
      onSelect,
      kind,
    });
  return h(
    'div',
    { className: 'hc-header' },
    selector(0),
    h(
      'div',
      { className: 'hc-center' },
      h('strong', null, 'VS'),
      h('span', null, season),
      h(
        'button',
        {
          type: 'button',
          className: 'hc-swap',
          'aria-label': 'Swap ' + kind + 's',
          title: 'Swap ' + kind + 's',
          onClick: (e) => {
            if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
              e.currentTarget.animate(
                [{ transform: 'rotate(0)' }, { transform: 'rotate(180deg)' }],
                { duration: 280, easing: 'ease-out' }
              );
            onSwap();
          },
        },
        '⇄'
      )
    ),
    selector(1)
  );
}

export function ComparisonSummary({ sides, summary }) {
  const { leads, ties, count } = summary;
  if (!count) return null;
  const score = (i) => h('div', null, h('span', null, sides[i].alias), h('strong', null, leads[i]));
  return h(
    'div',
    { className: 'hc-summary', 'aria-live': 'polite' },
    h(
      'div',
      { className: 'hc-counts' },
      score(0),
      h(
        'span',
        null,
        'Categories led · ' + count + ' compared' + (ties ? ' · ' + ties + ' tied' : '')
      ),
      score(1)
    ),
    h(
      'div',
      { className: 'hc-segments', 'aria-hidden': true },
      Array.from({ length: count }, (_, i) =>
        h('i', { className: i < leads[0] ? 'hc-a' : i >= count - leads[1] ? 'hc-b' : 'hc-tie' })
      )
    )
  );
}

export function ComparisonTabs({ tabs, active, onChange }) {
  return h(
    'div',
    { className: 'hc-tabs', role: 'tablist', 'aria-label': 'Statistic categories' },
    tabs.map((tab) =>
      h(
        'button',
        {
          key: tab,
          type: 'button',
          role: 'tab',
          'aria-selected': active === tab,
          tabIndex: active === tab ? 0 : -1,
          onClick: () => onChange(tab),
          onKeyDown: (e) => {
            const index = tabs.indexOf(tab);
            const next = {
              ArrowRight: (index + 1) % tabs.length,
              ArrowLeft: (index + tabs.length - 1) % tabs.length,
              Home: 0,
              End: tabs.length - 1,
            }[e.key];
            if (next === undefined) return;
            e.preventDefault();
            e.currentTarget.parentElement.children[next].focus();
            onChange(tabs[next]);
          },
        },
        tab
      )
    )
  );
}

function StatisticTooltip({ row }) {
  const direction =
    row.key === 'pace'
      ? 'Neither pace is inherently better.'
      : row.lower
        ? 'Lower is better.'
        : 'Higher is better.';
  const text = row.help + ' ' + direction;
  return h(
    'span',
    { className: 'hc-info' },
    h(
      'button',
      {
        type: 'button',
        'aria-label': row.label + '. ' + text,
        onClick: (e) => e.currentTarget.focus(),
        onKeyDown: (e) => {
          if (e.key === 'Escape') e.currentTarget.blur();
        },
      },
      'i'
    ),
    h('span', { role: 'tooltip' }, text)
  );
}

export function ComparisonMetric({ row, sides }) {
  const value = (i) =>
    h(
      'span',
      { className: 'hc-number' + (row.winner === i ? ' hc-best' : '') },
      row.values[i] === null ? '—' : row.values[i].toFixed(1) + (row.percent ? '%' : '')
    );
  const bar = (i) =>
    h(
      'div',
      { className: 'hc-track ' + (i ? 'hc-b' : 'hc-a'), 'aria-hidden': true },
      h('i', { style: { width: row.widths[i] + '%' } })
    );
  let gap = 'Unavailable';
  if (row.diff === 0) gap = 'Even';
  else if (row.diff !== null) {
    const lead = row.winner === null ? 'Gap' : sides[row.winner].alias;
    gap =
      lead +
      ' ' +
      (row.winner === null ? '' : row.lower ? '−' : '+') +
      row.diff.toFixed(1) +
      (row.percent ? ' pp' : '');
  }
  return h(
    'div',
    { className: 'hc-row' },
    value(0),
    bar(0),
    h(
      'div',
      { className: 'hc-label' },
      h('div', null, row.label, h(StatisticTooltip, { row })),
      h('small', null, gap)
    ),
    bar(1),
    value(1)
  );
}

export function ComparisonInsights({ insights, sides }) {
  if (!insights.length) return null;
  return h(
    'section',
    { className: 'hc-notes' },
    h('h4', null, 'Key insights'),
    h(
      'ul',
      null,
      insights.map((row) => {
        const team = sides[row.winner].shortName;
        const gap = row.diff.toFixed(1);
        let text;
        if (row.percent)
          text =
            team +
            ' leads in ' +
            row.label.replace(' %', ' percentage').toLowerCase() +
            ' by ' +
            gap +
            ' percentage points.';
        else if (row.key.endsWith('_rating'))
          text =
            team +
            ' has a ' +
            gap +
            '-point ' +
            (row.lower ? 'lower ' : 'higher ') +
            row.label.toLowerCase() +
            '.';
        else if (row.key === 'allowed') text = team + ' allows ' + gap + ' fewer points per game.';
        else
          text =
            team +
            (row.lower ? ' commits ' : ' averages ') +
            gap +
            (row.lower ? ' fewer ' : ' more ') +
            row.label.toLowerCase() +
            ' per game.';
        return h('li', { className: row.winner ? 'hc-b' : 'hc-a' }, text);
      })
    )
  );
}

function HeadToHeadHistory({ meetings, sides }) {
  if (!meetings.length) return null;
  return h(
    'section',
    { className: 'hc-history' },
    h('h4', null, 'Head-to-head this season'),
    meetings.map(({ scheduled, scores }) =>
      h(
        'div',
        null,
        h(
          'time',
          { dateTime: scheduled },
          new Date(scheduled).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })
        ),
        sides.map((side, i) =>
          h(
            'span',
            { className: scores[i] > scores[1 - i] ? 'hc-best' : '' },
            side.logo(),
            side.alias,
            ' ',
            scores[i]
          )
        )
      )
    )
  );
}

export function Comparison({
  sides,
  options,
  season,
  onSelect,
  onSwap,
  meetings = [],
  status,
  loading,
  kind = 'team',
}) {
  const [tab, setTab] = useState('Overview');
  const groups = comparisonGroups(sides[0].values, sides[1].values, kind);
  const tabs = Object.keys(groups);
  const active = groups[tab] ? tab : tabs[0];
  const rows = groups[active] || [];
  const summary = summarize(rows);
  const matchup = sides.map((s) => s.id).join('-');
  return h(
    Card,
    {
      className: 'hc',
      role: 'region',
      'aria-busy': !!loading,
      'aria-label': 'Compare ' + kind + 's',
      style: { '--left': sides[0].color, '--right': sides[1].color },
    },
    h(MatchupHeader, { sides, options, season, onSelect, onSwap, kind }),
    loading && h(LoadingIndicator, { message: loading }),
    status && h('p', { className: 'hc-status', role: 'status' }, status),
    rows.length
      ? h(
          'div',
          { className: 'hc-body', key: 'body' },
          h(ComparisonSummary, { sides, summary }),
          h(ComparisonTabs, { tabs, active, onChange: setTab }),
          h(
            'div',
            { role: 'tabpanel', 'aria-label': active, key: matchup + active },
            rows.map((row) => h(ComparisonMetric, { key: row.key, row, sides }))
          ),
          h(ComparisonInsights, { insights: summary.insights, sides })
        )
      : !status &&
          !loading &&
          h('p', { className: 'hc-status' }, 'No statistics available for this selection.'),
    h(HeadToHeadHistory, { meetings, sides })
  );
}
