// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface LoginSecondFactorResponseInput {
user: {
id: string
name: string
username: string
email: string
role: string
locale: string
currency: string
createdAt: string
updatedAt: string
}
secondFactorOffByRecovery?: true
}
export interface LoginSecondFactorInput {
code?: string
recoveryPhrase?: string
rememberDevice?: boolean
}
export interface RecoveryPhoneFirstInput {
phone: string
currentPassword: string
}
export interface RecoveryPhoneInput {
phone: string
code?: string
currentPassword?: string
}
export interface RecoveryPhraseChangeResponseInput {
/**
 * @minItems 12
 * @maxItems 12
 */
recoveryPhrase: [string, string, string, string, string, string, string, string, string, string, string, string, ...(string)[]]
/**
 * @minItems 3
 * @maxItems 3
 */
confirmPositions: [number, number, number, ...(number)[]]
}
export interface RecoveryPhraseChangeInput {
currentPassword: string
code: string
}
export interface RecoveryPhraseConfirmInput {
/**
 * @minItems 3
 * @maxItems 3
 */
words: [{
position: number
word: string
}, {
position: number
word: string
}, {
position: number
word: string
}, ...({
position: number
word: string
})[]]
}
export interface RecoveryStateInput {
phoneRequired: boolean
phoneLast4: (string | null)
passwordRelease: ({
requestedAt: string
availableAt: string
} | null)
}
export interface SecondFactorChallengeResponseInput {
secondFactorRequired: true
}
export interface SecondFactorConfirmResponseInput {
enabledAt: string
}
export interface SecondFactorConfirmInput {
code: string
/**
 * @minItems 3
 * @maxItems 3
 */
words: [{
position: number
word: string
}, {
position: number
word: string
}, {
position: number
word: string
}, ...({
position: number
word: string
})[]]
}
export interface SecondFactorDisableInput {
currentPassword: string
}
export interface SecondFactorResetCancelInput {
currentPassword: string
}
export interface SecondFactorResetInput {
currentPassword: string
}
export interface SecondFactorSetupResponseInput {
secret: string
otpauthUri: string
/**
 * @minItems 12
 * @maxItems 12
 */
recoveryPhrase: [string, string, string, string, string, string, string, string, string, string, string, string, ...(string)[]]
/**
 * @minItems 3
 * @maxItems 3
 */
confirmPositions: [number, number, number, ...(number)[]]
}
export interface SecondFactorSetupInput {
currentPassword: string
phone?: string
}
export interface SecondFactorStatusInput {
enabled: boolean
enabledAt: (string | null)
recoveryPhraseCreatedAt: (string | null)
setupPending: boolean
phoneLast4: (string | null)
resetRequest: ({
requestedAt: string
availableAt: string
} | null)
}
export type TrustedDeviceListResponseInput = {
id: string
label: string
createdAt: string
expiresAt: string
current: boolean
}[]
export interface UserDetailResponseInput {
id: string
name: string
username: string
email: string
role: string
locale: string
currency: string
createdAt: string
updatedAt: string
secondFactorResetAllowed?: boolean
}
