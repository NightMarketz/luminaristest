import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import WorkScheduleField from '../WorkScheduleField';

(globalThis as unknown as { React: typeof React }).React = React;

vi.mock('next-i18next', () => ({ useTranslation: () => ({ t: (_k: string, d: string) => d }) }));

const mount = (value: unknown) => {
  const onChange = vi.fn();
  const view = render(<WorkScheduleField name="jornada" value={value} onChange={onChange} />);
  const times = () => Array.from(view.container.querySelectorAll<HTMLInputElement>('input[type="time"]'));
  return { onChange, times, boxes: () => screen.getAllByRole('checkbox') as HTMLInputElement[] };
};

describe('WorkScheduleField', () => {
  it('mostra os sete dias com o que está salvo', () => {
    const { boxes, times } = mount({ monday: { active: true, start: '08:00', end: '12:00' } });
    expect(boxes()).toHaveLength(7);
    expect(boxes().map(b => b.checked)).toEqual([true, false, false, false, false, false, false]);
    expect(times().slice(0, 4).map(i => i.value)).toEqual(['08:00', '12:00', '', '']);
  });

  it('valor que não é objeto conta como agenda vazia', () => {
    const { boxes, onChange } = mount(['lixo']);
    fireEvent.click(boxes()[1]);
    expect(onChange).toHaveBeenCalledWith('jornada', { tuesday: { active: true } });
  });

  it('mudar um campo preserva o resto do dia e os outros dias', () => {
    const { times, onChange } = mount({ monday: { active: true, start: '08:00' }, sunday: { active: false } });
    fireEvent.change(times()[1], { target: { value: '17:30' } });
    fireEvent.change(times()[2], { target: { value: '10:00' } });
    expect(onChange.mock.calls).toEqual([
      ['jornada', { monday: { active: true, start: '08:00', end: '17:30' }, sunday: { active: false } }],
      ['jornada', { monday: { active: true, start: '08:00' }, sunday: { active: false }, tuesday: { start: '10:00' } }],
    ]);
  });

  it('o atalho preenche segunda a sexta e mantém o sábado; limpar zera', () => {
    const { onChange } = mount({ saturday: { active: true } });
    fireEvent.click(screen.getByRole('button', { name: /Mon-Fri/ }));
    const dia = { active: true, start: '09:00', end: '18:00' };
    expect(onChange).toHaveBeenLastCalledWith('jornada', {
      saturday: { active: true }, monday: dia, tuesday: dia, wednesday: dia, thursday: dia, friday: dia,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onChange).toHaveBeenLastCalledWith('jornada', {});
  });
});
