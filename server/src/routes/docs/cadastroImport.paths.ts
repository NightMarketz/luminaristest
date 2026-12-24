/**
 * OpenAPI de /api/cadastro-imports (importação de clientes, produtos, serviços e estoque inicial por planilha).
 *
 * @openapi
 * /api/cadastro-imports/{unitId}:
 *   post:
 *     summary: Envia a planilha, valida e devolve a prévia (nada é gravado no cadastro)
 *     tags: [CadastroImports]
 *     parameters:
 *       - { in: path, name: unitId, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [file, kind]
 *             properties:
 *               file: { type: string, format: binary, description: CSV ou XLSX até 10 MB e 5000 linhas (500 no estoque) }
 *               kind: { type: string, enum: [IMPORT_CUSTOMERS, IMPORT_PRODUCTS, IMPORT_SERVICES, IMPORT_STOCK] }
 *               date: { type: string, format: date, description: "Data da entrada do estoque. Obrigatória em IMPORT_STOCK, recusada nos outros tipos" }
 *               mode: { type: string, enum: [CREATE_AND_UPDATE, CREATE_ONLY], default: CREATE_AND_UPDATE }
 *               force: { type: string, enum: ['true', 'false'], default: 'false' }
 *     responses:
 *       201: { description: "job em VALIDATED e warnings do arquivo" }
 *       400: { description: "Arquivo inválido, coluna obrigatória ausente, IMPORT_TOO_MANY_ROWS, mês fechado (estoque) ou módulo não instalado" }
 *       403: { description: Sem permissão de gravar na tabela do tipo }
 *       409: { description: "FILE_ALREADY_IMPORTED: previousJobId, importedAt e remaining" }
 * /api/cadastro-imports/{unitId}/templates/{kind}:
 *   get:
 *     summary: Modelo da planilha, com o cabeçalho (obrigatórias com *) e uma linha de exemplo
 *     tags: [CadastroImports]
 *     parameters:
 *       - { in: path, name: unitId, required: true, schema: { type: string } }
 *       - in: path
 *         name: kind
 *         required: true
 *         schema: { type: string, enum: [IMPORT_CUSTOMERS, IMPORT_PRODUCTS, IMPORT_SERVICES, IMPORT_STOCK] }
 *       - { in: query, name: format, schema: { type: string, enum: [csv, xlsx], default: xlsx } }
 *     responses:
 *       200: { description: Arquivo CSV ou XLSX }
 *       400: { description: Tipo ou formato desconhecido }
 * /api/cadastro-imports/{unitId}/jobs/{jobId}/errors:
 *   get:
 *     summary: Arquivo com as linhas inválidas e as que falharam (linha, campo, mensagem e colunas originais)
 *     tags: [CadastroImports]
 *     parameters:
 *       - { in: path, name: unitId, required: true, schema: { type: string } }
 *       - { in: path, name: jobId, required: true, schema: { type: string } }
 *       - { in: query, name: format, schema: { type: string, enum: [csv, xlsx], default: xlsx } }
 *     responses:
 *       200: { description: "Arquivo; depois da limpeza de 30 dias, só linha, campo e motivo" }
 *       404: { description: Job inexistente, de outro dono ou de outra unidade }
 * /api/cadastro-imports/{unitId}/jobs/{jobId}/commit:
 *   post:
 *     summary: Grava o próximo lote (até 500 linhas); chamar até remaining zerar. O estoque entra num ajuste só, ou nada entra
 *     tags: [CadastroImports]
 *     parameters:
 *       - { in: path, name: unitId, required: true, schema: { type: string } }
 *       - { in: path, name: jobId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "O job, com remaining. No estoque, stock traz o total em centavos e o estado do ajuste; recusado, o job vem FAILED" }
 *       403: { description: Sem permissão de gravar na tabela do tipo }
 *       404: { description: Job inexistente, de outro dono ou de outra unidade }
 *       409: { description: "JOB_BUSY, INVALID_STATE ou PREVIEW_EXPIRED" }
 * /api/cadastro-imports/{unitId}/jobs/{jobId}/undo:
 *   post:
 *     summary: Desfaz a importação (até 500 linhas por chamada; sem prazo). O estoque é estornado por inteiro
 *     tags: [CadastroImports]
 *     parameters:
 *       - { in: path, name: unitId, required: true, schema: { type: string } }
 *       - { in: path, name: jobId, required: true, schema: { type: string } }
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               reversalDate: { type: string, format: date, description: "Data do estorno. Obrigatória para desfazer estoque que entrou, recusada nos outros tipos" }
 *     responses:
 *       200: { description: "O job, com remaining, undoneRows e keptRows" }
 *       403: { description: Sem permissão de gravar na tabela do tipo }
 *       404: { description: Job inexistente, de outro dono ou de outra unidade }
 *       409: { description: "JOB_BUSY, INVALID_STATE ou, no estoque, REVERSAL_NEEDS_STOCK, REVERSAL_NEEDS_VALUE ou REVERSAL_LEAVES_VALUE com details.products" }
 * /api/cadastro-imports/{unitId}/jobs:
 *   get:
 *     summary: Lista as importações de cadastro da unidade, da mais nova para a mais antiga
 *     tags: [CadastroImports]
 *     parameters:
 *       - { in: path, name: unitId, required: true, schema: { type: string } }
 *       - { in: query, name: kind, schema: { type: string, enum: [IMPORT_CUSTOMERS, IMPORT_PRODUCTS, IMPORT_SERVICES, IMPORT_STOCK] } }
 *       - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 50, default: 20 } }
 *     responses:
 *       200: { description: "items, total, page e limit" }
 *       400: { description: Parâmetro inválido }
 *       403: { description: "Funcionário: MEMBER_ROUTE_NOT_ENABLED" }
 *       404: { description: Unidade inexistente ou de outro dono }
 * /api/cadastro-imports/{unitId}/jobs/{jobId}:
 *   get:
 *     summary: Resumo de uma importação de cadastro
 *     tags: [CadastroImports]
 *     parameters:
 *       - { in: path, name: unitId, required: true, schema: { type: string } }
 *       - { in: path, name: jobId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Contagens e estado do job }
 *       404: { description: Job inexistente, de outro dono ou de outra unidade }
 * /api/cadastro-imports/{unitId}/jobs/{jobId}/rows:
 *   get:
 *     summary: Linhas de uma importação, paginadas, com erros e avisos
 *     tags: [CadastroImports]
 *     parameters:
 *       - { in: path, name: unitId, required: true, schema: { type: string } }
 *       - { in: path, name: jobId, required: true, schema: { type: string } }
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [VALID, INVALID, COMMITTED, FAILED, SKIPPED, UNDONE, KEPT] }
 *       - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 200, default: 100 } }
 *     responses:
 *       200: { description: "items, total, page e limit" }
 *       404: { description: Job inexistente, de outro dono ou de outra unidade }
 */
export {};
