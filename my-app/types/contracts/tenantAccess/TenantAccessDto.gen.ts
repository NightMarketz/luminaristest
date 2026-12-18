// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface AcceptInviteDtoInput {
token: string
name: string
email: string
username: string
password: string
}
export interface CreateInviteDtoInput {
/**
 * @minItems 1
 * @maxItems 5
 */
roleIds: [string, ...(string)[]]
unitIds: ([string, ...(string)[]] | null)
label?: string
}
export interface InviteCreatedResponseInput {
id: string
url: string
expiresAt: string
}
export interface InviteOutInput {
id: string
label: (string | null)
roleKeys: string[]
status: ("PENDING" | "ACCEPTED" | "CANCELED" | "EXPIRED")
expiresAt: string
}
export interface InvitePreviewResponseInput {
roleLabels: string[]
expiresAt: string
}
export interface MemberOutInput {
id: string
memberUserId: string
name: string
username: string
status: ("ACTIVE" | "REVOKED")
roleKeys: string[]
unitIds: (string[] | null)
joinedAt: string
revokedAt: (string | null)
version: number
}
export interface PutRoleDtoInput {
label: string
/**
 * @maxItems 15
 */
capabilities: ("accounting.read" | "accounting.post" | "accounting.approve" | "accounting.close" | "accounting.reconcile" | "finance.payables" | "finance.receivables" | "fiscal.read" | "fiscal.issue" | "fiscal.file" | "dp.manage" | "sales.operate" | "documents.use" | "members.manage" | "screens.manage")[]
/**
 * @maxItems 200
 */
tableGrants: {
tableId: string
access: ("READ" | "WRITE")
}[]
version?: number
}
export interface RevokeMemberDtoInput {
reason?: string
version: number
}
export interface RoleOutInput {
id: string
key: string
label: string
capabilities: string[]
tableGrants: {
tableId: string
access: ("READ" | "WRITE")
origin: ("OWNER" | "SUGGESTED")
screenKey: (string | null)
}[]
memberCount: number
version: number
}
export interface TenantMeResponseInput {
actorKind: ("OWNER" | "MEMBER")
roleKeys: string[]
capabilities: string[]
tableGrants: {
tableId: string
access: ("READ" | "WRITE")
}[]
unitIds: (string[] | null)
}
export interface UpdateMemberDtoInput {
/**
 * @minItems 1
 * @maxItems 5
 */
roleIds?: [string, ...(string)[]]
unitIds?: ([string, ...(string)[]] | null)
version: number
}
