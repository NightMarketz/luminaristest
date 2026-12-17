import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';

(globalThis as unknown as { React: typeof React }).React = React;

import DashboardPieChart from '../DashboardPieChart';

afterEach(cleanup);

const point = (name: string, value: number, color: string) => ({ name, value, count: 1, color });

describe('DashboardPieChart — fatias do donut', () => {
  it('acumula as porcentagens na ordem dos dados (cada fatia começa onde a anterior terminou)', () => {
    const { container } = render(
      <DashboardPieChart title="Categorias" data={[point('a', 50, '#111111'), point('b', 30, '#222222'), point('c', 20, '#333333')]} />,
    );
    const donut = container.querySelector('[style*="conic-gradient"]') as HTMLElement;
    // jsdom normaliza hex para rgb(); cada parada é "<cor> <início>% <fim>%"
    expect(donut.style.background).toBe(
      'conic-gradient(rgb(17, 17, 17) 0% 50%, rgb(34, 34, 34) 50% 80%, rgb(51, 51, 51) 80% 100%)',
    );
  });

  it('sem dados não quebra', () => {
    const { container } = render(<DashboardPieChart title="Vazio" data={[]} />);
    expect(container.textContent).toContain('Vazio');
  });
});
