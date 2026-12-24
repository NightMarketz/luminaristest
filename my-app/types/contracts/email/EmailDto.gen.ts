// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface SendEmailRequestInput {
sender: ("TENANT" | "PLATFORM")
purpose: ("PASSWORD_RESET" | "PASSWORD_CHANGED_NOTICE" | "SECOND_FACTOR_RESET_NOTICE" | "PASSWORD_RELEASE_NOTICE" | "RECOVERY_PHONE_NOTICE" | "COLLECTION_STEP" | "REPORT_SUBSCRIPTION" | "DATA_ALERT" | "MAILBOX_TEST")
idempotencyKey: string
/**
 * @minItems 1
 * @maxItems 20
 */
to: [string, ...(string)[]]
templateKey: string
locale: ("pt" | "en")
vars: {
[k: string]: (string | number)
}
/**
 * @maxItems 3
 */
attachmentJobIds?: string[]
contactRef?: {
kind: string
id: string
}
}
export interface SendEmailResultInput {
messageId: string
status: ("QUEUED" | "SENT" | "FAILED" | "UNCERTAIN" | "DUPLICATE")
}
