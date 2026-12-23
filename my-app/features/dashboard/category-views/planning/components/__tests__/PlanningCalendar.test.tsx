import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { PlanningCalendar } from '../PlanningCalendar';

(globalThis as unknown as { React: typeof React }).React = React;

type Props = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- props capturadas do FullCalendar falso
const mocks = vi.hoisted(() => ({ props: null as unknown, language: 'pt' }));

vi.mock('next/dynamic', () => ({
  default: () => (props: unknown) => { mocks.props = props; return null; },
}));
vi.mock('next-i18next', () => ({
  useTranslation: () => ({ t: (_k: string, fallback: string) => fallback, i18n: { language: mocks.language } }),
}));

const onEventClick = vi.fn();
const onDateClick = vi.fn();
function calendar(): Props {
  render(
    <PlanningCalendar
      events={[]}
      onEventClick={onEventClick}
      onDateClick={onDateClick}
      records={[{ id: 'a', data: { status: 'Cancelled' } }]}
      tableData={{ schema: { fields: [] } } as never}
    />,
  );
  return mocks.props as Props;
}
const click = (viewType: string, target: HTMLElement) => ({
  dateStr: '2026-05-10',
  jsEvent: { target },
  view: { type: viewType, calendar: { changeView: vi.fn() } },
});

beforeEach(() => { cleanup(); vi.clearAllMocks(); mocks.language = 'pt'; });

describe('PlanningCalendar', () => {
  it('usa o idioma da interface no calendário e nos botões', () => {
    expect(calendar()).toMatchObject({ locale: 'pt-br', buttonText: { today: 'Hoje', month: 'Mês', week: 'Semana', day: 'Dia' } });
    mocks.language = 'es-AR';
    expect(calendar().locale).toBe('es');
    mocks.language = 'en';
    expect(calendar().locale).toBe('en-gb');
  });

  it('clicar num dia do mês abre o dia; no link "mais" não faz nada', () => {
    const props = calendar();
    const month = click('dayGridMonth', document.createElement('div'));
    props.dateClick(month);
    expect(month.view.calendar.changeView).toHaveBeenCalledWith('timeGridDay', '2026-05-10');
    expect(onDateClick).toHaveBeenCalledWith('2026-05-10', month.view);

    const week = click('timeGridWeek', document.createElement('div'));
    props.dateClick(week);
    expect(week.view.calendar.changeView).not.toHaveBeenCalled();

    onDateClick.mockClear();
    const more = document.createElement('a');
    more.className = 'fc-daygrid-more-link';
    props.dateClick(click('dayGridMonth', more));
    expect(onDateClick).not.toHaveBeenCalled();
  });

  it('clicar no evento devolve o id e o "mais" mostra a contagem', () => {
    const props = calendar();
    props.eventClick({ event: { id: 'a' } });
    expect(onEventClick).toHaveBeenCalledWith('a');
    expect(props.moreLinkContent({ num: 3 })).toBe('+3x');
  });

  it('no mês o evento leva a bolinha do status; na grade de horas só o título', () => {
    const props = calendar();
    const content = (type: string, id = 'a') =>
      render(props.eventContent({ event: { id, title: 'Corte' }, view: { type } })).container;
    expect(content('dayGridMonth').querySelector('.bg-rose-500')).not.toBeNull();
    expect(content('timeGridDay').querySelector('.rounded-full')).toBeNull();
    expect(content('dayGridMonth', 'fora').querySelector('.rounded-full')).toBeNull();
  });
});
