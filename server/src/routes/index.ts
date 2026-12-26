import { Router } from 'express';
import authRoutes from './auth';
import tenantRoutes from './tenant';
import tenantInvitesRoutes from './tenant-invites';
import userRoutes from './users';
import documentRoutes from './documents';
import dynamicTableRoutes from './dynamic-tables';
import chatRoutes from './chat';
import chatInstanceRoutes from './chat-instances';
import chatMessageRoutes from './chat-messages';
import dashboardRoutes from './dashboard';
import dashboardLayoutRoutes from './dashboard-layout';
import docsRoutes from './docs';
import analyticsRoutes from './analytics';
import analyticsDefinitionsRoutes from './analyticsDefinitions';
import crmRoutes from './crm';
import accountingRoutes from './accounting';
import cadastroImportRoutes from './cadastroImport';
import accountingBindingRoutes from './accounting-binding';
import accountingKitRoutes from './accounting-kit';
import payableRoutes from './payables';
import receivableRoutes from './receivables';
import dimensionRoutes from './dimensions';
import counterpartyRoutes from './counterparties';
import paymentAccountRoutes from './paymentAccounts';
import { collectionChargesRouter, paymentCollectionWebhookRouter, receivableChargesRouter } from './collectionCharges';
import serviceFiscalSuggestionRoutes from './serviceFiscalSuggestions';
import nfeRoutes from './nfe';
import dfeRoutes from './dfe';
import dfeAssinadorRoutes from './dfeAssinador';
import entryApprovalRoutes from './entryApprovals';
import salesRoutes from './sales';
import savedViewsRoutes from './saved-views';
import teammatesRoutes from './teammates';
import proposalsRoutes from './proposals';
import packageBalanceRoutes from './packageBalances';
import schedulingRoutes from './scheduling';
import packageAcceptanceRoutes from './packageAcceptances';
import productCatalogRoutes from './productCatalog';
import reconcilePendingRoutes from './reconcilePending';
import bankSettlementRoutes from './bankSettlements';
import lalurRoutes from './lalur';
import dpRoutes from './dp';
import taxAssessmentRoutes from './taxAssessments';
import taxObligationRoutes from './taxObligations';
import mitExportRoutes from './mitExports';
import reinfBatchRoutes from './reinfBatches';
import simplesRoutes from './simples';
import legalParameterRoutes from './legalParameters';

const router = Router();

// API info endpoint
router.get('/', (req, res) => {
  res.json({
    name: 'Luminaris API',
    version: '1.0.0',
    description: 'Document Intelligence Platform API',
    endpoints: {
      health: 'GET /health',
      auth: 'POST /api/auth/login, POST /api/auth/register, GET /api/auth/me, POST /api/auth/logout',
      users: 'GET /api/users',
      documents: 'GET/POST/PATCH/DELETE /api/documents/*',
      dynamicTables: 'GET/POST/PUT/DELETE /api/dynamic-tables/*',
      chat: 'POST /api/chat',
      chatInstances: 'GET/POST /api/chat-instances',
      chatMessages: 'GET/POST /api/chat-messages'
    },
  });
});

// Mount sub-routes
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/tenant', tenantRoutes); // BE-INCR-USUARIOS-DO-TENANT UT-2
router.use('/tenant-invites', tenantInvitesRoutes); // UT-2 — convite: preview e aceite públicos
router.use('/documents', documentRoutes);
router.use('/dynamic-tables', dynamicTableRoutes);
router.use('/chat', chatRoutes);
router.use('/chat-instances', chatInstanceRoutes);
router.use('/chat-messages', chatMessageRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/dashboard-layout', dashboardLayoutRoutes);
router.use('/docs', docsRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/analytics/definitions', analyticsDefinitionsRoutes);
router.use('/crm', crmRoutes);
router.use('/cadastro-imports', cadastroImportRoutes); // BE-INCR-IMPORTACAO-PLANILHA PR-2
router.use('/accounting/tax-assessments', taxAssessmentRoutes); // BE-INCR-TAX-ASSESSMENT Fase A PR-2 (nó X7) — antes de /accounting
router.use('/accounting/tax-obligations', taxObligationRoutes); // BE-INCR-CICLO-FISCAL PR-1 — antes de /accounting
router.use('/accounting/simples', simplesRoutes); // BE-INCR-SIMPLES-NACIONAL PR-2 (nó X14) — antes de /accounting
router.use('/accounting/mit-exports', mitExportRoutes); // BE-INCR-MIT-EXPORT PR-2 (nó X9) — antes de /accounting
router.use('/accounting/reinf/batches', reinfBatchRoutes); // BE-INCR-EFD-REINF PR-1 — antes de /accounting
router.use('/legal-parameters', legalParameterRoutes); // BE-INCR-LEGAL-PARAMS PR-1 — coeficientes de lei da plataforma
router.use('/accounting', accountingRoutes);
router.use('/accounting-binding', accountingBindingRoutes);
router.use('/accounting-kit', accountingKitRoutes); // BE-INCR-KIT-SETOR PR-3
router.use('/payables', payableRoutes);
router.use('/receivables', receivableChargesRouter); // BE-INCR-PAYMENT-PROVIDER (nó F5) PR-2
router.use('/receivables', receivableRoutes);
router.use('/dimensions', dimensionRoutes);
router.use('/counterparties', counterpartyRoutes);
router.use('/nfe', nfeRoutes);
router.use('/nfe/dfe', dfeRoutes); // BE-INCR-DFE (nó X10b) — emissão de saída, /api/nfe/dfe/*
router.use('/dfe-assinador', dfeAssinadorRoutes); // X10a EMENDA-4 AL-PR-2 — rotas do assinador local (sem JWT; Bearer de dispositivo)
router.use('/entry-approvals', entryApprovalRoutes);
router.use('/sales', salesRoutes);
router.use('/saved-views', savedViewsRoutes);
router.use('/teammates', teammatesRoutes); // BE-INCR-TEAMMATES PR-1 — credenciais de IA (item 7)
router.use('/proposals', proposalsRoutes); // BE-INCR-TEAMMATES PR-7 — caixa única de propostas (itens 31–32)
router.use('/package-balances', packageBalanceRoutes);
router.use('/scheduling', schedulingRoutes);
router.use('/package-acceptances', packageAcceptanceRoutes);
router.use('/product-catalog', productCatalogRoutes);
router.use('/reconcile-pending', reconcilePendingRoutes);
router.use('/bank-settlements', bankSettlementRoutes); // BE-INCR-BANK-SETTLEMENT (nó F7)
router.use('/lalur', lalurRoutes);
router.use('/dp', dpRoutes); // BE-INCR-DP-F0-F1 PR-1 (nó PES-4) — Departamento Pessoal, núcleo
router.use('/payment-accounts', paymentAccountRoutes); // BE-INCR-PAYMENT-PROVIDER (nó F5) PR-1
router.use('/collection-charges', collectionChargesRouter); // BE-INCR-PAYMENT-PROVIDER (nó F5) PR-2
router.use('/payment-collection', paymentCollectionWebhookRouter); // PR-2 — webhook PÚBLICO (publicApiRoutes)
router.use('/service-fiscal-suggestions', serviceFiscalSuggestionRoutes); // BE-INCR-KIT-SETOR-EMENDA-1 PR-K3 (7e/7f)

export { router };

