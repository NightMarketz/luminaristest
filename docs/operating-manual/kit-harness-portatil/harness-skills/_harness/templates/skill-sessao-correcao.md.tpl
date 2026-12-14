---
name: sessao-correcao
description: Sessão de CORREÇÃO de lacuna mapeada — faz o teste-guarda vermelho passar com o diff mínimo, sem tocar em arquivo fora da localização. Exige teste-guarda já falhando. Triggers "corrige a lacuna", "faz o teste-guarda passar".
argument-hint: "[linha da lacuna + caminho do teste-guarda que falha]"
allowed-tools: Read, Grep, Glob, Edit, Bash       # sem Write: criar arquivo = tocar fora da localização
---
# Sessão de correção — o teste-guarda é o limite, não o começo
## Roteamento — quando NÃO é esta sessão
| Situação | Sessão correta |
| Não existe teste-guarda, ou ele não falha | instrumentacao |
| O teste falha por setup/import/fixture, não pela asserção | instrumentacao |
| O comportamento nunca existiu | planejamento → feature |
| Causa raiz fora da localização listada | NENHUMA — reporte a divergência |
## Formulário (preencher ANTES; campo com placeholder = pausa imediata)
- Lacuna · Autorização (decisão do dono + data) · Localização (arquivo/função exatos) · Teste-guarda (caminho ou comando-guarda literal)
## Definição de pronto (única)
O teste-guarda passa e nenhum teste que passava quebrou. Nada além. Comando-guarda passa na MESMA condição em que falhava.
## Regras de escopo — invioláveis
1. Só os arquivos da localização; fora dela: PARE e reporte.
2. Outra lacuna encontrada: registre em "Achados fora de escopo"; NÃO corrija.
3. Lacuna diferente do descrito: PARE e reporte a divergência.
4. Nada de refatoração, renomeação, comentário ou "limpeza" além do mínimo.
5. Fork (produto, lei, arquitetura, irreversível): documente e pause. Rotina: faça e declare em "Escolhas tomadas".
## Sequência obrigatória
1. Rode o teste-guarda; confirme que falha **pelo motivo descrito** (passou ou falhou por outro motivo → PARE).
2. Correção mínima. 3. Teste-guarda verde + suíte relacionada. 4. Relatório com os dois resultados colados.
