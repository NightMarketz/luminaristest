// Features - Repositories
import { LegalParameterRepository } from '../features/legalParameters/repositories/LegalParameterRepository';
import { LegalParameterPolicy } from '../features/legalParameters/policies/LegalParameterPolicy';
import { LegalParameterService } from '../features/legalParameters/services/LegalParameterService';
import type { ILegalParameterRepository } from '../features/legalParameters/repositories/ILegalParameterRepository';
import { LegalParameterRecalcJobRepository } from '../features/legalParameters/repositories/LegalParameterRecalcJobRepository';
import type { ILegalParameterRecalcJobRepository } from '../features/legalParameters/repositories/ILegalParameterRecalcJobRepository';
import { createFormatRegistry, type LegalParameterFormatRegistration } from '../features/legalParameters/models/formatRegistry';
import { ACCOUNTING_BR_LEGAL_PARAMETER_FORMATS } from '../features/accounting/paises/br/legalParameters';
import { DP_BR_LEGAL_PARAMETER_FORMATS } from '../features/dp/paises/br/legalParameters';
import { PtaxRateRepository } from '../features/fx/repositories/PtaxRateRepository';
import type { IPtaxRateRepository } from '../features/fx/repositories/IPtaxRateRepository';
import { BcbPtaxClient } from '../features/fx/adapters/BcbPtaxClient';
import type { IPtaxClient } from '../features/fx/ports/IPtaxClient';
import { PtaxSyncService } from '../features/fx/services/PtaxSyncService';
import { TaxAssessmentRecalcService } from '../features/accounting/services/TaxAssessmentRecalcService';
import type { ILegalParameterPolicy } from '../features/legalParameters/policies/ILegalParameterPolicy';
import { ChatInstanceRepository } from '../features/chatInstances/repositories/ChatInstanceRepository';
import { ChatMessageRepository } from '../features/chatMessages/repositories/ChatMessageRepository';
import { ChunkRepository } from '../features/documents/repositories/ChunkRepository';
import { DashboardLayoutRepository } from '../features/dashboardLayout/repositories/DashboardLayoutRepository';
import { DocumentRepository } from '../features/documents/repositories/DocumentRepository';
import { UserRepository } from '../features/users/repositories/UserRepository';
import { RecoveryContactRepository } from '../features/users/repositories/RecoveryContactRepository';
import type { IRecoveryContactRepository } from '../features/users/repositories/IRecoveryContactRepository';
import { ChunkVectorRepository } from '../features/documents/repositories/ChunkVectorRepository';
import { DynamicTableRepository } from '../features/dynamicTables/repositories/DynamicTableRepository';
import { DynamicTableVersionRepository, type IDynamicTableVersionRepository } from '../features/dynamicTables/repositories/DynamicTableVersionRepository';
import { DynamicTableVersionService } from '../features/dynamicTables/services/DynamicTableVersionService';
import { ActionProposalRepository } from '../features/chat/repositories/ActionProposalRepository';
import { KnowledgeGraphRepository } from '../features/chat/repositories/KnowledgeGraphRepository';
import { AttachmentRepository } from '../features/attachments/repositories/AttachmentRepository';
import { SavedTableViewRepository } from '../features/savedViews/repositories/SavedTableViewRepository';
import { LlmCredentialRepository } from '../features/teammates/repositories/LlmCredentialRepository';
import { TeammateRepository } from '../features/teammates/repositories/TeammateRepository';
import { McpServerRepository } from '../features/teammates/repositories/McpServerRepository';
import { TenantAccessRepository } from '../features/tenantAccess/repositories/TenantAccessRepository';
import type { ITenantAccessRepository } from '../features/tenantAccess/repositories/ITenantAccessRepository';
import { NullScreenGrantSource, type ScreenGrantSource } from '../features/tenantAccess/public';
import { EmailMessageRepository } from '../features/email/repositories/EmailMessageRepository';
import type { IEmailMessageRepository } from '../features/email/repositories/IEmailMessageRepository';
import { PasswordResetTokenRepository } from '../features/users/repositories/PasswordResetTokenRepository';
import type { IPasswordResetTokenRepository } from '../features/users/repositories/IPasswordResetTokenRepository';
import { AuthThrottleRepository } from '../features/users/repositories/AuthThrottleRepository';
import type { IAuthThrottleRepository } from '../features/users/repositories/IAuthThrottleRepository';
import { EmailDeliveryService } from '../features/email/services/EmailDeliveryService';
import { AuthThrottleService } from '../features/users/services/AuthThrottleService';
import { PasswordResetService } from '../features/users/services/PasswordResetService';
import { PasswordReleaseRepository } from '../features/users/repositories/PasswordReleaseRepository';
import type { IPasswordReleaseRepository } from '../features/users/repositories/IPasswordReleaseRepository';
import { PasswordReleaseService } from '../features/users/services/PasswordReleaseService';
import { renderEmail } from '../features/email/domain/templates';
import { createPlatformMailAlert } from '../features/email/services/platformMailAlert';
import { createPlatformMailTransport } from '../features/email/services/GmailApiTransport';
import { env, platformMailConfig } from '../config/env';
import { logger } from './logger';
import { InterviewSessionRepository } from '../features/interview/repositories/InterviewSessionRepository';
import { AccountRepository } from '../features/accounting/repositories/AccountRepository';
import { JournalEntryRepository } from '../features/accounting/repositories/JournalEntryRepository';
import { PostingRepository } from '../features/accounting/repositories/PostingRepository';
import { AccountingPeriodRepository } from '../features/accounting/repositories/AccountingPeriodRepository';
import { AuditRepository } from '../features/platform/repositories/AuditRepository';
import { AccountingScopeResetRepository } from '../features/accounting/repositories/AccountingScopeResetRepository';
import { DocumentAttachmentRepository } from '../features/accounting/repositories/DocumentAttachmentRepository';
import { ReconciliationRepository } from '../features/accounting/repositories/ReconciliationRepository';
import { DataExchangeRepository } from '../features/accounting/repositories/DataExchangeRepository';
import { CadastroImportPolicy } from '../features/integration/policies/CadastroImportPolicy';
import { CadastroImportReadService } from '../features/integration/services/CadastroImportReadService';
import { CadastroImportUploadService } from '../features/integration/services/CadastroImportUploadService';
import { CadastroImportCommitService } from '../features/integration/services/CadastroImportCommitService';
import { CadastroImportUndoService } from '../features/integration/services/CadastroImportUndoService';
import { StockImportService } from '../features/integration/services/StockImportService';
import { CadastroUsageRepository } from '../features/integration/repositories/CadastroUsageRepository';
import { DynamicRowVersionReaderService } from '../features/dynamicTables/services/DynamicRowVersionReaderService';
import { SourceProvenanceRepository } from '../features/accounting/repositories/SourceProvenanceRepository';
import { ReferentialMappingRepository } from '../features/accounting/repositories/ReferentialMappingRepository';
import { ReferentialAccountRepository } from '../features/accounting/repositories/ReferentialAccountRepository';
import { PayableRepository } from '../features/accounting/repositories/PayableRepository';
import { ReceivableRepository } from '../features/accounting/repositories/ReceivableRepository';
import { DimensionRepository } from '../features/accounting/repositories/DimensionRepository';
import { CounterpartyRepository } from '../features/accounting/repositories/CounterpartyRepository';
import { AccountingContactRepository } from '../features/accounting/repositories/AccountingContactRepository';
import { PaymentAccountRepository } from '../features/accounting/repositories/PaymentAccountRepository';
import { FiscalCertificateRepository } from '../features/accounting/repositories/FiscalCertificateRepository';
// X10a PR-7 (EMENDA-PSC) — PSC
import { PscProviderRepository } from '../features/accounting/repositories/PscProviderRepository';
import { PscCredentialRepository } from '../features/accounting/repositories/PscCredentialRepository';
// X10a EMENDA-4 AL-PR-2 — assinador local (pareamento, estado, revogação)
import { DfeSignerRepository } from '../features/accounting/repositories/DfeSignerRepository';
import type { IDfeSignerRepository } from '../features/accounting/repositories/IDfeSignerRepository';
import { DfeSignerService } from '../features/accounting/services/DfeSignerService';
import type { IPscProviderRepository } from '../features/accounting/repositories/IPscProviderRepository';
import type { IPscCredentialRepository } from '../features/accounting/repositories/IPscCredentialRepository';
import { PscProviderService } from '../features/accounting/services/PscProviderService';
import { PscCredentialService } from '../features/accounting/services/PscCredentialService';
import { DfeAssinaturaResolver } from '../features/accounting/services/DfeAssinaturaResolver';
import { NfceCscService } from '../features/accounting/services/NfceCscService';
import { NfceCscRepository } from '../features/accounting/repositories/NfceCscRepository';
import type { INfceCscRepository } from '../features/accounting/repositories/INfceCscRepository';
import { NfceContingenciaService } from '../features/accounting/services/NfceContingenciaService';
import { NfceContingenciaRepository } from '../features/accounting/repositories/NfceContingenciaRepository';
import type { INfceContingenciaRepository } from '../features/accounting/repositories/INfceContingenciaRepository';
import { PscAssinador } from '../features/accounting/adapters/dfe/psc/PscAssinador';
import { PscProviderPolicy } from '../features/accounting/policies/PscProviderPolicy';
import { CollectionChargeRepository } from '../features/accounting/repositories/CollectionChargeRepository';
import { TaxAssessmentRepository } from '../features/accounting/repositories/TaxAssessmentRepository';
import { TaxObligationOccurrenceRepository } from '../features/accounting/repositories/TaxObligationOccurrenceRepository';
import { ConsumptionTaxAssessmentRepository } from '../features/accounting/repositories/ConsumptionTaxAssessmentRepository';
import type { IConsumptionTaxAssessmentRepository } from '../features/accounting/repositories/IConsumptionTaxAssessmentRepository';
import { MitExportRepository } from '../features/accounting/repositories/MitExportRepository';
import { ReinfBatchRepository } from '../features/accounting/repositories/ReinfBatchRepository';
import { SimplesEntradasRepository } from '../features/accounting/repositories/SimplesEntradasRepository';
import { ReceitaFiscalRepository } from '../features/accounting/repositories/ReceitaFiscalRepository';
import { ReceitaFiscalRecebimentoRepository } from '../features/accounting/repositories/ReceitaFiscalRecebimentoRepository';
import { SimplesApuracaoRepository } from '../features/accounting/repositories/SimplesApuracaoRepository';
import { SimplesDeclaracaoRepository } from '../features/accounting/repositories/SimplesDeclaracaoRepository';
import { AccountingDeliveryRepository } from '../features/accounting/repositories/AccountingDeliveryRepository';
import { AccountingReviewRepository } from '../features/accounting/repositories/AccountingReviewRepository';
import { AccountantAssignmentRepository } from '../features/accounting/repositories/AccountantAssignmentRepository';
import { AccountingPolicyVersionRepository } from '../features/accounting/repositories/AccountingPolicyVersionRepository';
import { InventoryRepository } from '../features/accounting/repositories/InventoryRepository';
import { ReconcilePendingRepository } from '../features/accounting/repositories/ReconcilePendingRepository';
import { StockAdjustmentRepository } from '../features/accounting/repositories/StockAdjustmentRepository';
import { BankSettlementRepository } from '../features/accounting/repositories/BankSettlementRepository';
import { FiscalProfileRepository } from '../features/accounting/repositories/FiscalProfileRepository';
import { ServiceFiscalProfileRepository } from '../features/accounting/repositories/ServiceFiscalProfileRepository';
import { ProductFiscalProfileRepository } from '../features/accounting/repositories/ProductFiscalProfileRepository';
import { IssBeneficioMunicipalRepository } from '../features/accounting/repositories/IssBeneficioMunicipalRepository';
import { ProductDestinationDefaultRepository } from '../features/accounting/repositories/ProductDestinationDefaultRepository';
import { CompanyFiscalProfileRepository } from '../features/accounting/repositories/CompanyFiscalProfileRepository';
import { CompanySignerRepository } from '../features/accounting/repositories/CompanySignerRepository';
import { PartnerRepository } from '../features/accounting/repositories/PartnerRepository';
import { WithholdingProfileRepository } from '../features/accounting/repositories/WithholdingProfileRepository';
import { TaxWithholdingRepository } from '../features/accounting/repositories/TaxWithholdingRepository';
import { ProfitDistributionRepository } from '../features/accounting/repositories/ProfitDistributionRepository';
import { InterestOnEquityRepository } from '../features/accounting/repositories/InterestOnEquityRepository';
import { DepreciationRateRepository } from '../features/accounting/repositories/DepreciationRateRepository';
import { FixedAssetClassRepository } from '../features/accounting/repositories/FixedAssetClassRepository';
import { FixedAssetRepository } from '../features/accounting/repositories/FixedAssetRepository';
import { FiscalDocumentRepository } from '../features/accounting/repositories/FiscalDocumentRepository';
import { FiscalNumberVoidRepository } from '../features/accounting/repositories/FiscalNumberVoidRepository';
import { LalurRepository } from '../features/accounting/paises/br/repositories/LalurRepository';
// Onda 1.2: adaptadores BR das portas do núcleo do razão (regra C1) — montados só aqui.
import type { ChartStructureRule } from '../features/accounting/ports/LedgerPorts';
import type { AccountNature } from '../features/accounting/fixtures/ChartOfAccountsFixture';
import { CertificadoA1DaUnidade } from '../features/accounting/paises/br/adapters/CertificadoA1DaUnidade';
import { ecdChartStructureRule } from '../features/accounting/paises/br/adapters/EcdChartStructureRule';
import { CalendarioObrigacoesBrAdapter } from '../features/accounting/paises/br/adapters/CalendarioObrigacoesBrAdapter';
import { IbsCbsObrigacaoAdapter } from '../features/accounting/paises/br/adapters/obrigacoes/IbsCbsObrigacaoAdapter';
import { ReinfRegistroProprioAdapter } from '../features/accounting/paises/br/adapters/obrigacoes/ReinfRegistroProprioAdapter';
import { SimplesObrigacaoAdapter } from '../features/accounting/paises/br/adapters/obrigacoes/SimplesObrigacaoAdapter';
import { X7ObrigacaoAdapter } from '../features/accounting/paises/br/adapters/obrigacoes/X7ObrigacaoAdapter';
import { X8ObrigacaoAdapter } from '../features/accounting/paises/br/adapters/obrigacoes/X8ObrigacaoAdapter';
import { LalurAccountDeletionGuard } from '../features/accounting/paises/br/adapters/LalurAccountDeletionGuard';
import { LalurParteBAccountLookup } from '../features/accounting/paises/br/adapters/LalurParteBAccountLookup';
import { TaxProvisionClosingGuard } from '../features/accounting/paises/br/adapters/TaxProvisionClosingGuard';
import { BR_DEFAULT_TIME_ZONE } from '../features/scheduling/paises/br/models/timeZone';
import { BrProductFiscalProfileRepository } from '../features/accounting/paises/br/repositories/BrProductFiscalProfileRepository';
import type { IBrProductFiscalProfileRepository } from '../features/accounting/paises/br/repositories/IBrProductFiscalProfileRepository';
import { BrProductFiscalProfileService } from '../features/accounting/paises/br/services/BrProductFiscalProfileService';
import { statementParserBr } from '../features/accounting/paises/br/adapters/StatementParserBr';
import { PackageBalanceRepository } from '../features/packages/repositories/PackageBalanceRepository';
import { SchedulingRowRepository } from '../features/scheduling/repositories/SchedulingRowRepository';
import { PackageAcceptanceRepository } from '../features/packages/repositories/PackageAcceptanceRepository';

// Features - Policies
import { ChatInstancePolicy } from '../features/chatInstances/policies/ChatInstancePolicy';
import { ChatMessagePolicy } from '../features/chatMessages/policies/ChatMessagePolicy';
import { DashboardLayoutPolicy } from '../features/dashboardLayout/policies/DashboardLayoutPolicy';
import { DocumentPolicy } from '../features/documents/policies/DocumentPolicy';
import { UserPolicy } from '../features/users/policies/UserPolicy';
import { DynamicTablePolicy } from '../features/dynamicTables/policies/DynamicTablePolicy';
import { AttachmentPolicy } from '../features/attachments/policies/AttachmentPolicy';
import { SavedTableViewPolicy } from '../features/savedViews/policies/SavedTableViewPolicy';
import { LlmCredentialPolicy } from '../features/teammates/policies/LlmCredentialPolicy';
import { TeammatePolicy } from '../features/teammates/policies/TeammatePolicy';
import { AccountingPolicy } from '../features/accounting/policies/AccountingPolicy';
import { AccountingScopeResetPolicy } from '../features/accounting/policies/AccountingScopeResetPolicy';
import { AccountingScopeResetService } from '../features/accounting/services/AccountingScopeResetService';
import { PackageBalancePolicy } from '../features/packages/policies/PackageBalancePolicy';
import { SchedulingPolicy } from '../features/scheduling/policies/SchedulingPolicy';
import { PackageAcceptancePolicy } from '../features/packages/policies/PackageAcceptancePolicy';
import { ProductCatalogPolicy } from '../features/integration/policies/ProductCatalogPolicy';
import { ProductCatalogService } from '../features/integration/services/ProductCatalogService';
import { ProductVariantService } from '../features/integration/services/ProductVariantService';

// Features - Services
import { ChatInstanceService } from '../features/chatInstances/services/ChatInstanceService';
import { ChatMessageService } from '../features/chatMessages/services/ChatMessageService';
import { AnalyticsService, analyticsService } from '../features/analytics/services/AnalyticsService';
import { ChatService } from '../features/chat/services/ChatService';
import { DashboardLayoutService } from '../features/dashboardLayout/services/DashboardLayoutService';
import { DocumentProcessingService } from '../features/documents/services/DocumentProcessingService';
import { DocumentService } from '../features/documents/services/DocumentService';
import { DocumentSearchService } from '../features/documents/services/DocumentSearchService';
import { UserService } from '../features/users/services/UserService';
import { RecoveryContactService } from '../features/users/services/RecoveryContactService';
import { SecondFactorService } from '../features/users/services/SecondFactorService';
import { SecondFactorRepository } from '../features/users/repositories/SecondFactorRepository';
import type { ISecondFactorRepository } from '../features/users/repositories/ISecondFactorRepository';
import { DynamicTableService } from '../features/dynamicTables/services/DynamicTableService';
import { SchemaValidator } from '../features/dynamicTables/services/SchemaValidator';
import { createDocumentFormatRegistry } from '../features/dynamicTables/ports/DocumentFormatRegistry';
import { BR_DOCUMENT_FORMATS } from '../features/dynamicTables/paises/br/models/documentFormats';
import { configureProposalDataCheck } from '../features/dynamicTables/services/proposalDataCheck';
import { DynamicTableReaderService } from '../features/dynamicTables/services/DynamicTableReaderService';
import { LuminarisAgentService } from '../features/chat/services/LuminarisAgentService';
import { KnowledgeGraphService } from '../features/chat/services/KnowledgeGraphService';
import { CrmPipelineService } from '../features/crm/services/CrmPipelineService';
import { CrmAnalyticsService } from '../features/crm/services/CrmAnalyticsService';
import { CrmReportService } from '../features/crm/services/CrmReportService';
import { CrmReportDefinitionRepository } from '../features/crm/repositories/CrmReportDefinitionRepository';
import type { ICrmReportDefinitionRepository } from '../features/crm/repositories/ICrmReportDefinitionRepository';
import { CrmReportDefinitionPolicy } from '../features/crm/policies/CrmReportDefinitionPolicy';
import type { ICrmReportDefinitionPolicy } from '../features/crm/policies/ICrmReportDefinitionPolicy';
import { PostingService } from '../features/accounting/services/PostingService';
import { EntryApprovalService } from '../features/accounting/services/EntryApprovalService';
import { PeriodService } from '../features/accounting/services/PeriodService';
import { AuditService, composeAuditCatalog } from '../features/platform/public/audit';
import { ACCOUNTING_AUDIT_EVENTS } from '../features/accounting/domain/audit/accountingAuditEvents';
import { ACCOUNTING_BR_AUDIT_EVENTS } from '../features/accounting/paises/br/domain/audit/accountingBrAuditEvents';
import { ACCOUNTING_BINDING_AUDIT_EVENTS } from '../features/accountingBinding/domain/audit/accountingBindingAuditEvents';
import { DP_AUDIT_EVENTS } from '../features/dp/domain/audit/dpAuditEvents';
import { DP_BR_AUDIT_EVENTS } from '../features/dp/paises/br/domain/audit/dpBrAuditEvents';
import { LEGAL_PARAMETERS_AUDIT_EVENTS } from '../features/legalParameters/domain/audit/legalParametersAuditEvents';
import { INTEGRATION_AUDIT_EVENTS } from '../features/integration/domain/audit/integrationAuditEvents';
import { SECTOR_KITS_AUDIT_EVENTS } from '../features/sectorKits/domain/audit/sectorKitsAuditEvents';
import { TEAMMATES_AUDIT_EVENTS } from '../features/teammates/domain/audit/teammatesAuditEvents';
import { TENANT_ACCESS_AUDIT_EVENTS } from '../features/tenantAccess/domain/audit/tenantAccessAuditEvents';
import { USERS_AUDIT_EVENTS } from '../features/users/domain/audit/usersAuditEvents';
import {
  AccountingAuditReadGuard,
  CounterpartyNamesReader,
  PostingAuditUnitOfWork,
} from '../features/accounting/adapters/AuditAdapters';
import { AccountingReportService } from '../features/accounting/services/AccountingReportService';
import { CashFlowReportService } from '../features/accounting/services/CashFlowReportService';
import { PeriodComparisonReportService } from '../features/accounting/services/PeriodComparisonReportService';
import { DailyJournalReportService } from '../features/accounting/services/DailyJournalReportService';
import { AgingReportService } from '../features/accounting/services/AgingReportService';
import { CashForecastReportService } from '../features/accounting/services/CashForecastReportService';
import { ReconciliationService } from '../features/accounting/services/ReconciliationService';
import { ReferentialMappingService } from '../features/accounting/services/ReferentialMappingService';
import { ReferentialCatalogService } from '../features/accounting/services/ReferentialCatalogService';
import { SourceDocumentUploadService } from '../features/accounting/services/SourceDocumentUploadService';
import { DocumentAttachmentService } from '../features/accounting/services/DocumentAttachmentService';
import { DataExchangeExportService } from '../features/accounting/services/DataExchangeExportService';
import { ReceiptService } from '../features/accounting/services/ReceiptService';
import { DanfeService } from '../features/accounting/services/DanfeService';
import { DataExchangeImportService } from '../features/accounting/services/DataExchangeImportService';
import { SpedGenerationService } from '../features/accounting/services/SpedGenerationService';
import { SpedEcfGenerationService } from '../features/accounting/services/SpedEcfGenerationService';
import { SpedEcfRealGenerationService } from '../features/accounting/services/SpedEcfRealGenerationService';
import { ExerciseClosingService } from '../features/accounting/services/ExerciseClosingService';
import { PayableService } from '../features/accounting/services/PayableService';
import { ReceivableService } from '../features/accounting/services/ReceivableService';
import { ReconcilePendingRecorder } from '../features/accounting/services/reconcilePendingRecorder';
import { DimensionService } from '../features/accounting/services/DimensionService';
import { DimensionReportService } from '../features/accounting/services/DimensionReportService';
import { TieOutDiagnosticService } from '../features/accounting/services/TieOutDiagnosticService';
import { DynamicTableProductRefLookup } from '../features/accounting/services/ProductRefLookup';
import { DynamicTablePhysicalStockSync } from '../features/accounting/services/PhysicalStockSync';
import type { ProductRefPort, StockRowPort, StockRowWriterPort, UnitRowPort } from '../features/accounting/ports/OriginPorts';
import { CounterpartyService } from '../features/accounting/services/CounterpartyService';
import { AccountingContactService } from '../features/accounting/services/AccountingContactService';
import { AccountantAssignmentService } from '../features/accounting/services/AccountantAssignmentService';
import { AccountingScopeResolver, type IAccountingScopeResolver } from '../features/accounting/services/AccountingScopeResolver';
import { AccountingPolicyVersionService } from '../features/accounting/services/AccountingPolicyVersionService';
import { PaymentAccountService } from '../features/accounting/services/PaymentAccountService';
import { FiscalCertificateService } from '../features/accounting/services/FiscalCertificateService';
import { resolveUnitCnpjFromUnits, resolveUnitNameFromUnits } from '../features/accounting/services/unitCnpj';
import { CollectionChargeService } from '../features/accounting/services/CollectionChargeService';
import { ReleaseReportService } from '../features/accounting/services/ReleaseReportService';
import { JobWatermarkRepository } from '../jobs/repositories/JobWatermarkRepository';
import { SubledgerRedriveRepository } from '../jobs/repositories/SubledgerRedriveRepository';
import { MercadoPagoCollectionProvider } from '../features/accounting/adapters/collection/MercadoPagoCollectionProvider';
import { TaxAssessmentService } from '../features/accounting/services/TaxAssessmentService';
import { PresumidoTetoService } from '../features/accounting/services/PresumidoTetoService';
import { TaxAssessmentPeriodosService } from '../features/accounting/services/TaxAssessmentPeriodosService';
import { ComplianceCycleService } from '../features/accounting/services/ComplianceCycleService';
import { MitExportService } from '../features/accounting/services/MitExportService';
import { ReinfService } from '../features/accounting/services/ReinfService';
import { SimplesEntradasService } from '../features/accounting/services/SimplesEntradasService';
import { ReceitaFiscalService } from '../features/accounting/services/ReceitaFiscalService';
import { ReceitaFiscalRecebimentoService } from '../features/accounting/services/ReceitaFiscalRecebimentoService';
import { SimplesIssRetidoService } from '../features/accounting/services/SimplesIssRetidoService';
import { SimplesApuracaoService } from '../features/accounting/services/SimplesApuracaoService';
import { SimplesDeclaracaoService } from '../features/accounting/services/SimplesDeclaracaoService';
import { SimplesRegistroCaixaService } from '../features/accounting/services/SimplesRegistroCaixaService';
import { SimplesCreditoIncobravelRepository } from '../features/accounting/repositories/SimplesCreditoIncobravelRepository';
import type { ISimplesCreditoIncobravelRepository } from '../features/accounting/repositories/ISimplesCreditoIncobravelRepository';
import { PisCofinsAssessmentService } from '../features/accounting/services/PisCofinsAssessmentService';
import { IbsCbsAssessmentService, type RevenueAccountsPort } from '../features/accounting/services/IbsCbsAssessmentService';
import { IbsCbsPacoteRepository } from '../features/accounting/repositories/IbsCbsPacoteRepository';
import { AccountingDeliveryService } from '../features/accounting/services/AccountingDeliveryService';
import { AccountingReviewService } from '../features/accounting/services/AccountingReviewService';
import { InventoryService } from '../features/accounting/services/InventoryService';
import { StockAdjustmentService } from '../features/accounting/services/StockAdjustmentService';
import { OpeningOverlapService } from '../features/accounting/services/OpeningOverlapService';
import { StockOriginReader } from '../features/accounting/services/StockOriginReader';
import { NfeImportService } from '../features/accounting/services/NfeImportService';
import { NfeSaleReconciliationService } from '../features/accounting/services/NfeSaleReconciliationService';
import { NfePreviewService } from '../features/accounting/services/NfePreviewService';
import { ReconcilePendingService } from '../features/accounting/services/ReconcilePendingService';
import { BankSettlementService } from '../features/accounting/services/BankSettlementService';
import { AccountingScopeSettingsService } from '../features/accounting/services/AccountingScopeSettingsService';
import { FiscalProfileService } from '../features/accounting/services/FiscalProfileService';
import { ServiceFiscalProfileService } from '../features/accounting/services/ServiceFiscalProfileService';
import { ProductFiscalProfileService } from '../features/accounting/services/ProductFiscalProfileService';
import { IssBeneficioMunicipalService } from '../features/accounting/services/IssBeneficioMunicipalService';
import { ProductDestinationService } from '../features/accounting/services/ProductDestinationService';
import { InsumoStockCountService } from '../features/accounting/services/InsumoStockCountService';
import { CompanyFiscalProfileService } from '../features/accounting/services/CompanyFiscalProfileService';
import { CompanySignerService } from '../features/accounting/services/CompanySignerService';
import { PartnerService } from '../features/accounting/services/PartnerService';
import { DpModuleService } from '../features/dp/services/DpModuleService';
import { DpModuloAtivacaoRepository } from '../features/dp/repositories/DpModuloAtivacaoRepository';
import { DpCadastroService } from '../features/dp/services/DpCadastroService';
import { DpCadastroRepository } from '../features/dp/repositories/DpCadastroRepository';
import { DpVinculoService } from '../features/dp/services/DpVinculoService';
import { DpVinculoRepository } from '../features/dp/repositories/DpVinculoRepository';
import { DpRubricaService } from '../features/dp/services/DpRubricaService';
import { DpAfastamentoFeriasService } from '../features/dp/services/DpAfastamentoFeriasService';
import { DpAfastamentoFeriasRepository } from '../features/dp/repositories/DpAfastamentoFeriasRepository';
import { DpDependenteService } from '../features/dp/services/DpDependenteService';
import { DpDependenteRepository } from '../features/dp/repositories/DpDependenteRepository';
import { DpLancamentoService } from '../features/dp/services/DpLancamentoService';
import { DpLancamentoRepository } from '../features/dp/repositories/DpLancamentoRepository';
import type { EmployeeRowLookup } from '../features/dp/ports/EmployeeRowLookup';
import { DP_AUDIT_KEYRING } from '../features/dp/models/vinculo';
import { loadKeyring } from './secretBox';
import { DpPolicy } from '../features/dp/policies/DpPolicy';
import { DpPortResolver, type DpPortImplementations } from '../features/dp/ports/DpPortResolver';
import { WithholdingProfileService } from '../features/accounting/services/WithholdingProfileService';
import { WithholdingService } from '../features/accounting/services/WithholdingService';
import { SufferedWithholdingService } from '../features/accounting/services/SufferedWithholdingService';
import { ProfitDistributionService } from '../features/accounting/services/ProfitDistributionService';
import { InterestOnEquityService } from '../features/accounting/services/InterestOnEquityService';
import { DepreciationRateService } from '../features/accounting/services/DepreciationRateService';
import { FixedAssetClassService } from '../features/accounting/services/FixedAssetClassService';
import { FixedAssetService } from '../features/accounting/services/FixedAssetService';
import { DepreciationService } from '../features/accounting/services/DepreciationService';
import { FixedAssetParteBReader } from '../features/accounting/paises/br/services/FixedAssetParteBReader';
import { FiscalDocumentEmissionService } from '../features/accounting/services/FiscalDocumentEmissionService';
import { FiscalDocumentLifecycleService } from '../features/accounting/services/FiscalDocumentLifecycleService';
import { IssRetidoAliquotaService } from '../features/accounting/services/IssRetidoAliquotaService';
import { IssRetidoContabilService } from '../features/accounting/services/IssRetidoContabilService';
import { resolveAccountingScopeInternal } from '../features/platform/public/resolveAccountingScopeInternal';
import { FiscalNumberVoidService } from '../features/accounting/services/FiscalNumberVoidService';
import { LalurService } from '../features/accounting/paises/br/services/LalurService';
import { PackageBalanceService } from '../features/packages/services/PackageBalanceService';
import { AvailabilityService } from '../features/scheduling/services/AvailabilityService';
import { PackageAcceptanceService } from '../features/packages/services/PackageAcceptanceService';
import { AccountingSyncService } from '../features/accounting/services/AccountingSyncService';
import { serializeReload } from '../features/accountingBinding/domain/serializeReload';
import { CrmReceivableBridge } from '../features/accounting/services/bridges/CrmReceivableBridge';
// BE-INCR-BINDING-PRESS (F-P1-3a, item 14 do BRIEF) — os 5 mappers-à-mão de salão saíram daqui:
// o array de IAccountingEventMapper agora é CONSTRUÍDO a partir do binding compilado do salão +
// o intérprete fixo (`buildSaleAccountingMappers`, abaixo). As classes de mapper continuam
// existindo em `features/accounting/domain/mappers/*` (são a referência do golden test, Fases 0/1),
// só não são mais instanciadas em produção por este factory.
import { archetypeCatalog } from '../features/accountingBinding/domain/archetypes/catalog';
import { SALE_BINDING_V2 } from '../features/accountingBinding/domain/fixtures/saleBinding';
import { InterpretedEventMapper } from '../features/accountingBinding/domain/interpreter/InterpretedEventMapper';
// A Prensa (BE-INCR-BINDING-PRESS, item 15 do BRIEF, Fase B) — fiação das 3 rotas
// POST /accounting-binding/compile|validate, GET /accounting-binding.
import { AccountingBindingPolicy } from '../features/accountingBinding/policies/AccountingBindingPolicy';
import { AccountingBindingRepository } from '../features/accountingBinding/repositories/AccountingBindingRepository';
// BE-INCR-BINDING-FEEDER (FATIA A) — o alimentador; getter registrado abaixo (getAccountingBindingFeederService).
import { AccountingBindingFeederService } from '../features/accountingBinding/services/AccountingBindingFeederService';
import { BindingCompileService } from '../features/accountingBinding/services/BindingCompileService';
import type { IBindingAuditPort } from '../features/accountingBinding/services/BindingCompileService';
import { BindingValidationService } from '../features/accountingBinding/services/BindingValidationService';
import { BindingActivationService } from '../features/accountingBinding/services/BindingActivationService';
import type {
  ActivationChartPort,
  ActivationPeriodPort,
} from '../features/accountingBinding/services/BindingActivationService';
// BE-INCR-KIT-SETOR PR-2 — instalação do kit de setor (activate-default + installSectorKitCli).
import { Prisma } from 'generated/prisma';
import { KitInstallService, type KitVersionsLookup } from '../features/sectorKits/services/KitInstallService';
import { ServiceFiscalSuggestionService } from '../features/sectorKits/services/ServiceFiscalSuggestionService';
import { declaredEventKeys } from '../features/sectorKits/domain/registry';
import { KitTraceService } from '../features/sectorKits/services/KitTraceService';
import type {
  IKitAuditPort,
  KitChartPort,
  KitReferentialPort,
  KitRegime,
  KitRegimePort,
  KitRoleDefaultsPort,
  KitOverrideAccountPort,
} from '../features/sectorKits/services/kitInstallPorts';
import { KitInstallationRepository } from '../features/sectorKits/repositories/KitInstallationRepository';
import { SectorKitPolicy } from '../features/sectorKits/policies/SectorKitPolicy';
// BE-INCR-KIT-SETOR PR-3 — ajuste papel→conta do contador (rotas /accounting-kit/role-overrides + compile).
import { RoleAccountOverrideRepository } from '../features/sectorKits/repositories/RoleAccountOverrideRepository';
import { RoleOverrideSource } from '../features/sectorKits/services/RoleOverrideSource';
import { RoleAccountOverrideService } from '../features/sectorKits/services/RoleAccountOverrideService';
// BE-INCR-KIT-SETOR PR-4 — atualização do kit em 3 níveis (CLI do deploy + rotas de pendência).
import { KitUpgradeRepository } from '../features/sectorKits/repositories/KitUpgradeRepository';
import { KitUpgradeService } from '../features/sectorKits/services/KitUpgradeService';
import { KitPendingService } from '../features/sectorKits/services/KitPendingService';
import type { KitTenantStatePort, KitUpgradeWritePort } from '../features/sectorKits/services/kitUpgradePorts';
import type { TenantAccount } from '../features/sectorKits/services/classifyKitDiff';
import prismaClient from './prisma';
import { SalesCancellationService } from '../features/sales/services/SalesCancellationService';
import { RegisterPaymentService } from '../features/sales/services/RegisterPaymentService';
import { SALE_TRANSACTION_TIMEOUT_MS, SaleCreationService } from '../features/sales/services/SaleCreationService';
import { SaleFiscalGuardService } from '../features/sales/services/SaleFiscalGuardService'; // EFICIENCIA-FISCAL PR-1
import { TaxOptimizationService } from '../features/accounting/services/TaxOptimizationService'; // EFICIENCIA-FISCAL PR-1
import { TaxSimulationService } from '../features/accounting/services/TaxSimulationService'; // EFICIENCIA-FISCAL PR-3
import { TaxOptimizationReportService } from '../features/accounting/services/TaxOptimizationReportService'; // EFICIENCIA-FISCAL PR-4
import { loadUnconditionalDiscountCents } from '../features/accounting/services/bridges/saleItems'; // EFICIENCIA-FISCAL PR-4
import { ServicoFiscalAvaliacaoService } from '../features/accounting/services/ServicoFiscalAvaliacaoService';
import { TaxOptimizationRepository } from '../features/accounting/repositories/TaxOptimizationRepository'; // EFICIENCIA-FISCAL PR-1
import type { ITaxOptimizationRepository } from '../features/accounting/repositories/ITaxOptimizationRepository';
import { PresetSyncService } from '../features/dynamicTables/services/PresetSyncService';
import { ModuleInstallService } from '../features/dynamicTables/services/ModuleInstallService';
import { AttachmentService } from '../features/attachments/services/AttachmentService';
import { SavedTableViewService } from '../features/savedViews/services/SavedTableViewService';
import { LlmCredentialService } from '../features/teammates/services/LlmCredentialService';
import { TeammateService } from '../features/teammates/services/TeammateService';
import { ProposalInboxService, TableRowProposalDispatcher } from '../features/teammates/services/ProposalInboxService';
import { TeammateTurnExecutor } from '../features/teammates/services/TeammateTurnExecutor';
import { TeammateRunner } from '../features/teammates/services/TeammateRunner';
import { TeammateLlmCaller } from '../features/teammates/services/TeammateLlmCaller';
import { LlmBudgetService } from '../features/teammates/services/LlmBudgetService';
import { TeammateTurnLimits, resolveMaxHops } from '../features/teammates/services/TeammateTurnLimits';
import { LimitReachedProposalDispatcher } from '../features/teammates/services/LimitReachedProposalDispatcher';
import { TeammateUsageRepository } from '../features/teammates/repositories/TeammateUsageRepository';
import { AgentTurnRepository, TurnContextRepository } from '../features/teammates/repositories/AgentTurnRepository';
import { AnthropicLlmProvider } from './llm/AnthropicLlmProvider';
import { GeminiLlmProvider } from './llm/GeminiLlmProvider';
import { OpenAiLlmProvider } from './llm/OpenAiLlmProvider';
import { TenantAccessPolicy } from '../features/tenantAccess/policies/TenantAccessPolicy';
import { TenantInviteRepository } from '../features/tenantAccess/repositories/TenantInviteRepository';
import { TenantMemberRepository } from '../features/tenantAccess/repositories/TenantMemberRepository';
import { TenantRoleRepository } from '../features/tenantAccess/repositories/TenantRoleRepository';
import { TenantInviteService } from '../features/tenantAccess/services/TenantInviteService';
import { TenantMemberService } from '../features/tenantAccess/services/TenantMemberService';
import { TenantRoleService } from '../features/tenantAccess/services/TenantRoleService';
import { StateManager } from '../features/interview/services/CustomizationService/StateManager';
import { CustomizationService } from '../features/interview/services/CustomizationService/CustomizationService';
import { InterviewService } from '../features/interview/services/InterviewService/InterviewService';
import { PresetService } from '../features/dynamicTables/services/PresetService';
import { FieldCustomizationService } from '../features/interview/services/FieldCustomizationService';
import { SystemProvisioningService } from '../features/onboarding/services/SystemProvisioningService';
import * as attachmentStorage from './attachmentStorage';
import {
  CadastroImportRetentionService,
  type ICadastroImportRetentionService,
} from '../features/integration/services/CadastroImportRetentionService';
import { kpiCacheService } from '../features/analytics/services/KpiCacheService';
import { DynamicTableWriteEffects } from '../features/integration/services/DynamicTableWriteEffects';
import { SystemProvisioningPolicy } from '../features/onboarding/policies/SystemProvisioningPolicy';

// Lib - External Services
import { OpenAIService as ChatOpenAIService } from './openai/OpenAIService';
import { getVecIndex } from './vector/sqliteVec';
import { UserEmbedder } from './embedding/UserEmbedder';
import { InstanceEmbeddingKeyResolver } from './embedding/InstanceEmbeddingKeyResolver';
import { OpenAIEmbeddingProvider } from './embedding/OpenAIEmbeddingProvider';
import { GeminiEmbeddingProvider } from './embedding/GeminiEmbeddingProvider';
import { UserEmbeddingKeyResolver } from './embedding/UserEmbeddingKeyResolver';
import { DocumentAiUsageRepository } from '../features/documents/repositories/DocumentAiUsageRepository';
import { EmbeddingPreferenceRepository } from '../features/documents/repositories/EmbeddingPreferenceRepository';
import { DocumentAiUsageMeter } from '../features/documents/services/DocumentAiUsageMeter';
import { ChunkReindexService } from '../features/documents/services/ChunkReindexService';
import { DocumentReindexService } from '../features/documents/services/DocumentReindexService';
import { DocumentProcessingPipeline } from '../features/documents/services/DocumentProcessingPipeline';
import { DocumentJobService } from '../features/documents/services/DocumentJobService';
import { ContextKeyResolver, DocumentContextGenerator } from '../features/documents/services/DocumentContextGenerator';
import { getDocumentQueue } from '../features/documents/adapters/documentQueueRegistry';
import { DocumentFileStore } from './documentFileStore';
import { EmbeddingPreferenceService } from '../features/documents/services/EmbeddingPreferenceService';
import { reindexOnCredentialChange } from '../features/documents/services/reindexOnCredentialChange';

// Interfaces
import type { IChatInstanceRepository } from '../features/chatInstances/repositories/IChatInstanceRepository';
import type { IChatMessageRepository } from '../features/chatMessages/repositories/IChatMessageRepository';
import type { IDashboardLayoutRepository } from '../features/dashboardLayout/repositories/IDashboardLayoutRepository';
import type { IDocumentRepository } from '../features/documents/repositories/IDocumentRepository';
import type { IUserRepository } from '../features/users/repositories/IUserRepository';
import type { IChunkVectorRepository } from '../features/documents/repositories/IChunkVectorRepository';
import type { IDynamicTableRepository } from '../features/dynamicTables/repositories/IDynamicTableRepository';
import type { IChatInstancePolicy } from '../features/chatInstances/policies/IChatInstancePolicy';
import type { IChatMessagePolicy } from '../features/chatMessages/policies/IChatMessagePolicy';
import type { IDashboardLayoutPolicy } from '../features/dashboardLayout/policies/IDashboardLayoutPolicy';
import type { IDocumentPolicy } from '../features/documents/policies/IDocumentPolicy';
import type { IUserPolicy } from '../features/users/policies/IUserPolicy';
import type { IDynamicTablePolicy } from '../features/dynamicTables/policies/IDynamicTablePolicy';
import type { IChatService } from '../features/chat/services/IChatService';
import type { IActionProposalRepository } from '../features/chat/repositories/IActionProposalRepository';
import type { IKnowledgeGraphRepository } from '../features/chat/repositories/IKnowledgeGraphRepository';
import type { IAttachmentRepository } from '../features/attachments/repositories/IAttachmentRepository';
import type { IAttachmentPolicy } from '../features/attachments/policies/IAttachmentPolicy';
import type { ISavedTableViewRepository } from '../features/savedViews/repositories/ISavedTableViewRepository';
import type { ILlmCredentialRepository } from '../features/teammates/repositories/ILlmCredentialRepository';
import type { ITeammateRepository } from '../features/teammates/repositories/ITeammateRepository';
import type { IMcpServerRepository } from '../features/teammates/repositories/IMcpServerRepository';
import type { IInterviewSessionRepository } from '../features/interview/repositories/IInterviewSessionRepository';
import type { ISavedTableViewPolicy } from '../features/savedViews/policies/ISavedTableViewPolicy';
import type { ILlmCredentialPolicy } from '../features/teammates/policies/ILlmCredentialPolicy';
import type { ITeammatePolicy } from '../features/teammates/policies/ITeammatePolicy';
import type { ISystemProvisioningPolicy } from '../features/onboarding/policies/ISystemProvisioningPolicy';
import type { IAccountingEventMapper } from '../features/accounting/domain/mappers/IAccountingEventMapper';
import type { PostEntryInput } from '../features/accounting/dtos/PostingDto';
import type { AccountingScope } from '../features/platform/public/accountingScope.types';
import type { IAccountingBindingRepository } from '../features/accountingBinding/repositories/IAccountingBindingRepository';
import type { BindingScope } from '../features/accountingBinding/public/bindingScope.types';
import { AccountingBindingV1Schema } from '../features/accountingBinding/dtos/AccountingBindingDto';
import { ValidationError } from './errors';
import type { ChartLookupPort, PostingValidatePort } from '../features/accountingBinding/models/types';
import type { IAccountRepository } from '../features/accounting/repositories/IAccountRepository';
import type { IJournalEntryRepository } from '../features/accounting/repositories/IJournalEntryRepository';
import type { IPostingRepository } from '../features/accounting/repositories/IPostingRepository';
import type { IAccountingPeriodRepository } from '../features/accounting/repositories/IAccountingPeriodRepository';
import type { IAccountingContactRepository } from '../features/accounting/repositories/IAccountingContactRepository';
import type { IPaymentAccountRepository } from '../features/accounting/repositories/IPaymentAccountRepository';
import type { IFiscalCertificateRepository } from '../features/accounting/repositories/IFiscalCertificateRepository';
import type { ICollectionChargeRepository } from '../features/accounting/repositories/ICollectionChargeRepository';
import type { ITaxAssessmentRepository } from '../features/accounting/repositories/ITaxAssessmentRepository';
import type { IMitExportRepository } from '../features/accounting/repositories/IMitExportRepository';
import type { IReinfBatchRepository } from '../features/accounting/repositories/IReinfBatchRepository';
import type { ISimplesEntradasRepository } from '../features/accounting/repositories/ISimplesEntradasRepository';
import type { IReceitaFiscalRepository } from '../features/accounting/repositories/IReceitaFiscalRepository';
import type { IReceitaFiscalRecebimentoRepository } from '../features/accounting/repositories/IReceitaFiscalRecebimentoRepository';
import type { ISimplesApuracaoRepository } from '../features/accounting/repositories/ISimplesApuracaoRepository';
import type { ISimplesDeclaracaoRepository } from '../features/accounting/repositories/ISimplesDeclaracaoRepository';
import type { IAccountingDeliveryRepository } from '../features/accounting/repositories/IAccountingDeliveryRepository';
import type { IAccountingReviewRepository } from '../features/accounting/repositories/IAccountingReviewRepository';
import type { IAccountantAssignmentRepository } from '../features/accounting/repositories/IAccountantAssignmentRepository';
import type { IAccountingPolicyVersionRepository } from '../features/accounting/repositories/IAccountingPolicyVersionRepository';
import type { IAuditRepository } from '../features/platform/repositories/IAuditRepository';
import type { IAccountingScopeResetRepository } from '../features/accounting/repositories/IAccountingScopeResetRepository';
import type { IDocumentAttachmentRepository } from '../features/accounting/repositories/IDocumentAttachmentRepository';
import type { IReconciliationRepository } from '../features/accounting/repositories/IReconciliationRepository';
import type { IDataExchangeRepository } from '../features/accounting/repositories/IDataExchangeRepository';
import type { ISourceProvenanceRepository } from '../features/accounting/repositories/ISourceProvenanceRepository';
import type { IReferentialMappingRepository } from '../features/accounting/repositories/IReferentialMappingRepository';
import type { IReferentialAccountRepository } from '../features/accounting/repositories/IReferentialAccountRepository';
import type { IPayableRepository } from '../features/accounting/repositories/IPayableRepository';
import type { IReceivableRepository } from '../features/accounting/repositories/IReceivableRepository';
import type { IDimensionRepository } from '../features/accounting/repositories/IDimensionRepository';
import type { ICounterpartyRepository } from '../features/accounting/repositories/ICounterpartyRepository';
import type { IInventoryRepository } from '../features/accounting/repositories/IInventoryRepository';
import type { IReconcilePendingRepository } from '../features/accounting/repositories/IReconcilePendingRepository';
import type { IStockAdjustmentRepository } from '../features/accounting/repositories/IStockAdjustmentRepository';
import type { IBankSettlementRepository } from '../features/accounting/repositories/IBankSettlementRepository';
import type { IFiscalProfileRepository } from '../features/accounting/repositories/IFiscalProfileRepository';
import type { IServiceFiscalProfileRepository } from '../features/accounting/repositories/IServiceFiscalProfileRepository';
import type { IProductFiscalProfileRepository } from '../features/accounting/repositories/IProductFiscalProfileRepository';
import type { IIssBeneficioMunicipalRepository } from '../features/accounting/repositories/IIssBeneficioMunicipalRepository';
import type { IProductDestinationDefaultRepository } from '../features/accounting/repositories/IProductDestinationDefaultRepository';
import type { ICompanyFiscalProfileRepository } from '../features/accounting/repositories/ICompanyFiscalProfileRepository';
import type { ICompanySignerRepository } from '../features/accounting/repositories/ICompanySignerRepository';
import type { IPartnerRepository } from '../features/accounting/repositories/IPartnerRepository';
import type { IDpModuloAtivacaoRepository } from '../features/dp/repositories/IDpModuloAtivacaoRepository';
import type { IDpCadastroRepository } from '../features/dp/repositories/IDpCadastroRepository';
import { DpConvencaoEstabelecimentoRepository } from '../features/dp/repositories/DpConvencaoEstabelecimentoRepository';
import { DpConvencaoEstabelecimentoService } from '../features/dp/services/DpConvencaoEstabelecimentoService';
import type { IDpVinculoRepository } from '../features/dp/repositories/IDpVinculoRepository';
import type { IDpAfastamentoFeriasRepository } from '../features/dp/repositories/IDpAfastamentoFeriasRepository';
import type { IDpDependenteRepository } from '../features/dp/repositories/IDpDependenteRepository';
import type { IDpLancamentoRepository } from '../features/dp/repositories/IDpLancamentoRepository';
import type { IDpPolicy } from '../features/dp/policies/IDpPolicy';
import type { IWithholdingProfileRepository } from '../features/accounting/repositories/IWithholdingProfileRepository';
import type { ITaxWithholdingReadPort, ITaxWithholdingRepository } from '../features/accounting/repositories/ITaxWithholdingRepository';
import type { IProfitDistributionRepository } from '../features/accounting/repositories/IProfitDistributionRepository';
import type { IInterestOnEquityRepository } from '../features/accounting/repositories/IInterestOnEquityRepository';
import type { IDepreciationRateRepository } from '../features/accounting/repositories/IDepreciationRateRepository';
import type { IFixedAssetClassRepository } from '../features/accounting/repositories/IFixedAssetClassRepository';
import type { IFixedAssetRepository } from '../features/accounting/repositories/IFixedAssetRepository';
import type { IFiscalDocumentRepository } from '../features/accounting/repositories/IFiscalDocumentRepository';
import type { IFiscalNumberVoidRepository } from '../features/accounting/repositories/IFiscalNumberVoidRepository';
import type { ILalurRepository } from '../features/accounting/paises/br/repositories/ILalurRepository';
import type { IAccountingPolicy } from '../features/accounting/policies/IAccountingPolicy';
import type { IAccountingScopeResetPolicy } from '../features/accounting/policies/IAccountingScopeResetPolicy';
import type { IPackageBalanceRepository } from '../features/packages/repositories/IPackageBalanceRepository';
import type { IPackageBalancePolicy } from '../features/packages/policies/IPackageBalancePolicy';
import type { ISchedulingRowRepository } from '../features/scheduling/repositories/ISchedulingRowRepository';
import type { ISchedulingPolicy } from '../features/scheduling/policies/ISchedulingPolicy';
import type { IPackageAcceptanceRepository } from '../features/packages/repositories/IPackageAcceptanceRepository';
import type { IPackageAcceptancePolicy } from '../features/packages/policies/IPackageAcceptancePolicy';
import type { IProductCatalogPolicy } from '../features/integration/policies/IProductCatalogPolicy';

/**
 * BE-INCR-BINDING-PRESS (F-P1-3a, item 14 do BRIEF) — constrói o array de `IAccountingEventMapper`
 * do salão a partir do binding compilado (`domain/fixtures/saleBinding.ts`, Corpo C) + o catálogo de
 * arquétipos em código (`domain/archetypes/catalog.ts`, Corpo A), via o intérprete fixo
 * (`InterpretedEventMapper`, Corpo D) — em vez dos 5 mappers escritos à mão. Pré-condição deste
 * swap: `goldenPhase1.test.ts` verde (item 12 do BRIEF) — a saída byte-idêntica está provada ANTES
 * deste código existir, não depois. `AccountingSyncService` recebe exatamente o mesmo shape de
 * array que recebia antes (`IAccountingEventMapper[]`) — zero linha tocada em
 * `AccountingSyncPort`/`AccountingSyncService`/bridges.
 */
function buildSaleAccountingMappers(): IAccountingEventMapper[] {
  // BE-INCR-PLANO-4-NIVEIS (L8): o bootstrap usa o binding do plano de 4 níveis (o mesmo do kit v3 do salão).
  return SALE_BINDING_V2.eventBindings.map((binding) => {
    const archetype = archetypeCatalog.get(binding.archetypeKey);
    if (!archetype) {
      throw new Error(
        `Binding do salão referencia o arquétipo '${binding.archetypeKey}' (eventKey ` +
          `'${binding.eventKey}'), ausente do catálogo — fiação da Fase B quebrada.`,
      );
    }
    return new InterpretedEventMapper(archetype, binding);
  });
}

/**
 * BE-INCR-BINDING-PRESS (item 15 do BRIEF, Fase B) — `BindingScope` (accountingBinding, própria,
 * não importada de `features/accounting` — ver header de `IAccountingBindingRepository.ts`) tem os
 * MESMOS 3 campos de `AccountingScope`, mais os 3 constantes de tenancy de ledger que o domínio
 * contábil fixa hoje (`resolveAccountingScopeInternal`). Fora dos DOIS módulos (nem accountingBinding, nem
 * accounting importam um ao outro além dos contratos nomeados) é o único lugar que pode traduzir
 * um pro outro sem violar a fronteira do item 13.
 */
function bindingScopeToAccountingScope(scope: BindingScope): AccountingScope {
  return { ...resolveAccountingScopeInternal({ userId: scope.ownerUserId }, scope.unitId), actorUserId: scope.actorUserId };
}

/**
 * `ChartLookupPort` real (item 15 do BRIEF) — adapta `AccountRepository.findByCode` (contrato de
 * `features/accounting`) para a porta que `BindingValidationService` (Corpo B) consome
 * (`models/types.ts`, sem `scope` no parâmetro — o plano de contas É escopado por tenant, então o
 * `scope` precisa estar fechado no adaptador ANTES da chamada, não vir por parâmetro). Só devolve
 * `code/nature/acceptsEntries` — o resto do `Account` real (id, timestamps) não é do contrato.
 */
function buildAccountingBindingChartLookup(accountRepo: IAccountRepository, scope: AccountingScope): ChartLookupPort {
  return {
    async findLeafAccountByCode(code: string) {
      const account = await accountRepo.findByCode(scope, code);
      if (!account) return null;
      return { code: account.code, nature: account.nature, acceptsEntries: account.acceptsEntries };
    },
  };
}

/**
 * Lacuna #826-2 — `RevenueAccountsPort` real: lê os papéis `receita-serviço` / `receita-revenda` do evento
 * `revenue_recognition` dos bindings ATIVOS da unidade (a mesma fonte que o RevenueRecognitionArchetype credita).
 * Aqui, fora dos dois módulos, pelo mesmo motivo do `bindingScopeToAccountingScope`. Dois bindings ativos com
 * contas diferentes para o mesmo papel ⇒ 400 (não há como escolher); sem binding ⇒ null (o serviço cai no plano padrão).
 */
function buildIbsCbsRevenueAccounts(bindingRepo: IAccountingBindingRepository): RevenueAccountsPort {
  return {
    async contasDeReceita(scope) {
      const rows = await bindingRepo.findMany({ ownerUserId: scope.ownerUserId, actorUserId: scope.actorUserId, unitId: scope.unitId }, { status: 'Active' });
      const achado: Record<'receita-serviço' | 'receita-revenda', Set<string>> = { 'receita-serviço': new Set(), 'receita-revenda': new Set() };
      for (const row of rows) {
        for (const b of AccountingBindingV1Schema.parse(JSON.parse(row.payload)).eventBindings) {
          if (b.archetypeKey !== 'revenue_recognition') continue;
          for (const r of b.roleSlots) if (r.role === 'receita-serviço' || r.role === 'receita-revenda') achado[r.role].add(r.accountCode);
        }
      }
      const unico = (role: keyof typeof achado) => {
        const codes = [...achado[role]];
        if (codes.length > 1) throw new ValidationError(`bindings ativos da unidade divergem no papel '${role}' (${codes.join(', ')}) — reclassificação IBS/CBS não sabe qual debitar.`);
        return codes[0] ?? null;
      };
      return { servico: unico('receita-serviço'), revenda: unico('receita-revenda') };
    },
  };
}

/**
 * LAC-B — portas de pré-condição do `activate-default` (`BindingActivationService`), fechadas sobre o
 * escopo pelo mesmo motivo do `ChartLookupPort` acima. O chart instala pelo canônico
 * `PostingService.ensureChartOfAccounts` (cria-se-faltar, restaura soft-deleted); o período passa
 * pelo `PeriodService` (policy `canClosePeriod` + transição auditada `period.opened`).
 */
function buildActivationChartPort(
  accountRepo: IAccountRepository,
  postingService: PostingService,
  scope: AccountingScope,
): ActivationChartPort {
  return {
    async listChart() {
      const accounts = await accountRepo.findManyByUnit(scope);
      return accounts.map((a) => ({ code: a.code, nature: a.nature, acceptsEntries: a.acceptsEntries }));
    },
    async installCanonicalChart() {
      await postingService.ensureChartOfAccounts(scope);
    },
  };
}

function buildActivationPeriodPort(
  periodRepo: IAccountingPeriodRepository,
  periodService: PeriodService,
  scope: AccountingScope,
): ActivationPeriodPort {
  return {
    async status(year, month) {
      const period = await periodRepo.findByYearMonth(scope, year, month);
      return period ? (period.status as 'FUTURE' | 'OPEN' | 'SOFT_CLOSED' | 'HARD_CLOSED') : 'MISSING';
    },
    async seedAndOpen(year, month) {
      const periods = await periodService.seedYear(scope, year);
      const period = periods.find((p) => p.month === month);
      if (period && period.status === 'FUTURE') await periodService.openPeriod(scope, period.id);
    },
  };
}

/** A instância que o razão usa (composição BR). Sai daqui para o `sectorKits`, cuja fronteira não importa `accounting/paises/**`. */
export { ecdChartStructureRule };

/**
 * BE-INCR-KIT-SETOR PR-2 — portas do `KitInstallService`, fechadas sobre o escopo (o `sectorKits` não importa
 * `features/accounting`). Cada uma reusa o serviço/repositório dono do dado; nenhuma escreve por fora dele.
 */
export function buildKitChartPort(
  accountRepo: IAccountRepository,
  postingService: PostingService,
  scope: AccountingScope,
  chartStructureRule: ChartStructureRule,
): KitChartPort {
  return {
    ...buildActivationChartPort(accountRepo, postingService, scope),
    async createAccountIfAbsent(account, { publicadoPreL8 }) {
      if (await accountRepo.findByCode(scope, account.code)) return 'exists';
      // A mesma regra do `PostingService.createAccount`. Kit publicado antes da L8 nasce com o plano da época (F-PBF1-13 a).
      if (!publicadoPreL8) {
        await chartStructureRule.assertNewAccount(
          { code: account.code, nature: account.nature as AccountNature, acceptsEntries: account.acceptsEntries },
          (code) => accountRepo.findByCode(scope, code),
        );
      }
      try {
        await accountRepo.create({
          userId: scope.ownerUserId,
          unitId: scope.unitId,
          code: account.code,
          name: account.name,
          nature: account.nature,
          acceptsEntries: account.acceptsEntries,
        });
        return 'created';
      } catch (error) {
        // Só existe como linha soft-deleted (o @@unique não exclui deletedAt): a conta foi apagada pelo contador e
        // o kit NUNCA a restaura (item 10.2) — ao contrário do `ensureChartOfAccounts` do canônico (F12).
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return 'deleted';
        throw error;
      }
    },
    async findLiveAccountId(code) {
      return (await accountRepo.findByCode(scope, code))?.id ?? null;
    },
  };
}

function buildKitRoleDefaultsPort(
  fiscalProfileRepo: IFiscalProfileRepository,
  settingsService: AccountingScopeSettingsService,
  fiscalProfileService: FiscalProfileService,
  scope: AccountingScope,
): KitRoleDefaultsPort {
  return {
    async hasFiscalProfile() {
      return (await fiscalProfileRepo.findByScope(scope)) !== null;
    },
    fillNullScopeSettings: (accountIds) => settingsService.fillNullAccounts(scope, accountIds),
    // Lacuna #826-1 (opção (a)): depois dos papéis do kit, os do plano padrão que o kit publicado não traz (IBS/CBS a recolher).
    fillNullFiscalProfile: async (accountIds) => [
      ...(await fiscalProfileService.fillNullAccounts(scope, accountIds)),
      ...(await fiscalProfileService.ensureCanonicalAccounts(scope)),
    ],
  };
}

function buildKitReferentialPort(
  catalogRepo: IReferentialAccountRepository,
  mappingRepo: IReferentialMappingRepository,
  mappingService: ReferentialMappingService,
  scope: AccountingScope,
): KitReferentialPort {
  return {
    async catalogLoaded(mappingVersion) {
      return (await catalogRepo.countByVersion(mappingVersion)) > 0;
    },
    async mappedAccountIds(mappingVersion) {
      return new Set((await mappingRepo.findManyByVersion(scope, mappingVersion)).map((m) => m.accountId));
    },
    async batchSet(mappingVersion, items) {
      await mappingService.batchSet(scope, { unitId: scope.unitId, mappingVersion, items });
      // IRRF-DISTRIBUICAO PR-1 item 6 (opção (b), provisória): a versão que o kit acabou de abrir também recebe o
      // referencial das folhas do plano padrão que o kit publicado não traz — senão a instalação nasce "não pronta".
      await mappingService.ensureCanonicalMappings(scope);
    },
  };
}

function buildKitRegimePort(
  companyRepo: ICompanyFiscalProfileRepository,
  fiscalProfileRepo: IFiscalProfileRepository,
  scope: AccountingScope,
): KitRegimePort {
  return {
    async companyRegime(ano) {
      return ((await companyRepo.findByYear(scope, ano))?.regime as KitRegime | undefined) ?? null;
    },
    async unitRegime() {
      return ((await fiscalProfileRepo.findByScope(scope))?.regimeTributario as KitRegime | undefined) ?? null;
    },
  };
}

/** `xxxAccountId` da linha → `xxxAccountCode` do kit, com o CÓDIGO da conta (o diff do PR-4 compara códigos). */
function accountFieldsByCode(row: object | null, codeById: Map<string, string>): Record<string, string | null> {
  if (!row) return {};
  return Object.fromEntries(
    Object.entries(row)
      .filter(([field]) => field.endsWith('AccountId'))
      .map(([field, id]) => [field.replace(/AccountId$/, 'AccountCode'), typeof id === 'string' ? (codeById.get(id) ?? null) : null]),
  );
}

/**
 * BE-INCR-KIT-SETOR PR-4 (item 26) — o estado contábil do tenant para o diff: contas (inclusive apagadas, com "tem
 * partida"), contas-padrão por código, referencial por ano, ano congelado (item 31: `ecfRecibo` ou período
 * `HARD_CLOSED`) e regime por ano (E-12.5: o da empresa no ano; sem ele, o da unidade). Só leitura.
 */
function buildKitTenantStatePort(
  accountRepo: IAccountRepository,
  postingRepo: IPostingRepository,
  settingsRepo: IBankSettlementRepository,
  fiscalProfileRepo: IFiscalProfileRepository,
  mappingRepo: IReferentialMappingRepository,
  companyRepo: ICompanyFiscalProfileRepository,
  periodRepo: IAccountingPeriodRepository,
  tables: DynamicTableReaderService,
  scope: AccountingScope,
): KitTenantStatePort {
  return {
    async unitName() {
      const units = await tables.tableOf(scope.ownerUserId, 'units');
      const name = units ? (await tables.rowIn(units, scope.unitId))?.data.name : null;
      return typeof name === 'string' && name.trim() ? name.trim() : null;
    },
    async load(years) {
      const rows = await accountRepo.findAllByUnitIncludingDeleted(scope);
      const codeById = new Map(rows.map((a) => [a.id, a.code]));
      const accounts: Record<string, TenantAccount> = {};
      for (const a of rows) {
        accounts[a.code] = {
          code: a.code,
          name: a.name,
          nature: a.nature,
          acceptsEntries: a.acceptsEntries,
          deleted: a.deletedAt !== null,
          hasPostings: await postingRepo.existsForAccount(scope, a.id),
        };
      }
      const fiscal = await fiscalProfileRepo.findByScope(scope);
      const referential: Record<string, Record<string, string>> = {};
      const frozenYears: string[] = [];
      const regimeByYear: Record<string, KitRegime | null> = {};
      for (const year of years) {
        referential[year] = Object.fromEntries(
          (await mappingRepo.findManyByVersion(scope, year)).map((m) => [codeById.get(m.accountId) ?? m.accountId, m.referentialCode]),
        );
        const company = await companyRepo.findByYear(scope, Number(year));
        const hardClosed = (await periodRepo.list(scope, Number(year))).some((p) => p.status === 'HARD_CLOSED');
        if (company?.ecfRecibo || hardClosed) frozenYears.push(year);
        regimeByYear[year] = ((company?.regime ?? fiscal?.regimeTributario) as KitRegime | undefined) ?? null;
      }
      return {
        accounts,
        scopeSettings: accountFieldsByCode(await settingsRepo.getSettings(scope), codeById),
        fiscalProfile: fiscal ? accountFieldsByCode(fiscal, codeById) : null,
        referential,
        frozenYears,
        regimeByYear,
      };
    },
  };
}

/** BE-INCR-KIT-SETOR PR-4 (E-12.2/E-12.3) — escritas da atualização e do aceitar, cada uma pelo dono do dado. */
function buildKitUpgradeWritePort(
  accountRepo: IAccountRepository,
  postingRepo: IPostingRepository,
  settingsService: AccountingScopeSettingsService,
  fiscalProfileService: FiscalProfileService,
  mappingService: ReferentialMappingService,
  companyRepo: ICompanyFiscalProfileRepository,
  periodRepo: IAccountingPeriodRepository,
  scope: AccountingScope,
): KitUpgradeWritePort {
  return {
    async isYearFrozen(year) {
      if ((await companyRepo.findByYear(scope, Number(year)))?.ecfRecibo) return true;
      return (await periodRepo.list(scope, Number(year))).some((p) => p.status === 'HARD_CLOSED');
    },
    async updateAccountIfUnused(code, data) {
      return prismaClient.$transaction(async (tx) => {
        const account = await accountRepo.findByCode(scope, code, tx);
        if (!account) return 'missing' as const;
        if (await postingRepo.existsForAccount(scope, account.id, tx)) return 'in_use' as const; // relido in-tx
        await accountRepo.updateDefinition(scope, account.id, data, tx);
        return 'updated' as const;
      });
    },
    async restoreAccount(code) {
      return (await accountRepo.restoreByCode(scope, code)) !== null;
    },
    async deleteAccount(code) {
      const account = await accountRepo.findByCode(scope, code);
      if (account) await accountRepo.softDelete(scope, account.id);
    },
    async renameAccount(code, name) {
      const account = await accountRepo.findByCode(scope, code);
      if (!account) return false;
      await accountRepo.updateDefinition(scope, account.id, { name });
      return true;
    },
    setScopeSettings: (accountIds) => settingsService.setAccounts(scope, accountIds),
    setFiscalProfile: (accountIds) => fiscalProfileService.setAccounts(scope, accountIds),
    async setReferentialMapping(mappingVersion, item) {
      await mappingService.setMapping(scope, { unitId: scope.unitId, mappingVersion, ...item });
    },
  };
}

/** PR-3, item 20 — conta do ajuste lida com o `tx` do gate (`findById` já filtra escopo e `deletedAt`). */
function buildKitOverrideAccountPort(accountRepo: IAccountRepository, scope: AccountingScope): KitOverrideAccountPort {
  return {
    async findLiveInScope(accountId, tx) {
      const account = await accountRepo.findById(scope, accountId, tx);
      return account ? { id: account.id, code: account.code, nature: account.nature, acceptsEntries: account.acceptsEntries } : null;
    },
  };
}

/**
 * PAIS-NA-BORDA F2, item 14: a ÚNICA soma dos catálogos de eventos da trilha. Evento novo entra no catálogo do domínio dele;
 * esta lista só muda quando nasce um domínio ou um país. Evento em dois catálogos lança já no import, ou seja, na subida, com o
 * nome dos dois donos. Os testes transversais (golden, cobertura, máscara) importam esta mesma constante.
 */
export const AUDIT_EVENT_CATALOG = composeAuditCatalog([
  { owner: 'accounting', events: ACCOUNTING_AUDIT_EVENTS },
  { owner: 'accounting/paises/br', events: ACCOUNTING_BR_AUDIT_EVENTS },
  { owner: 'accountingBinding', events: ACCOUNTING_BINDING_AUDIT_EVENTS },
  { owner: 'dp', events: DP_AUDIT_EVENTS },
  { owner: 'dp/paises/br', events: DP_BR_AUDIT_EVENTS },
  { owner: 'integration', events: INTEGRATION_AUDIT_EVENTS },
  { owner: 'legalParameters', events: LEGAL_PARAMETERS_AUDIT_EVENTS },
  { owner: 'sectorKits', events: SECTOR_KITS_AUDIT_EVENTS },
  { owner: 'teammates', events: TEAMMATES_AUDIT_EVENTS },
  { owner: 'tenantAccess', events: TENANT_ACCESS_AUDIT_EVENTS },
  { owner: 'users', events: USERS_AUDIT_EVENTS },
]);

/** A trilha mora em `features/platform`; a contabilidade entra pelos adaptadores (PAIS-NA-BORDA F2, item 11). */
function buildAuditService(
  auditRepo: IAuditRepository,
  postingRepo: IPostingRepository,
  policy: IAccountingPolicy,
  counterpartyRepo: ICounterpartyRepository,
): AuditService {
  return new AuditService(
    auditRepo,
    new PostingAuditUnitOfWork(postingRepo),
    new AccountingAuditReadGuard(policy),
    new CounterpartyNamesReader(counterpartyRepo),
    AUDIT_EVENT_CATALOG,
  );
}

function buildKitAuditPort(
  auditRepo: IAuditRepository,
  postingRepo: IPostingRepository,
  policy: IAccountingPolicy,
  counterpartyRepo: ICounterpartyRepository,
): IKitAuditPort {
  const auditService = buildAuditService(auditRepo, postingRepo, policy, counterpartyRepo);
  return {
    async append(tx, scope, event) {
      await auditService.append(tx, bindingScopeToAccountingScope(scope), {
        actorUserId: scope.actorUserId,
        eventType: event.eventType,
        targetType: event.targetType ?? 'KitInstallation',
        targetId: event.targetId,
        payload: event.payload,
      });
    },
  };
}

/**
 * `PostingValidatePort` real (item 15 do BRIEF) — adapta `PostingService.validateEntry` (F-P1-6b1,
 * modo validate-only de `postEntry`: roda TODAS as validações, não persiste nem grava audit —
 * achado desta sessão de wiring: o método já existe em `PostingService.ts`, apesar do comentário
 * de `BindingValidationService.ts` dizer "reservado, não acionado nesta fase" — a porta em si é
 * real desde já, mesmo que `BindingValidationService.validate()` ainda não a chame; conectar a
 * implementação real aqui é estritamente melhor que um stub inerte, e não muda nenhum
 * comportamento hoje porque o consumidor não invoca o método). `scope` fechado no adaptador pela
 * mesma razão do `ChartLookupPort` acima — `validateEntry(scope, input)` é escopado por tenant.
 */
function buildAccountingBindingPostingValidatePort(
  postingService: PostingService,
  scope: AccountingScope,
): PostingValidatePort {
  return {
    async validateOnly(input: unknown) {
      await postingService.validateEntry(scope, input as PostEntryInput);
    },
  };
}

/**
 * `IBindingAuditPort` real (item 15 do BRIEF) — adapta `AuditService.append` (contrato de
 * `features/accounting`) para a porta que `BindingCompileService` (Corpo C) consome
 * (`services/BindingCompileService.ts`). `AuditService` é stateless sobre os 2 repos que recebe —
 * uma instância local aqui é tão válida quanto a que os outros services do factory guardam em
 * `auditService` (const do construtor, fora do alcance deste helper).
 */
function buildAccountingBindingAuditPort(
  auditRepo: IAuditRepository,
  postingRepo: IPostingRepository,
  policy: IAccountingPolicy,
  counterpartyRepo: ICounterpartyRepository,
): IBindingAuditPort {
  const auditService = buildAuditService(auditRepo, postingRepo, policy, counterpartyRepo);
  return {
    async append(tx, scope, event) {
      await auditService.append(tx, bindingScopeToAccountingScope(scope), {
        actorUserId: scope.actorUserId,
        eventType: event.eventType,
        targetType: 'AccountingBinding',
        targetId: event.targetId,
        payload: event.payload,
      });
    },
  };
}

/**
 * BE-INCR-PAIS-NA-BORDA-F3 item 6 — a ÚNICA composição dos formatos de `LegalParameter`: a borda de cada domínio e país
 * declara as suas tabelas, e esta lista fixa as entrega ao serviço (composição no código, ADR-DOMAIN-MOTOR-rejected §3).
 * Tabela nova de país entra no `index.ts` da borda dela; esta lista só muda quando nasce um domínio ou um país.
 * Os testes transversais (cobertura do catálogo, CLI) importam esta mesma constante.
 */
export const LEGAL_PARAMETER_FORMATS: readonly LegalParameterFormatRegistration[] = [
  ...ACCOUNTING_BR_LEGAL_PARAMETER_FORMATS,
  ...DP_BR_LEGAL_PARAMETER_FORMATS,
];

/**
 * Validador das tabelas dinâmicas com os formatos de documento de cada país (ADR-PAIS-NA-BORDA §5, F4). País novo entra
 * nesta lista; id repetido lança já no import, ou seja, na subida. Os scripts de dono usam a mesma instância.
 */
export const dynamicTableSchemaValidator = new SchemaValidator(createDocumentFormatRegistry([...BR_DOCUMENT_FORMATS]));
configureProposalDataCheck(dynamicTableSchemaValidator);

export class ApplicationFactory {
  private static instance: ApplicationFactory;

  private readonly repositories: {
    user: IUserRepository;
    recoveryContact: IRecoveryContactRepository; // segundo fator PR-1b (telefone de recuperação)
    secondFactor: ISecondFactorRepository; // segundo fator PR-2
    chatMessage: IChatMessageRepository;
    chatInstance: IChatInstanceRepository;
    dashboardLayout: IDashboardLayoutRepository;
    document: IDocumentRepository;
    vector: ChunkVectorRepository;
    chunk: ChunkRepository;
    dynamicTable: IDynamicTableRepository;
    dynamicTableVersion: IDynamicTableVersionRepository;
    actionProposal: IActionProposalRepository;
    knowledgeGraph: IKnowledgeGraphRepository;
    jobWatermark: JobWatermarkRepository; // infra de job (`jobs/repositories/`); o job o pede aqui (regra J1)
    attachment: IAttachmentRepository;
    savedTableView: ISavedTableViewRepository;
    llmCredential: ILlmCredentialRepository; // BE-INCR-TEAMMATES PR-1 (item 7)
    teammate: ITeammateRepository; // BE-INCR-TEAMMATES PR-2 (item 10)
    mcpServer: IMcpServerRepository; // BE-INCR-TEAMMATES PR-2 (item 12, só leitura)
    tenantAccess: ITenantAccessRepository; // USUARIOS-DO-TENANT UT-1.1b (leitura do acesso por papel)
    emailMessage: IEmailMessageRepository; // porta de e-mail (RECUPERAR-SENHA PR-1)
    passwordResetToken: IPasswordResetTokenRepository; // RECUPERAR-SENHA PR-2b
    passwordRelease: IPasswordReleaseRepository; // RECUPERAR-SENHA PR-6
    authThrottle: IAuthThrottleRepository; // RECUPERAR-SENHA PR-2b
    interviewSession: IInterviewSessionRepository; // W4 (BE-INCR-INTERVIEW-SESSION)
    account: IAccountRepository;
    journalEntry: IJournalEntryRepository;
    posting: IPostingRepository;
    accountingPeriod: IAccountingPeriodRepository;
    audit: IAuditRepository;
    accountingScopeReset: IAccountingScopeResetRepository; // BE-INCR-RESET-CONSISTENTE item 11 (I7)
    documentAttachment: IDocumentAttachmentRepository;
    reconciliation: IReconciliationRepository;
    dataExchange: IDataExchangeRepository;
    packageBalance: IPackageBalanceRepository;
    schedulingRow: ISchedulingRowRepository;
    packageAcceptance: IPackageAcceptanceRepository; // FE-INCR-PACOTE-VALIDADE
    legalParameter: ILegalParameterRepository; // BE-INCR-LEGAL-PARAMS PR-1
    legalParameterRecalcJob: ILegalParameterRecalcJobRepository; // BE-INCR-LEGAL-PARAMS PR-4 (item 10)
    ptaxRate: IPtaxRateRepository; // BE-INCR-CRM-REPORT-BUILDER PR-1 (item 21)
    crmReportDefinition: ICrmReportDefinitionRepository; // BE-INCR-CRM-REPORT-BUILDER PR-2 (item 2)
    sourceProvenance: ISourceProvenanceRepository;
    referentialMapping: IReferentialMappingRepository;
    referentialAccount: IReferentialAccountRepository;
    payable: IPayableRepository;
    receivable: IReceivableRepository;
    dimension: IDimensionRepository;
    counterparty: ICounterpartyRepository;
    inventory: IInventoryRepository;
    reconcilePending: IReconcilePendingRepository;
    stockAdjustment: IStockAdjustmentRepository;
    bankSettlement: IBankSettlementRepository;
    fiscalProfile: IFiscalProfileRepository;
    serviceFiscalProfile: IServiceFiscalProfileRepository;
    productFiscalProfile: IProductFiscalProfileRepository; // BE-INCR-NFCE item 10
    brProductFiscalProfile: IBrProductFiscalProfileRepository; // EMISSAO-NATIVA EN-21
    issBeneficioMunicipal: IIssBeneficioMunicipalRepository; // SIMPLES-PISO-ANEXO-XI bloco 1
    taxOptimization: ITaxOptimizationRepository; // EFICIENCIA-FISCAL PR-1
    productDestinationDefault: IProductDestinationDefaultRepository; // ITEM-DESTINATION PR-2
    companyFiscalProfile: ICompanyFiscalProfileRepository; // X13
    companySigner: ICompanySignerRepository; // X13
    partner: IPartnerRepository; // IRRF-DISTRIBUICAO PR-1
    dpModuloAtivacao: IDpModuloAtivacaoRepository; // BE-INCR-DP-F0-F1 PR-1 (nó PES-4, item 12)
    dpCadastro: IDpCadastroRepository; // BE-INCR-DP-F0-F1 PR-3 (itens 28–33)
    dpVinculo: IDpVinculoRepository; // BE-INCR-DP-F0-F1 PR-4 (itens 37–48)
    dpAfastamentoFerias: IDpAfastamentoFeriasRepository; // BE-INCR-DP-F0-F1 PR-6 (itens 56 e 58)
    dpDependente: IDpDependenteRepository; // BE-INCR-DP-F2 PR-1 (item 13)
    dpLancamento: IDpLancamentoRepository; // BE-INCR-DP-F2 PR-1 (itens 16 e 77)
    withholdingProfile: IWithholdingProfileRepository; // RETENCOES-FONTE PR-1 (item 6)
    taxWithholding: ITaxWithholdingRepository; // RETENCOES-FONTE PR-2 (item 13; porta da Reinf, Emenda 22/10 item 2)
    profitDistribution: IProfitDistributionRepository; // IRRF-DISTRIBUICAO PR-2
    interestOnEquity: IInterestOnEquityRepository; // IRRF-DISTRIBUICAO PR-3
    fiscalDocument: IFiscalDocumentRepository;
    fiscalNumberVoid: IFiscalNumberVoidRepository; // BE-INCR-NFCE item 24
    lalur: ILalurRepository;
    accountingContact: IAccountingContactRepository;
    paymentAccount: IPaymentAccountRepository; // BE-INCR-PAYMENT-PROVIDER PR-1
    fiscalCertificate: IFiscalCertificateRepository; // BE-INCR-DFE-ADN-EMISSOR PR-1
    // X10a PR-7 (EMENDA-PSC E-2/E-3)
    pscProvider: IPscProviderRepository;
    pscCredential: IPscCredentialRepository;
    dfeSigner: IDfeSignerRepository; // X10a EMENDA-4 AL-PR-2
    nfceCsc: INfceCscRepository; // X10a PR-8
    nfceContingencia: INfceContingenciaRepository; // X10a PR-9
    collectionCharge: ICollectionChargeRepository; // BE-INCR-PAYMENT-PROVIDER PR-2
    taxAssessment: ITaxAssessmentRepository; // X7 Fase A PR-2
    consumptionTaxAssessment: IConsumptionTaxAssessmentRepository; // IBS-CBS-2027 PR-2 (item 8)
    mitExport: IMitExportRepository; // X9 PR-2
    reinfBatch: IReinfBatchRepository; // EFD-REINF PR-1 (item 10)
    simplesEntradas: ISimplesEntradasRepository; // X14 PR-2
    receitaFiscal: IReceitaFiscalRepository; // X14 PR-2
    receitaFiscalRecebimento: IReceitaFiscalRecebimentoRepository; // X14-CAIXA PR-1
    simplesApuracao: ISimplesApuracaoRepository; // X14 PR-3
    simplesDeclaracao: ISimplesDeclaracaoRepository; // X14 PR-4
    simplesCreditoIncobravel: ISimplesCreditoIncobravelRepository; // X14-CAIXA PR-3
    accountingDelivery: IAccountingDeliveryRepository;
    accountingReview: IAccountingReviewRepository;
    accountantAssignment: IAccountantAssignmentRepository; // GOV-CONTADOR
    accountingPolicyVersion: IAccountingPolicyVersionRepository; // GOV-CONTADOR política versionada
    depreciationRate: IDepreciationRateRepository;
    fixedAssetClass: IFixedAssetClassRepository;
    fixedAsset: IFixedAssetRepository;
  };

  private readonly policies: {
    user: IUserPolicy;
    chatMessage: IChatMessagePolicy;
    chatInstance: IChatInstancePolicy;
    dashboardLayout: IDashboardLayoutPolicy;
    document: IDocumentPolicy;
    dynamicTable: IDynamicTablePolicy;
    attachment: IAttachmentPolicy;
    savedTableView: ISavedTableViewPolicy;
    llmCredential: ILlmCredentialPolicy; // BE-INCR-TEAMMATES PR-1 (item 7)
    teammate: ITeammatePolicy; // BE-INCR-TEAMMATES PR-2 (item 10)
    crmReportDefinition: ICrmReportDefinitionPolicy; // BE-INCR-CRM-REPORT-BUILDER PR-2 (item 3)
    systemProvisioning: ISystemProvisioningPolicy;
    accounting: IAccountingPolicy;
    accountingScopeReset: IAccountingScopeResetPolicy; // BE-INCR-RESET-CONSISTENTE item 11 (I7)
    packageBalance: IPackageBalancePolicy;
    scheduling: ISchedulingPolicy;
    packageAcceptance: IPackageAcceptancePolicy; // FE-INCR-PACOTE-VALIDADE
    productCatalog: IProductCatalogPolicy; // BE-INCR-CADASTRO-PRODUTO CP-12
    legalParameter: ILegalParameterPolicy; // BE-INCR-LEGAL-PARAMS PR-1 (item 12: policy própria, escopo plataforma)
    dp: IDpPolicy; // BE-INCR-DP-F0-F1 PR-1 (item 14, D-7: policy própria do DP)
  };

  public readonly services: {
    user: UserService;
    recoveryContact: RecoveryContactService;
    secondFactor: SecondFactorService;
    chatMessage: ChatMessageService;
    analytics: AnalyticsService;
    chatInstance: ChatInstanceService;
    dashboardLayout: DashboardLayoutService;
    document: DocumentService;
    documentSearch: DocumentSearchService;
    chat: IChatService;
    dynamicTable: DynamicTableService;
    dynamicTableVersion: DynamicTableVersionService;
    luminarisAgent: LuminarisAgentService;
    knowledgeGraph: KnowledgeGraphService;
    dynamicTableWriteEffects: DynamicTableWriteEffects;
    crmPipeline: CrmPipelineService;
    crmAnalytics: CrmAnalyticsService;
    salesCancellation: SalesCancellationService;
    registerPayment: RegisterPaymentService;
    saleCreation: SaleCreationService;
    saleFiscalGuard: SaleFiscalGuardService; // EFICIENCIA-FISCAL PR-1
    posting: PostingService;
    audit: AuditService;
    entryApproval: EntryApprovalService;
    period: PeriodService;
    accountingSync: AccountingSyncService;
    crmReceivableBridge: CrmReceivableBridge;
    accountingReport: AccountingReportService;
    cashFlowReport: CashFlowReportService;
    periodComparisonReport: PeriodComparisonReportService;
    dailyJournalReport: DailyJournalReportService;
    agingReport: AgingReportService;
    cashForecastReport: CashForecastReportService;
    reconciliation: ReconciliationService;
    referentialMapping: ReferentialMappingService;
    referentialCatalog: ReferentialCatalogService;
    documentAttachment: DocumentAttachmentService;
    sourceDocumentUpload: SourceDocumentUploadService;
    dataExchangeExport: DataExchangeExportService;
    cadastroImportRetention: ICadastroImportRetentionService;
    dataExchangeImport: DataExchangeImportService;
    cadastroImportRead: CadastroImportReadService;
    cadastroImportUpload: CadastroImportUploadService;
    cadastroImportCommit: CadastroImportCommitService;
    cadastroImportUndo: CadastroImportUndoService;
    receipt: ReceiptService;
    danfe: DanfeService; // NFE-DANFE-IBSCBS PR-3 (item 20)
    sped: SpedGenerationService;
    spedEcf: SpedEcfGenerationService;
    spedEcfReal: SpedEcfRealGenerationService;
    exerciseClosing: ExerciseClosingService;
    payable: PayableService;
    receivable: ReceivableService;
    dimension: DimensionService;
    dimensionReport: DimensionReportService;
    tieOutDiagnostic: TieOutDiagnosticService;
    counterparty: CounterpartyService;
    inventory: InventoryService;
    stockAdjustment: StockAdjustmentService;
    openingOverlap: OpeningOverlapService;
    nfeImport: NfeImportService;
    nfeSaleReconciliation: NfeSaleReconciliationService;
    reconcilePending: ReconcilePendingService;
    bankSettlement: BankSettlementService;
    accountingScopeSettings: AccountingScopeSettingsService;
    fiscalProfile: FiscalProfileService;
    serviceFiscalProfile: ServiceFiscalProfileService;
    productFiscalProfile: ProductFiscalProfileService; // BE-INCR-NFCE item 10
    brProductFiscalProfile: BrProductFiscalProfileService; // EMISSAO-NATIVA EN-21
    issBeneficioMunicipal: IssBeneficioMunicipalService; // SIMPLES-PISO-ANEXO-XI bloco 1
    taxOptimization: TaxOptimizationService; // EFICIENCIA-FISCAL PR-1
    /** EFICIENCIA-FISCAL PR-3 — montado no getter: depende de simplesApuracao e interestOnEquity, criados no mesmo literal. */
    taxSimulation?: TaxSimulationService;
    taxOptimizationReport: TaxOptimizationReportService; // EFICIENCIA-FISCAL PR-4
    servicoFiscalAvaliacao: ServicoFiscalAvaliacaoService; // EFICIENCIA-FISCAL PR-5
    productDestination: ProductDestinationService; // ITEM-DESTINATION PR-2
    insumoStockCount: InsumoStockCountService; // INSUMO-INVENTARIO-PERIODICO item 4
    companyFiscalProfile: CompanyFiscalProfileService; // X13
    companySigner: CompanySignerService; // X13
    partner: PartnerService; // IRRF-DISTRIBUICAO PR-1
    dpModule: DpModuleService; // BE-INCR-DP-F0-F1 PR-1 (itens 12–13)
    dpPortResolver: DpPortResolver; // BE-INCR-DP-F0-F1 PR-1 (item 17)
    dpCadastro: DpCadastroService; // BE-INCR-DP-F0-F1 PR-3 (itens 28–36)
    dpConvencaoEstabelecimento: DpConvencaoEstabelecimentoService; // BE-INCR-DP-CONVENCAO PR-1
    dpVinculo: DpVinculoService; // BE-INCR-DP-F0-F1 PR-4 (itens 37–49)
    dpRubrica: DpRubricaService; // BE-INCR-DP-F0-F1 PR-5 (item 54)
    dpAfastamentoFerias: DpAfastamentoFeriasService; // BE-INCR-DP-F0-F1 PR-6 (itens 56–61)
    dpDependente: DpDependenteService; // BE-INCR-DP-F2 PR-1 (itens 13–15, 20–21)
    dpLancamento: DpLancamentoService; // BE-INCR-DP-F2 PR-1 (itens 16–17, 20–21, 77)
    withholdingProfile: WithholdingProfileService; // RETENCOES-FONTE PR-1 (item 6)
    withholding: WithholdingService; // RETENCOES-FONTE PR-2 (itens 10–23)
    profitDistribution: ProfitDistributionService; // IRRF-DISTRIBUICAO PR-2
    interestOnEquity: InterestOnEquityService; // IRRF-DISTRIBUICAO PR-3
    fiscalDocumentEmission: FiscalDocumentEmissionService;
    fiscalDocumentLifecycle: FiscalDocumentLifecycleService;
    issRetidoContabil: IssRetidoContabilService;
    fiscalNumberVoid: FiscalNumberVoidService; // BE-INCR-NFCE itens 24–25
    lalur: LalurService;
    accountingContact: AccountingContactService;
    paymentAccount: PaymentAccountService; // BE-INCR-PAYMENT-PROVIDER PR-1
    fiscalCertificate: FiscalCertificateService; // BE-INCR-DFE-ADN-EMISSOR PR-1
    // X10a PR-7 (EMENDA-PSC E-2..E-6, E-9)
    pscProvider: PscProviderService;
    pscCredential: PscCredentialService;
    dfeSigner: DfeSignerService; // X10a EMENDA-4 AL-PR-2
    nfceCsc: NfceCscService; // X10a PR-8
    nfceContingencia: NfceContingenciaService; // X10a PR-9
    collectionCharge: CollectionChargeService; // BE-INCR-PAYMENT-PROVIDER PR-2
    releaseReport: ReleaseReportService; // BE-INCR-PAYMENT-PROVIDER PR-3
    taxAssessment: TaxAssessmentService; // X7 Fase A PR-2
    taxAssessmentPeriodos: TaxAssessmentPeriodosService; // TAX-ASSESSMENT-PERIODOS
    complianceCycle: ComplianceCycleService; // CICLO-FISCAL PR-1
    mitExport: MitExportService; // X9 PR-2
    reinf: ReinfService; // EFD-REINF PR-1 (itens 4–14)
    simplesEntradas: SimplesEntradasService; // X14 PR-2
    receitaFiscal: ReceitaFiscalService; // X14 PR-2
    receitaFiscalRecebimento: ReceitaFiscalRecebimentoService; // X14-CAIXA PR-1
    simplesApuracao: SimplesApuracaoService; // X14 PR-3
    simplesIssRetido: SimplesIssRetidoService;
    simplesDeclaracao: SimplesDeclaracaoService; // X14 PR-4
    simplesRegistroCaixa: SimplesRegistroCaixaService; // X14-CAIXA PR-3
    pisCofinsAssessment: PisCofinsAssessmentService; // X8 PR-2
    ibsCbsAssessment: IbsCbsAssessmentService; // IBS-CBS-2027 PR-2
    taxAssessmentRecalc: TaxAssessmentRecalcService; // BE-INCR-LEGAL-PARAMS PR-4 (item 10)
    accountingDelivery: AccountingDeliveryService;
    accountingReview: AccountingReviewService;
    accountantAssignment: AccountantAssignmentService; // GOV-CONTADOR
    accountingScopeResolver: IAccountingScopeResolver; // I6
    accountingPolicyVersion: AccountingPolicyVersionService; // GOV-CONTADOR política versionada
    nfePreview: NfePreviewService;
    packageBalance: PackageBalanceService;
    availability: AvailabilityService;
    packageAcceptance: PackageAcceptanceService; // FE-INCR-PACOTE-VALIDADE
    productCatalog: ProductCatalogService; // BE-INCR-CADASTRO-PRODUTO CP-12
    productVariant: ProductVariantService; // BE-INCR-CADASTRO-PRODUTO CP-23/24
    legalParameter: LegalParameterService; // BE-INCR-LEGAL-PARAMS PR-1
    presetSync: PresetSyncService;
    moduleInstall: ModuleInstallService;
    attachment: AttachmentService;
    savedTableView: SavedTableViewService;
    llmCredential: LlmCredentialService; // BE-INCR-TEAMMATES PR-1 (item 7)
    teammate: TeammateService; // BE-INCR-TEAMMATES PR-2 (item 10)
    tenantRole: TenantRoleService; // USUARIOS-DO-TENANT UT-2 (item 9)
    tenantInvite: TenantInviteService; // UT-2 (itens 10–11)
    tenantMember: TenantMemberService; // UT-2 (itens 12, 16)
    proposalInbox: ProposalInboxService; // BE-INCR-TEAMMATES PR-7 (itens 31–32)
    teammateTurnExecutor: TeammateTurnExecutor; // BE-INCR-TEAMMATES PR-4 (item 21): quem o worker da fila chama
    interview: InterviewService; // W4: entrevista com IA sobre a sessão persistida
    customization: CustomizationService; // W1: módulos da sessão (POST /dashboard/ai/InterviewModules)
    fieldCustomization: FieldCustomizationService; // W6: painel de campos por IA sobre a mesma sessão
    systemProvisioning: SystemProvisioningService;
    ptaxSync: PtaxSyncService; // BE-INCR-CRM-REPORT-BUILDER PR-1 (item 23)
    emailDelivery: EmailDeliveryService; // porta de e-mail (RECUPERAR-SENHA PR-1)
    authThrottle: AuthThrottleService; // RECUPERAR-SENHA PR-2b
    passwordReset: PasswordResetService; // RECUPERAR-SENHA PR-3
    passwordRelease: PasswordReleaseService; // RECUPERAR-SENHA PR-6
    crmReport: CrmReportService; // BE-INCR-CRM-REPORT-BUILDER PR-2 (item 11)
    depreciationRate: DepreciationRateService;
    fixedAssetClass: FixedAssetClassService;
    fixedAsset: FixedAssetService;
    depreciation: DepreciationService;
  };

  /** Porta do BCB (BE-INCR-CRM-REPORT-BUILDER PR-1, item 22) — cliente HTTP externo, não repositório. */
  private readonly ptaxClient: IPtaxClient;

  /** Gerador de sugestão de concessão por tela (USUARIOS-DO-TENANT UT-1.1b): nulo até o E7.6 de MODULOS-DE-PARCEIROS plugar o real. */
  private readonly screenGrantSource: ScreenGrantSource;

  private readonly embedder: UserEmbedder;
  private readonly embeddingPreferences = new EmbeddingPreferenceRepository();
  private documentReindexService?: DocumentReindexService;
  private documentJobService?: DocumentJobService;
  private readonly documentFiles = new DocumentFileStore();
  private readonly documentAiUsageMeter = new DocumentAiUsageMeter(new DocumentAiUsageRepository(), new LlmBudgetService(new TeammateUsageRepository()));

  private constructor() {
    // External services (singletons)
    const chatOpenAIService = new ChatOpenAIService();
    // RAG-PR-A itens 5–6: um embedder só para indexar e buscar. RAG-PR-C itens 19–22: chave do usuário, com a instância
    // de reserva, e uso/orçamento em volta de cada chamada. As fontes são lidas depois do construtor (arrows).
    this.embedder = new UserEmbedder(
      new UserEmbeddingKeyResolver(
        {
          listLive: (userId) => this.repositories.llmCredential.listLive(userId),
          findApiKey: (userId, provider) => this.services.llmCredential.findApiKey(userId, provider),
          chosenProvider: (userId) => this.embeddingPreferences.get(userId),
        },
        new InstanceEmbeddingKeyResolver(),
      ),
      { openai: new OpenAIEmbeddingProvider(), gemini: new GeminiEmbeddingProvider() },
      this.documentAiUsageMeter,
    );

    this.ptaxClient = new BcbPtaxClient();
    this.screenGrantSource = new NullScreenGrantSource();

    // Repositories
    this.repositories = {
      chatInstance: new ChatInstanceRepository(),
      chatMessage: new ChatMessageRepository(),
      chunk: new ChunkRepository(),
      dashboardLayout: new DashboardLayoutRepository(),
      document: new DocumentRepository(),
      user: new UserRepository(),
      recoveryContact: new RecoveryContactRepository(),
      secondFactor: new SecondFactorRepository(),
      vector: new ChunkVectorRepository(() => getVecIndex().db),
      dynamicTable: new DynamicTableRepository(),
      dynamicTableVersion: new DynamicTableVersionRepository(),
      actionProposal: new ActionProposalRepository(),
      knowledgeGraph: new KnowledgeGraphRepository(),
      jobWatermark: new JobWatermarkRepository(),
      attachment: new AttachmentRepository(),
      savedTableView: new SavedTableViewRepository(),
      llmCredential: new LlmCredentialRepository(),
      teammate: new TeammateRepository(),
      mcpServer: new McpServerRepository(),
      tenantAccess: new TenantAccessRepository(),
      emailMessage: new EmailMessageRepository(),
      passwordResetToken: new PasswordResetTokenRepository(),
      passwordRelease: new PasswordReleaseRepository(),
      authThrottle: new AuthThrottleRepository(),
      interviewSession: new InterviewSessionRepository(),
      account: new AccountRepository(),
      journalEntry: new JournalEntryRepository(),
      posting: new PostingRepository(),
      accountingPeriod: new AccountingPeriodRepository(),
      audit: new AuditRepository(),
      accountingScopeReset: new AccountingScopeResetRepository(),
      documentAttachment: new DocumentAttachmentRepository(),
      reconciliation: new ReconciliationRepository(),
      dataExchange: new DataExchangeRepository(),
      packageBalance: new PackageBalanceRepository(),
      schedulingRow: new SchedulingRowRepository(new DynamicTableRepository()), // BE-INCR-ESCALA-BASE item 31: só leitura
      packageAcceptance: new PackageAcceptanceRepository(),
      legalParameter: new LegalParameterRepository(),
      legalParameterRecalcJob: new LegalParameterRecalcJobRepository(),
      ptaxRate: new PtaxRateRepository(),
      crmReportDefinition: new CrmReportDefinitionRepository(),
      sourceProvenance: new SourceProvenanceRepository(),
      referentialMapping: new ReferentialMappingRepository(),
      referentialAccount: new ReferentialAccountRepository(),
      payable: new PayableRepository(),
      receivable: new ReceivableRepository(),
      dimension: new DimensionRepository(),
      counterparty: new CounterpartyRepository(),
      inventory: new InventoryRepository(),
      reconcilePending: new ReconcilePendingRepository(),
      stockAdjustment: new StockAdjustmentRepository(),
      bankSettlement: new BankSettlementRepository(),
      fiscalProfile: new FiscalProfileRepository(),
      serviceFiscalProfile: new ServiceFiscalProfileRepository(),
      productFiscalProfile: new ProductFiscalProfileRepository(),
      brProductFiscalProfile: new BrProductFiscalProfileRepository(),
      issBeneficioMunicipal: new IssBeneficioMunicipalRepository(),
      taxOptimization: new TaxOptimizationRepository(), // EFICIENCIA-FISCAL PR-1
      productDestinationDefault: new ProductDestinationDefaultRepository(),
      companyFiscalProfile: new CompanyFiscalProfileRepository(),
      companySigner: new CompanySignerRepository(),
      partner: new PartnerRepository(),
      dpModuloAtivacao: new DpModuloAtivacaoRepository(), // BE-INCR-DP-F0-F1 PR-1
      dpCadastro: new DpCadastroRepository(), // BE-INCR-DP-F0-F1 PR-3
      dpVinculo: new DpVinculoRepository(), // BE-INCR-DP-F0-F1 PR-4
      dpAfastamentoFerias: new DpAfastamentoFeriasRepository(), // BE-INCR-DP-F0-F1 PR-6
      dpDependente: new DpDependenteRepository(), // BE-INCR-DP-F2 PR-1
      dpLancamento: new DpLancamentoRepository(), // BE-INCR-DP-F2 PR-1
      withholdingProfile: new WithholdingProfileRepository(), // RETENCOES-FONTE PR-1 (item 6)
      taxWithholding: new TaxWithholdingRepository(), // RETENCOES-FONTE PR-2 (item 13)
      profitDistribution: new ProfitDistributionRepository(),
      interestOnEquity: new InterestOnEquityRepository(),
      fiscalDocument: new FiscalDocumentRepository(),
      fiscalNumberVoid: new FiscalNumberVoidRepository(), // BE-INCR-NFCE item 24
      lalur: new LalurRepository(),
      accountingContact: new AccountingContactRepository(),
      paymentAccount: new PaymentAccountRepository(),
      fiscalCertificate: new FiscalCertificateRepository(),
      // X10a PR-7 (EMENDA-PSC)
      pscProvider: new PscProviderRepository(),
      pscCredential: new PscCredentialRepository(),
      dfeSigner: new DfeSignerRepository(), // X10a EMENDA-4 AL-PR-2
      nfceCsc: new NfceCscRepository(),
      nfceContingencia: new NfceContingenciaRepository(),
      collectionCharge: new CollectionChargeRepository(),
      taxAssessment: new TaxAssessmentRepository(),
      consumptionTaxAssessment: new ConsumptionTaxAssessmentRepository(),
      mitExport: new MitExportRepository(),
      reinfBatch: new ReinfBatchRepository(),
      simplesEntradas: new SimplesEntradasRepository(),
      receitaFiscal: new ReceitaFiscalRepository(),
      receitaFiscalRecebimento: new ReceitaFiscalRecebimentoRepository(),
      simplesApuracao: new SimplesApuracaoRepository(),
      simplesDeclaracao: new SimplesDeclaracaoRepository(),
      simplesCreditoIncobravel: new SimplesCreditoIncobravelRepository(),
      accountingDelivery: new AccountingDeliveryRepository(),
      accountingReview: new AccountingReviewRepository(),
      accountantAssignment: new AccountantAssignmentRepository(),
      accountingPolicyVersion: new AccountingPolicyVersionRepository(),
      depreciationRate: new DepreciationRateRepository(),
      fixedAssetClass: new FixedAssetClassRepository(),
      fixedAsset: new FixedAssetRepository(),
    };

    // Policies
    this.policies = {
      chatInstance: new ChatInstancePolicy(),
      chatMessage: new ChatMessagePolicy(),
      dashboardLayout: new DashboardLayoutPolicy(),
      document: new DocumentPolicy(),
      user: new UserPolicy(),
      dynamicTable: new DynamicTablePolicy(),
      attachment: new AttachmentPolicy(),
      savedTableView: new SavedTableViewPolicy(),
      llmCredential: new LlmCredentialPolicy(),
      teammate: new TeammatePolicy(),
      crmReportDefinition: new CrmReportDefinitionPolicy(),
      systemProvisioning: new SystemProvisioningPolicy(),
      accounting: new AccountingPolicy(),
      accountingScopeReset: new AccountingScopeResetPolicy(),
      packageBalance: new PackageBalancePolicy(),
      scheduling: new SchedulingPolicy(),
      packageAcceptance: new PackageAcceptancePolicy(),
      productCatalog: new ProductCatalogPolicy(),
      legalParameter: new LegalParameterPolicy(),
      dp: new DpPolicy(), // BE-INCR-DP-F0-F1 PR-1 (item 14)
    };

    // Services (handling inter-dependencies)
    // MODULE-BOUNDARIES PR-4: outra feature lê o motor pela porta pública, com a guarda de posse dentro dela.
    const dynamicTableReader = new DynamicTableReaderService(this.repositories.dynamicTable);

    const knowledgeGraphService = new KnowledgeGraphService(
      this.repositories.knowledgeGraph,
      dynamicTableReader
    );

    const dynamicTableService = new DynamicTableService(
      this.repositories.dynamicTable,
      this.policies.dynamicTable,
      dynamicTableSchemaValidator,
      undefined,
      BR_DEFAULT_TIME_ZONE, // CP-11: unidade sem fuso segue o padrão da borda, não o fuso do processo
    );
    // BE-INCR-DT-NO-CONSUMER-CALLS (F1 → b): o motor não chama consumidor; quem orquestra a escrita
    // (controller ou serviço de integração) chama estes efeitos depois do commit.
    const dynamicTableWriteEffects = new DynamicTableWriteEffects(knowledgeGraphService, kpiCacheService);
    // IP-18: repositório próprio porque os métodos de guarda ficam fora de `IDataExchangeRepository` (contábil).
    const cadastroImportRetentionService = new CadastroImportRetentionService(new DataExchangeRepository(), attachmentStorage);

    // RAG-PR-B item 13: o único caminho de busca nos documentos (rota e ferramenta search_documents).
    const documentSearchService = new DocumentSearchService(
      this.repositories.document,
      this.repositories.chunk,
      this.repositories.vector,
      this.policies.document,
      this.embedder,
    );

    const luminarisAgentService = new LuminarisAgentService(
      dynamicTableService,
      this.repositories.actionProposal,
      this.policies.dynamicTable,
      dynamicTableWriteEffects,
      documentSearchService,
    );

    // Shared instance: injected into ChatService (server-side persistence of chat turns)
    // and exposed as the chatMessage service.
    const chatMessageService = new ChatMessageService(
      this.repositories.chatMessage,
      this.repositories.chatInstance,
      this.policies.chatMessage
    );

    const crmPipelineService = new CrmPipelineService(
      dynamicTableService,
      dynamicTableReader,
      dynamicTableWriteEffects,
    );

    const crmAnalyticsService = new CrmAnalyticsService(
      dynamicTableService,
      dynamicTableReader
    );

    // Sale cancellation/return transitions (Incremento D) — orchestration over
    // DynamicTableService (no own Repository/Policy); the post-commit accounting effect is
    // applied inside the service via SaleReversalBridge.
    const salesCancellationService = new SalesCancellationService(
      dynamicTableService,
      dynamicTableReader,
      dynamicTableWriteEffects,
    );

    // Venda + itens + finalização numa transação (L-20261222-123136-84e1). O motor ligado à tx é montado aqui: o serviço
    // não instancia repositório.
    const saleCreationService = new SaleCreationService(
      dynamicTableService,
      (tx) =>
        new DynamicTableService(
          this.repositories.dynamicTable.withTransaction(tx),
          this.policies.dynamicTable,
          dynamicTableSchemaValidator,
          undefined,
          BR_DEFAULT_TIME_ZONE,
        ),
      dynamicTableWriteEffects,
      (fn) => this.repositories.dynamicTable.runInTransaction((_repo, tx) => fn(tx), { timeout: SALE_TRANSACTION_TIMEOUT_MS }),
    );

    // Sale payment transition (Incremento D / D1) — same orchestration shape as
    // salesCancellationService; the post-commit settlement is applied via SaleSettlementBridge.
    const auditService = buildAuditService(
      this.repositories.audit,
      this.repositories.posting,
      this.policies.accounting,
      this.repositories.counterparty,
    );

    // BE-INCR-LEGAL-PARAMS PR-1: coeficientes de lei de plataforma — hoisted porque X7 e X8 leem a fotografia (F-LP-4 a);
    // PR-2: subiu de novo (com o auditService) porque o saldo de pacote lê a fotografia FERIADO_NACIONAL.
    const legalParameterService = new LegalParameterService(
      this.repositories.legalParameter,
      this.policies.legalParameter,
      auditService,
      this.repositories.legalParameterRecalcJob, // PR-4 (item 10): publicar/revogar enfileira o recálculo na mesma tx
      createFormatRegistry(LEGAL_PARAMETER_FORMATS), // PAIS-NA-BORDA-F3 item 6: formatos declarados pela borda
    );

    const packageBalanceService = new PackageBalanceService(
      this.repositories.packageBalance,
      this.policies.packageBalance,
      legalParameterService, // BE-INCR-LEGAL-PARAMS PR-2: fotografia FERIADO_NACIONAL (+ FERIADO_LOCAL, F-E4-1 a)
      this.repositories.fiscalProfile, // F-E4-1 (a): codMun da unidade
    );

    const registerPaymentService = new RegisterPaymentService(
      dynamicTableService,
      dynamicTableReader,
      packageBalanceService,
      dynamicTableWriteEffects,
    );

    const postingService = new PostingService(
      this.repositories.account,
      this.repositories.journalEntry,
      this.repositories.posting,
      this.policies.accounting,
      this.repositories.accountingPeriod,
      auditService,
      this.repositories.sourceProvenance,
      this.repositories.dimension,
      new LalurAccountDeletionGuard(this.repositories.lalur), // ECF 3C item 19 (adaptador BR da porta AccountDeletionGuard)
      ecdChartStructureRule, // BE-INCR-PLANO-4-NIVEIS (adaptador BR da porta ChartStructureRule — Manual da ECD)
      // IRRF-DISTRIBUICAO PR-1 item 6 (opção (b) do dono, 21/10): referencial das folhas do plano padrão. Adaptador tardio —
      // o ReferentialMappingService é construído mais abaixo; a chamada só acontece em runtime.
      { ensureCanonicalMappings: (scope) => referentialMappingService.ensureCanonicalMappings(scope) },
    );

    // BE-INCR-REVIEW-LAYER (nó C11): revisão profissional editável. Consome PostingService (acerto
    // extemporâneo, item 5), os repositórios dos alvos do ponteiro DATA_EDIT (item 4) e a leitura da
    // trilha por alvo (item 13). Construído ANTES da entrega porque o gate F-C11-3 (item 14) é dele.
    const accountingReviewService = new AccountingReviewService(
      this.repositories.accountingReview,
      this.repositories.dataExchange,
      this.repositories.account,
      this.repositories.referentialMapping,
      this.repositories.counterparty,
      this.repositories.journalEntry,
      this.repositories.audit,
      postingService,
      auditService,
      this.policies.accounting,
      this.repositories.accountantAssignment, // GOV-CONTADOR (item 12): gate de assinatura/rejeição
    );

    // Maker-checker approval tower (ADR-INCR-APPROVAL) — the controlled Draft→PendingApproval→Posted
    // path for manual entries. Owns its own tx (CAS on version); does NOT wrap postEntry.
    const entryApprovalService = new EntryApprovalService(
      this.repositories.journalEntry,
      this.repositories.posting,
      this.repositories.account,
      this.repositories.accountingPeriod,
      auditService,
      this.policies.accounting,
      this.repositories.dimension,
    );

    const periodService = new PeriodService(
      this.repositories.accountingPeriod,
      this.policies.accounting,
      this.repositories.posting,
      auditService,
      this.repositories.accountantAssignment, // GOV-CONTADOR (item 10): gate de reabertura
    );

    // AccountingSync — application-level integration adapter (NOT the DynamicTable
    // engine). Depends on postingService (above); first non-controller consumer.
    // CRM Won deals no longer post directly (retired CrmOpportunityWonMapper) — they route
    // through the AR subledger via CrmReceivableBridge (ADR-CRM-AR-SEAM).
    //
    // BE-INCR-BINDING-FEEDER (Fatia B) — this is the SYNCHRONOUS BOOTSTRAP value only, built from
    // the static SALE_BINDING_V2 fixture (SALE_BINDING_V1 before BE-INCR-PLANO-4-NIVEIS). In production,
    // `server.ts` replaces `this.services.accountingSync` via `initializeAccountingSyncFromBindings()`
    // (async, pre-boot, F-FEEDER-5) with the DB-backed instance BEFORE `app.listen()` — no request
    // ever observes this bootstrap value. Kept here unchanged so every test/tool that constructs
    // `ApplicationFactory` directly (not through `server.ts`) keeps working with zero diff — see
    // `initializeAccountingSyncFromBindings()` below for the full design rationale.
    const issRetidoContabilService = new IssRetidoContabilService(
      this.repositories.fiscalDocument,
      this.repositories.fiscalProfile,
      this.repositories.account,
      postingService,
    );
    const accountingSyncService = new AccountingSyncService(postingService, buildSaleAccountingMappers(), { issRetido: issRetidoContabilService });

    const accountingReportService = new AccountingReportService(
      this.repositories.account,
      this.repositories.posting,
      this.repositories.journalEntry,
      this.policies.accounting,
      this.repositories.fiscalProfile, // lacuna 038d: DRE classifica o insumo pelo papel (fallback sem versão)
      this.repositories.accountingPolicyVersion, // lacuna 038d (f974): papel da versão FISCAL_PROFILE vigente em asOf
    );
    // BE-INCR-TAX-ASSESSMENT (nó X7): hoisted no X8 PR-3 — o PisCofinsAssessmentService reusa a provisão (item 17).
    // BE-INCR-SIMPLES-NACIONAL PR-2 (nó X14): entradas da apuração + subrazão fiscal de receita (lê o contrato de parceria).
    // BE-INCR-SOURCE-DOCUMENT-UPLOAD: SD a partir de arquivo + o documento resolvido para o DAS e o histórico (F-SD-9 a).
    const sourceDocumentUploadService = new SourceDocumentUploadService(
      this.repositories.documentAttachment,
      this.repositories.sourceProvenance,
      this.policies.accounting,
      auditService,
    );
    const simplesEntradasService = new SimplesEntradasService(this.repositories.simplesEntradas, this.policies.accounting, sourceDocumentUploadService);
    const receitaFiscalService = new ReceitaFiscalService(
      this.repositories.receitaFiscal,
      this.repositories.serviceFiscalProfile,
      simplesEntradasService,
      this.repositories.account,
      this.repositories.posting,
      this.policies.accounting,
      this.repositories.productFiscalProfile, // EFICIENCIA-FISCAL PR-2 (item 13): NCM do produto
      this.repositories.fiscalProfile, // UF da unidade (codMun)
      legalParameterService, // fotografia PIS_COFINS_MONOFASICO_NCM + ICMS_ST_NCM_UF
    );
    // PRESUMIDO-TETO-78MI item 8 (F-PT-1 c): teto do Presumido — só leitura; consumido pela apuração e pelo perfil da empresa.
    const presumidoTetoService = new PresumidoTetoService(
      this.repositories.companyFiscalProfile,
      this.repositories.posting,
      this.repositories.fiscalProfile,
      legalParameterService,
    );
    const taxAssessmentService = new TaxAssessmentService(
      this.repositories.taxAssessment,
      this.repositories.companyFiscalProfile,
      this.repositories.fiscalProfile,
      this.repositories.account,
      this.repositories.posting,
      this.repositories.lalur,
      accountingReportService,
      this.policies.accounting,
      auditService,
      postingService, // X7 PR-3: provisão + estorno na substituição (itens 15/16)
      this.repositories.accountingPeriod, // X7 Fase B item 15: meses fechados antes do balancete (só leitura)
      legalParameterService, // BE-INCR-LEGAL-PARAMS PR-1: fotografia TAX_ASSESSMENT + CSLL_ALIQUOTA
      presumidoTetoService, // PRESUMIDO-TETO-78MI item 9b/9c: aviso na prévia, 400 na confirmação
      this.repositories.receitaFiscal, // EFICIENCIA-FISCAL PR-5 item 26: subrazão por serviço (8 %/12 % hospitalar)
      this.repositories.serviceFiscalProfile,
      this.repositories.taxWithholding, // RETENCOES-FONTE PR-4 item 29: IRRF e CSLL sofridos no período
    );

    // BE-INCR-SPED-ECF-FASE3B item 11 (Fork 4→b): e-Lalur/e-Lacs store. Lê o repo de contas do plano
    // só para VALIDAR `accountId` (M310.COD_CTA ∈ J050); nunca posta no razão. ECF 3C (Fork F-3C-2 a):
    // LÊ a DRE (`incomeStatement`) para derivar o PF/BC no fechamento — leitura, nunca escrita. Hoisted
    // porque o gerador da ECF Real o consome (diagnóstico + abertura C3).
    const lalurService = new LalurService(
      this.repositories.lalur,
      this.repositories.account,
      auditService,
      this.policies.accounting,
      accountingReportService,
      this.repositories.companyFiscalProfile, // X7 Fase B (item 12): forma do ano + início de atividade — só leitura
      // C8 emenda 3.2 (E15, A6): Bloco F — ativos + quotas do razão, só leitura (interface, não o DepreciationService)
      new FixedAssetParteBReader(this.repositories.fixedAsset, this.repositories.journalEntry),
    );

    const presetSyncService = new PresetSyncService(
      dynamicTableService,
      this.repositories.dynamicTable,
      this.policies.dynamicTable
    );
    // I8 comportamento 8 — ligar módulo depois (orquestra install + sync do PresetSyncService).
    const moduleInstallService = new ModuleInstallService(presetSyncService, this.repositories.dynamicTable, this.policies.dynamicTable);

    const referentialMappingService = new ReferentialMappingService(
      this.repositories.referentialMapping,
      this.repositories.account,
      this.policies.accounting,
      auditService,
      this.repositories.referentialAccount,
    );

    const referentialCatalogService = new ReferentialCatalogService(
      this.repositories.referentialAccount,
      this.policies.accounting,
    );

    // Built as a local const (not inline in the services literal) so it can be injected as the
    // OPTIONAL AP→estoque dep of PayableService below (INCR-INVENTORY D3(b) / Body 3). The `inventory`
    // service slot below reuses this same instance.
    const inventoryService = new InventoryService(
      this.repositories.inventory,
      this.repositories.account,
      postingService,
      auditService,
      this.policies.accounting,
      this.repositories.posting,
    );

    // Extracted from the literal so NfeImportService (below) drives the SAME AP instance — the NF-e
    // de compra books every cent through the proved createPayable path, never postEntry directly.
    // BE-INCR-FIXED-ASSETS (nó C8, Bloco A) — tabela de taxas de depreciação. BE-INCR-LEGAL-PARAMS PR-3: o Anexo III é
    // a tabela de plataforma DEPRECIACAO_ANEXO_III (fotografia); construído antes do PayableService, que o injeta.
    // KIT-SETOR PR-5 (item 43): portas de origem do núcleo contábil, implementadas aqui sobre o motor de
    // DynamicTables (repositório para leitura; DynamicTableService para a escrita isSystem, que roda o plugin).
    const stockRowPort: StockRowPort = this.repositories.dynamicTable;
    const stockRowWriterPort: StockRowWriterPort = dynamicTableService;
    const productRefPort: ProductRefPort = this.repositories.dynamicTable;
    const physicalStockSync = new DynamicTablePhysicalStockSync(stockRowWriterPort, stockRowPort, dynamicTableWriteEffects);
    // BE-INCR-RECONCILE-PENDING (nó C7, Fork 3-b): HTTP-facing half only (list/rescan). The
    // WRITE path (reportPending/reportResolved) is wired directly in accountingSyncReconcile.job.ts,
    // NOT through this Service — see that file's comment on why (system actor, no Policy check).
    const reconcilePendingService = new ReconcilePendingService(
      this.repositories.reconcilePending,
      this.policies.accounting,
      auditService,
    );
    const pendingRecorder = new ReconcilePendingRecorder(this.repositories.reconcilePending);
    const openingOverlapService = new OpeningOverlapService(
      this.repositories.stockAdjustment,
      this.repositories.journalEntry,
      this.repositories.reconcilePending,
      pendingRecorder,
      postingService,
    );
    const stockAdjustmentService = new StockAdjustmentService(
      this.repositories.stockAdjustment,
      this.repositories.inventory,
      this.repositories.reconcilePending,
      reconcilePendingService,
      this.repositories.posting,
      this.repositories.journalEntry,
      inventoryService,
      new StockOriginReader(this.repositories.dynamicTable),
      physicalStockSync,
      postingService,
      openingOverlapService,
      auditService,
      this.policies.accounting,
    );
    const stockImportService = new StockImportService(new DataExchangeRepository(), stockAdjustmentService, auditService);
    const depreciationRateService = new DepreciationRateService(
      this.repositories.depreciationRate,
      legalParameterService,
      auditService,
      this.policies.accounting,
    );
    const payableService = new PayableService(
      this.repositories.payable,
      this.repositories.account,
      postingService,
      auditService,
      this.policies.accounting,
      this.repositories.counterparty,
      // OPTIONAL AP→estoque bridge (INCR-INVENTORY D3(b) / Body 3): an inventory purchase receives
      // stock and its cancel reverses it, via the shared InventoryService instance built above.
      inventoryService,
      // LAC-E F-E2: existence gate for inventoryProductRef against the DT `products` catalog.
      new DynamicTableProductRefLookup(productRefPort),
      // F-D2=(b): espelho físico da compra (movimento DT via escrita isSystem, best-effort).
      physicalStockSync,
      // BE-INCR-FIXED-ASSETS PR-5 (F-FA12 → a): modo 4 (fixedAssetItems) resolve class.costAccountId
      // via este repo — mesma instância do resto do módulo C8.
      this.repositories.fixedAssetClass,
      // Review #366 (achado 1): catálogo de taxas VIVAS para resolveRateForNcm — a validação por
      // NCM roda ANTES do tx1 do Payable (resolveFixedAssetLines), nunca só no rascunho.
      // BE-INCR-LEGAL-PARAMS PR-3: Anexo de plataforma + CUSTOM do escopo.
      depreciationRateService,
      // BE-INCR-FIXED-ASSETS PR-5 (item 22/28, decisão do dono 23/09): lê o SourceDocument.rawJson
      // da recognition para redriveFixedAssetDrafts — nunca uma 2ª cópia do breakdown no Payable.
      this.repositories.sourceProvenance,
      // BE-INCR-CANCELAMENTO-CANCELLING PR-0 (0.9): BLOCKED do cancelamento/estorno na bandeja do reconcile + alerta na 1ª captura.
      pendingRecorder,
    );

    // Extracted from the literal so CrmReceivableBridge (below) shares the same instance.
    const mercadoPagoCollectionProvider = new MercadoPagoCollectionProvider(); // BE-INCR-PAYMENT-PROVIDER PR-2 (P2-1)
    const receivableService = new ReceivableService(
      this.repositories.receivable,
      this.repositories.account,
      postingService,
      auditService,
      this.policies.accounting,
      this.repositories.counterparty,
      this.repositories.collectionCharge, // BE-INCR-PAYMENT-PROVIDER PR-2 (P2-13)
      pendingRecorder, // BE-INCR-CANCELAMENTO-CANCELLING PR-0 (F-AR-1 a): BLOCKED do estorno do recebimento na bandeja
    );

    const reconciliationService = new ReconciliationService(
      this.repositories.reconciliation,
      this.repositories.account,
      this.policies.accounting,
      auditService,
      statementParserBr, // OFX/CNAB (adaptador BR da porta StatementParser)
    );
    // BE-INCR-BANK-SETTLEMENT (nó F7): consome AP/AR/posting/conciliação JÁ existentes pelos serviços
    // deles (protocolo claim→book→finalize não é reaberto, F-F7-4 a); leituras de título/linha pelo repo
    // próprio. Tabela irmã de reconcile_pending (R9) — não injeta ReconcilePendingService.
    const bankSettlementService = new BankSettlementService(
      this.repositories.bankSettlement,
      this.repositories.reconciliation,
      this.repositories.posting,
      this.repositories.payable,
      this.repositories.receivable,
      this.repositories.account,
      this.repositories.accountingPeriod,
      this.policies.accounting,
      reconciliationService,
      payableService,
      receivableService,
      postingService,
      auditService,
      this.repositories.paymentAccount, // BE-INCR-PAYMENT-PROVIDER PR-3 (P3-9)
      this.repositories.collectionCharge, // BE-INCR-PAYMENT-PROVIDER PR-3 (P3-6)
      this.repositories.companyFiscalProfile, // IBS-CBS-2027 PR-4 (item 19a): regime da competência do split
      this.repositories.fiscalProfile, // IBS-CBS-2027 PR-4 (item 19a): contas de IBS/CBS a recolher
      legalParameterService, // Onda 3.2: fotografia OBRIGACAO_REGIME (início da apuração de IBS/CBS)
    );
    // BE-INCR-PAYMENT-PROVIDER PR-2: o adaptador sai do `provider` da conta — MP é o único da porta hoje (P2-1).
    const collectionChargeService = new CollectionChargeService(
      this.repositories.collectionCharge,
      this.repositories.paymentAccount,
      this.repositories.receivable,
      this.repositories.counterparty,
      auditService,
      this.policies.accounting,
      (provider) => {
        if (provider === 'MERCADO_PAGO') return mercadoPagoCollectionProvider;
        throw new Error(`Provedor de cobrança sem adaptador: ${provider}`);
      },
    );
    // BE-INCR-PAYMENT-PROVIDER PR-3 (P3-1..P3-5): import do relatório de liberações + job diário.
    const releaseReportService = new ReleaseReportService(
      this.repositories.paymentAccount,
      this.repositories.reconciliation,
      reconciliationService,
      auditService,
      this.policies.accounting,
      (provider) => {
        if (provider === 'MERCADO_PAGO') return mercadoPagoCollectionProvider;
        throw new Error(`Provedor de cobrança sem adaptador: ${provider}`);
      },
      this.repositories.jobWatermark,
      (account) => collectionChargeService.markCredentialInvalid(account),
    );
    const fiscalProfileService = new FiscalProfileService(
      this.repositories.fiscalProfile,
      this.repositories.account,
      this.policies.accounting,
      auditService,
      this.repositories.companyFiscalProfile, // X13 PR-2: regime da empresa (itens 15/17)
      this.repositories.accountantAssignment, // GOV-CONTADOR política versionada (item 13)
      this.repositories.accountingPolicyVersion,
      legalParameterService, // Onda 3.2 #4 + MODULE-BOUNDARIES PR-1a: fotografia ISS_LIMITE + LC116_SERVICO (fim do ISS e validate)
    );
    // BE-INCR-DFE (nó X10b, PR-1): perfil fiscal do serviço (F-DFE-6 a) — extraído como const própria
    // (não só inline no literal abaixo) porque FiscalDocumentEmissionService (PR-2) também a injeta.
    const serviceFiscalProfileService = new ServiceFiscalProfileService(
      this.repositories.serviceFiscalProfile,
      this.policies.accounting,
      auditService,
      legalParameterService, // BE-INCR-LEGAL-PARAMS PR-2: fotografia LC116_SERVICO
      this.repositories.fiscalProfile, // IBS-CBS-2027 PR-1, L1: CST do perfil para a RN E0959
    );
    // BE-INCR-NFCE (nó X10a, PR-2): perfil fiscal do produto (F-NFCE-3 b) — a montagem da NF-e/NFC-e (PR-3) também o lê.
    const brProductFiscalProfileService = new BrProductFiscalProfileService(this.repositories.brProductFiscalProfile, this.policies.accounting, auditService);
    const productFiscalProfileService = new ProductFiscalProfileService(
      this.repositories.productFiscalProfile,
      this.policies.accounting,
      auditService,
    );
    // EFICIENCIA-FISCAL PR-1 (itens 5–8): política/sugestões e a guarda fiscal da venda — a NFS-e a chama como
    // pré-condição (item 6), por isso nascem antes da montagem da DPS.
    const taxOptimizationService = new TaxOptimizationService(
      this.repositories.taxOptimization,
      this.repositories.accountantAssignment,
      this.policies.accounting,
      auditService,
    );
    const saleFiscalGuardService = new SaleFiscalGuardService(
      dynamicTableService,
      dynamicTableReader,
      dynamicTableWriteEffects,
      this.repositories.inventory,
      taxOptimizationService,
    );
    // X10a PR-7 (EMENDA-PSC): credencial OAuth do PSC por unidade. Const própria porque a emissão, o ciclo e a
    // inutilização resolvem por ela o `ctx.assinatura` (E-12); o gancho `onAuthorized` é ligado abaixo, ao ciclo.
    const pscCredentialService = new PscCredentialService(
      this.repositories.pscCredential,
      this.repositories.pscProvider,
      auditService,
      this.policies.accounting,
      resolveUnitCnpjFromUnits,
    );
    // X10a PR-8: o CSC da NFC-e (QR Code v2 quando a UF recusa a v3) entra no mesmo contexto do envio.
    const nfceCscService = new NfceCscService(this.repositories.nfceCsc, auditService, this.policies.accounting);
    // BE-INCR-DFE-ADN-EMISSOR PR-1: o CNPJ da unidade vem do preset `units` (mesma leitura do pré-voo de emissão).
    const fiscalCertificateService = new FiscalCertificateService(this.repositories.fiscalCertificate, auditService, this.policies.accounting, resolveUnitCnpjFromUnits);
    // EMISSAO-NATIVA-A1 EN-5: o A1 é do país; o resolvedor (centro) só conhece a porta.
    const dfeAssinaturaResolver = new DfeAssinaturaResolver(
      pscCredentialService,
      new PscAssinador(),
      nfceCscService,
      new CertificadoA1DaUnidade(fiscalCertificateService, resolveUnitCnpjFromUnits),
    );
    // BE-INCR-DFE (nó X10b, PR-2): porta+adaptadores e montagem/envio da DPS (Fase B+C).
    const fiscalDocumentEmissionService = new FiscalDocumentEmissionService(
      this.repositories.fiscalDocument,
      this.repositories.account,
      this.repositories.journalEntry,
      fiscalProfileService,
      serviceFiscalProfileService,
      this.policies.accounting,
      auditService,
      legalParameterService, // BE-INCR-LEGAL-PARAMS PR-2: fotografia LC116_SERVICO
      productFiscalProfileService, // BE-INCR-NFCE PR-3: perfis dos produtos na montagem da NF-e/NFC-e
      saleFiscalGuardService, // EFICIENCIA-FISCAL PR-1 item 6: guarda fiscal como pré-condição da emissão
      dfeAssinaturaResolver, // X10a PR-7: pré-voo e ctx.assinatura do adaptador que assina pelo PSC
    );
    // Extraído como const própria (não só inline no literal abaixo) porque
    // FiscalDocumentLifecycleService (PR-3) também a injeta (item 25 — anexa XML/PDF).
    const documentAttachmentService = new DocumentAttachmentService(
      this.repositories.documentAttachment,
      this.policies.accounting,
      auditService,
      this.repositories.journalEntry,
      this.repositories.fiscalDocument, // F-DFE-19 b: gate do alvo por targetType
      this.repositories.sourceProvenance, // BE-INCR-SOURCE-DOCUMENT-UPLOAD F-SD-2 a: alvo SOURCE_DOCUMENT
    );
    // BE-INCR-DFE (nó X10b, PR-3): ciclo de vida pós-SENT (Fase D — transição, proveniência,
    // reenvio, cancelamento, job de polling).
    const fiscalDocumentLifecycleService = new FiscalDocumentLifecycleService(
      this.repositories.fiscalDocument,
      fiscalDocumentEmissionService,
      documentAttachmentService,
      postingService,
      this.policies.accounting,
      auditService,
      this.repositories.fiscalNumberVoid, // BE-INCR-NFCE PR-4: reenvio recusa número com pedido de inutilização
    );
    // X10a PR-7 (F-ADN-5 a): o retorno síncrono do envio é aplicado pelo applyResult do ciclo.
    fiscalDocumentEmissionService.setResultApplier((scope, doc, result) =>
      fiscalDocumentLifecycleService.aplicarResultadoDoEnvio(scope, doc, result),
    );
    // BE-INCR-NFCE (nó X10a, itens 24–25): inutilização de faixa + lista das lacunas de numeração.
    const fiscalNumberVoidService = new FiscalNumberVoidService(
      this.repositories.fiscalDocument,
      this.repositories.fiscalNumberVoid,
      fiscalProfileService,
      this.policies.accounting,
      auditService,
      legalParameterService, // EMENDA-3 E3-2 a: fotografia INUT_NAO_SE_APLICA
      dfeAssinaturaResolver, // X10a PR-7 (E-6): o inutNFe é assinado pelo PSC
    );
    // X10a PR-9 (E-9): contingência off-line da NFC-e — a emissão e o reenvio a acionam na falha de comunicação, e o
    // retorno da transmissão posterior sai pelo applyResult do ciclo.
    const nfceContingenciaService = new NfceContingenciaService(
      this.repositories.nfceContingencia,
      this.repositories.fiscalDocument,
      fiscalDocumentEmissionService,
      fiscalNumberVoidService,
      this.policies.accounting,
      auditService,
      legalParameterService, // FERIADO_NACIONAL do prazo de transmissão (decisão 9)
    );
    fiscalDocumentEmissionService.setContingencia(nfceContingenciaService);
    fiscalDocumentLifecycleService.setContingenciaHandler(fiscalDocumentEmissionService.contingenciaHandler());
    // RETENCOES-FONTE item 25: o ISS retido entra no razão depois da nota, e os avisos saem na leitura dela.
    fiscalDocumentLifecycleService.setIssRetidoHandler((scope, id) => issRetidoContabilService.sync(scope, id));
    fiscalDocumentEmissionService.setIssRetidoPendencias((scope, docs) => issRetidoContabilService.pendenciasDe(scope, docs));
    // Item 25 (P2): lê a apuração por dentro, porque quem emite a nota pode não ter acesso a ela; só os percentuais saem.
    fiscalDocumentEmissionService.setIssRetidoAliquota(
      new IssRetidoAliquotaService((scope, competencia) =>
        this.services.simplesApuracao.aliquotas(resolveAccountingScopeInternal({ userId: scope.ownerUserId }, scope.unitId), competencia),
      ),
    );
    nfceContingenciaService.setResultApplier((scope, doc, result) => fiscalDocumentLifecycleService.aplicarResultadoDoEnvio(scope, doc, result));
    // Decisão 5 de D-2026-10-29-X10A-PR7-9-FORKS: a reautorização no PSC envia as PENDING_SIGNATURE da unidade.
    pscCredentialService.setOnAuthorized(async (scope) => {
      await fiscalDocumentLifecycleService.enviarPendentesDaUnidade(scope);
    });
    // Extraído como const própria (não só inline no literal abaixo) porque FixedAssetService
    // (BE-INCR-FIXED-ASSETS, nó C8, PR-2) também a injeta (baixa lê disposalGain/LossAccountId).
    // A′2 (PAIS-NA-BORDA F1, F-PBF1-4 a): o centro pergunta pela porta; a borda BR responde com a Parte B do e-Lalur.
    const taxBookAccounts = new LalurParteBAccountLookup(this.repositories.lalur);
    const accountingScopeSettingsService = new AccountingScopeSettingsService(
      this.repositories.bankSettlement,
      this.repositories.account,
      taxBookAccounts,
      this.policies.accounting,
      this.repositories.accountantAssignment, // GOV-CONTADOR política versionada (item 13)
      this.repositories.accountingPolicyVersion,
    );
    // BE-INCR-FIXED-ASSETS (nó C8, PR-2) — classes de bem + ativos + comandos activate/dispose.
    const fixedAssetClassService = new FixedAssetClassService(
      this.repositories.fixedAssetClass,
      this.repositories.fixedAsset,
      this.repositories.account,
      this.policies.accounting,
    );
    // BE-INCR-FIXED-ASSETS (nó C8, PR-3) — depreciação mensal (runMonth) + reconcile. Construído
    // ANTES do FixedAssetService porque `dispose` (baixa sequencial, Passo 14) o injeta.
    const depreciationService = new DepreciationService(
      this.repositories.fixedAsset,
      this.repositories.fixedAssetClass,
      this.repositories.account,
      this.repositories.journalEntry,
      this.repositories.posting,
      accountingScopeSettingsService,
      postingService,
      auditService,
      this.policies.accounting,
    );
    const fixedAssetService = new FixedAssetService(
      this.repositories.fixedAsset,
      this.repositories.fixedAssetClass,
      depreciationRateService, // BE-INCR-LEGAL-PARAMS PR-3: catálogo de taxas (Anexo de plataforma + CUSTOM)
      this.repositories.account,
      this.repositories.accountingPeriod,
      accountingScopeSettingsService,
      postingService,
      depreciationService,
      auditService,
      this.policies.accounting,
    );
    // BE-INCR-FIXED-ASSETS PR-5 (item 22/28) — setter injection dos 2 pontos que fechariam um
    // ciclo de construção (PayableService → FixedAssetService → DepreciationService →
    // [redriver] → PayableService; ver IFixedAssetDraftCreator.ts). Ambos os lados JÁ existem
    // aqui — só liga a ponta que faltava.
    payableService.setFixedAssetDraftCreator(fixedAssetService);
    // BE-INCR-RETENCOES-FONTE PR-2 (itens 10–23): retenções feitas no AP — calcula e grava o subrazão na tx do título; o
    // razão segue com o PayableService. Setter pelo mesmo motivo do draft creator (o serviço nasce depois das dependências).
    const withholdingService = new WithholdingService(
      this.repositories.taxWithholding,
      this.repositories.payable,
      this.repositories.counterparty,
      this.repositories.withholdingProfile,
      this.repositories.fiscalProfile,
      this.repositories.companyFiscalProfile,
      this.repositories.account,
      legalParameterService,
      this.policies.accounting,
      auditService,
    );
    payableService.setWithholding(withholdingService, this.repositories.taxWithholding);
    receivableService.setSufferedWithholding(
      new SufferedWithholdingService(
        this.repositories.taxWithholding,
        this.repositories.receivable,
        this.repositories.withholdingProfile,
        this.repositories.fiscalProfile,
        this.repositories.account,
        legalParameterService,
        auditService,
      ),
    );
    depreciationService.setFixedAssetDraftRedriver(payableService);
    // BE-INCR-DP-F0-F1 PR-1 (itens 17–18): o mapa de implementações dos submódulos opcionais nasce vazio no F0. Este
    // arquivo é o ÚNICO ponto que importa `features/dp<Nome>/` (regra D1 do check:arch; X1).
    const dpModuleService = new DpModuleService(this.repositories.dpModuloAtivacao, this.policies.dp, auditService);
    const dpPortImplementations: DpPortImplementations = new Map();
    // BE-INCR-DP-F0-F1 PR-4 (item 38): porta EmployeeRowLookup sobre o motor — a linha precisa ser da tabela `employees`
    // DESTE dono (findDataById é global por id; mesma guarda do DynamicTableProductRefLookup).
    const dpEmployeeRowLookup: EmployeeRowLookup = {
      employeeRowExists: async (ownerUserId, employeeRef) => {
        const table = await this.repositories.dynamicTable.findTableByInternalName(ownerUserId, 'employees');
        if (!table) return false;
        const row = await this.repositories.dynamicTable.findDataById(employeeRef);
        return row != null && row.dynamicTableId === table.id;
      },
    };
    const companyFiscalProfileService = new CompanyFiscalProfileService(
      this.repositories.companyFiscalProfile,
      this.repositories.companySigner,
      this.repositories.accountingContact,
      this.policies.accounting,
      auditService,
      this.repositories.fiscalProfile, // PR-2: unidades divergentes (F-XP-8 a)
      accountingReportService, // PR-2: aviso de grande porte (F-XP-6 a)
      this.repositories.lalur, // X7 Fase B PR-4 item 2 (F-TB-6 a): troca de forma com o e-Lalur do ano preenchido
      legalParameterService, // BE-INCR-LEGAL-PARAMS PR-2: fotografia OBRIGACAO_REGIME
      this.repositories.account, // IRRF-DISTRIBUICAO PR-1 item 8: contas do mapa do PL (escopo + Equity)
      presumidoTetoService, // PRESUMIDO-TETO-78MI item 9a / 10: avisos do teto nas obrigações
      // CICLO-FISCAL PR-2 (item 16): famílias lidas na chamada, quando o ciclo já está montado.
      { families: () => this.services.complianceCycle.families(), units: this.repositories.dynamicTable },
    );
    // Hoisted no LEGAL-PARAMS PR-4: o TaxAssessmentRecalcService também o injeta.
    const pisCofinsAssessmentService = new PisCofinsAssessmentService(
      this.repositories.taxAssessment,
      this.repositories.companyFiscalProfile,
      this.repositories.fiscalProfile,
      this.repositories.account,
      this.repositories.posting,
      this.repositories.payable, // item 6 (PR-1): crédito de PIS/Cofins das NF-e do mês, só leitura
      this.policies.accounting,
      auditService,
      taxAssessmentService, // X8 PR-3 (item 17): a provisão em 2 commits do X7, reusada
      legalParameterService, // BE-INCR-LEGAL-PARAMS PR-1: fotografia PIS_COFINS
      this.repositories.taxWithholding, // RETENCOES-FONTE item 28: retenções sofridas do mês, só leitura
    );
    // I6: porta de unidades do núcleo sobre o repositório do motor (molde do ProductRefPort).
    const unitRowPort: UnitRowPort = this.repositories.dynamicTable;
    // Hoisted no I6: o AccountingScopeResolver também o injeta (resolveGovernance).
    const accountantAssignmentService = new AccountantAssignmentService(
      this.repositories.accountantAssignment,
      this.repositories.accountingContact,
      this.repositories.user,
      this.policies.accounting,
      auditService,
    );
    // W1: a rota de módulos da entrevista fala com o mesmo CustomizationService da entrevista.
    const presetService = new PresetService();
    const customizationService = new CustomizationService(
      new StateManager(this.repositories.interviewSession, presetService),
      presetService,
      chatOpenAIService,
    );
    // BE-INCR-TEAMMATES PR-4: o turno fora da requisição. Valores de D-2026-11-07-TM-PR3-LACUNAS (L-PR3-1, 2 e 5).
    const llmCredentialService = new LlmCredentialService(this.repositories.llmCredential, this.policies.llmCredential, auditService);
    const agentTurns = new AgentTurnRepository();
    const dynamicTablePolicy = this.policies.dynamicTable;
    const turnContext = new TurnContextRepository();
    const teammateUsage = new TeammateUsageRepository();
    const teammateTurnLimits = new TeammateTurnLimits(
      agentTurns,
      this.repositories.teammate,
      turnContext,
      this.repositories.llmCredential,
      teammateUsage,
      new LlmBudgetService(teammateUsage),
      this.repositories.actionProposal,
      { maxHops: resolveMaxHops(), proposalTtlMs: 72 * 60 * 60 * 1000 },
    );
    const teammateTurnExecutor = new TeammateTurnExecutor(
      agentTurns,
      new TeammateRunner(
        agentTurns,
        turnContext,
        this.repositories.teammate,
        knowledgeGraphService,
        luminarisAgentService,
        {
          getTableById: (user, tableId) => dynamicTableService.getTableById(user, tableId),
          getTableDataByIds: (user, tableId, ids) => dynamicTableService.getTableDataByIds(user, tableId, ids),
          canManageData: (user, table) => dynamicTablePolicy.canManageData(user, table),
        },
        this.repositories.actionProposal,
        new TeammateLlmCaller(llmCredentialService, {
          anthropic: new AnthropicLlmProvider(),
          openai: new OpenAiLlmProvider(),
          gemini: new GeminiLlmProvider(),
        }, (userId, provider) => teammateTurnLimits.withinBudget(userId, provider)),
        { memoryLimit: 50, proposalTtlMs: 72 * 60 * 60 * 1000, maxTokens: 4096 },
      ),
      teammateTurnLimits,
    );
    const authThrottleService = new AuthThrottleService(this.repositories.authThrottle);
    // Sem as variáveis PLATFORM_MAIL_* o transporte é o nulo: recusa, e nada sai da máquina.
    const emailDeliveryService = new EmailDeliveryService(this.repositories.emailMessage, createPlatformMailTransport(platformMailConfig()), {
      platformDailyCap: env.PLATFORM_MAIL_DAILY_CAP,
      alert: createPlatformMailAlert(),
    });
    const recoveryContactService = new RecoveryContactService(
      this.repositories.recoveryContact,
      auditService,
      emailDeliveryService,
      this.repositories.user,
    );
    const passwordReleaseService = new PasswordReleaseService({
      releases: this.repositories.passwordRelease,
      users: this.repositories.user,
      tokens: this.repositories.passwordResetToken,
      audit: auditService,
      contacts: recoveryContactService,
      mail: emailDeliveryService,
      renderEmail,
    });

    const simplesApuracaoService = new SimplesApuracaoService(
      this.repositories.simplesApuracao,
      this.repositories.simplesEntradas,
      this.repositories.receitaFiscal,
      receitaFiscalService,
      simplesEntradasService,
      this.repositories.companyFiscalProfile,
      this.repositories.fiscalProfile,
      this.repositories.account,
      legalParameterService,
      postingService,
      auditService,
      this.policies.accounting,
      this.repositories.fiscalDocument, // X14 PR-4 item 31: conferência NFS-e × receita
      this.repositories.serviceFiscalProfile, // X14 PR-4 F-PR4-4: atividades do cadastro na rota de alíquotas
      this.repositories.issBeneficioMunicipal, // SIMPLES-PISO-ANEXO-XI bloco 1: benefício municipal de ISS
      sourceDocumentUploadService, // BE-INCR-SOURCE-DOCUMENT-UPLOAD F-SD-9 a: o PDF do DAS na visão
      this.repositories.receitaFiscalRecebimento, // X14-CAIXA PR-2 item 8: recebimentos, base do caixa
      this.repositories.productFiscalProfile, // EFICIENCIA-FISCAL PR-2 item 13: avisos SEM_NCM e ICMS_ST_NAO_CONFERIDA
      this.repositories.partner, // EFICIENCIA-FISCAL PR-4 item 20: aviso de interdependência pelos sócios
      this.repositories.posting, // L-20261121-200757-976c: recusa da PJ multiunidade, como o IRPJ
      this.repositories.journalEntry, // CICLO-FISCAL item 17b: as provisões vivas da competência
      this.repositories.accountingPeriod, // CICLO-FISCAL item 17b: o 1º período aberto, para o ajuste
    );
    const simplesIssRetidoService = new SimplesIssRetidoService(
      this.repositories.fiscalDocument,
      this.repositories.receitaFiscal,
      this.repositories.receitaFiscalRecebimento,
      this.repositories.simplesEntradas,
      this.repositories.companyFiscalProfile,
      simplesApuracaoService,
      auditService,
      this.policies.accounting,
    );
    const ibsCbsAssessmentService = new IbsCbsAssessmentService(
      this.repositories.consumptionTaxAssessment,
      this.repositories.companyFiscalProfile,
      this.repositories.fiscalDocument,
      this.repositories.journalEntry,
      this.policies.accounting,
      auditService,
      legalParameterService, // fotografia IBS_CBS (PR-1)
      this.repositories.fiscalProfile, // item 12: contas de IBS/CBS a recolher
      this.repositories.account,
      postingService, // item 12: reclassificação em 2 commits
      buildIbsCbsRevenueAccounts(new AccountingBindingRepository()), // lacuna #826-2: papéis de receita do binding
      this.repositories.payable, // PR-3 item 16: créditos de IBS/CBS das notas de entrada
      new IbsCbsPacoteRepository(), // PR-3 itens 17–18: pacote pré-pago (razão + subrazão do saldo)
      this.repositories.bankSettlement, // PR-4 item 20: recibos de split da competência
    );
    this.services = {
      passwordRelease: passwordReleaseService,
      bankSettlement: bankSettlementService,
      accountingScopeSettings: accountingScopeSettingsService,
      // BE-INCR-ACCOUNTING-POLICY-VERSION (GOV-CONTADOR, F-GOV-6 b): proposta/aprovação/rejeição de parâmetro governado.
      accountingPolicyVersion: new AccountingPolicyVersionService(
        this.repositories.accountingPolicyVersion,
        this.repositories.accountantAssignment,
        this.policies.accounting,
        auditService,
        fiscalProfileService,
        accountingScopeSettingsService,
        this.repositories.account,
        taxBookAccounts,
      ),
      // BE-INCR-NFE-COST-REGIME (nó X6): perfil fiscal por escopo — o NfeImportService/NfePreviewService o LÊ
      // (requireCostRegime, F-X6-6 a) e nunca o escreve.
      fiscalProfile: fiscalProfileService,
      serviceFiscalProfile: serviceFiscalProfileService,
      productFiscalProfile: productFiscalProfileService,
      brProductFiscalProfile: brProductFiscalProfileService,
      issBeneficioMunicipal: new IssBeneficioMunicipalService(this.repositories.issBeneficioMunicipal, this.policies.accounting, auditService),
      taxOptimization: taxOptimizationService, // EFICIENCIA-FISCAL PR-1
      // EFICIENCIA-FISCAL PR-4 (itens 22–23): relatório de economia. A medida vem da apuração do Simples, montada mais abaixo
      // neste literal — leitura tardia por closure.
      taxOptimizationReport: new TaxOptimizationReportService(
        this.repositories.taxOptimization,
        this.repositories.receitaFiscal,
        { medidaDaApuracao: (scope, competencia) => this.services.simplesApuracao.medidaDaApuracao(scope, competencia) },
        { descontoIncondicionalCents: loadUnconditionalDiscountCents },
        this.policies.accounting,
      ),
      // EFICIENCIA-FISCAL PR-5 (itens 27, 30–32): alertas de enquadramento e sugestões dos serviços — só leitura + proposeSystem.
      servicoFiscalAvaliacao: new ServicoFiscalAvaliacaoService(
        this.policies.accounting,
        this.repositories.companyFiscalProfile,
        this.repositories.serviceFiscalProfile,
        this.repositories.fiscalProfile,
        this.repositories.receitaFiscal,
        this.repositories.account,
        this.repositories.posting,
        legalParameterService,
        taxOptimizationService,
      ),
      // ITEM-DESTINATION PR-2 (item 17, F-ID-2 a): destinação padrão por produto — a mesma porta de existência
      // de produto do LAC-E (reuso), sob a policy fiscal.
      // INSUMO-INVENTARIO-PERIODICO item 4 (F-ID-3 c): contagem do estoque de insumo — só posta (commit 2 nenhum).
      insumoStockCount: new InsumoStockCountService(
        this.repositories.fiscalProfile,
        this.repositories.account,
        this.repositories.posting,
        this.repositories.journalEntry,
        postingService,
        this.policies.accounting,
      ),
      productDestination: new ProductDestinationService(
        this.repositories.productDestinationDefault,
        new DynamicTableProductRefLookup(productRefPort),
        this.policies.accounting,
        auditService,
      ),
      // BE-INCR-FISCAL-OBLIGATION-PROFILE (nó X13, PR-1): perfil da EMPRESA por ano + signatários não-contador.
      companyFiscalProfile: companyFiscalProfileService,
      companySigner: new CompanySignerService(this.repositories.companySigner, this.policies.accounting, auditService),
      partner: new PartnerService( // IRRF-DISTRIBUICAO PR-1; D-2026-10-28 item 1 (409 com distribuição)
        this.repositories.partner,
        this.policies.accounting,
        auditService,
        this.repositories.profitDistribution,
        this.repositories.interestOnEquity,
      ),
      dpModule: dpModuleService, // BE-INCR-DP-F0-F1 PR-1
      dpPortResolver: new DpPortResolver(dpPortImplementations, (owner, c) => dpModuleService.modulosAtivosEm(owner, c)),
      // BE-INCR-DP-F0-F1 PR-3; BE-INCR-DP-F2 item 71: a fotografia legal para o aviso de jornada contra a lei vigente.
      dpCadastro: new DpCadastroService(this.repositories.dpCadastro, this.policies.dp, auditService, legalParameterService),
      dpConvencaoEstabelecimento: new DpConvencaoEstabelecimentoService(
        new DpConvencaoEstabelecimentoRepository(),
        this.repositories.dpCadastro,
        this.policies.dp,
        auditService,
        resolveUnitCnpjFromUnits,
      ),
      dpRubrica: new DpRubricaService(this.policies.dp), // BE-INCR-DP-F0-F1 PR-5
      // BE-INCR-DP-F0-F1 PR-6: a posse vem do vínculo (repositório do PR-4); motivo e categoria pela fotografia legal.
      dpAfastamentoFerias: new DpAfastamentoFeriasService(
        this.repositories.dpAfastamentoFerias,
        this.repositories.dpVinculo,
        this.policies.dp,
        auditService,
        legalParameterService,
      ),
      // BE-INCR-DP-F2 PR-1: posse pelo trabalhador/vínculo (repositório do PR-4); HMAC com o chaveiro do DP, lido no uso.
      dpDependente: new DpDependenteService(
        this.repositories.dpDependente,
        this.repositories.dpVinculo,
        this.policies.dp,
        auditService,
        legalParameterService,
        () => loadKeyring(process.env, DP_AUDIT_KEYRING),
      ),
      dpLancamento: new DpLancamentoService(this.repositories.dpLancamento, this.repositories.dpVinculo, this.policies.dp, auditService, () =>
        loadKeyring(process.env, DP_AUDIT_KEYRING),
      ),
      // BE-INCR-DP-F0-F1 PR-4: reusa o sócio (D-9), o regime do ano e a fotografia legal; `employees` pela porta (D-2, D-6).
      dpVinculo: new DpVinculoService(this.repositories.dpVinculo, this.repositories.dpCadastro, this.policies.dp, auditService, {
        partners: this.repositories.partner,
        fiscalProfiles: this.repositories.companyFiscalProfile,
        legalParams: legalParameterService,
        employees: dpEmployeeRowLookup,
        auditKeyring: () => loadKeyring(process.env, DP_AUDIT_KEYRING), // lido na hora do uso (503 sem chave)
      }),
      // RETENCOES-FONTE PR-1 (item 6): perfil de retenção; fotografia NATUREZA_RENDIMENTO e a leitura dos rascunhos dela.
      withholdingProfile: new WithholdingProfileService(
        this.repositories.withholdingProfile,
        this.repositories.counterparty,
        legalParameterService,
        this.repositories.legalParameter,
        this.policies.accounting,
        auditService,
      ),
      profitDistribution: new ProfitDistributionService( // IRRF-DISTRIBUICAO PR-2
        this.repositories.profitDistribution,
        this.repositories.partner,
        this.repositories.account,
        this.repositories.fiscalProfile,
        postingService,
        legalParameterService,
        auditService,
        this.policies.accounting,
        pendingRecorder, // CANCELLING PR-1 (c4d3): pendência do cancelamento preso
      ),
      interestOnEquity: new InterestOnEquityService( // IRRF-DISTRIBUICAO PR-3
        this.repositories.interestOnEquity,
        this.repositories.partner,
        this.repositories.account,
        this.repositories.companyFiscalProfile,
        this.repositories.fiscalProfile,
        legalParameterService,
        this.policies.accounting,
        postingService, // IRRF-DISTRIBUICAO PR-4: lançamento do JCP (item 28)
        this.repositories.lalur, // PR-4: Parte A `system` do e-Lalur/e-Lacs (item 29)
        auditService,
        pendingRecorder, // CANCELLING PR-1 (c4d3): pendência do cancelamento preso
      ),
      depreciationRate: depreciationRateService,
      fixedAssetClass: fixedAssetClassService,
      fixedAsset: fixedAssetService,
      depreciation: depreciationService,
      fiscalDocumentEmission: fiscalDocumentEmissionService,
      fiscalDocumentLifecycle: fiscalDocumentLifecycleService,
      issRetidoContabil: issRetidoContabilService,
      fiscalNumberVoid: fiscalNumberVoidService,
      nfceContingencia: nfceContingenciaService,
      chat: new ChatService(
        documentSearchService,
        chatOpenAIService,
        luminarisAgentService,
        knowledgeGraphService,
        chatMessageService
      ),
      chatInstance: new ChatInstanceService(this.repositories.chatInstance, this.policies.chatInstance),
      chatMessage: chatMessageService,
      // Same instance as the exported singleton — factory consumers and singleton consumers agree.
      analytics: analyticsService,
      dashboardLayout: new DashboardLayoutService(
        this.repositories.dashboardLayout,
        this.policies.dashboardLayout
      ),
      document: new DocumentService(
        this.repositories.document,
        this.repositories.vector,
        this.policies.document,
        this.documentFiles,
        () => getDocumentQueue()
      ),
      documentSearch: documentSearchService,
      user: new UserService(
        this.repositories.user,
        this.policies.user,
        this.repositories.vector,
        this.documentFiles,
        this.repositories.secondFactor,
      ),
      recoveryContact: recoveryContactService,
      secondFactor: new SecondFactorService(
        this.repositories.secondFactor,
        this.repositories.user,
        this.policies.user,
        recoveryContactService,
        auditService,
      ),
      dynamicTable: dynamicTableService,
      // BE-INCR-DT-VERSION-LEDGER: leitura/diff/restore do ledger; o restore delega ao DynamicTableService.
      dynamicTableVersion: new DynamicTableVersionService(
        this.repositories.dynamicTableVersion,
        this.repositories.dynamicTable,
        this.policies.dynamicTable,
        dynamicTableService,
      ),
      luminarisAgent: luminarisAgentService,
      knowledgeGraph: knowledgeGraphService,
      dynamicTableWriteEffects,
      crmPipeline: crmPipelineService,
      crmAnalytics: crmAnalyticsService,
      salesCancellation: salesCancellationService,
      registerPayment: registerPaymentService,
      saleCreation: saleCreationService,
      saleFiscalGuard: saleFiscalGuardService, // EFICIENCIA-FISCAL PR-1
      posting: postingService,
      audit: auditService,
      entryApproval: entryApprovalService,
      period: periodService,
      accountingSync: accountingSyncService,
      accountingReport: accountingReportService,
      cashFlowReport: new CashFlowReportService(
        this.repositories.account,
        this.repositories.posting,
        accountingReportService,
        this.policies.accounting,
      ),
      periodComparisonReport: new PeriodComparisonReportService(accountingReportService),
      dailyJournalReport: new DailyJournalReportService(
        this.repositories.journalEntry,
        this.policies.accounting,
      ),
      agingReport: new AgingReportService(
        this.repositories.payable,
        this.repositories.receivable,
        this.repositories.account,
        accountingReportService,
        this.policies.accounting,
      ),
      cashForecastReport: new CashForecastReportService(
        this.repositories.payable,
        this.repositories.receivable,
        accountingReportService,
        this.policies.accounting,
      ),
      reconciliation: reconciliationService,
      referentialMapping: referentialMappingService,
      referentialCatalog: referentialCatalogService,
      documentAttachment: documentAttachmentService,
      sourceDocumentUpload: sourceDocumentUploadService,
      dataExchangeExport: new DataExchangeExportService(
        accountingReportService,
        this.policies.accounting,
        this.repositories.dataExchange,
        auditService,
        // C6b PR-2 Passo 8/9: IReconciliationReader e IJournalEntryRepository — injeção direta
        // dos repositórios existentes (mesma instância que ReconciliationService/DailyJournalReportService
        // já usam), zero serviço novo.
        this.repositories.reconciliation,
        this.repositories.journalEntry,
        // Review #338 F1: IAccountReader — resolve o código da conta bancária via o plano de
        // contas ATIVO (findManyByUnit), nunca via trialBalance (só cobre conta com movimento).
        this.repositories.account,
        // X7 Fase C PR-1: ITaxAssessmentReader (findConfirmedByYear existente) para a memória no pacote.
        this.repositories.taxAssessment,
        // X7 Fase C PR-2 e RETENCOES-FONTE item 30: as notas e o ISS retido delas no razão, para o ISS por competência.
        {
          findForIssReport: (scope, from, to, statuses) => this.repositories.fiscalDocument.findForIssReport(scope, from, to, statuses),
          conferirIssRetido: (scope, docs) => issRetidoContabilService.conferir(scope, docs),
        },
        legalParameterService, // fotografia LC116_SERVICO: município do ISS pelo li (LC 116 art. 3º)
        this.repositories.consumptionTaxAssessment, // IBS-CBS-2027 PR-5 (item 24): EXPORT_IBS_CBS_MEMO
        // EFICIENCIA-FISCAL PR-4 (item 23): EXPORT_ECONOMIA_FISCAL. Leitura tardia: o serviço do relatório depende da
        // apuração do Simples, montada mais abaixo neste mesmo literal.
        { relatorio: (scope, competencia) => this.services.taxOptimizationReport.relatorio(scope, competencia) },
        withholdingService, // RETENCOES-FONTE PR-4 (item 32): EXPORT_RETENCOES
      ),
      // BE-INCR-IMPORTACAO-PLANILHA: o repositório contábil entra pela porta de `integration` (regra M1a).
      cadastroImportRead: new CadastroImportReadService(
        new DataExchangeRepository(),
        dynamicTableReader,
        new CadastroImportPolicy(this.policies.dynamicTable),
        stockAdjustmentService,
      ),
      cadastroImportUpload: new CadastroImportUploadService(
        new DataExchangeRepository(),
        dynamicTableReader,
        dynamicTableService,
        new CadastroImportPolicy(this.policies.dynamicTable),
        auditService,
        stockAdjustmentService,
      ),
      cadastroImportCommit: new CadastroImportCommitService(
        new DataExchangeRepository(),
        dynamicTableReader,
        dynamicTableService,
        new DynamicRowVersionReaderService((tx) => new DynamicTableVersionRepository(tx)),
        new CadastroImportPolicy(this.policies.dynamicTable),
        auditService,
        dynamicTableWriteEffects,
        cadastroImportRetentionService,
        stockAdjustmentService,
        stockImportService,
      ),
      cadastroImportUndo: new CadastroImportUndoService(
        new DataExchangeRepository(),
        dynamicTableReader,
        dynamicTableService,
        new DynamicRowVersionReaderService((tx) => new DynamicTableVersionRepository(tx)),
        new CadastroImportPolicy(this.policies.dynamicTable),
        auditService,
        dynamicTableWriteEffects,
        new CadastroUsageRepository(),
        stockAdjustmentService,
        stockImportService,
      ),
      dataExchangeImport: new DataExchangeImportService(
        this.repositories.dataExchange,
        this.policies.accounting,
        auditService,
        postingService,
        postingService,
        this.repositories.accountingPeriod, // ITG 2000 item 36: período fechado e reaberto na prévia
        openingOverlapService, // ESTOQUE-COM-VALOR EV-16: o estoque do balanço que uma carga já tinha lançado
      ),
      receipt: new ReceiptService(
        this.repositories.journalEntry,
        this.repositories.account,
        this.policies.accounting,
      ),
      danfe: new DanfeService(
        this.repositories.fiscalDocument,
        this.repositories.documentAttachment,
        this.policies.accounting,
        legalParameterService,
      ),
      sped: new SpedGenerationService(
        this.repositories.account,
        this.repositories.posting,
        this.repositories.journalEntry,
        referentialMappingService,
        accountingReportService,
        this.policies.accounting,
        this.repositories.dataExchange,
        auditService,
        legalParameterService, // BE-INCR-LEGAL-PARAMS PR-2: fotografia LEIAUTE_SPED (ECD)
      ),
      spedEcf: new SpedEcfGenerationService(
        this.repositories.account,
        this.repositories.posting,
        this.policies.accounting,
        this.repositories.dataExchange,
        auditService,
        legalParameterService, // BE-INCR-LEGAL-PARAMS PR-2: fotografia LEIAUTE_SPED (ECF)
        this.repositories.fiscalProfile, // F-PCB-1R: dedução de PIS/COFINS fora do gate de receita bruta
        this.repositories.partner, // BE-INCR-ECF-Y600: sócios do Y600
        this.repositories.companyFiscalProfile, // achado 1 do #1021: hospitalar e 16 % fora das linhas de 32 %
        this.repositories.receitaFiscal,
        this.repositories.serviceFiscalProfile,
      ),
      // Lucro Real (BRIEF 3B, Fork 6→b + Fork 4→b): o gerador LÊ o e-Lalur do model; o report
      // service SAIU (item 6 — L100/L300 são recuperados pelo PVA do K155/K156, pp.224/232). ECF 3C:
      // consulta o LalurService para o diagnóstico da Parte B (item 11) e a abertura C3 do M010.
      spedEcfReal: new SpedEcfRealGenerationService(
        this.repositories.lalur,
        this.policies.accounting,
        this.repositories.dataExchange,
        auditService,
        lalurService,
        // X7 Fase B PR-4 (item 18): forma do ano (FORMA_APUR) e modos confirmados (MES_BAL_RED) — só leitura.
        this.repositories.companyFiscalProfile,
        this.repositories.taxAssessment,
        legalParameterService, // BE-INCR-LEGAL-PARAMS PR-2: fotografia LEIAUTE_SPED (ECF)
        this.repositories.partner, // BE-INCR-ECF-Y600: sócios do Y600
      ),
      exerciseClosing: new ExerciseClosingService(
        this.repositories.account,
        this.repositories.posting,
        postingService,
        this.policies.accounting,
        new TaxProvisionClosingGuard(this.repositories.taxAssessment), // X7 PR-3 item 18 (F-TA-8 a): recusa encerrar com provisão pendente (adaptador BR da porta ClosingGuard)
      ),
      payable: payableService,
      withholding: withholdingService, // RETENCOES-FONTE PR-2
      receivable: receivableService,
      // CRM → AR seam (ADR-CRM-AR-SEAM): post-commit integration bridge, same altitude as
      // AccountingSync — never injected into the DynamicTable engine (§2.1).
      crmReceivableBridge: new CrmReceivableBridge(
        receivableService,
        this.repositories.receivable,
        this.repositories.account,
        postingService,
        this.repositories.accountingPeriod,
      ),
      dimension: new DimensionService(
        this.repositories.dimension,
        auditService,
        this.policies.accounting,
      ),
      dimensionReport: new DimensionReportService(
        this.repositories.posting,
        this.repositories.account,
        this.repositories.dimension,
        this.policies.accounting,
      ),
      tieOutDiagnostic: new TieOutDiagnosticService(
        this.repositories.account,
        this.repositories.posting,
        this.repositories.receivable,
        this.repositories.payable,
        this.policies.accounting,
        this.repositories.inventory,
      ),
      counterparty: new CounterpartyService(
        this.repositories.counterparty,
        auditService,
        this.policies.accounting,
      ),
      inventory: inventoryService,
      stockAdjustment: stockAdjustmentService,
      openingOverlap: openingOverlapService,
      // BE-INCR-NFE — fiscal ingestion. INTEGRATION services (Contract §2.1 / T10): they live outside
      // the DynamicTable engine, own no table, and never postEntry. Compra reuses the SAME
      // PayableService instance (all money through createPayable); venda reads the ledger and attaches
      // provenance through the seam owner (PostingService.attachSourceDocument, O-1).
      nfeImport: new NfeImportService(
        payableService,
        this.repositories.counterparty,
        this.policies.accounting,
        fiscalProfileService, // X6: lê o perfil (F-X6-6 a)
        this.repositories.productDestinationDefault, // ITEM-DESTINATION PR-2 (item 19): origem PRODUTO
        legalParameterService, // BE-INCR-LEGAL-PARAMS PR-2: fotografia das tabelas legais da NF-e
      ),
      nfeSaleReconciliation: new NfeSaleReconciliationService(
        this.repositories.journalEntry,
        postingService,
        this.policies.accounting,
        legalParameterService, // BE-INCR-LEGAL-PARAMS PR-2: fotografia NFE_CSTAT_AUTORIZADA
      ),
      // BE-INCR-NFE-PREVIEW: dry-run do parser + indicador de idempotência (F-PREV-3 → b); sem escrita.
      nfePreview: new NfePreviewService(
        this.repositories.payable,
        this.policies.accounting,
        fiscalProfileService,
        this.repositories.productDestinationDefault, // ITEM-DESTINATION PR-2 (item 19): o mesmo resolver do import
        legalParameterService, // BE-INCR-LEGAL-PARAMS PR-2: fotografia das tabelas legais da NF-e
      ),
      reconcilePending: reconcilePendingService,
      // BE-INCR-SPED-ECF-FASE3B item 11 (Fork 4→b): e-Lalur/e-Lacs store. Lê o repo de contas do
      // plano só para VALIDAR `accountId` (M310.COD_CTA ∈ J050); nunca posta no razão. ECF 3C (Fork
      // F-3C-2 a): LÊ a DRE (`incomeStatement`) para derivar o PF/BC no fechamento do trimestre — leitura,
      // nunca escrita no razão.
      lalur: lalurService,
      // BE-INCR-CONTADOR-DELIVERY (nó C6): cadastro do contador + log de entrega do pacote
      // ECD/ECF. O serviço de entrega consome os repos JÁ existentes de data-exchange (jobs de
      // origem) e de período (gate F-CD7-a dos 12 meses) — não instancia repo próprio nem toca
      // nos serviços de geração SPED (item 15 do BRIEF: zero diff neles).
      accountingContact: new AccountingContactService(
        this.repositories.accountingContact,
        auditService,
        this.policies.accounting,
      ),
      // BE-INCR-ACCOUNTANT-GOVERNANCE (nó GOV-CONTADOR): contador responsável por escopo + resolver delegado.
      accountantAssignment: accountantAssignmentService,
      // BE-INCR-SCOPE-UNIT-GUARD (nó I6): escopo dos controllers HTTP com o unitId validado contra `units`.
      accountingScopeResolver: new AccountingScopeResolver(unitRowPort, accountantAssignmentService),
      // BE-INCR-TAX-ASSESSMENT Fase A PR-2 (nó X7): prévia/confirmação/leitura da apuração IRPJ/CSLL trimestral.
      taxAssessment: taxAssessmentService,
      // TAX-ASSESSMENT-PERIODOS (BRIEF item 10): só leitura — repositórios existentes + a fotografia legal do X8.
      taxAssessmentPeriodos: new TaxAssessmentPeriodosService(
        this.repositories.taxAssessment,
        this.repositories.companyFiscalProfile,
        this.repositories.simplesApuracao,
        legalParameterService,
        this.policies.accounting,
      ),
      // BE-INCR-MIT-EXPORT PR-2 (nó X9): arquivo JSON do MIT a partir das apurações confirmadas (só lê o X7).
      simplesEntradas: simplesEntradasService,
      receitaFiscal: receitaFiscalService,
      // BE-INCR-SIMPLES-CAIXA PR-1 (nó X14-CAIXA): recebimentos de venda, base do DAS no regime de caixa.
      receitaFiscalRecebimento: new ReceitaFiscalRecebimentoService(this.repositories.receitaFiscalRecebimento, this.repositories.companyFiscalProfile),
      // BE-INCR-SIMPLES-NACIONAL PR-3 (nó X14): apuração ME/EPP, registro do DAS oficial e provisão.
      simplesApuracao: simplesApuracaoService,
      simplesIssRetido: simplesIssRetidoService,
      // BE-INCR-SIMPLES-NACIONAL PR-4 (nó X14, itens 27–28): espelhos DASN-SIMEI e DEFIS.
      simplesDeclaracao: new SimplesDeclaracaoService(
        this.repositories.simplesDeclaracao,
        this.repositories.simplesApuracao,
        this.repositories.companyFiscalProfile,
        this.repositories.simplesEntradas,
        this.repositories.receitaFiscal,
        accountingReportService,
        this.policies.accounting,
        legalParameterService, // BE-INCR-SIMPLES-DEFIS-MANUAL item 7: presunção do IRPJ no limite do art. 145
      ),
      // BE-INCR-SIMPLES-CAIXA PR-3 (nó X14-CAIXA, itens 19–21): registro do Anexo IX e créditos incobráveis.
      simplesRegistroCaixa: new SimplesRegistroCaixaService(
        this.repositories.simplesCreditoIncobravel,
        this.repositories.receitaFiscal,
        this.repositories.receitaFiscalRecebimento,
        this.repositories.fiscalDocument,
        // porta do núcleo: só a leitura do `dueDate` da venda (vencimento da parcela)
        {
          dueDateBruto: async (saleId: string) => {
            const due = ((await this.repositories.dynamicTable.findDataById(saleId))?.data as Record<string, unknown> | undefined)?.dueDate;
            return typeof due === 'string' ? due : null;
          },
        },
        auditService,
        this.policies.accounting,
      ),
      mitExport: new MitExportService(
        this.repositories.mitExport,
        this.repositories.taxAssessment,
        this.repositories.companyFiscalProfile,
        this.repositories.accountingContact,
        this.policies.accounting,
        auditService,
        legalParameterService, // BE-INCR-LEGAL-PARAMS PR-2: fotografia CODIGO_RECEITA
      ),
      // BE-INCR-EFD-REINF PR-1: lote da Reinf a partir da porta de retenções da PJ (lacuna A) e do resumo D8 por unidade.
      reinf: new ReinfService(
        this.repositories.reinfBatch,
        this.repositories.taxWithholding,
        withholdingService,
        this.repositories.companyFiscalProfile,
        this.repositories.accountingContact,
        this.policies.accounting,
        auditService,
        legalParameterService,
        // PR-2 (E4): dividendos e JCP POSTED, só leitura pelas interfaces do IRRF-DISTRIBUICAO.
        { dividendos: this.repositories.profitDistribution, jcp: this.repositories.interestOnEquity, socios: this.repositories.partner },
        // PR-3 (item 22): XML e relatório viram jobs EXPORT_REINF/EXPORT_REINF_RELATORIO no disco dos artefatos.
        { jobs: this.repositories.dataExchange, salvar: attachmentStorage.saveFile },
      ),
      // BE-INCR-PIS-COFINS PR-2 (nó X8): prévia/confirmação da apuração mensal de PIS/Cofins (reusa o TaxAssessment do X7).
      pisCofinsAssessment: pisCofinsAssessmentService,
      // IBS-CBS-2027 PR-2 (itens 6–13): apuração mensal de IBS/CBS + reclassificação receita → a recolher (item 12).
      ibsCbsAssessment: ibsCbsAssessmentService,
      // CICLO-FISCAL PR-1: a ordem dos tratadores é a de processamento (a CSLL e o IRPJ leem a provisão de PIS/Cofins).
      complianceCycle: new ComplianceCycleService({
        repo: new TaxObligationOccurrenceRepository(),
        companyProfiles: this.repositories.companyFiscalProfile,
        units: this.repositories.fiscalProfile,
        pendings: this.repositories.reconcilePending,
        calendar: new CalendarioObrigacoesBrAdapter(this.repositories.companyFiscalProfile, this.repositories.fiscalProfile, legalParameterService),
        handlers: [
          new X8ObrigacaoAdapter(pisCofinsAssessmentService, this.repositories.taxAssessment, this.repositories.mitExport, taxAssessmentService),
          new X7ObrigacaoAdapter(taxAssessmentService, this.repositories.taxAssessment, this.repositories.mitExport),
          new IbsCbsObrigacaoAdapter(ibsCbsAssessmentService, this.repositories.consumptionTaxAssessment),
          new SimplesObrigacaoAdapter(simplesApuracaoService, this.repositories.simplesApuracao),
        ],
        records: [new ReinfRegistroProprioAdapter(this.repositories.reinfBatch)],
        audit: auditService,
        policy: this.policies.accounting,
      }),
      // BE-INCR-LEGAL-PARAMS PR-4 (item 10): recálculo das apurações quando uma linha de lei é publicada/revogada.
      taxAssessmentRecalc: new TaxAssessmentRecalcService(
        this.repositories.legalParameterRecalcJob,
        this.repositories.legalParameter,
        this.repositories.taxAssessment,
        this.repositories.mitExport, // aviso "valor mudou depois da entrega" (dono 07/10)
        taxAssessmentService,
        pisCofinsAssessmentService,
        this.repositories.consumptionTaxAssessment, // IBS-CBS-2027 PR-5 (item 24): só aviso
      ),
      legalParameter: legalParameterService,
      paymentAccount: new PaymentAccountService(
        this.repositories.paymentAccount,
        this.repositories.account,
        auditService,
        this.policies.accounting,
      ),
      fiscalCertificate: fiscalCertificateService,
      // X10a PR-7 (EMENDA-PSC): cadastro de PSCs (PLATFORM_ADMIN) e credencial OAuth por unidade (const acima).
      pscProvider: new PscProviderService(this.repositories.pscProvider, auditService, new PscProviderPolicy()),
      pscCredential: pscCredentialService,
      // X10a EMENDA-4 AL-PR-2 (AL-3..AL-5, AL-12): pareamento, estado e revogação do assinador local.
      dfeSigner: new DfeSignerService(
        this.repositories.dfeSigner,
        auditService,
        this.policies.accounting,
        resolveUnitCnpjFromUnits,
        resolveUnitNameFromUnits,
      ),
      nfceCsc: nfceCscService,
      collectionCharge: collectionChargeService,
      releaseReport: releaseReportService, // BE-INCR-PAYMENT-PROVIDER PR-3 (P3-1..P3-5)
      accountingDelivery: new AccountingDeliveryService(
        this.repositories.accountingDelivery,
        this.repositories.accountingContact,
        this.repositories.dataExchange,
        this.repositories.accountingPeriod,
        auditService,
        this.policies.accounting,
        accountingReviewService,
      ),
      accountingReview: accountingReviewService,
      packageBalance: packageBalanceService,
      availability: new AvailabilityService(this.repositories.schedulingRow, this.policies.scheduling), // BE-INCR-ESCALA-BASE PR-3
      productCatalog: new ProductCatalogService(this.policies.productCatalog, dynamicTableReader),
      productVariant: new ProductVariantService(
        this.policies.productCatalog,
        dynamicTableReader,
        // Até 100 produtos por pedido: o prazo padrão da transação (5 s) não basta. 30 s é o da instalação de preset.
        (fn) => this.repositories.dynamicTable.runInTransaction((_repo, tx) => fn(tx), { timeout: 30000 }),
        (tx) =>
          new DynamicTableService(
            this.repositories.dynamicTable.withTransaction(tx),
            this.policies.dynamicTable,
            dynamicTableSchemaValidator,
            undefined,
            BR_DEFAULT_TIME_ZONE,
          ),
        productFiscalProfileService,
        brProductFiscalProfileService,
        auditService,
        dynamicTableWriteEffects,
      ),
      packageAcceptance: new PackageAcceptanceService(
        this.repositories.packageAcceptance,
        this.policies.packageAcceptance,
        dynamicTableReader,
        this.repositories.user,
        legalParameterService, // BE-INCR-LEGAL-PARAMS PR-2: fotografia FERIADO_NACIONAL (+ FERIADO_LOCAL, F-E4-1 a)
        this.repositories.fiscalProfile, // F-E4-1 (a): codMun da unidade
      ),
      presetSync: presetSyncService,
      moduleInstall: moduleInstallService,
      attachment: new AttachmentService(this.repositories.attachment, this.policies.attachment, dynamicTableReader),
      savedTableView: new SavedTableViewService(
        this.repositories.savedTableView,
        this.policies.savedTableView,
        dynamicTableService
      ),
      llmCredential: llmCredentialService, // PR-2 item 13: trilha
      teammate: new TeammateService(this.repositories.teammate, this.repositories.mcpServer, this.policies.teammate, auditService),
      // USUARIOS-DO-TENANT UT-2: papéis, convites e membros (dono ou `members.manage`).
      ...(() => {
        const roles = new TenantRoleRepository();
        const members = new TenantMemberRepository();
        const access = new TenantAccessPolicy();
        const units = this.repositories.dynamicTable;
        return {
          tenantRole: new TenantRoleService(roles, members, access, auditService),
          tenantInvite: new TenantInviteService(new TenantInviteRepository(), roles, members, this.repositories.user, units, access, auditService),
          tenantMember: new TenantMemberService(members, roles, units, access, auditService),
        };
      })(),
      // PR-7 item 32: um despachante por kind; SETTLEMENT_MATCH (PR-8), MCP_TOOL_CALL (PR-10) e LIMITE_ATINGIDO (PR-4)
      // registram os deles (L-PR7-1/2).
      proposalInbox: new ProposalInboxService(this.repositories.actionProposal, this.repositories.teammate, [
        new TableRowProposalDispatcher(dynamicTableService, dynamicTableWriteEffects),
        new LimitReachedProposalDispatcher(this.repositories.teammate),
      ]),
      teammateTurnExecutor,
      // W4 item 3: StateManager sobre o repositório (injetado, nunca `new` dentro do serviço).
      interview: new InterviewService(customizationService, presetService, chatOpenAIService),
      customization: customizationService,
      // W6 item 1: instância por factory (sem singleton), sobre o repositório da sessão do W4.
      fieldCustomization: new FieldCustomizationService(
        new StateManager(this.repositories.interviewSession, presetService),
        chatOpenAIService,
      ),
      // BE-INCR-IMPORTACAO-PLANILHA IP-18: guarda e limpeza da importação de cadastro (rotina e "Resetar sistema").
      cadastroImportRetention: cadastroImportRetentionService,
      // BE-INCR-SEED-UNIDADE-E-ENV (nó SEED-UNITS): monta o sistema do usuário (onboarding HTTP + seed contábil).
      systemProvisioning: new SystemProvisioningService(
        dynamicTableService,
        companyFiscalProfileService,
        fiscalProfileService, // I4 EMENDA 14/10 item 9c: perfil fiscal da UNIDADE (passo 3b)
        this.repositories.actionProposal,
        this.repositories.knowledgeGraph,
        this.policies.systemProvisioning,
        // BE-INCR-RESET-CONSISTENTE item 2–3 (F-I7-2): donos canônicos do resto do sistema + cache de KPI; item 12: o
        // reset contábil (gate de movimento + remoção do SETUP) pelo serviço da contabilidade, por interface.
        {
          accountingReset: new AccountingScopeResetService(
            this.repositories.accountingScopeReset,
            this.policies.accountingScopeReset,
            auditService,
          ),
          dashboardLayouts: this.repositories.dashboardLayout,
          chatInstances: this.repositories.chatInstance,
          savedTableViews: this.repositories.savedTableView,
          crmReportDefinitions: this.repositories.crmReportDefinition,
          attachments: this.repositories.attachment,
          attachmentStorage,
          kpiCache: kpiCacheService,
          cadastroImports: cadastroImportRetentionService,
        },
        dynamicTableWriteEffects,
        BR_DEFAULT_TIME_ZONE, // BE-INCR-ESCALA-BASE F-ESC-18: a 1ª unidade nasce com o fuso da borda BR
      ),
      ptaxSync: new PtaxSyncService(this.repositories.ptaxRate, this.ptaxClient),
      authThrottle: authThrottleService,
      emailDelivery: emailDeliveryService,
      passwordReset: new PasswordResetService({
        users: this.repositories.user,
        tokens: this.repositories.passwordResetToken,
        throttle: authThrottleService,
        mail: emailDeliveryService,
        audit: auditService,
        releases: passwordReleaseService,
        renderEmail,
        devices: this.repositories.secondFactor,
      }),
      crmReport: new CrmReportService(
        dynamicTableService,
        dynamicTableReader,
        this.repositories.crmReportDefinition,
        this.policies.crmReportDefinition,
        this.repositories.ptaxRate,
      ),
    };
  }

  public static getInstance(): ApplicationFactory {
    if (!ApplicationFactory.instance) {
      ApplicationFactory.instance = new ApplicationFactory();
    }
    return ApplicationFactory.instance;
  }

  /**
   * BE-INCR-BINDING-PRESS (item 15 do BRIEF, Fase B) — `BindingCompileService` por ESCOPO, não um
   * singleton memoizado como o resto dos getters abaixo: `ChartLookupPort.findLeafAccountByCode`
   * (porta que `BindingValidationService`, Corpo B, consome) não recebe `scope` por parâmetro —
   * a leitura do plano de contas é escopada por tenant, então o adaptador só pode ser construído
   * DEPOIS que o controller resolve o `scope` do request (ver comentário em
   * `accountingBindingController.ts`, `AccountingBindingControllerDeps.buildCompileService`).
   * `repo`/`policy` (stateless entre chamadas) poderiam ser memoizados, mas construí-los aqui de
   * novo é barato e mantém este método com uma única responsabilidade (montar o grafo do escopo).
   */
  public getAccountingBindingCompileService(scope: BindingScope): BindingCompileService {
    const accountingScope = bindingScopeToAccountingScope(scope);
    const chartLookup = buildAccountingBindingChartLookup(this.repositories.account, accountingScope);
    const validationService = new BindingValidationService(
      archetypeCatalog,
      chartLookup,
      buildAccountingBindingPostingValidatePort(this.services.posting, accountingScope),
    );
    const auditPort = buildAccountingBindingAuditPort(
      this.repositories.audit,
      this.repositories.posting,
      this.policies.accounting,
      this.repositories.counterparty,
    );
    return new BindingCompileService(
      new AccountingBindingRepository(),
      new AccountingBindingPolicy(),
      validationService,
      auditPort,
      // BE-INCR-KIT-SETOR PR-3 (item 25): todo caminho que compila lê o ajuste papel→conta vivo da unidade.
      new RoleOverrideSource(new RoleAccountOverrideRepository()),
    );
  }

  /** LAC-B — `BindingActivationService` por escopo (mesmo motivo do getter acima: portas fechadas sobre o escopo). */
  public getAccountingBindingActivationService(scope: BindingScope): BindingActivationService {
    const accountingScope = bindingScopeToAccountingScope(scope);
    return new BindingActivationService(
      new AccountingBindingPolicy(),
      new AccountingBindingRepository(),
      this.getKitInstallService(scope),
      buildActivationChartPort(this.repositories.account, this.services.posting, accountingScope),
      buildActivationPeriodPort(this.repositories.accountingPeriod, this.services.period, accountingScope),
    );
  }

  /**
   * BE-INCR-KIT-SETOR PR-2 — `KitInstallService` por escopo (portas fechadas sobre o escopo, mesmo motivo dos
   * getters acima). Consumido pelo `activate-default` (item 11) e pelo `installSectorKitCli` (item 16).
   * `kitVersions` só é passado por teste: prova os passos com um kit de conteúdo sem publicar um v2 no registro.
   */
  /**
   * BE-INCR-KIT-SETOR-EMENDA-1 PR-K3 (7e/7f) — sugestão fiscal por serviço, por escopo. Serviço de integração: lê a tabela
   * `services` do dono pelo repositório de DynamicTables (molde do `ProductRefPort`) e os perfis fiscais de serviço da
   * unidade; nenhuma porta de gravação (7d). IA de reserva só com `OPENAI_API_KEY` configurada (7c).
   */
  public getServiceFiscalSuggestionService(scope: BindingScope): ServiceFiscalSuggestionService {
    const accountingScope = bindingScopeToAccountingScope(scope);
    const serviceFiscalProfileRepo = this.repositories.serviceFiscalProfile;
    return new ServiceFiscalSuggestionService(
      new SectorKitPolicy(),
      new KitInstallationRepository(),
      this.repositories.dynamicTable,
      {
        async serviceRefsComPerfil() {
          return new Set((await serviceFiscalProfileRepo.listByScope(accountingScope)).map((p) => p.serviceRef));
        },
      },
      process.env.OPENAI_API_KEY ? ChatOpenAIService.getInstance() : null,
    );
  }

  /**
   * BE-INCR-KIT-SETOR PR-6 (item 50) — rastro evento → fato → lançamento, por escopo. A porta do razão fecha sobre o
   * `JournalEntryRepository.findBySource` (o `sectorKits` não importa `features/accounting`). Só leitura.
   */
  public getKitTraceService(scope: BindingScope): KitTraceService {
    const accountingScope = bindingScopeToAccountingScope(scope);
    const journalEntryRepo = this.repositories.journalEntry;
    return new KitTraceService(
      new SectorKitPolicy(),
      {
        async findBySource(sourceType, sourceId) {
          const entry = await journalEntryRepo.findBySource(accountingScope, sourceType, sourceId);
          return entry
            ? { id: entry.id, sourceType: entry.sourceType, bindingId: entry.bindingId, bindingVersion: entry.bindingVersion }
            : null;
        },
      },
      new AccountingBindingRepository(),
    );
  }

  public getKitInstallService(scope: BindingScope, kitVersions?: KitVersionsLookup): KitInstallService {
    const accountingScope = bindingScopeToAccountingScope(scope);
    return new KitInstallService(
      new SectorKitPolicy(),
      new KitInstallationRepository(),
      new AccountingBindingRepository(),
      this.getAccountingBindingCompileService(scope),
      buildKitChartPort(this.repositories.account, this.services.posting, accountingScope, ecdChartStructureRule),
      buildActivationPeriodPort(this.repositories.accountingPeriod, this.services.period, accountingScope),
      buildKitRoleDefaultsPort(this.repositories.fiscalProfile, this.services.accountingScopeSettings, this.services.fiscalProfile, accountingScope),
      buildKitReferentialPort(
        this.repositories.referentialAccount,
        this.repositories.referentialMapping,
        this.services.referentialMapping,
        accountingScope,
      ),
      buildKitRegimePort(this.repositories.companyFiscalProfile, this.repositories.fiscalProfile, accountingScope),
      buildKitAuditPort(this.repositories.audit, this.repositories.posting, this.policies.accounting, this.repositories.counterparty),
      kitVersions,
    );
  }

  /**
   * BE-INCR-KIT-SETOR PR-3 — `RoleAccountOverrideService` por escopo (portas fechadas sobre o escopo, mesmo motivo
   * dos getters acima). Consumido pelas rotas `/accounting-kit/role-overrides` (item 22).
   */
  public getRoleAccountOverrideService(scope: BindingScope, kitVersions?: KitVersionsLookup): RoleAccountOverrideService {
    const accountingScope = bindingScopeToAccountingScope(scope);
    return new RoleAccountOverrideService(
      new SectorKitPolicy(),
      new RoleAccountOverrideRepository(),
      new KitInstallationRepository(),
      this.getAccountingBindingCompileService(scope),
      buildKitOverrideAccountPort(this.repositories.account, accountingScope),
      buildActivationChartPort(this.repositories.account, this.services.posting, accountingScope),
      buildKitAuditPort(this.repositories.audit, this.repositories.posting, this.policies.accounting, this.repositories.counterparty),
      kitVersions,
    );
  }

  /**
   * BE-INCR-KIT-SETOR PR-4 — `KitUpgradeService` por escopo (portas fechadas sobre o escopo). Consumido pelo
   * `upgradeSectorKitsCli` (item 34) e pelo `GET /accounting-kit` (item 38).
   */
  public getKitUpgradeService(scope: BindingScope, kitVersions?: KitVersionsLookup): KitUpgradeService {
    const accountingScope = bindingScopeToAccountingScope(scope);
    return new KitUpgradeService(
      new SectorKitPolicy(),
      new KitInstallationRepository(),
      new KitUpgradeRepository(),
      new RoleAccountOverrideRepository(),
      new AccountingBindingRepository(),
      this.getAccountingBindingCompileService(scope),
      buildKitChartPort(this.repositories.account, this.services.posting, accountingScope, ecdChartStructureRule),
      buildKitRoleDefaultsPort(this.repositories.fiscalProfile, this.services.accountingScopeSettings, this.services.fiscalProfile, accountingScope),
      buildKitReferentialPort(this.repositories.referentialAccount, this.repositories.referentialMapping, this.services.referentialMapping, accountingScope),
      this.buildKitTenantState(accountingScope),
      this.buildKitUpgradeWrite(accountingScope),
      buildKitAuditPort(this.repositories.audit, this.repositories.posting, this.policies.accounting, this.repositories.counterparty),
      kitVersions,
    );
  }

  /** BE-INCR-KIT-SETOR PR-4 — `KitPendingService` por escopo (rotas `/accounting-kit/pending`, item 37). */
  public getKitPendingService(scope: BindingScope, kitVersions?: KitVersionsLookup): KitPendingService {
    const accountingScope = bindingScopeToAccountingScope(scope);
    return new KitPendingService(
      new SectorKitPolicy(),
      new KitUpgradeRepository(),
      new KitInstallationRepository(),
      this.getRoleAccountOverrideService(scope, kitVersions),
      this.getAccountingBindingCompileService(scope),
      buildKitChartPort(this.repositories.account, this.services.posting, accountingScope, ecdChartStructureRule),
      this.buildKitUpgradeWrite(accountingScope),
      buildKitAuditPort(this.repositories.audit, this.repositories.posting, this.policies.accounting, this.repositories.counterparty),
      kitVersions,
    );
  }

  private buildKitTenantState(scope: AccountingScope): KitTenantStatePort {
    return buildKitTenantStatePort(
      this.repositories.account,
      this.repositories.posting,
      this.repositories.bankSettlement,
      this.repositories.fiscalProfile,
      this.repositories.referentialMapping,
      this.repositories.companyFiscalProfile,
      this.repositories.accountingPeriod,
      new DynamicTableReaderService(this.repositories.dynamicTable),
      scope,
    );
  }

  private buildKitUpgradeWrite(scope: AccountingScope): KitUpgradeWritePort {
    return buildKitUpgradeWritePort(
      this.repositories.account,
      this.repositories.posting,
      this.services.accountingScopeSettings,
      this.services.fiscalProfile,
      this.services.referentialMapping,
      this.repositories.companyFiscalProfile,
      this.repositories.accountingPeriod,
      scope,
    );
  }

  /**
   * BE-INCR-BINDING-FEEDER (FATIA A, núcleo do alimentador) — getter do alimentador, seguindo o
   * MESMO padrão de `getAccountingBindingCompileService` acima (construído a cada chamada, não
   * memoizado — `repo`/`archetypeCatalog` são stateless entre chamadas, é barato reconstruir).
   * Leitura GLOBAL (F-FEEDER-3 → (c)), por isso não recebe `scope`, ao contrário do getter acima.
   */
  public getAccountingBindingFeederService(): AccountingBindingFeederService {
    return new AccountingBindingFeederService(new AccountingBindingRepository(), archetypeCatalog);
  }

  /**
   * BE-INCR-BINDING-FEEDER (FATIA B, F-FEEDER-5 → PRÉ-BOOT). Único chamador pretendido:
   * `server.ts`, ANTES de `app.listen()`. Lê os `AccountingBinding` `Active` do banco (via
   * `getAccountingBindingFeederService()`) e SUBSTITUI `this.services.accountingSync` pela
   * instância real — construída só com registros `{unitId, mapper}` (chave composta, F-FEEDER-3).
   *
   * DESENHO — por que isto NÃO é o construtor da classe (menor impacto, decisão desta fatia):
   * `ApplicationFactory` tem construtor SÍNCRONO chamado em ~54 call-sites (`getInstance()`
   * síncrono também) — inclusive toda suíte de teste que instancia a factory sem passar por
   * `server.ts`. Tornar o CONSTRUTOR assíncrono vazaria `async` para todos esses call-sites (a
   * exata mudança de forma que o BRIEF pediu para PARAR e reportar, não implementar). Em vez
   * disso: o construtor continua construindo `accountingSyncService` do jeito de sempre —
   * `buildSaleAccountingMappers()`, síncrono, inalterado — como valor de BOOTSTRAP; este método
   * roda DEPOIS, assíncrono, e troca a referência. `this.services.accountingSync` não é
   * `readonly` (só o objeto `services` em si é — `public readonly services: {...}` bloqueia
   * `this.services = ...`, não a mutação de uma propriedade sua), então a troca é uma atribuição
   * simples, sem mudar o TIPO de `services.accountingSync` nem o de nenhum getter.
   *
   * Por que o valor de bootstrap nunca "vaza" para produção: todo consumidor de
   * `getAccountingSyncService()` é LAZY — `getFactory().getAccountingSyncService().sync(...)` só
   * é chamado de dentro de um handler de request ou de um job (`SaleSalesAccountingBridge`,
   * `AccountingSyncScheduler`, etc.), nunca no module-load. Como `server.ts` aguarda este método
   * ANTES de `app.listen()`, nenhum request chega antes da troca — o valor de
   * `buildSaleAccountingMappers()` (plain/global) nunca tem `sync()` chamado nele em produção.
   *
   * Esta garantia tem UMA dependência que não é óbvia e que o review pegou: o único consumidor
   * que NÃO é disparado por request é o `AccountingSyncScheduler`. Se o `start()` dele rodasse no
   * module-load, o relógio começaria a correr antes desta troca e um pré-boot lento (ou o delay
   * inicial reduzido por env) faria o primeiro tick ler o valor de bootstrap. Por isso o `start()`
   * vive DENTRO do callback de `app.listen()` em `server.ts` — mover de volta para o module-load
   * quebra esta garantia em silêncio.
   *
   * Modo de falha (F-FEEDER-4): se `buildActiveMapperRegistrations()` lança
   * `NoActiveAccountingBindingsError` (zero `Active` no banco) ou `AccountingEventMapperCollisionError`
   * (colisão dentro da mesma unidade, do construtor de `AccountingSyncService`), a Promise
   * REJEITA — `server.ts` propaga isso para `process.exit(1)` antes de `app.listen()`. Nada aqui
   * engole o erro.
   */
  public async initializeAccountingSyncFromBindings(): Promise<void> {
    const registrations = await this.getAccountingBindingFeederService().buildActiveMapperRegistrations();
    this.services.accountingSync = new AccountingSyncService(this.services.posting, registrations, {
      declaredEventKeys: declaredEventKeys(),
      issRetido: this.services.issRetidoContabil,
    });
  }

  /** A cadeia serial da recarga: uma por factory (um processo — T11). */
  private readonly reloadAccountingMappersChain = serializeReload(() => this.initializeAccountingSyncFromBindings());

  /**
   * Recarga dos mappers contábeis em runtime — UMA implementação para todos os pontos de entrada (rota do binding,
   * `dashboardController` do onboarding e o CLI de instalação de kit; FE-INCR-BINDING-ACTIVATION EMENDA-1 item 0b,
   * BE-INCR-ONBOARDING-ACTIVATION item 13). Relê todo binding `Active` e troca a referência de
   * `services.accountingSync`; as chamadas entram numa cadeia de `Promise` (`serializeReload`), então duas ativações
   * simultâneas recarregam em série e uma recarga rejeitada não quebra a cadeia.
   * Mora aqui desde 25/11/2026 (ADR-MODULE-BOUNDARIES §11.9; dono, questionário: "Factory dona da recarga"): antes
   * era `accountingBinding/runtime/mapperReload.ts`, que rota, controller e job importavam direto.
   */
  public reloadAccountingMappersSerialized(): Promise<void> {
    return this.reloadAccountingMappersChain();
  }

  // Service Getters
  public getChatService = (): IChatService => this.services.chat;
  public getChatInstanceService = (): ChatInstanceService => this.services.chatInstance;
  public getChatMessageService = (): ChatMessageService => this.services.chatMessage;
  public getAnalyticsService = (): AnalyticsService => this.services.analytics;
  public getDashboardLayoutService = (): DashboardLayoutService => this.services.dashboardLayout;
  public getDocumentService = (): DocumentService => this.services.document;
  public getDocumentSearchService = (): DocumentSearchService => this.services.documentSearch;
  public getUserService = (): UserService => this.services.user;
  public getRecoveryContactService = (): RecoveryContactService => this.services.recoveryContact;
  public getSecondFactorService = (): SecondFactorService => this.services.secondFactor;
  public getDynamicTableService = (): DynamicTableService => this.services.dynamicTable;
  public getDynamicTableVersionService = (): DynamicTableVersionService => this.services.dynamicTableVersion;
  public getLuminarisAgentService = (): LuminarisAgentService => this.services.luminarisAgent;
  public getKnowledgeGraphService = (): KnowledgeGraphService => this.services.knowledgeGraph;
  public getDynamicTableWriteEffects = (): DynamicTableWriteEffects => this.services.dynamicTableWriteEffects;
  public getCrmPipelineService = (): CrmPipelineService => this.services.crmPipeline;
  public getCrmAnalyticsService = (): CrmAnalyticsService => this.services.crmAnalytics;
  public getSalesCancellationService = (): SalesCancellationService => this.services.salesCancellation;
  public getRegisterPaymentService = (): RegisterPaymentService => this.services.registerPayment;
  public getSaleCreationService = (): SaleCreationService => this.services.saleCreation;
  public getSaleFiscalGuardService = (): SaleFiscalGuardService => this.services.saleFiscalGuard;
  public getPostingService = (): PostingService => this.services.posting;
  public getAuditService = (): AuditService => this.services.audit;
  public getEntryApprovalService = (): EntryApprovalService => this.services.entryApproval;
  public getPeriodService = (): PeriodService => this.services.period;
  public getAccountingSyncService = (): AccountingSyncService => this.services.accountingSync;
  public getAccountingReportService = (): AccountingReportService => this.services.accountingReport;
  public getCashFlowReportService = (): CashFlowReportService => this.services.cashFlowReport;
  public getPeriodComparisonReportService = (): PeriodComparisonReportService => this.services.periodComparisonReport;
  public getDailyJournalReportService = (): DailyJournalReportService => this.services.dailyJournalReport;

  public getAgingReportService = (): AgingReportService => this.services.agingReport;
  public getCashForecastReportService = (): CashForecastReportService => this.services.cashForecastReport;
  public getReconciliationService = (): ReconciliationService => this.services.reconciliation;
  public getReferentialMappingService = (): ReferentialMappingService => this.services.referentialMapping;
  public getReferentialCatalogService = (): ReferentialCatalogService => this.services.referentialCatalog;
  public getDocumentAttachmentService = (): DocumentAttachmentService => this.services.documentAttachment;
  public getSourceDocumentUploadService = (): SourceDocumentUploadService => this.services.sourceDocumentUpload;
  public getDataExchangeExportService = (): DataExchangeExportService => this.services.dataExchangeExport;
  public getCadastroImportRetentionService = (): ICadastroImportRetentionService => this.services.cadastroImportRetention;
  public getDataExchangeImportService = (): DataExchangeImportService => this.services.dataExchangeImport;
  public getCadastroImportReadService = (): CadastroImportReadService => this.services.cadastroImportRead;
  public getCadastroImportUploadService = (): CadastroImportUploadService => this.services.cadastroImportUpload;
  public getCadastroImportCommitService = (): CadastroImportCommitService => this.services.cadastroImportCommit;
  public getCadastroImportUndoService = (): CadastroImportUndoService => this.services.cadastroImportUndo;
  public getReceiptService = (): ReceiptService => this.services.receipt;
  public getDanfeService = (): DanfeService => this.services.danfe;
  public getSpedGenerationService = (): SpedGenerationService => this.services.sped;
  public getSpedEcfGenerationService = (): SpedEcfGenerationService => this.services.spedEcf;
  public getSpedEcfRealGenerationService = (): SpedEcfRealGenerationService => this.services.spedEcfReal;
  public getExerciseClosingService = (): ExerciseClosingService => this.services.exerciseClosing;
  public getPayableService = (): PayableService => this.services.payable;

  public getReceivableService = (): ReceivableService => this.services.receivable;
  public getCrmReceivableBridge = (): CrmReceivableBridge => this.services.crmReceivableBridge;
  public getDimensionService = (): DimensionService => this.services.dimension;
  public getDimensionReportService = (): DimensionReportService => this.services.dimensionReport;
  public getTieOutDiagnosticService = (): TieOutDiagnosticService => this.services.tieOutDiagnostic;
  public getCounterpartyService = (): CounterpartyService => this.services.counterparty;
  public getAccountingContactService = (): AccountingContactService => this.services.accountingContact;
  public getPaymentAccountService = (): PaymentAccountService => this.services.paymentAccount;
  public getFiscalCertificateService = (): FiscalCertificateService => this.services.fiscalCertificate;
  // X10a PR-7 (EMENDA-PSC)
  public getPscProviderService = (): PscProviderService => this.services.pscProvider;
  public getPscCredentialService = (): PscCredentialService => this.services.pscCredential;
  public getDfeSignerService = (): DfeSignerService => this.services.dfeSigner; // X10a EMENDA-4 AL-PR-2
  public getNfceCscService = (): NfceCscService => this.services.nfceCsc;
  public getNfceContingenciaService = (): NfceContingenciaService => this.services.nfceContingencia;
  public getCollectionChargeService = (): CollectionChargeService => this.services.collectionCharge;
  public getReleaseReportService = (): ReleaseReportService => this.services.releaseReport;
  public getTaxAssessmentService = (): TaxAssessmentService => this.services.taxAssessment;
  public getTaxAssessmentPeriodosService = (): TaxAssessmentPeriodosService => this.services.taxAssessmentPeriodos;
  public getComplianceCycleService = (): ComplianceCycleService => this.services.complianceCycle;
  public getMitExportService = (): MitExportService => this.services.mitExport;
  public getReinfService = (): ReinfService => this.services.reinf;
  public getSimplesEntradasService = (): SimplesEntradasService => this.services.simplesEntradas;
  public getReceitaFiscalService = (): ReceitaFiscalService => this.services.receitaFiscal;
  public getReceitaFiscalRecebimentoService = (): ReceitaFiscalRecebimentoService => this.services.receitaFiscalRecebimento;
  public getSimplesIssRetidoService = (): SimplesIssRetidoService => this.services.simplesIssRetido;
  public getSimplesApuracaoService = (): SimplesApuracaoService => this.services.simplesApuracao;
  public getSimplesDeclaracaoService = (): SimplesDeclaracaoService => this.services.simplesDeclaracao;
  public getSimplesRegistroCaixaService = (): SimplesRegistroCaixaService => this.services.simplesRegistroCaixa;
  public getPisCofinsAssessmentService = (): PisCofinsAssessmentService => this.services.pisCofinsAssessment;
  public getIbsCbsAssessmentService = (): IbsCbsAssessmentService => this.services.ibsCbsAssessment;
  public getAccountingDeliveryService = (): AccountingDeliveryService =>
    this.services.accountingDelivery;
  public getAccountingReviewService = (): AccountingReviewService => this.services.accountingReview;
  public getAccountantAssignmentService = (): AccountantAssignmentService => this.services.accountantAssignment;
  public getAccountingScopeResolver = (): IAccountingScopeResolver => this.services.accountingScopeResolver;
  public getAccountingPolicyVersionService = (): AccountingPolicyVersionService => this.services.accountingPolicyVersion;
  public getInventoryService = (): InventoryService => this.services.inventory;
  public getStockAdjustmentService = (): StockAdjustmentService => this.services.stockAdjustment;
  public getOpeningOverlapService = (): OpeningOverlapService => this.services.openingOverlap;
  public getNfeImportService = (): NfeImportService => this.services.nfeImport;
  public getNfeSaleReconciliationService = (): NfeSaleReconciliationService =>
    this.services.nfeSaleReconciliation;
  public getNfePreviewService = (): NfePreviewService => this.services.nfePreview;
  public getReconcilePendingService = (): ReconcilePendingService => this.services.reconcilePending;
  public getBankSettlementService = (): BankSettlementService => this.services.bankSettlement;
  public getAccountingScopeSettingsService = (): AccountingScopeSettingsService => this.services.accountingScopeSettings;
  public getFiscalProfileService = (): FiscalProfileService => this.services.fiscalProfile;
  public getServiceFiscalProfileService = (): ServiceFiscalProfileService => this.services.serviceFiscalProfile;
  public getProductFiscalProfileService = (): ProductFiscalProfileService => this.services.productFiscalProfile;
  public getBrProductFiscalProfileService = (): BrProductFiscalProfileService => this.services.brProductFiscalProfile;
  public getIssBeneficioMunicipalService = (): IssBeneficioMunicipalService => this.services.issBeneficioMunicipal;
  public getTaxOptimizationService = (): TaxOptimizationService => this.services.taxOptimization;
  public getTaxSimulationService = (): TaxSimulationService =>
    (this.services.taxSimulation ??= new TaxSimulationService(
      this.services.simplesApuracao,
      this.repositories.companyFiscalProfile,
      this.repositories.fiscalProfile,
      this.repositories.account,
      this.repositories.posting,
      this.repositories.receitaFiscal,
      this.repositories.simplesEntradas,
      this.services.accountingReport,
      this.repositories.partner,
      this.services.interestOnEquity,
      this.services.legalParameter,
      this.services.taxOptimization,
      this.policies.accounting,
    ));
  public getTaxOptimizationReportService = (): TaxOptimizationReportService => this.services.taxOptimizationReport;
  public getServicoFiscalAvaliacaoService = (): ServicoFiscalAvaliacaoService => this.services.servicoFiscalAvaliacao;
  public getProductDestinationService = (): ProductDestinationService => this.services.productDestination;
  public getInsumoStockCountService = (): InsumoStockCountService => this.services.insumoStockCount;
  public getCompanyFiscalProfileService = (): CompanyFiscalProfileService => this.services.companyFiscalProfile;
  public getCompanySignerService = (): CompanySignerService => this.services.companySigner;
  public getPartnerService = (): PartnerService => this.services.partner;
  public getDpModuleService = (): DpModuleService => this.services.dpModule;
  public getDpPortResolver = (): DpPortResolver => this.services.dpPortResolver;
  public getDpCadastroService = (): DpCadastroService => this.services.dpCadastro;
  public getDpConvencaoEstabelecimentoService = (): DpConvencaoEstabelecimentoService => this.services.dpConvencaoEstabelecimento;
  public getDpVinculoService = (): DpVinculoService => this.services.dpVinculo;
  public getDpRubricaService = (): DpRubricaService => this.services.dpRubrica;
  public getDpAfastamentoFeriasService = (): DpAfastamentoFeriasService => this.services.dpAfastamentoFerias;
  public getDpDependenteService = (): DpDependenteService => this.services.dpDependente;
  public getDpLancamentoService = (): DpLancamentoService => this.services.dpLancamento;
  public getWithholdingProfileService = (): WithholdingProfileService => this.services.withholdingProfile;
  public getWithholdingService = (): WithholdingService => this.services.withholding;
  /** RETENCOES-FONTE PR-2 (Emenda 22/10 item 2): a porta que a EFD-REINF lê, sem HTTP. */
  public getTaxWithholdingReadPort = (): ITaxWithholdingReadPort => this.repositories.taxWithholding;
  public getProfitDistributionService = (): ProfitDistributionService => this.services.profitDistribution;
  public getInterestOnEquityService = (): InterestOnEquityService => this.services.interestOnEquity;
  public getDepreciationRateService = (): DepreciationRateService => this.services.depreciationRate;
  public getFixedAssetClassService = (): FixedAssetClassService => this.services.fixedAssetClass;
  public getFixedAssetService = (): FixedAssetService => this.services.fixedAsset;
  public getDepreciationService = (): DepreciationService => this.services.depreciation;
  public getFiscalDocumentEmissionService = (): FiscalDocumentEmissionService => this.services.fiscalDocumentEmission;
  public getFiscalDocumentLifecycleService = (): FiscalDocumentLifecycleService => this.services.fiscalDocumentLifecycle;
  public getIssRetidoContabilService = (): IssRetidoContabilService => this.services.issRetidoContabil;
  public getFiscalNumberVoidService = (): FiscalNumberVoidService => this.services.fiscalNumberVoid;
  public getFiscalDocumentRepository = (): IFiscalDocumentRepository => this.repositories.fiscalDocument;
  public getLalurService = (): LalurService => this.services.lalur;
  public getPackageBalanceService = (): PackageBalanceService => this.services.packageBalance;
  public getAvailabilityService = (): AvailabilityService => this.services.availability;
  public getPackageAcceptanceService = (): PackageAcceptanceService => this.services.packageAcceptance;
  public getProductCatalogService = (): ProductCatalogService => this.services.productCatalog;
  public getProductVariantService = (): ProductVariantService => this.services.productVariant;
  public getLegalParameterService = (): LegalParameterService => this.services.legalParameter;
  public getTaxAssessmentRecalcService = (): TaxAssessmentRecalcService => this.services.taxAssessmentRecalc;
  // BE-INCR-CRM-REPORT-BUILDER PR-1 (item 11, emenda 29/09): módulo neutro features/fx
  public getPtaxRateRepository = (): IPtaxRateRepository => this.repositories.ptaxRate;
  public getPtaxClient = (): IPtaxClient => this.ptaxClient;
  public getTenantAccessRepository = (): ITenantAccessRepository => this.repositories.tenantAccess; // USUARIOS-DO-TENANT UT-1.1b
  public getScreenGrantSource = (): ScreenGrantSource => this.screenGrantSource;
  public getPtaxSyncService = (): PtaxSyncService => this.services.ptaxSync;
  public getEmailDeliveryService = (): EmailDeliveryService => this.services.emailDelivery;
  public getAuthThrottleService = (): AuthThrottleService => this.services.authThrottle;
  public getPasswordResetService = (): PasswordResetService => this.services.passwordReset;
  public getPasswordReleaseService = (): PasswordReleaseService => this.services.passwordRelease;
  public getPasswordReleaseRepository = (): IPasswordReleaseRepository => this.repositories.passwordRelease;
  public getPasswordResetTokenRepository = (): IPasswordResetTokenRepository => this.repositories.passwordResetToken;
  public getCrmReportService = (): CrmReportService => this.services.crmReport; // PR-2 (item 11)
  public getPresetSyncService = (): PresetSyncService => this.services.presetSync;
  public getModuleInstallService = (): ModuleInstallService => this.services.moduleInstall;
  public getAttachmentService = (): AttachmentService => this.services.attachment;
  public getSavedTableViewService = (): SavedTableViewService => this.services.savedTableView;
  /** RAG-PR-C item 21: cadastrar ou apagar uma chave reindexa os documentos do próprio usuário. */
  public getLlmCredentialService = (): Pick<LlmCredentialService, 'create' | 'list' | 'remove' | 'findApiKey'> =>
    reindexOnCredentialChange(this.services.llmCredential, this.getDocumentReindexService());
  public getTeammateService = (): TeammateService => this.services.teammate;
  public getTenantRoleService = (): TenantRoleService => this.services.tenantRole;
  public getTenantInviteService = (): TenantInviteService => this.services.tenantInvite;
  public getTenantMemberService = (): TenantMemberService => this.services.tenantMember;
  public getProposalInboxService = (): ProposalInboxService => this.services.proposalInbox;
  public getTeammateTurnExecutor = (): TeammateTurnExecutor => this.services.teammateTurnExecutor;
  public getInterviewService = (): InterviewService => this.services.interview;
  public getCustomizationService = (): CustomizationService => this.services.customization;
  public getFieldCustomizationService = (): FieldCustomizationService => this.services.fieldCustomization;
  public getSystemProvisioningService = (): SystemProvisioningService => this.services.systemProvisioning;

  // Repository Getters — composition-root accessors. Some have no caller yet; kept as the consistent
  // public surface of the factory (re-add cost is annoying and dynamicTables/interview may need them).
  public getChatInstanceRepository = (): IChatInstanceRepository => this.repositories.chatInstance;
  public getChatMessageRepository = (): IChatMessageRepository => this.repositories.chatMessage;
  public getDashboardLayoutRepository = (): IDashboardLayoutRepository => this.repositories.dashboardLayout;
  public getDocumentRepository = (): IDocumentRepository => this.repositories.document;
  /** RAG-PR-A: varredura de órfãos e reindexação usam o repositório concreto (ids da vec0) e o embedder. */
  public getChunkVectorRepository = (): ChunkVectorRepository => this.repositories.vector;
  public getChunkRepository = (): ChunkRepository => this.repositories.chunk;
  public getUserEmbedder = (): UserEmbedder => this.embedder;
  public getDocumentReindexService = (): DocumentReindexService =>
    (this.documentReindexService ??= new DocumentReindexService(this.repositories.document, () => getDocumentQueue()));
  /** RAG-PR-D: o que o worker, a varredura e o watchdog fazem com cada documento. */
  public getDocumentJobService = (): DocumentJobService => (this.documentJobService ??= this.buildDocumentJobService());
  private buildDocumentJobService(): DocumentJobService {
    const processing = new DocumentProcessingService();
    return new DocumentJobService({
      documents: this.repositories.document,
      chunks: this.repositories.chunk,
      files: this.documentFiles,
      queue: () => getDocumentQueue(),
      processing,
      pipeline: new DocumentProcessingPipeline(
        this.repositories.chunk,
        this.repositories.vector,
        processing,
        this.repositories.document,
        this.repositories.user,
        this.embedder,
      ),
      reindexer: new ChunkReindexService(this.repositories.chunk, this.repositories.vector, this.embedder, undefined, this.repositories.document),
      generator: new DocumentContextGenerator(
        new ContextKeyResolver({
          listLive: (userId) => this.repositories.llmCredential.listLive(userId),
          findApiKey: (userId, provider) => this.services.llmCredential.findApiKey(userId, provider),
          chosenProvider: (userId) => this.embeddingPreferences.get(userId),
        }),
        { anthropic: new AnthropicLlmProvider(), openai: new OpenAiLlmProvider(), gemini: new GeminiLlmProvider() },
        this.documentAiUsageMeter,
      ),
      embedder: this.embedder,
    });
  }
  public getEmbeddingPreferenceService = (): EmbeddingPreferenceService =>
    new EmbeddingPreferenceService(this.embeddingPreferences, this.policies.document, this.getDocumentReindexService());
  public getDynamicTableRepository = (): IDynamicTableRepository => this.repositories.dynamicTable;
  public getKnowledgeGraphRepository = (): IKnowledgeGraphRepository => this.repositories.knowledgeGraph;
  /** Marca d'água por job (`job_watermarks`). Job não importa `repositories/` (regra J1): pede o repositório aqui. */
  public getJobWatermarkRepository = (): JobWatermarkRepository => this.repositories.jobWatermark;
  /** Leituras entre donos do job de re-drive do subrazão (regra J1). */
  public getSubledgerRedriveRepository = (): SubledgerRedriveRepository => new SubledgerRedriveRepository(this.repositories.reconcilePending);
}

export function getFactory(): ApplicationFactory {
  return ApplicationFactory.getInstance();
}

// Convenience re-exports so consumers can import the DI interfaces from a single point.
export type {
  IUserRepository,
  IChatMessageRepository,
  IChatInstanceRepository,
  IDashboardLayoutRepository,
  IDocumentRepository,
  IChunkVectorRepository,
  IUserPolicy,
  IChatMessagePolicy,
  IChatInstancePolicy,
  IDashboardLayoutPolicy,
  IDocumentPolicy,
  IDynamicTableRepository,
  IDynamicTablePolicy,
  IActionProposalRepository,
  IKnowledgeGraphRepository,
};