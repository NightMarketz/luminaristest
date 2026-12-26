import { useEffect, useMemo, useState } from 'react';
import type { IDynamicTableData } from '../../../components/shared/dynamic-tables.client';
import { todayInUnit } from '../expiry';

const CHECK_EVERY_MS = 60_000;

const daysOf = (units: IDynamicTableData[]) => units.map(u => todayInUnit(u.data.timeZone)).join('|');

/** "Hoje" de cada unidade, no fuso dela (CP-9). Conferido a cada minuto: com a aba aberta, a validade vira junto com o dia. */
export function useTodayByUnit(units: IDynamicTableData[]): Record<string, string> {
    const days = daysOf(units);
    const [, setCheckedDays] = useState(days);
    useEffect(() => {
        // Texto igual não renderiza de novo: a tela só é refeita quando o dia de alguma unidade muda.
        const timer = setInterval(() => setCheckedDays(daysOf(units)), CHECK_EVERY_MS);
        return () => clearInterval(timer);
    }, [units]);

    return useMemo(() => {
        const list = days.split('|');
        return Object.fromEntries(units.map((u, i) => [u.id, list[i]]));
    }, [units, days]);
}
