'use client';

import React from 'react';
import { useTranslation } from 'next-i18next';

export interface KpiTooltipProps {
    kpiName: string;
    isVisible: boolean;
}

// Direct mapping of KPI descriptions (pt-BR)
// Using hardcoded descriptions for reliability
const KPI_DESCRIPTIONS: Record<string, string> = {
    // Revenue KPIs
    'Receita Bruta': 'Receita total de todas as vendas antes de qualquer dedução.',
    'Receita Líquida': 'Receita após dedução de descontos e impostos.',
    'Crescimento da Receita (%)': 'Variação percentual da receita em relação ao período anterior.',
    'Receita Total Anual': 'Receita acumulada na janela de tempo configurada.',
    'Receita Operacional': 'Receita das operações principais do negócio.',
    'Receita Não Operacional': 'Receita de atividades não essenciais.',
    'Receita Média Mensal': 'Média mensal da receita calculada sobre a janela de tempo.',
    'Receita Média por Dia Útil': 'Média da receita por dia útil no período atual.',
    'Receita por Hora Operacional': 'Receita dividida pelas horas operacionais (8h/dia útil).',
    'Receita por Cliente': 'Receita média por cliente único no período.',
    'Receita Máxima por Cliente': 'Maior receita total vinda de um único cliente.',
    'Receita por Categoria': 'Receita média por categoria de produto/serviço.',
    'Dependência de Receita de Fonte Única (%)': 'Percentual da receita vindo da maior fonte. Valores altos indicam risco.',
    'Receita Nova (%)': 'Percentual da receita de novos clientes.',
    'Receita Recorrente (%)': 'Percentual da receita de clientes fiéis.',
    'Receita Sazonal (Índice)': 'Receita do período vs. média. Valores >100 = acima da média.',
    'Receita Incremental por Campanha': 'Receita adicional atribuída a campanhas de marketing.',

    // Cost KPIs
    'Custo Fixo Total': 'Total de custos fixos (aluguel, salários) no período.',
    'Custo Fixo Médio Mensal': 'Média mensal dos custos fixos.',
    'Participação dos Custos Fixos (%)': 'Custos fixos como percentual do custo total.',
    'Custo Variável Total': 'Total de custos que variam com produção/vendas.',
    'Custo Variável Médio por Atendimento': 'Custo variável médio por atendimento.',
    'Participação dos Custos Variáveis (%)': 'Custos variáveis como percentual do total.',
    'Despesas Operacionais Totais': 'Soma de despesas administrativas e variáveis.',
    'Despesas Administrativas (%)': 'Custos administrativos como percentual do total.',
    'Despesas de Manutenção': 'Total de despesas com manutenção e reparos.',
    'Despesas Não Recorrentes': 'Despesas únicas que não devem se repetir.',
    'Impostos Totais Pagos': 'Total de impostos pagos no período.',
    'Custo Total': 'Soma de todos os custos e despesas.',
    'Custo por Dia Útil': 'Custo médio por dia útil no mês atual.',
    'Custo Não Planejado (%)': 'Despesas não planejadas como percentual do total.',

    // Profit KPIs
    'Lucro Bruto': 'Receita menos custos variáveis. Mostra eficiência de produção.',
    'Lucro Operacional': 'Lucro bruto menos custos fixos.',
    'Lucro Líquido': 'Lucro final após todas as despesas e impostos.',
    'Lucro por Cliente': 'Lucro líquido dividido pelo número de clientes.',
    'Lucro por Funcionário': 'Lucro líquido dividido pelo número de funcionários.',
    'Lucro por Hora Trabalhada': 'Lucro líquido dividido pelo total de horas.',
    'Margem Bruta (%)': 'Lucro bruto como percentual da receita.',
    'Margem Operacional (%)': 'Lucro operacional como percentual da receita.',
    'Margem Líquida (%)': 'Lucro líquido como percentual da receita.',
    'Margem de Contribuição (%)': 'Receita menos custos variáveis, em percentual.',
    'Rentabilidade Geral (%)': 'Retorno sobre patrimônio.',
    'Crescimento do Lucro (%)': 'Variação percentual do lucro vs. período anterior.',
    'Produtividade do Lucro': 'Lucro líquido por hora trabalhada.',
    'Eficiência do Lucro (Lucro/Custo)': 'Lucro dividido pelos custos. >1 = lucrativo.',
    'Índice de Qualidade do Lucro': 'Lucro recorrente como percentual do total.',
    'Resultado Financeiro Final': 'Resultado financeiro após todos os ajustes.',
    'Lucro Ajustado': 'Lucro líquido menos itens não recorrentes.',
    'Lucro Acumulado': 'Lucro acumulado ao longo do tempo.',

    // Cashflow KPIs
    'Fluxo de Caixa Operacional': 'Caixa das operações (recebido - pago).',
    'Fluxo de Caixa Livre': 'Fluxo operacional menos investimentos.',
    'Saldo de Caixa': 'Saldo atual de caixa.',
    'Contas a Receber Total': 'Total de recebíveis pendentes de clientes.',
    'Contas a Receber Vencidas': 'Recebíveis vencidos. Requer ação de cobrança.',
    'Prazo Médio de Recebimento (dias)': 'Média de dias para receber pagamento.',
    'Contas a Pagar Total': 'Total de contas a pagar para fornecedores.',
    'Contas a Pagar Vencidas': 'Contas vencidas após data de vencimento.',
    'Prazo Médio de Pagamento (dias)': 'Média de dias para pagar fornecedores.',
    'Índice de Liquidez Corrente': 'Ativos / passivos circulantes. >1 = pode pagar dívidas.',
    'Índice de Solvência': 'Ativos / passivos totais. Saúde financeira de longo prazo.',
};

// Mesmas chaves (nome do KPI vindo dos dados) com o texto em inglês.
const KPI_DESCRIPTIONS_EN: Record<string, string> = {
    'Receita Bruta': 'Total revenue from all sales before any deduction.',
    'Receita Líquida': 'Revenue after discounts and taxes.',
    'Crescimento da Receita (%)': 'Percentage change in revenue compared to the previous period.',
    'Receita Total Anual': 'Revenue accumulated over the configured time window.',
    'Receita Operacional': 'Revenue from the business main operations.',
    'Receita Não Operacional': 'Revenue from non-essential activities.',
    'Receita Média Mensal': 'Average monthly revenue over the time window.',
    'Receita Média por Dia Útil': 'Average revenue per business day in the current period.',
    'Receita por Hora Operacional': 'Revenue divided by operating hours (8h per business day).',
    'Receita por Cliente': 'Average revenue per unique customer in the period.',
    'Receita Máxima por Cliente': 'Highest total revenue from a single customer.',
    'Receita por Categoria': 'Average revenue per product/service category.',
    'Dependência de Receita de Fonte Única (%)': 'Percentage of revenue from the largest source. High values indicate risk.',
    'Receita Nova (%)': 'Percentage of revenue from new customers.',
    'Receita Recorrente (%)': 'Percentage of revenue from loyal customers.',
    'Receita Sazonal (Índice)': 'Period revenue vs. average. Values above 100 = above average.',
    'Receita Incremental por Campanha': 'Extra revenue attributed to marketing campaigns.',
    'Custo Fixo Total': 'Total fixed costs (rent, salaries) in the period.',
    'Custo Fixo Médio Mensal': 'Average monthly fixed costs.',
    'Participação dos Custos Fixos (%)': 'Fixed costs as a percentage of total costs.',
    'Custo Variável Total': 'Total costs that change with production/sales.',
    'Custo Variável Médio por Atendimento': 'Average variable cost per service.',
    'Participação dos Custos Variáveis (%)': 'Variable costs as a percentage of total.',
    'Despesas Operacionais Totais': 'Sum of administrative and variable expenses.',
    'Despesas Administrativas (%)': 'Administrative costs as a percentage of total.',
    'Despesas de Manutenção': 'Total expenses for maintenance and repairs.',
    'Despesas Não Recorrentes': 'One-time expenses that should not repeat.',
    'Impostos Totais Pagos': 'Total taxes paid in the period.',
    'Custo Total': 'Sum of all costs and expenses.',
    'Custo por Dia Útil': 'Average cost per business day in the current month.',
    'Custo Não Planejado (%)': 'Unplanned expenses as a percentage of total.',
    'Lucro Bruto': 'Revenue minus variable costs. Shows production efficiency.',
    'Lucro Operacional': 'Gross profit minus fixed costs.',
    'Lucro Líquido': 'Final profit after all expenses and taxes.',
    'Lucro por Cliente': 'Net profit divided by the number of customers.',
    'Lucro por Funcionário': 'Net profit divided by the number of employees.',
    'Lucro por Hora Trabalhada': 'Net profit divided by total hours worked.',
    'Margem Bruta (%)': 'Gross profit as a percentage of revenue.',
    'Margem Operacional (%)': 'Operating profit as a percentage of revenue.',
    'Margem Líquida (%)': 'Net profit as a percentage of revenue.',
    'Margem de Contribuição (%)': 'Revenue minus variable costs, as a percentage.',
    'Rentabilidade Geral (%)': 'Return on equity.',
    'Crescimento do Lucro (%)': 'Percentage change in profit vs. the previous period.',
    'Produtividade do Lucro': 'Net profit per hour worked.',
    'Eficiência do Lucro (Lucro/Custo)': 'Profit divided by costs. >1 = profitable.',
    'Índice de Qualidade do Lucro': 'Recurring profit as a percentage of total.',
    'Resultado Financeiro Final': 'Financial result after all adjustments.',
    'Lucro Ajustado': 'Net profit minus non-recurring items.',
    'Lucro Acumulado': 'Profit accumulated over time.',
    'Fluxo de Caixa Operacional': 'Cash from operations (received - paid).',
    'Fluxo de Caixa Livre': 'Operating cash flow minus investments.',
    'Saldo de Caixa': 'Current cash balance.',
    'Contas a Receber Total': 'Total receivables pending from customers.',
    'Contas a Receber Vencidas': 'Overdue receivables. Requires collection action.',
    'Prazo Médio de Recebimento (dias)': 'Average days to receive payment.',
    'Contas a Pagar Total': 'Total payables to suppliers.',
    'Contas a Pagar Vencidas': 'Payables past their due date.',
    'Prazo Médio de Pagamento (dias)': 'Average days to pay suppliers.',
    'Índice de Liquidez Corrente': 'Current assets / current liabilities. >1 = can pay debts.',
    'Índice de Solvência': 'Total assets / total liabilities. Long-term financial health.',
};

/**
 * KpiTooltip - Shows KPI description on click
 * Appears below the KPI card and closes when mouse leaves
 */
export default function KpiTooltip({ kpiName, isVisible }: KpiTooltipProps) {
    const { i18n } = useTranslation('finance_view');
    if (!isVisible) return null;

    const table = (i18n?.language || 'pt-BR').startsWith('en') ? KPI_DESCRIPTIONS_EN : KPI_DESCRIPTIONS;
    const description = table[kpiName];

    // If no description found, don't render
    if (!description) {
        return null;
    }

    return (
        <div
            className="absolute z-50 left-0 right-0 top-full mt-2 p-3 bg-gray-900 dark:bg-neutral-800 text-white text-xs rounded-lg shadow-lg border border-gray-700"
            role="tooltip"
        >
            <div className="absolute -top-2 left-4 w-0 h-0 border-l-8 border-r-8 border-b-8 border-transparent border-b-gray-900 dark:border-b-gray-800" />
            <p className="leading-relaxed">{description}</p>
        </div>
    );
}

