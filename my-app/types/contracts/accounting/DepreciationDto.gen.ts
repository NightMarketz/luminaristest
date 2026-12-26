// GERADO por server/src/features/accounting/dtos/__tests__/dtoShapeSnapshot.test.ts — NÃO EDITE.
// Mudou um DTO? UPDATE_DTO_SNAPSHOT=1 npx jest --selectProjects unit --testPathPatterns dtoShapeSnapshot e comite o diff.
export interface RunDepreciationInput {
unitId: string
yearMonth: string
}
export interface UndoDepreciationInput {
unitId: string
assetId: string
yearMonth: string
reversalPostingDate: string
reason: string
}
export interface ReconcileFixedAssetsInput {
unitId: string
}
