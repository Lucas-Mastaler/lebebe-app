# Triagem seletiva de dependências

## Resultado vigente D-023

A atualização seletiva e os ensaios foram autorizados pelo usuário. O pacote A, PR5/merge b1a8dafc9, publicou Next16.5.1, sharp0.35.6 e a resolução seletiva cross-spawn7.1.2. A mesma combinação está no candidato integrado eb5dcdf8e. Audit omit=dev final: zero críticos, oito altos e nove moderados; os17 alertas restantes continuam abertos e não autorizam upgrades por arrasto.

O ensaio conjunto com eslint-config-next16.5.1 passou TypeScript,4.575 testes e build, mas apresentou137 erros/64 avisos de lint. A migração dessa ferramenta foi adiada explicitamente em D-023. O runtime publicado preserva eslint-config-next16.1.4, plugin/parser e todas as113 regras TS/TSX e90 JS efetivas do baseline, sem reduzir severidade. Lint do pacote A: zero erros/60 avisos; candidato integrado: zero erros/59 avisos. Nenhuma verificação foi desabilitada. Os137 apontamentos do ensaio permanecem pendência técnica registrada.

Regressão integrada com a combinação final:5.103 aprovados, zero falhas e oito não executados; build completo com TypeScript aprovado. Gates de release, manifestos e limites estão em [RELEASES-CONTROLADAS.md](RELEASES-CONTROLADAS.md). B usa o mesmo runtime, sem novo delta de dependências. As versões e propostas abaixo são a triagem histórica anterior ao ensaio, não o estado instalado atual.

## Triagem histórica anterior ao ensaio

09/12/2026. `npm audit --omit=dev`: 23 entradas (2 críticas, 11 altas, 10 moderadas). São alertas de componentes e cadeias, sem exploração ou incidente demonstrado. Nenhum pacote/lock foi atualizado. O JSON complementar contém locais instalados, pais no lock, imports reais, advisories, ranges, engines e peerDependencies consultados no registry.

| Pacote | Direta / uso | Instalada(s) | Candidata(s) fora do range alertado | Prioridade / validação |
|---|---|---|---|---|
| baseline-browser-mapping | transitiva; sem import direto confirmado | 2.9.17 | 2.9.17 → 2.11.0 | P2; atualizar pelo pai e testar fluxo |
| brace-expansion | transitiva; sem import direto confirmado | 2.0.2, 1.1.12 | 2.0.2 → 2.1.7, 1.1.12 → 1.1.13 | P1; revisar cadeia/entrada controlada |
| cross-spawn | transitiva; sem import direto confirmado | 7.0.6 | 7.0.6 → 7.1.1 | P1; revisar cadeia/entrada controlada |
| gaxios | transitiva; sem import direto confirmado | 7.1.3 | 7.1.3 → 7.1.4 | P2; atualizar pelo pai e testar fluxo |
| glob | transitiva; sem import direto confirmado | 10.5.0 | 10.5.0 → 14.0.6 (major) | P2; atualizar pelo pai e testar fluxo |
| google-auth-library | direta; importada na aplicação | 10.6.1 | 10.6.1 → 10.6.2 | P2; atualizar pelo pai e testar fluxo |
| linkify-it | transitiva; sem import direto confirmado | 5.0.0 | 5.0.0 → 5.0.2 | P1; revisar cadeia/entrada controlada |
| lodash | transitiva; sem import direto confirmado | 4.17.23 | 4.17.23 → 4.18.0 | P1; revisar cadeia/entrada controlada |
| mailparser | transitiva; sem import direto confirmado | 3.9.1 | 3.9.1 → 3.9.11 | P1; revisar cadeia/entrada controlada |
| minimatch | transitiva; sem import direto confirmado | 9.0.5, 9.0.9, 3.1.2 | 9.0.5 → 11.0.8 (major), 9.0.9 → 11.0.8 (major), 3.1.2 → 3.1.3 | P2; atualizar pelo pai e testar fluxo |
| nanoid | transitiva; sem import direto confirmado | 3.3.12 | 3.3.12 → 3.3.18 | P1; revisar cadeia/entrada controlada |
| next | direta; importada na aplicação | 16.1.4 | 16.1.4 → 16.4.5 | P1; build/SSR/rotas/cache/Auth/arquivos |
| node-forge | direta; importada na aplicação | 1.4.0 | 1.4.0 → 1.4.4 | P1; revisar cadeia/entrada controlada |
| nodemailer | transitiva; sem import direto confirmado | 7.0.11 | 7.0.11 → 10.1.4 (major) | P1; revisar cadeia/entrada controlada |
| postcss | transitiva; sem import direto confirmado | 8.4.31, 8.5.15 | não identificada | P1; revisar cadeia/entrada controlada |
| qs | transitiva; sem import direto confirmado | 6.15.0 | não identificada | P2; atualizar pelo pai e testar fluxo |
| resend | direta; importada na aplicação | 6.9.1 | não identificada | P2; atualizar pelo pai e testar fluxo |
| rimraf | transitiva; sem import direto confirmado | 5.0.10 | não identificada | P2; atualizar pelo pai e testar fluxo |
| sharp | transitiva; sem import direto confirmado | 0.34.5 | não identificada | P1; revisar cadeia/entrada controlada |
| source-map-js | transitiva; sem import direto confirmado | 1.2.1 | não identificada | P1; revisar cadeia/entrada controlada |
| svix | transitiva; sem import direto confirmado | 1.84.1 | não identificada | P2; atualizar pelo pai e testar fluxo |
| uuid | transitiva; sem import direto confirmado | 10.0.0 | não identificada | P2; atualizar pelo pai e testar fluxo |
| ws | transitiva; sem import direto confirmado | 8.19.0 | não identificada | P1; revisar cadeia/entrada controlada |

## Ordem proposta, requer aprovação de versões

1. Next + eslint-config-next em conjunto: o audit recomenda Next 16.5.1; a primeira versão fora do range agregado calculada no registry é apenas uma candidata mínima, não indicação de atualização segura. Ensaiar SSR/cookies, middleware, cache, imagens/fontes, build, API e regressão das 41 páginas. cross-spawn integra ferramentas/cadeias de dependência; não há import da aplicação nem invocação de shell com entrada comercial demonstrada. Alerta crítico não prova exposição remota.
2. node-forge 1.4.0 → candidata 1.4.4: usado em certificado/DFE (`src/lib/recebimento/dfe-config.ts`); preservar PFX, assinatura e tratamentos. Testar certificados sintéticos e parser, nunca enviar NFe real nesta etapa.
3. google-auth-library 10.6.1 → candidata 10.6.2 e cadeia gaxios: OAuth/refresh/Sheets/Calendar/Gmail. Ensaiar mocks de token expirado/erro e contratos; homologação externa só em sandbox autorizado. Não atualizar googleapis por arrasto sem necessidade.
4. resend 6.9.1 → candidata 6.12.3; verificar mailparser/nodemailer/svix/uuid pela árvore. A aplicação envia via API Resend, não possui transporte SMTP próprio confirmado; ausência de import direto não elimina alcance transitivo. Testar payload, erros e import de templates sem chave, com provider mockado.
5. Demais transitivas pelo menor pacote pai compatível. glob/minimatch/rimraf e nodemailer têm candidatas com salto major em algumas cadeias; não aplicar overrides globais. sharp é alcançável via otimização de imagens do Next, PostCSS/source-map no pipeline e ws pela cadeia Supabase/Realtime. Priorizar entrada externa real, não apenas o rótulo do audit.

Versões do registry são informação datada e não foram instaladas/testadas. `sameMajor` é comparação semver, não prova de compatibilidade (especialmente 0.x). A resolução candidata exige novo lock em branch própria, auditoria repetida e regressão antes de aprovação. Dependências de ferramentas podem aparecer no audit omit=dev por encadeamento transitivo; isso não prova execução no servidor em produção.
