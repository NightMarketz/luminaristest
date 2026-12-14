{
  "permissions": {
    "defaultMode": "{{PERMISSION_MODE}}",
    "ask": [
      "Bash(git push origin {{BASE_BRANCH}}*)",
      "Bash(git push * {{BASE_BRANCH}})",
      "Bash({{MIGRATE_CMD}}:*)"
    ],
    "deny": [
      "Edit(.claude/settings.json)", "Write(.claude/settings.json)", "NotebookEdit(.claude/settings.json)",
      "Edit(.claude/agents/**)", "Write(.claude/agents/**)",
      "Edit(.claude/skills/_harness/**)", "Write(.claude/skills/_harness/**)",
      "Edit(harness.config.json)", "Write(harness.config.json)",
      "Edit(scripts/dor-gate.mjs)", "Write(scripts/dor-gate.mjs)",
      "Edit(scripts/classe-risco.mjs)", "Write(scripts/classe-risco.mjs)",
      "Edit(scripts/lacunas.mjs)", "Write(scripts/lacunas.mjs)",
      "Edit(scripts/heavy-slot.cjs)", "Write(scripts/heavy-slot.cjs)",
      "Edit(.github/workflows/**)", "Write(.github/workflows/**)",
      "Edit(.githooks/**)", "Write(.githooks/**)",
      "Bash(sed -i*settings.json*)", "Bash(tee*settings.json*)", "Bash(mv *settings.json*)", "Bash(cp *settings.json*)",
      "Bash(git push --force*)", "Bash(git push -f*)", "Bash(git reset --hard*)", "Bash(rm -rf*)",
      "Bash(git push*--no-verify*)", "Bash(git commit*--no-verify*)", "Bash(git config*core.hooksPath*)"
    ]
  }
}
