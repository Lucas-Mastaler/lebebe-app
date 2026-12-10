# Triagem seletiva de dependências

## Refinamento D-026 — escopos de audit e pertinência A3/A7

O lock do candidato canônico A3 e do primário é idêntico:SHA256
`eb567bec6f09c4e619266c21710585fe7395e4a5672eee23274b2a9114d476de`.
Os JSONs existentes mostram **17 entradas de produção(0 críticas,8 altas,9
moderadas)** e **28 incluindo DEV(0 críticas,15 altas,12 moderadas,1 baixa)**.
São entradas de pacotes/cadeias, não17CVEs ou explorações. Os11 nomes adicionais
aparecem somente no audit completo; não inferir alertas novos comparando escopos.
Nos17pacotes remanescentes, os67URLs de advisories são os mesmos do JSON histórico:
zero URLs adicionados/removidos. Isso compara snapshots, não certifica segurança
ou ausência de avisos futuros. Os17riscos residuais continuam abertos.

| Alto de produção | Versão / cadeia real | Pertinência dirigida e limite |
| --- | --- | --- |
| brace-expansion |2.0.2 via Google/gaxios/rimraf/glob/minimatch|Expansão de glob; nenhum input A3/A7 identificado chegando à função. Range2.x<2.1.7; candidata não testada2.1.7. [Advisory](https://github.com/advisories/GHSA-q2hr-2g5m-vwhr).|
| linkify-it |5.0.0 via Resend/mailparser|Parser carregado pelo SDK; match/test sobre email recebido não chamado no envio observado. Afetado<=5.0.1; patch5.0.2. [Advisory](https://github.com/advisories/GHSA-v245-v573-v5vm).|
| lodash |4.17.23 via Recharts|Helpers de gráficos encontrados; template/imports não confiáveis não identificados em A3/A7. Afetado4.0–4.17.23; patch4.18.0. [Advisory](https://github.com/advisories/GHSA-r5fr-rjxr-66jc).|
| mailparser |3.9.1 via Resend|XSS próprio<3.9.3 e classificação alta herdada da cadeia; simpleParser está em receiving.forwardPassthrough do SDK, não no send observado. [Advisory](https://github.com/advisories/GHSA-7gmj-h9xc-mcxc).|
| node-forge |1.4.0 direta no DFE|Uso real de asn1.fromDer/pkcs12FromAsn1 confirmado. PFX vem de env com limite100k; isso não prova mitigação nem upload público. Range agregado<=1.4.3, candidata1.4.4; frente DFE separada. [PKCS12](https://github.com/advisories/GHSA-jc66-7q78-782g),[ASN1](https://github.com/advisories/GHSA-rhr8-3pm8-cq29).|
| nodemailer |7.0.11 via mailparser|addressparser carregado; nenhum transporter/sendMail SMTP próprio em A3 confirmado. Ranges incluem raw<=9.0.0 e addressparser<=10.0.5; agregado<=10.1.3. [Raw](https://github.com/advisories/GHSA-p6gq-j5cr-w38f),[DoS](https://github.com/advisories/GHSA-v53p-9fqp-m79j).|
| source-map-js |1.2.1 via Next/PostCSS|Pipeline CSS/sourcemaps; nenhum source map não confiável identificado em A3/A7. Afetado1.x<1.2.2; patch1.2.2. [Advisory](https://github.com/advisories/GHSA-68fv-2mgg-jv7q).|
| ws |8.19.0 via Supabase/Realtime|Construtor não conecta; A7 usa RPC PostgREST HTTP. Nenhum channel/subscribe/realtime em fontes app encontrado na busca dirigida. Afetado8.x<8.23.0; patch8.23.0. Não é garantia global. [Advisory](https://github.com/advisories/GHSA-37g9-w4hg-h9qr).|

A3: `recuperar-senha/route.ts:68` chama `email/resend.ts:9`; SDK6.9.1
`emails.send/create` serializa payload e faz POST JSON/emails. O SDK importa
mailparser/svix estaticamente, portanto não tratar a árvore como ausente; não
foi demonstrada chamada às funções afetadas pelo fluxo de recuperação. A7:
`role-status-usuario-legado.ts:18–19` usa service.rpc→rest.rpc→HTTP/rpc; a
instância Realtime do Supabase não demonstra uma conexão WebSocket. Nenhum
novo caminho vulnerável específico foi confirmado por esses recortes, mas
zeroCritical e ausência de chamada encontrada não aprovam release sozinhos.

Registry somente leitura refinou a proposta: [Resend6.12.3](https://registry.npmjs.org/resend/6.12.3)
troca mailparser por postal-mime2.7.4 e svix1.92.2, exige Node>=20; precisa
confirmar runtime alvo, nova auditoria da árvore e ensaiar import/SDK real, payload
e erros com fetch mockado, sem email. A candidata histórica
[mailparser3.9.11](https://registry.npmjs.org/mailparser/3.9.11) ainda fixa
linkify-it5.0.1/nodemailer9.0.1 afetados e **não** encerra os alertas da cadeia.
Forge1.4.4 requer certificados sintéticos/contratos DFE próprios; os demais
patches acima são candidatas não instaladas/testadas. Sem force, override
global ou upgrade por arrasto. Atualizações além do escopo já autorizado
Next/imagens continuam reservadas à aprovação de versões.

Prova RO ignorada: `.env.a3-dependencias-ro.json`,SHA256
`5b365c552f307a0c131566b1c2c2104bdfd9d995b381f7d61fa141af575f5675`,
na worktree A3 canônica, consolidada na [prova versionável](verificacoes-dependencias-a3-a7-d026.json). Sem instalação, mudança de lock/env/fonte, exploit,
email, Auth ou banco real nesta triagem.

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
