import type { ISchemaField } from '../../../../models/DynamicTable.model';

/**
 * @description Collection of presets for select (option list) fields.
 *
 * Labels are in English by default. The frontend resolves the displayed label
 * via i18n (`database:fields.<name>`) and falls back to this English label
 * when no translation is provided.
 */

// --- Generic status ---

export const status: ISchemaField = {
  name: 'status',
  label: 'Status',
  type: 'select',
  options: ['Planned', 'Active', 'Completed'],
  required: true,
  searchable: false,
};

// --- Finance ---

export const expenseCategory: ISchemaField = {
  name: 'category',
  label: 'Category',
  type: 'select',
  options: ['Fixed Cost', 'Variable Cost', 'Marketing', 'Personnel', 'Taxes'],
  required: true,
};

export const saleStatus: ISchemaField = {
  name: 'status',
  label: 'Status',
  type: 'select',
  options: ['Draft', 'Finalized', 'Cancelled', 'Returned'],
  required: true,
};

// L-20261222-123137-b4cf e L-20261223-042027-e6c7: situações de venda que não contam como receita nem a receber nos
// indicadores (cancelada; devolvida, que tem contra-receita na contabilidade; rascunho, ainda não finalizada).
// Lista única dos filtros de análise do preset de venda. Linha sem situação gravada não casa com a lista e conta.
export const NON_REVENUE_SALE_STATUSES = ['Cancelled', 'Returned', 'Draft'];

// Caixa não é receita. Cancelada e rascunho nunca foram pagas (o SalesPlugin recusa) e saem inteiras. A devolvida paga
// continua como dinheiro recebido até o reembolso, que é a saída (F-VR-9 e F-VR-18, D-2026-12-22-VENDA-RECEBIVEL-FORKS);
// a devolvida não paga deixa de ser conta a receber.
export const NO_CASH_SALE_STATUSES = ['Cancelled', 'Draft'];
export const RECEIVED_ONLY_SALE_STATUSES = ['Returned'];

export const paymentMethod: ISchemaField = {
  name: 'paymentMethod',
  label: 'Payment Method',
  type: 'select',
  options: ['Credit Card', 'Debit Card', 'Cash', 'Pix', 'Package Balance'],
  required: true,
};

export const paymentStatus: ISchemaField = {
  name: 'paymentStatus',
  label: 'Payment Status',
  type: 'select',
  options: ['Paid', 'Pending'],
  required: true,
};

// EFICIENCIA-FISCAL PR-1 item 1 (F-EF-9 a): natureza do desconto da venda. Obrigatória no finalize quando há desconto.
// CONDITIONAL não abate a receita bruta nem é destacado como incondicional (LC 87 art. 13 § 1º II "a"; LC 214 art. 12 § 3º).
export const discountKind: ISchemaField = {
  name: 'discountKind',
  label: 'Discount Kind',
  type: 'select',
  options: ['UNCONDITIONAL', 'CONDITIONAL'],
  required: false,
  searchable: false,
};

// --- Products / Services ---

export const usageType: ISchemaField = {
  name: 'usageType',
  label: 'Usage Type',
  type: 'select',
  options: ['Sale', 'Internal Use', 'Both'],
  required: true,
  searchable: false,
};

export const itemType: ISchemaField = {
  name: 'type',
  label: 'Item Type',
  type: 'select',
  options: ['Service', 'Product', 'Package'],
  required: true,
  searchable: false,
};

// --- Planning ---

export const appointmentStatus: ISchemaField = {
  name: 'status',
  label: 'Status',
  type: 'select',
  options: ['Scheduled', 'Completed', 'No-Show', 'Cancelled'],
  required: true,
};

// --- Reports ---

export const reportType: ISchemaField = {
  name: 'type',
  label: 'Report Type',
  type: 'select',
  options: [
    'Monthly Revenue',
    'Customer Retention',
    'Campaign Performance',
    'NPS Analysis',
    'Professional Occupancy',
  ],
  required: true,
  searchable: false,
};

// --- CRM / Analytics ---

export const lifecycleStageSelect: ISchemaField = {
  name: 'lifecycleStage',
  label: 'Lifecycle Stage',
  type: 'select',
  required: false,
  options: ['Prospect', 'New', 'Active', 'Loyal', 'AtRisk', 'Churned'],
  searchable: false,
};

export const channelSelect: ISchemaField = {
  name: 'channel',
  label: 'Sales Channel',
  type: 'select',
  required: false,
  options: ['InStore', 'Online', 'Phone', 'App', 'Other'],
  searchable: false,
};

export const revenueTypeSelect: ISchemaField = {
  name: 'revenueType',
  label: 'Revenue Type',
  type: 'select',
  required: false,
  options: ['Operational', 'NonOperational'],
  searchable: false,
};

// --- Goals ---

export const periodSelect: ISchemaField = {
  name: 'period',
  label: 'Period',
  type: 'select',
  required: true,
  options: ['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Yearly'],
  searchable: false,
};

export const goalResultSelect: ISchemaField = {
  name: 'result',
  label: 'Result',
  type: 'select',
  required: false,
  options: ['Reached', 'Partial', 'Not Reached'],
  searchable: false,
};
