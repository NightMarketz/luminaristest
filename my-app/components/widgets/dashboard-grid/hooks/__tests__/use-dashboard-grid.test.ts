import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import useDashboardGrid from '../use-dashboard-grid';
import { DASHBOARD_GRID_CONFIG } from '../../dashboard-grid.config';

const item = (id: string) => ({ id, i: id, type: 'kpi', x: 1, y: 2, w: 3, h: 4 });
const mount = () => renderHook(() => useDashboardGrid({ initialItems: [item('a'), item('b')] }));

describe('useDashboardGrid', () => {
  it('começa vazio sem itens iniciais', () => {
    expect(renderHook(() => useDashboardGrid()).result.current.items).toEqual([]);
  });

  it('widget sem posição vai para o fim, com o tamanho do tipo', () => {
    const { result } = mount();
    act(() => { result.current.addWidget('kpi'); });
    const added = result.current.items[2];
    const { W, H, MIN_W, MIN_H } = DASHBOARD_GRID_CONFIG.DIMENSIONS.KPI;
    expect(added).toMatchObject({ type: 'kpi', x: 0, y: Infinity, w: W, h: H, minW: MIN_W, minH: MIN_H, isDraggable: true, isResizable: true });
    expect(added.i).toBe(added.id);
    expect(added.id).toBeTruthy();
  });

  it('widget solto numa posição fica nela, sem coordenada negativa', () => {
    const { result } = mount();
    act(() => { result.current.addWidget('generic-chat', { x: 5, y: 7 }); });
    act(() => { result.current.addWidget('kpi', { x: -3, y: -1 }); });
    expect(result.current.items.slice(2).map(i => [i.x, i.y])).toEqual([[5, 7], [0, 0]]);
  });

  it('tipo vazio não acrescenta nada', () => {
    const { result } = mount();
    act(() => { result.current.addWidget(''); });
    expect(result.current.items).toHaveLength(2);
  });

  it('configura e remove só o item pedido', () => {
    const { result } = mount();
    act(() => { result.current.updateWidgetConfig('b', { kpi: 'x' }); });
    expect(result.current.items.map(i => i.widgetConfig)).toEqual([undefined, { kpi: 'x' }]);
    act(() => { result.current.removeWidget('a'); });
    expect(result.current.items.map(i => i.id)).toEqual(['b']);
  });

  it('novo layout e troca de aba substituem os itens', () => {
    const { result } = mount();
    act(() => { result.current.updateLayout([{ ...item('a'), x: 9 }]); });
    expect(result.current.items).toEqual([{ ...item('a'), x: 9 }]);
    act(() => { result.current.setLayout([item('c')]); });
    expect(result.current.items).toEqual([item('c')]);
    act(() => { result.current.setLayout([]); });
    expect(result.current.items).toEqual([]);
  });
});
