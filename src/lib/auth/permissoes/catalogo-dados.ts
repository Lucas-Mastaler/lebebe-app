// 1. Catálogo oficial. Fontes CAP/TEL preservadas; nenhuma concessão implícita.
export const DADOS_PERMISSOES = [
  {
    "chave": "agendamentos.visualizar",
    "nome": "Pesquisar, paginar e ler agendamentos",
    "descricao": "Pesquisar, paginar e ler agendamentos",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 10,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-012",
        "modulo": "agendamentos",
        "rota": "/agendamentos",
        "dependencias": [],
        "regrasPreservadas": "Não inventar CRUD de agenda nesta tela."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "atendimento_presencial.clientes_criar",
    "nome": "Cadastrar cliente",
    "descricao": "Cadastrar cliente",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 20,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-095",
        "modulo": "atendimento_presencial_ficha",
        "rota": "/atendimento-presencial/prancheta",
        "dependencias": [
          "atendimento_presencial_ficha.visualizar"
        ],
        "regrasPreservadas": "Expiração rascunho5d, versões, validação de conclusão e recusa telefone; dados de crianças só no contexto; essenciais atuais vs snapshot histórico; negociação e SGI não redefinidos."
      },
      {
        "id": "CAP-110",
        "modulo": "atendimento_presencial_clientes",
        "rota": "/atendimento-presencial/clientes",
        "dependencias": [
          "atendimento_presencial.clientes_visualizar"
        ],
        "regrasPreservadas": "Normalização de telefone/unicidade/versionamento, dados de crianças minimizados; nenhuma exclusão de cliente confirmada na UI."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "atendimento_presencial.clientes_editar",
    "nome": "Editar cliente e telefone",
    "descricao": "Editar cliente e telefone; Editar cliente",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 30,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-096",
        "modulo": "atendimento_presencial_ficha",
        "rota": "/atendimento-presencial/prancheta",
        "dependencias": [
          "atendimento_presencial_ficha.visualizar"
        ],
        "regrasPreservadas": "Expiração rascunho5d, versões, validação de conclusão e recusa telefone; dados de crianças só no contexto; essenciais atuais vs snapshot histórico; negociação e SGI não redefinidos."
      },
      {
        "id": "CAP-111",
        "modulo": "atendimento_presencial_clientes",
        "rota": "/atendimento-presencial/clientes",
        "dependencias": [
          "atendimento_presencial.clientes_visualizar"
        ],
        "regrasPreservadas": "Normalização de telefone/unicidade/versionamento, dados de crianças minimizados; nenhuma exclusão de cliente confirmada na UI."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "atendimento_presencial.clientes_visualizar",
    "nome": "Consultar e selecionar cliente",
    "descricao": "Consultar e selecionar cliente; Abrir cadastro de clientes; Pesquisar e paginar clientes",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 40,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-094",
        "modulo": "atendimento_presencial_ficha",
        "rota": "/atendimento-presencial/prancheta",
        "dependencias": [
          "atendimento_presencial_ficha.visualizar"
        ],
        "regrasPreservadas": "Expiração rascunho5d, versões, validação de conclusão e recusa telefone; dados de crianças só no contexto; essenciais atuais vs snapshot histórico; negociação e SGI não redefinidos."
      },
      {
        "id": "CAP-108",
        "modulo": "atendimento_presencial_clientes",
        "rota": "/atendimento-presencial/clientes",
        "dependencias": [],
        "regrasPreservadas": "Normalização de telefone/unicidade/versionamento, dados de crianças minimizados; nenhuma exclusão de cliente confirmada na UI."
      },
      {
        "id": "CAP-109",
        "modulo": "atendimento_presencial_clientes",
        "rota": "/atendimento-presencial/clientes",
        "dependencias": [],
        "regrasPreservadas": "Normalização de telefone/unicidade/versionamento, dados de crianças minimizados; nenhuma exclusão de cliente confirmada na UI."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "atendimento_presencial.concluir",
    "nome": "Concluir atendimento",
    "descricao": "Concluir atendimento",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 50,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-100",
        "modulo": "atendimento_presencial_ficha",
        "rota": "/atendimento-presencial/prancheta",
        "dependencias": [
          "atendimento_presencial_ficha.visualizar"
        ],
        "regrasPreservadas": "Expiração rascunho5d, versões, validação de conclusão e recusa telefone; dados de crianças só no contexto; essenciais atuais vs snapshot histórico; negociação e SGI não redefinidos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "atendimento_presencial.criancas_gerenciar",
    "nome": "Cadastrar ou vincular criança",
    "descricao": "Cadastrar ou vincular criança",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 60,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-098",
        "modulo": "atendimento_presencial_ficha",
        "rota": "/atendimento-presencial/prancheta",
        "dependencias": [
          "atendimento_presencial_ficha.visualizar"
        ],
        "regrasPreservadas": "Expiração rascunho5d, versões, validação de conclusão e recusa telefone; dados de crianças só no contexto; essenciais atuais vs snapshot histórico; negociação e SGI não redefinidos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "atendimento_presencial.historico_visualizar",
    "nome": "Consultar histórico e essenciais",
    "descricao": "Consultar histórico e essenciais; Consultar histórico completo",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 70,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-097",
        "modulo": "atendimento_presencial_ficha",
        "rota": "/atendimento-presencial/prancheta",
        "dependencias": [
          "atendimento_presencial_ficha.visualizar"
        ],
        "regrasPreservadas": "Expiração rascunho5d, versões, validação de conclusão e recusa telefone; dados de crianças só no contexto; essenciais atuais vs snapshot histórico; negociação e SGI não redefinidos."
      },
      {
        "id": "CAP-112",
        "modulo": "atendimento_presencial_clientes",
        "rota": "/atendimento-presencial/clientes",
        "dependencias": [
          "atendimento_presencial.clientes_visualizar"
        ],
        "regrasPreservadas": "Normalização de telefone/unicidade/versionamento, dados de crianças minimizados; nenhuma exclusão de cliente confirmada na UI."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "atendimento_presencial.negociacoes_corrigir",
    "nome": "Corrigir vínculo ou anular venda digital",
    "descricao": "Corrigir vínculo ou anular venda digital; Corrigir resultado e vínculo de venda",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 80,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-102",
        "modulo": "atendimento_presencial_ficha",
        "rota": "/atendimento-presencial/prancheta",
        "dependencias": [
          "atendimento_presencial_ficha.visualizar"
        ],
        "regrasPreservadas": "Expiração rascunho5d, versões, validação de conclusão e recusa telefone; dados de crianças só no contexto; essenciais atuais vs snapshot histórico; negociação e SGI não redefinidos."
      },
      {
        "id": "CAP-107",
        "modulo": "atendimento_presencial_registros",
        "rota": "/atendimento-presencial/registros",
        "dependencias": [
          "atendimento_presencial_registros.visualizar"
        ],
        "regrasPreservadas": "Preservar janela temporal e autoria/unidade, snapshots essenciais/estado atual e negociação, formulário inválido não se torna válido por permissão."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "atendimento_presencial.negociacoes_operar",
    "nome": "Operar negociação e retorno",
    "descricao": "Operar negociação e retorno",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 90,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-101",
        "modulo": "atendimento_presencial_ficha",
        "rota": "/atendimento-presencial/prancheta",
        "dependencias": [
          "atendimento_presencial_ficha.visualizar"
        ],
        "regrasPreservadas": "Expiração rascunho5d, versões, validação de conclusão e recusa telefone; dados de crianças só no contexto; essenciais atuais vs snapshot histórico; negociação e SGI não redefinidos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "atendimento_presencial.rascunhos_operar",
    "nome": "Criar, salvar e retomar rascunho",
    "descricao": "Criar, salvar e retomar rascunho; Registrar interesses e respostas essenciais; Consultar e retomar rascunhos",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 100,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-093",
        "modulo": "atendimento_presencial_ficha",
        "rota": "/atendimento-presencial/prancheta",
        "dependencias": [
          "atendimento_presencial_ficha.visualizar"
        ],
        "regrasPreservadas": "Expiração rascunho5d, versões, validação de conclusão e recusa telefone; dados de crianças só no contexto; essenciais atuais vs snapshot histórico; negociação e SGI não redefinidos."
      },
      {
        "id": "CAP-099",
        "modulo": "atendimento_presencial_ficha",
        "rota": "/atendimento-presencial/prancheta",
        "dependencias": [
          "atendimento_presencial_ficha.visualizar"
        ],
        "regrasPreservadas": "Expiração rascunho5d, versões, validação de conclusão e recusa telefone; dados de crianças só no contexto; essenciais atuais vs snapshot histórico; negociação e SGI não redefinidos."
      },
      {
        "id": "CAP-105",
        "modulo": "atendimento_presencial_registros",
        "rota": "/atendimento-presencial/registros",
        "dependencias": [
          "atendimento_presencial_ficha.visualizar"
        ],
        "regrasPreservadas": "Preservar janela temporal e autoria/unidade, snapshots essenciais/estado atual e negociação, formulário inválido não se torna válido por permissão."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "atendimento_presencial.registros_editar",
    "nome": "Editar atendimento salvo",
    "descricao": "Editar atendimento salvo",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 110,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-106",
        "modulo": "atendimento_presencial_registros",
        "rota": "/atendimento-presencial/registros",
        "dependencias": [
          "atendimento_presencial_registros.visualizar"
        ],
        "regrasPreservadas": "Preservar janela temporal e autoria/unidade, snapshots essenciais/estado atual e negociação, formulário inválido não se torna válido por permissão."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "atendimento_presencial_ficha.visualizar",
    "nome": "Consultar enxoval e materiais vigentes",
    "descricao": "Consultar enxoval e materiais vigentes",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 120,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-103",
        "modulo": "atendimento_presencial_ficha",
        "rota": "/atendimento-presencial/prancheta",
        "dependencias": [],
        "regrasPreservadas": "Expiração rascunho5d, versões, validação de conclusão e recusa telefone; dados de crianças só no contexto; essenciais atuais vs snapshot histórico; negociação e SGI não redefinidos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "atendimento_presencial_fluxo_lojas.atualizar",
    "nome": "Forçar atualização externa",
    "descricao": "Forçar atualização externa",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 130,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-114",
        "modulo": "atendimento_presencial_fluxo_lojas",
        "rota": "/atendimento-presencial/fluxo-lojas",
        "dependencias": [
          "atendimento_presencial_fluxo_lojas.visualizar"
        ],
        "regrasPreservadas": "Contagem ajustada e metodologia AlterVision/SGI/Prancheta preservadas; não igualar visitas e atendimentos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "atendimento_presencial_fluxo_lojas.visualizar",
    "nome": "Consultar comparação e auditoria",
    "descricao": "Consultar comparação e auditoria",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 140,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-113",
        "modulo": "atendimento_presencial_fluxo_lojas",
        "rota": "/atendimento-presencial/fluxo-lojas",
        "dependencias": [],
        "regrasPreservadas": "Contagem ajustada e metodologia AlterVision/SGI/Prancheta preservadas; não igualar visitas e atendimentos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "atendimento_presencial_registros.visualizar",
    "nome": "Consultar salvos e detalhe",
    "descricao": "Consultar salvos e detalhe",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 150,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-104",
        "modulo": "atendimento_presencial_registros",
        "rota": "/atendimento-presencial/registros",
        "dependencias": [],
        "regrasPreservadas": "Preservar janela temporal e autoria/unidade, snapshots essenciais/estado atual e negociação, formulário inválido não se torna válido por permissão."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "chamados_finalizados.observacoes_editar",
    "nome": "Editar observação de contato",
    "descricao": "Editar observação de contato",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 160,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-016",
        "modulo": "chamados_finalizados",
        "rota": "/chamados-finalizados",
        "dependencias": [
          "chamados_finalizados.visualizar"
        ],
        "regrasPreservadas": "Observação tem limite de 100 caracteres; não conceder operações em chamados inexistentes nesta UI."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "chamados_finalizados.visualizar",
    "nome": "Pesquisar chamados e agendamentos vinculados",
    "descricao": "Pesquisar chamados e agendamentos vinculados",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 170,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-015",
        "modulo": "chamados_finalizados",
        "rota": "/chamados-finalizados",
        "dependencias": [],
        "regrasPreservadas": "Observação tem limite de 100 caracteres; não conceder operações em chamados inexistentes nesta UI."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "configuracoes_procurar_datas.editar",
    "nome": "Editar parâmetro",
    "descricao": "Editar parâmetro",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 180,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-070",
        "modulo": "configuracoes_procurar_datas",
        "rota": "/configuracoes/procurar-datas",
        "dependencias": [
          "configuracoes_procurar_datas.visualizar"
        ],
        "regrasPreservadas": "Parâmetros são regras operacionais: aprovação específica para qualquer alteração; Frente 0 não autoriza ajuste."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "configuracoes_procurar_datas.importar",
    "nome": "Importar configuração da planilha",
    "descricao": "Importar configuração da planilha",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 190,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-071",
        "modulo": "configuracoes_procurar_datas",
        "rota": "/configuracoes/procurar-datas",
        "dependencias": [
          "configuracoes_procurar_datas.visualizar"
        ],
        "regrasPreservadas": "Parâmetros são regras operacionais: aprovação específica para qualquer alteração; Frente 0 não autoriza ajuste."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "configuracoes_procurar_datas.visualizar",
    "nome": "Consultar configuração e comparação",
    "descricao": "Consultar configuração e comparação",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 200,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-069",
        "modulo": "configuracoes_procurar_datas",
        "rota": "/configuracoes/procurar-datas",
        "dependencias": [],
        "regrasPreservadas": "Parâmetros são regras operacionais: aprovação específica para qualquer alteração; Frente 0 não autoriza ajuste."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "dashboard.visualizar",
    "nome": "Consultar métricas e detalhamento",
    "descricao": "Consultar métricas e detalhamento",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 210,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-014",
        "modulo": "dashboard",
        "rota": "/dashboard",
        "dependencias": [],
        "regrasPreservadas": "Não alterar definição de métricas ou períodos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "digisac_finalizacoes_automaticas.configurar",
    "nome": "Habilitar ou desabilitar conexão",
    "descricao": "Habilitar ou desabilitar conexão",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 220,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-023",
        "modulo": "digisac_finalizacoes_automaticas",
        "rota": "/digisac/finalizacoes-automaticas",
        "dependencias": [
          "digisac_finalizacoes_automaticas.visualizar"
        ],
        "regrasPreservadas": "Preservar elegibilidade/status, confirmação e resultado individual do lote; cron técnico separado."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "digisac_finalizacoes_automaticas.executar",
    "nome": "Executar automação manual",
    "descricao": "Executar automação manual",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 230,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-022",
        "modulo": "digisac_finalizacoes_automaticas",
        "rota": "/digisac/finalizacoes-automaticas",
        "dependencias": [
          "digisac_finalizacoes_automaticas.visualizar"
        ],
        "regrasPreservadas": "Preservar elegibilidade/status, confirmação e resultado individual do lote; cron técnico separado."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "digisac_finalizacoes_automaticas.fechar",
    "nome": "Fechar chamado e repetir fechamento",
    "descricao": "Fechar chamado e repetir fechamento",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 240,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-019",
        "modulo": "digisac_finalizacoes_automaticas",
        "rota": "/digisac/finalizacoes-automaticas",
        "dependencias": [
          "digisac_finalizacoes_automaticas.visualizar"
        ],
        "regrasPreservadas": "Preservar elegibilidade/status, confirmação e resultado individual do lote; cron técnico separado."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "digisac_finalizacoes_automaticas.fechar_lote",
    "nome": "Fechar selecionados",
    "descricao": "Fechar selecionados",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 250,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-020",
        "modulo": "digisac_finalizacoes_automaticas",
        "rota": "/digisac/finalizacoes-automaticas",
        "dependencias": [
          "digisac_finalizacoes_automaticas.visualizar"
        ],
        "regrasPreservadas": "Preservar elegibilidade/status, confirmação e resultado individual do lote; cron técnico separado."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "digisac_finalizacoes_automaticas.sincronizar",
    "nome": "Registrar pendentes",
    "descricao": "Registrar pendentes",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 260,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-021",
        "modulo": "digisac_finalizacoes_automaticas",
        "rota": "/digisac/finalizacoes-automaticas",
        "dependencias": [
          "digisac_finalizacoes_automaticas.visualizar"
        ],
        "regrasPreservadas": "Preservar elegibilidade/status, confirmação e resultado individual do lote; cron técnico separado."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "digisac_finalizacoes_automaticas.verificar",
    "nome": "Verificar situação de chamado",
    "descricao": "Verificar situação de chamado",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 270,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-018",
        "modulo": "digisac_finalizacoes_automaticas",
        "rota": "/digisac/finalizacoes-automaticas",
        "dependencias": [
          "digisac_finalizacoes_automaticas.visualizar"
        ],
        "regrasPreservadas": "Preservar elegibilidade/status, confirmação e resultado individual do lote; cron técnico separado."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "digisac_finalizacoes_automaticas.visualizar",
    "nome": "Consultar histórico e execução",
    "descricao": "Consultar histórico e execução",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 280,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-017",
        "modulo": "digisac_finalizacoes_automaticas",
        "rota": "/digisac/finalizacoes-automaticas",
        "dependencias": [],
        "regrasPreservadas": "Preservar elegibilidade/status, confirmação e resultado individual do lote; cron técnico separado."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "financeiro.custos_visualizar",
    "nome": "Ver custo interno",
    "descricao": "Ver custo interno",
    "categoria": "sensivel",
    "sensibilidade": "custo_interno",
    "ordem": 290,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-043",
        "modulo": "pedidos_personalizados_gestao",
        "rota": "/pedidos-personalizados",
        "dependencias": [
          "pedidos_personalizados_gestao.visualizar"
        ],
        "regrasPreservadas": "Preservar workflow, idempotência, estados, unidade, tokens de worker, confidencialidade e gates de fornecedor; não ampliar direitos de edição por role."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "horarios_agendamentos.visualizar",
    "nome": "Pesquisar e copiar horários",
    "descricao": "Pesquisar e copiar horários",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 300,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-013",
        "modulo": "horarios_agendamentos",
        "rota": "/horarios-agendamentos",
        "dependencias": [],
        "regrasPreservadas": "Intervalo de 7min e folga de 6min59s preservados; tela não cria agendamento."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "hub_vendas_gestao.alerta_testar",
    "nome": "Enviar alerta de teste",
    "descricao": "Enviar alerta de teste",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 310,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-036",
        "modulo": "hub_vendas_recuperacao",
        "rota": "/hub-vendas",
        "dependencias": [
          "hub_vendas_recuperacao.visualizar"
        ],
        "regrasPreservadas": "Máquina de estados, motivos, confirmado=true, limites/gradualidade e cron preservados."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "hub_vendas_gestao.estado_alterar",
    "nome": "Pausar e reativar automação",
    "descricao": "Pausar e reativar automação",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 320,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-034",
        "modulo": "hub_vendas_recuperacao",
        "rota": "/hub-vendas",
        "dependencias": [
          "hub_vendas_recuperacao.visualizar"
        ],
        "regrasPreservadas": "Máquina de estados, motivos, confirmado=true, limites/gradualidade e cron preservados."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "hub_vendas_gestao.fila_operar",
    "nome": "Cancelar ou reprocessar fila",
    "descricao": "Cancelar ou reprocessar fila",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 330,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-035",
        "modulo": "hub_vendas_recuperacao",
        "rota": "/hub-vendas",
        "dependencias": [
          "hub_vendas_recuperacao.visualizar"
        ],
        "regrasPreservadas": "Máquina de estados, motivos, confirmado=true, limites/gradualidade e cron preservados."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "hub_vendas_gestao.limite_editar",
    "nome": "Alterar limite",
    "descricao": "Alterar limite",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 340,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-033",
        "modulo": "hub_vendas_recuperacao",
        "rota": "/hub-vendas",
        "dependencias": [
          "hub_vendas_recuperacao.visualizar"
        ],
        "regrasPreservadas": "Máquina de estados, motivos, confirmado=true, limites/gradualidade e cron preservados."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "hub_vendas_recuperacao.visualizar",
    "nome": "Consultar status, período, filas e detalhe",
    "descricao": "Consultar status, período, filas e detalhe",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 350,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-032",
        "modulo": "hub_vendas_recuperacao",
        "rota": "/hub-vendas",
        "dependencias": [],
        "regrasPreservadas": "Máquina de estados, motivos, confirmado=true, limites/gradualidade e cron preservados."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "inteligencia_comercial.conversas_visualizar",
    "nome": "Ler conversas e mensagens",
    "descricao": "Ler conversas e mensagens",
    "categoria": "consulta",
    "sensibilidade": "conteudo_restrito",
    "ordem": 360,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-025",
        "modulo": "inteligencia_comercial",
        "rota": "/inteligencia-comercial",
        "dependencias": [
          "inteligencia_comercial.visualizar"
        ],
        "regrasPreservadas": "SGI primário; ignorar bloco sem cliente; preservar ciclo/janela90, devoluções/pagamentos/troca/frete/desconto; coordenar identidade por filial."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "inteligencia_comercial.ia_executar",
    "nome": "Executar e reanalisar IA",
    "descricao": "Executar e reanalisar IA",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 370,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-027",
        "modulo": "inteligencia_comercial",
        "rota": "/inteligencia-comercial",
        "dependencias": [
          "inteligencia_comercial.visualizar",
          "inteligencia_comercial.ia_visualizar"
        ],
        "regrasPreservadas": "SGI primário; ignorar bloco sem cliente; preservar ciclo/janela90, devoluções/pagamentos/troca/frete/desconto; coordenar identidade por filial."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "inteligencia_comercial.ia_visualizar",
    "nome": "Ler análises existentes",
    "descricao": "Ler análises existentes",
    "categoria": "consulta",
    "sensibilidade": "conteudo_restrito",
    "ordem": 380,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-026",
        "modulo": "inteligencia_comercial",
        "rota": "/inteligencia-comercial",
        "dependencias": [
          "inteligencia_comercial.visualizar"
        ],
        "regrasPreservadas": "SGI primário; ignorar bloco sem cliente; preservar ciclo/janela90, devoluções/pagamentos/troca/frete/desconto; coordenar identidade por filial."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "inteligencia_comercial.observacoes_criar",
    "nome": "Adicionar observação",
    "descricao": "Adicionar observação",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 390,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-030",
        "modulo": "inteligencia_comercial",
        "rota": "/inteligencia-comercial",
        "dependencias": [
          "inteligencia_comercial.visualizar"
        ],
        "regrasPreservadas": "SGI primário; ignorar bloco sem cliente; preservar ciclo/janela90, devoluções/pagamentos/troca/frete/desconto; coordenar identidade por filial."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "inteligencia_comercial.observacoes_excluir",
    "nome": "Excluir observação",
    "descricao": "Excluir observação",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 400,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-031",
        "modulo": "inteligencia_comercial",
        "rota": "/inteligencia-comercial",
        "dependencias": [
          "inteligencia_comercial.visualizar"
        ],
        "regrasPreservadas": "SGI primário; ignorar bloco sem cliente; preservar ciclo/janela90, devoluções/pagamentos/troca/frete/desconto; coordenar identidade por filial."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "inteligencia_comercial.sincronizar",
    "nome": "Sincronizar DigiSac individualmente",
    "descricao": "Sincronizar DigiSac individualmente",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 410,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-028",
        "modulo": "inteligencia_comercial",
        "rota": "/inteligencia-comercial",
        "dependencias": [
          "inteligencia_comercial.visualizar"
        ],
        "regrasPreservadas": "SGI primário; ignorar bloco sem cliente; preservar ciclo/janela90, devoluções/pagamentos/troca/frete/desconto; coordenar identidade por filial."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "inteligencia_comercial.sincronizar_lote",
    "nome": "Sincronizar vendas em lote",
    "descricao": "Sincronizar vendas em lote",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 420,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-029",
        "modulo": "inteligencia_comercial",
        "rota": "/inteligencia-comercial",
        "dependencias": [
          "inteligencia_comercial.visualizar",
          "inteligencia_comercial.sincronizar"
        ],
        "regrasPreservadas": "SGI primário; ignorar bloco sem cliente; preservar ciclo/janela90, devoluções/pagamentos/troca/frete/desconto; coordenar identidade por filial."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "inteligencia_comercial.visualizar",
    "nome": "Consultar vendas, métricas e detalhe",
    "descricao": "Consultar vendas, métricas e detalhe",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 430,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-024",
        "modulo": "inteligencia_comercial",
        "rota": "/inteligencia-comercial",
        "dependencias": [],
        "regrasPreservadas": "SGI primário; ignorar bloco sem cliente; preservar ciclo/janela90, devoluções/pagamentos/troca/frete/desconto; coordenar identidade por filial."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pedidos_personalizados.administrativo_editar",
    "nome": "Editar dados administrativos",
    "descricao": "Editar dados administrativos",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 440,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-046",
        "modulo": "pedidos_personalizados_gestao",
        "rota": "/pedidos-personalizados",
        "dependencias": [
          "pedidos_personalizados_gestao.visualizar"
        ],
        "regrasPreservadas": "Preservar workflow, idempotência, estados, unidade, tokens de worker, confidencialidade e gates de fornecedor; não ampliar direitos de edição por role."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pedidos_personalizados.anexos_gerenciar",
    "nome": "Gerenciar anexos do pedido novo",
    "descricao": "Gerenciar anexos do pedido novo; Gerenciar anexos de gestão",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 450,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-039",
        "modulo": "pedidos_personalizados_novo",
        "rota": "/pedidos-personalizados/novo",
        "dependencias": [
          "pedidos_personalizados_novo.visualizar"
        ],
        "regrasPreservadas": "Manter cálculos/preços/catálogos, limites de item/anexo, idempotência, credenciais e gates comerciais Decorisi."
      },
      {
        "id": "CAP-052",
        "modulo": "pedidos_personalizados_gestao",
        "rota": "/pedidos-personalizados",
        "dependencias": [
          "pedidos_personalizados_gestao.visualizar"
        ],
        "regrasPreservadas": "Preservar workflow, idempotência, estados, unidade, tokens de worker, confidencialidade e gates de fornecedor; não ampliar direitos de edição por role."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pedidos_personalizados.anexos_visualizar",
    "nome": "Abrir anexos autorizados",
    "descricao": "Abrir anexos autorizados; Abrir anexos e copiar resumo",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 460,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-040",
        "modulo": "pedidos_personalizados_novo",
        "rota": "/pedidos-personalizados/novo",
        "dependencias": [
          "pedidos_personalizados_novo.visualizar"
        ],
        "regrasPreservadas": "Manter cálculos/preços/catálogos, limites de item/anexo, idempotência, credenciais e gates comerciais Decorisi."
      },
      {
        "id": "CAP-053",
        "modulo": "pedidos_personalizados_gestao",
        "rota": "/pedidos-personalizados",
        "dependencias": [
          "pedidos_personalizados_gestao.visualizar"
        ],
        "regrasPreservadas": "Preservar workflow, idempotência, estados, unidade, tokens de worker, confidencialidade e gates de fornecedor; não ampliar direitos de edição por role."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pedidos_personalizados.cancelar",
    "nome": "Cancelar pedido",
    "descricao": "Cancelar pedido",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 470,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-048",
        "modulo": "pedidos_personalizados_gestao",
        "rota": "/pedidos-personalizados",
        "dependencias": [
          "pedidos_personalizados_gestao.visualizar"
        ],
        "regrasPreservadas": "Preservar workflow, idempotência, estados, unidade, tokens de worker, confidencialidade e gates de fornecedor; não ampliar direitos de edição por role."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pedidos_personalizados.comercial_editar",
    "nome": "Editar dados comerciais",
    "descricao": "Editar dados comerciais",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 480,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-044",
        "modulo": "pedidos_personalizados_gestao",
        "rota": "/pedidos-personalizados",
        "dependencias": [
          "pedidos_personalizados_gestao.visualizar"
        ],
        "regrasPreservadas": "Preservar workflow, idempotência, estados, unidade, tokens de worker, confidencialidade e gates de fornecedor; não ampliar direitos de edição por role."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pedidos_personalizados.criar",
    "nome": "Criar pedido ou rascunho",
    "descricao": "Criar pedido ou rascunho",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 490,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-038",
        "modulo": "pedidos_personalizados_novo",
        "rota": "/pedidos-personalizados/novo",
        "dependencias": [
          "pedidos_personalizados_novo.visualizar"
        ],
        "regrasPreservadas": "Manter cálculos/preços/catálogos, limites de item/anexo, idempotência, credenciais e gates comerciais Decorisi."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pedidos_personalizados.decorisi_fechar",
    "nome": "Fechar cotação Decorisi",
    "descricao": "Fechar cotação Decorisi",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 500,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-049",
        "modulo": "pedidos_personalizados_gestao",
        "rota": "/pedidos-personalizados",
        "dependencias": [
          "pedidos_personalizados_gestao.visualizar"
        ],
        "regrasPreservadas": "Preservar workflow, idempotência, estados, unidade, tokens de worker, confidencialidade e gates de fornecedor; não ampliar direitos de edição por role."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pedidos_personalizados.observacoes_criar",
    "nome": "Adicionar observação",
    "descricao": "Adicionar observação",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 510,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-051",
        "modulo": "pedidos_personalizados_gestao",
        "rota": "/pedidos-personalizados",
        "dependencias": [
          "pedidos_personalizados_gestao.visualizar"
        ],
        "regrasPreservadas": "Preservar workflow, idempotência, estados, unidade, tokens de worker, confidencialidade e gates de fornecedor; não ampliar direitos de edição por role."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pedidos_personalizados.produto_sgi_solicitar",
    "nome": "Solicitar produto SGI",
    "descricao": "Solicitar produto SGI",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 520,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-050",
        "modulo": "pedidos_personalizados_gestao",
        "rota": "/pedidos-personalizados",
        "dependencias": [
          "pedidos_personalizados_gestao.visualizar"
        ],
        "regrasPreservadas": "Preservar workflow, idempotência, estados, unidade, tokens de worker, confidencialidade e gates de fornecedor; não ampliar direitos de edição por role."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pedidos_personalizados.produtos_editar",
    "nome": "Editar produtos",
    "descricao": "Editar produtos",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 530,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-045",
        "modulo": "pedidos_personalizados_gestao",
        "rota": "/pedidos-personalizados",
        "dependencias": [
          "pedidos_personalizados_gestao.visualizar"
        ],
        "regrasPreservadas": "Preservar workflow, idempotência, estados, unidade, tokens de worker, confidencialidade e gates de fornecedor; não ampliar direitos de edição por role."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pedidos_personalizados.status_alterar",
    "nome": "Avançar status",
    "descricao": "Avançar status",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 540,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-047",
        "modulo": "pedidos_personalizados_gestao",
        "rota": "/pedidos-personalizados",
        "dependencias": [
          "pedidos_personalizados_gestao.visualizar"
        ],
        "regrasPreservadas": "D-026: vendedores autorizados preservam RASCUNHO para Venda fechada; avanços posteriores exigem Gestão, Pós-venda ou Superadmin. Manter módulo/capacidade, perfil ativo, unidade, estado, versão, idempotência, fornecedor, custos e demais regras. Cancelamento e fechamento Decorisi têm capacidades próprias."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pedidos_personalizados_gestao.visualizar",
    "nome": "Pesquisar pedidos e detalhe",
    "descricao": "Pesquisar pedidos e detalhe",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 550,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-042",
        "modulo": "pedidos_personalizados_gestao",
        "rota": "/pedidos-personalizados",
        "dependencias": [],
        "regrasPreservadas": "Preservar workflow, idempotência, estados, unidade, tokens de worker, confidencialidade e gates de fornecedor; não ampliar direitos de edição por role."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pedidos_personalizados_novo.visualizar",
    "nome": "Consultar opções e catálogo",
    "descricao": "Consultar opções e catálogo; Copiar resumo comercial",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 560,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-037",
        "modulo": "pedidos_personalizados_novo",
        "rota": "/pedidos-personalizados/novo",
        "dependencias": [],
        "regrasPreservadas": "Manter cálculos/preços/catálogos, limites de item/anexo, idempotência, credenciais e gates comerciais Decorisi."
      },
      {
        "id": "CAP-041",
        "modulo": "pedidos_personalizados_novo",
        "rota": "/pedidos-personalizados/novo",
        "dependencias": [],
        "regrasPreservadas": "Manter cálculos/preços/catálogos, limites de item/anexo, idempotência, credenciais e gates comerciais Decorisi."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pos_venda.nfe_importar",
    "nome": "Importar NFes de email",
    "descricao": "Importar NFes de email; Importar via Apps Script",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 570,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-055",
        "modulo": "pos_venda",
        "rota": "/pos-venda/importar-nfe",
        "dependencias": [
          "pos_venda.visualizar"
        ],
        "regrasPreservadas": "Importação grava NFes/itens, Drive/controle; não executar na auditoria; preservar deduplicação e tamanho XML."
      },
      {
        "id": "CAP-056",
        "modulo": "pos_venda",
        "rota": "/pos-venda/importar-nfe-matic",
        "dependencias": [
          "pos_venda.visualizar"
        ],
        "regrasPreservadas": "Preservar contrato Apps Script e deduplicação."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pos_venda.visualizar",
    "nome": "Entrar no Pós-venda",
    "descricao": "Entrar no Pós-venda",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 580,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-054",
        "modulo": "pos_venda",
        "rota": "/pos-venda",
        "dependencias": [],
        "regrasPreservadas": "Não inventar dashboard ou operações nessa rota."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pos_venda_atendimento_automatico.bloqueio_cliente",
    "nome": "Bloquear cliente permanentemente",
    "descricao": "Bloquear cliente permanentemente; Desbloquear cliente",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 590,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-060",
        "modulo": "pos_venda_atendimento_automatico",
        "rota": "/pos-venda/atendimento-automatico",
        "dependencias": [
          "pos_venda_atendimento_automatico.visualizar"
        ],
        "regrasPreservadas": "Manter máquina de estados Mère, pausas, bloqueios e gates; não habilitar respostas/POC por esta matriz."
      },
      {
        "id": "CAP-061",
        "modulo": "pos_venda_atendimento_automatico",
        "rota": "/pos-venda/atendimento-automatico",
        "dependencias": [
          "pos_venda_atendimento_automatico.visualizar"
        ],
        "regrasPreservadas": "Manter máquina de estados Mère, pausas, bloqueios e gates; não habilitar respostas/POC por esta matriz."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pos_venda_atendimento_automatico.bloqueio_temporario",
    "nome": "Bloquear por 24 horas",
    "descricao": "Bloquear por 24 horas",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 600,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-059",
        "modulo": "pos_venda_atendimento_automatico",
        "rota": "/pos-venda/atendimento-automatico",
        "dependencias": [
          "pos_venda_atendimento_automatico.visualizar"
        ],
        "regrasPreservadas": "Manter máquina de estados Mère, pausas, bloqueios e gates; não habilitar respostas/POC por esta matriz."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pos_venda_atendimento_automatico.parar",
    "nome": "Parar atendimento",
    "descricao": "Parar atendimento",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 610,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-058",
        "modulo": "pos_venda_atendimento_automatico",
        "rota": "/pos-venda/atendimento-automatico",
        "dependencias": [
          "pos_venda_atendimento_automatico.visualizar"
        ],
        "regrasPreservadas": "Manter máquina de estados Mère, pausas, bloqueios e gates; não habilitar respostas/POC por esta matriz."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "pos_venda_atendimento_automatico.visualizar",
    "nome": "Consultar sessões e diagnóstico",
    "descricao": "Consultar sessões e diagnóstico",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 620,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-057",
        "modulo": "pos_venda_atendimento_automatico",
        "rota": "/pos-venda/atendimento-automatico",
        "dependencias": [],
        "regrasPreservadas": "Manter máquina de estados Mère, pausas, bloqueios e gates; não habilitar respostas/POC por esta matriz."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "procurar_datas.pesquisar",
    "nome": "Pesquisar datas e acompanhar resultados",
    "descricao": "Pesquisar datas e acompanhar resultados",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 630,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-063",
        "modulo": "procurar_datas",
        "rota": "/procurar-datas",
        "dependencias": [
          "procurar_datas.visualizar"
        ],
        "regrasPreservadas": "Frente 0 nesta tarefa; preservar equivalência, OSRM/Haversine, mínimos/encomendas/férias, ranking, preços, validade do resultado e pré-agendamento."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "procurar_datas.pre_agendar",
    "nome": "Pré-agendar candidato",
    "descricao": "Pré-agendar candidato",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 640,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-064",
        "modulo": "procurar_datas",
        "rota": "/procurar-datas",
        "dependencias": [
          "procurar_datas.visualizar",
          "procurar_datas.pesquisar"
        ],
        "regrasPreservadas": "Frente 0 nesta tarefa; preservar equivalência, OSRM/Haversine, mínimos/encomendas/férias, ranking, preços, validade do resultado e pré-agendamento."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "procurar_datas.visualizar",
    "nome": "Consultar endereço e confirmar localização",
    "descricao": "Consultar endereço e confirmar localização",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 650,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-062",
        "modulo": "procurar_datas",
        "rota": "/procurar-datas",
        "dependencias": [],
        "regrasPreservadas": "Frente 0 nesta tarefa; preservar equivalência, OSRM/Haversine, mínimos/encomendas/férias, ranking, preços, validade do resultado e pré-agendamento."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "procurar_datas_auditoria.visualizar",
    "nome": "Ler auditoria de pesquisas",
    "descricao": "Ler auditoria de pesquisas; Consultar consumo e limites",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 660,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-065",
        "modulo": "procurar_datas_auditoria",
        "rota": "/procurar-datas/auditoria",
        "dependencias": [],
        "regrasPreservadas": "Distinguir snapshot salvo, produção à época e recálculo atual; não executar recálculo/motor nesta auditoria."
      },
      {
        "id": "CAP-066",
        "modulo": "procurar_datas_auditoria",
        "rota": "/procurar-datas/auditoria",
        "dependencias": [],
        "regrasPreservadas": "Distinguir snapshot salvo, produção à época e recálculo atual; não executar recálculo/motor nesta auditoria."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "procurar_datas_performance.visualizar",
    "nome": "Consultar indicadores técnicos",
    "descricao": "Consultar indicadores técnicos; Ver economia em tempo",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 670,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-067",
        "modulo": "procurar_datas_performance",
        "rota": "/procurar-datas/performance",
        "dependencias": [],
        "regrasPreservadas": "Não alterar motor nem definir ganho por estimativa; economia em segundos não representa custo financeiro."
      },
      {
        "id": "CAP-068",
        "modulo": "procurar_datas_performance",
        "rota": "/procurar-datas/performance",
        "dependencias": [],
        "regrasPreservadas": "Não alterar motor nem definir ganho por estimativa; economia em segundos não representa custo financeiro."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "promocoes_mes.criar",
    "nome": "Criar promoção",
    "descricao": "Criar promoção",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 680,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-116",
        "modulo": "promocoes_mes",
        "rota": "/promocoes-do-mes",
        "dependencias": [
          "promocoes_mes.visualizar"
        ],
        "regrasPreservadas": "Storage privado, limites10MB/formatos/quantidade, vigência BRT; confirmar drift do release de02/12 antes de migrar."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "promocoes_mes.editar",
    "nome": "Editar promoção e anexos",
    "descricao": "Editar promoção e anexos",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 690,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-117",
        "modulo": "promocoes_mes",
        "rota": "/promocoes-do-mes",
        "dependencias": [
          "promocoes_mes.visualizar"
        ],
        "regrasPreservadas": "Storage privado, limites10MB/formatos/quantidade, vigência BRT; confirmar drift do release de02/12 antes de migrar."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "promocoes_mes.excluir",
    "nome": "Excluir promoção",
    "descricao": "Excluir promoção",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 700,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-118",
        "modulo": "promocoes_mes",
        "rota": "/promocoes-do-mes",
        "dependencias": [
          "promocoes_mes.visualizar"
        ],
        "regrasPreservadas": "Storage privado, limites10MB/formatos/quantidade, vigência BRT; confirmar drift do release de02/12 antes de migrar."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "promocoes_mes.vigentes_visualizar",
    "nome": "Consultar vigentes, abrir promoção, navegar/zoom/baixar anexos privados autorizados",
    "descricao": "Consultar vigentes, abrir promoção, navegar/zoom/baixar anexos privados autorizados",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 710,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-131",
        "modulo": "promocoes_mes_view",
        "rota": "/promocoes-mes/view",
        "dependencias": [],
        "regrasPreservadas": "A página e API admitem qualquer usuário permitido ativo, inclusive sem perfil. Sidebar não substitui esse contrato. Apenas vigentes e URLs privadas; gestão é capacidade distinta. Carga de compatibilidade deve preservar esse acesso, sem conceder nova gestão."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "promocoes_mes.visualizar",
    "nome": "Consultar promoções e arquivos",
    "descricao": "Consultar promoções e arquivos",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 720,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-115",
        "modulo": "promocoes_mes",
        "rota": "/promocoes-do-mes",
        "dependencias": [],
        "regrasPreservadas": "Storage privado, limites10MB/formatos/quantidade, vigência BRT; confirmar drift do release de02/12 antes de migrar."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.agenda_sincronizar",
    "nome": "Reprocessar agenda de OS",
    "descricao": "Reprocessar agenda de OS",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 730,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-090",
        "modulo": "recebimento",
        "rota": "/recebimento/[id]",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Incompleto exige divergência válida; OS/avulso têm chaves próprias; pausas pendentes/manual seguem regra; Sheets não bloqueia fechamento; não alterar cálculos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.cancelar",
    "nome": "Cancelar recebimento na listagem",
    "descricao": "Cancelar recebimento na listagem; Cancelar recebimento",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 740,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-080",
        "modulo": "recebimento",
        "rota": "/recebimento",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Normais/OS/avulsos separados, regras de volumes e deduplicação, importação XML/DF-e, timer e finalização intactos."
      },
      {
        "id": "CAP-089",
        "modulo": "recebimento",
        "rota": "/recebimento/[id]",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Incompleto exige divergência válida; OS/avulso têm chaves próprias; pausas pendentes/manual seguem regra; Sheets não bloqueia fechamento; não alterar cálculos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.categorias_editar",
    "nome": "Configurar classificação por categoria",
    "descricao": "Configurar classificação por categoria",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 750,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-079",
        "modulo": "recebimento",
        "rota": "/recebimento",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Normais/OS/avulsos separados, regras de volumes e deduplicação, importação XML/DF-e, timer e finalização intactos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.conferir",
    "nome": "Conferir volumes normais",
    "descricao": "Conferir volumes normais; Conferir volumes OS e avulsos",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 760,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-082",
        "modulo": "recebimento",
        "rota": "/recebimento/[id]",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Incompleto exige divergência válida; OS/avulso têm chaves próprias; pausas pendentes/manual seguem regra; Sheets não bloqueia fechamento; não alterar cálculos."
      },
      {
        "id": "CAP-083",
        "modulo": "recebimento",
        "rota": "/recebimento/[id]",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Incompleto exige divergência válida; OS/avulso têm chaves próprias; pausas pendentes/manual seguem regra; Sheets não bloqueia fechamento; não alterar cálculos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.criar",
    "nome": "Criar recebimento",
    "descricao": "Criar recebimento",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 770,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-074",
        "modulo": "recebimento",
        "rota": "/recebimento",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Normais/OS/avulsos separados, regras de volumes e deduplicação, importação XML/DF-e, timer e finalização intactos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.divergencias_gerenciar",
    "nome": "Registrar e resolver divergência pendente",
    "descricao": "Registrar e resolver divergência pendente; Registrar ou limpar divergência",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 780,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-077",
        "modulo": "recebimento",
        "rota": "/recebimento",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Normais/OS/avulsos separados, regras de volumes e deduplicação, importação XML/DF-e, timer e finalização intactos."
      },
      {
        "id": "CAP-085",
        "modulo": "recebimento",
        "rota": "/recebimento/[id]",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Incompleto exige divergência válida; OS/avulso têm chaves próprias; pausas pendentes/manual seguem regra; Sheets não bloqueia fechamento; não alterar cálculos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.finalizar",
    "nome": "Finalizar recebimento",
    "descricao": "Finalizar recebimento",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 790,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-088",
        "modulo": "recebimento",
        "rota": "/recebimento/[id]",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Incompleto exige divergência válida; OS/avulso têm chaves próprias; pausas pendentes/manual seguem regra; Sheets não bloqueia fechamento; não alterar cálculos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.metricas_visualizar",
    "nome": "Consultar métricas/categorias",
    "descricao": "Consultar métricas/categorias",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 800,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-078",
        "modulo": "recebimento",
        "rota": "/recebimento",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Normais/OS/avulsos separados, regras de volumes e deduplicação, importação XML/DF-e, timer e finalização intactos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.nfe_importar",
    "nome": "Importar XML ou consultar chave DF-e",
    "descricao": "Importar XML ou consultar chave DF-e",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 810,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-075",
        "modulo": "recebimento",
        "rota": "/recebimento",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Normais/OS/avulsos separados, regras de volumes e deduplicação, importação XML/DF-e, timer e finalização intactos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.notas_visualizar",
    "nome": "Consultar notas e itens",
    "descricao": "Consultar notas e itens",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 820,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-076",
        "modulo": "recebimento",
        "rota": "/recebimento",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Normais/OS/avulsos separados, regras de volumes e deduplicação, importação XML/DF-e, timer e finalização intactos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.sku_editar",
    "nome": "Corrigir local e referências SKU",
    "descricao": "Corrigir local e referências SKU; Editar produto e referências",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 830,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-084",
        "modulo": "recebimento",
        "rota": "/recebimento/[id]",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Incompleto exige divergência válida; OS/avulso têm chaves próprias; pausas pendentes/manual seguem regra; Sheets não bloqueia fechamento; não alterar cálculos."
      },
      {
        "id": "CAP-092",
        "modulo": "recebimento",
        "rota": "/recebimento/produtos",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Não renormalizar códigos/ref ou reinterpretar volumes; preservar confirmação de efeito no recebimento."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.sku_visualizar",
    "nome": "Pesquisar produtos e localização",
    "descricao": "Pesquisar produtos e localização",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 840,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-091",
        "modulo": "recebimento",
        "rota": "/recebimento/produtos",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Não renormalizar códigos/ref ou reinterpretar volumes; preservar confirmação de efeito no recebimento."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.tempo_revisar",
    "nome": "Revisar pausas e informar duração excepcional",
    "descricao": "Revisar pausas e informar duração excepcional",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 850,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-087",
        "modulo": "recebimento",
        "rota": "/recebimento/[id]",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Incompleto exige divergência válida; OS/avulso têm chaves próprias; pausas pendentes/manual seguem regra; Sheets não bloqueia fechamento; não alterar cálculos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.timer_operar",
    "nome": "Pausar e retomar timer",
    "descricao": "Pausar e retomar timer",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 860,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-086",
        "modulo": "recebimento",
        "rota": "/recebimento/[id]",
        "dependencias": [
          "recebimento.visualizar"
        ],
        "regrasPreservadas": "Incompleto exige divergência válida; OS/avulso têm chaves próprias; pausas pendentes/manual seguem regra; Sheets não bloqueia fechamento; não alterar cálculos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "recebimento.visualizar",
    "nome": "Consultar recebimentos e progresso",
    "descricao": "Consultar recebimentos e progresso; Ler detalhe, NFes e categorias",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 870,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-073",
        "modulo": "recebimento",
        "rota": "/recebimento",
        "dependencias": [],
        "regrasPreservadas": "Normais/OS/avulsos separados, regras de volumes e deduplicação, importação XML/DF-e, timer e finalização intactos."
      },
      {
        "id": "CAP-081",
        "modulo": "recebimento",
        "rota": "/recebimento/[id]",
        "dependencias": [],
        "regrasPreservadas": "Incompleto exige divergência válida; OS/avulso têm chaves próprias; pausas pendentes/manual seguem regra; Sheets não bloqueia fechamento; não alterar cálculos."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "superadmin_usuarios.visualizar",
    "nome": "Consultar usuários e seus vínculos",
    "descricao": "Consultar usuários e seus vínculos",
    "categoria": "consulta",
    "sensibilidade": "normal",
    "ordem": 880,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-119",
        "modulo": "superadmin_usuarios",
        "rota": "/superadmin",
        "dependencias": [],
        "regrasPreservadas": "Protegidos, autoalteração, superadmin-alvo, perfil atribuível e unidades válidas preservados. Não habilitar cadastro de perfil inexistente por esta proposta."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "usuarios.criar",
    "nome": "Adicionar usuário e convite",
    "descricao": "Adicionar usuário e convite",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 890,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-120",
        "modulo": "superadmin_usuarios",
        "rota": "/superadmin",
        "dependencias": [
          "superadmin_usuarios.visualizar"
        ],
        "regrasPreservadas": "Protegidos, autoalteração, superadmin-alvo, perfil atribuível e unidades válidas preservados. Não habilitar cadastro de perfil inexistente por esta proposta."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "usuarios.perfil_atribuir",
    "nome": "Atribuir ou remover perfil",
    "descricao": "Atribuir ou remover perfil",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 900,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-122",
        "modulo": "superadmin_usuarios",
        "rota": "/superadmin",
        "dependencias": [
          "superadmin_usuarios.visualizar"
        ],
        "regrasPreservadas": "Protegidos, autoalteração, superadmin-alvo, perfil atribuível e unidades válidas preservados. Não habilitar cadastro de perfil inexistente por esta proposta."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "usuarios.status_alterar",
    "nome": "Bloquear ou desbloquear usuário",
    "descricao": "Bloquear ou desbloquear usuário",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 910,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-121",
        "modulo": "superadmin_usuarios",
        "rota": "/superadmin",
        "dependencias": [
          "superadmin_usuarios.visualizar"
        ],
        "regrasPreservadas": "Protegidos, autoalteração, superadmin-alvo, perfil atribuível e unidades válidas preservados. Não habilitar cadastro de perfil inexistente por esta proposta."
      }
    ],
    "pendencias": []
  },
  {
    "chave": "usuarios.unidades_atribuir",
    "nome": "Definir unidades de usuário",
    "descricao": "Definir unidades de usuário",
    "categoria": "acao",
    "sensibilidade": "normal",
    "ordem": 920,
    "estadoMigracao": "legado",
    "entradas": [
      {
        "id": "CAP-123",
        "modulo": "superadmin_usuarios",
        "rota": "/superadmin",
        "dependencias": [
          "superadmin_usuarios.visualizar"
        ],
        "regrasPreservadas": "Protegidos, autoalteração, superadmin-alvo, perfil atribuível e unidades válidas preservados. Não habilitar cadastro de perfil inexistente por esta proposta."
      }
    ],
    "pendencias": []
  }
] as const

// 2. Fluxos técnicos do inventário sem checkbox de negócio.
export const CONTROLES_ESPECIFICOS = [
  {
    "id": "CAP-001",
    "rota": "/",
    "descricao": "Encaminhar a entrada raiz para a página inicial.",
    "controle": "Manter fallback neutro /inicio.",
    "pendencia": null
  },
  {
    "id": "CAP-002",
    "rota": "/inicio",
    "descricao": "Exibir navegação e orientação conforme os acessos existentes.",
    "controle": "Sem perfil não implica bloquear /inicio; não redirecionar para dashboard.",
    "pendencia": null
  },
  {
    "id": "CAP-003",
    "rota": "/acesso-negado",
    "descricao": "Exibir mensagem e permitir retorno seguro.",
    "controle": "Não carregar dados da página negada.",
    "pendencia": null
  },
  {
    "id": "CAP-004",
    "rota": "/fora-do-horario",
    "descricao": "Explicar indisponibilidade por horário.",
    "controle": "Manter motivo distinto de falta de módulo.",
    "pendencia": null
  },
  {
    "id": "CAP-005",
    "rota": "/login",
    "descricao": "Iniciar OAuth e tratar retorno de autenticação.",
    "controle": "Preservar autorização operacional depois do Auth; sem permissão de perfil para entrar.",
    "pendencia": null
  },
  {
    "id": "CAP-006",
    "rota": "/agente",
    "descricao": "Preservar a separação entre teste técnico e login operacional.",
    "controle": "Não habilitar bootstrap em PROD nem conceder via perfil.",
    "pendencia": null
  },
  {
    "id": "CAP-007",
    "rota": "/convite/[token]",
    "descricao": "Confirmar token e seguir para definição de senha.",
    "controle": "Não exportar tokens; preservar validação/uso único.",
    "pendencia": null
  },
  {
    "id": "CAP-008",
    "rota": "/definir-senha",
    "descricao": "Validar convite e cadastrar senha da identidade corrente.",
    "controle": "Preservar verificações Auth; reenvio não vira permissão pública.",
    "pendencia": null
  },
  {
    "id": "CAP-009",
    "rota": "/definir-senha",
    "descricao": "Chamar fluxo existente sujeito ao guard administrativo; não ampliar acesso.",
    "controle": "Preservar verificações Auth; reenvio não vira permissão pública.",
    "pendencia": null
  },
  {
    "id": "CAP-010",
    "rota": "/recuperar-senha",
    "descricao": "Enviar pedido de recuperação de credencial pelo fluxo existente.",
    "controle": "Não transformar recuperação de identidade em direito de perfil.",
    "pendencia": null
  },
  {
    "id": "CAP-011",
    "rota": "/resetar-senha",
    "descricao": "Atualizar credencial após recuperação.",
    "controle": "Não registrar senhas nem tornar perfil requisito de recuperação.",
    "pendencia": null
  },
  {
    "id": "CAP-072",
    "rota": "/procurar-datas/dev-v2",
    "descricao": "Laboratório exclusivo DEV/Preview controlado, separado das capacidades operacionais (D-026).",
    "controle": "Não conceder por perfil; não promover equivalência por testes sintéticos; testes não foram disparados por UI.",
    "pendencia": "",
    "decisao": "D-026"
  },
  {
    "id": "CAP-124",
    "rota": "/superadmin",
    "descricao": "Continua superadmin-only; não oferecer delegação funcional sem aprovação específica.",
    "controle": "Protegidos, autoalteração, superadmin-alvo, perfil atribuível e unidades válidas preservados. Não habilitar cadastro de perfil inexistente por esta proposta.",
    "pendencia": null
  },
  {
    "id": "CAP-125",
    "rota": "/superadmin",
    "descricao": "Superadmin-only; futura implementação ganha transação, versão e auditoria, não delegação.",
    "controle": "Protegidos, autoalteração, superadmin-alvo, perfil atribuível e unidades válidas preservados. Não habilitar cadastro de perfil inexistente por esta proposta.",
    "pendencia": null
  },
  {
    "id": "CAP-126",
    "rota": "/superadmin",
    "descricao": "Superadmin-only, três faixas existentes; janela individual segue inativa semanticamente.",
    "controle": "Protegidos, autoalteração, superadmin-alvo, perfil atribuível e unidades válidas preservados. Não habilitar cadastro de perfil inexistente por esta proposta.",
    "pendencia": null
  },
  {
    "id": "CAP-127",
    "rota": "/superadmin",
    "descricao": "Superadmin-only, filtro e limite100 atuais; auditoria de permissões é outra tabela.",
    "controle": "Protegidos, autoalteração, superadmin-alvo, perfil atribuível e unidades válidas preservados. Não habilitar cadastro de perfil inexistente por esta proposta.",
    "pendencia": null
  },
  {
    "id": "CAP-128",
    "rota": "/design-system",
    "descricao": "Preservar laboratório administrativo e dados demonstrativos.",
    "controle": "Manter superadmin e decisões DS; não criar permissão por demonstração.",
    "pendencia": "",
    "decisao": "D-026"
  },
  {
    "id": "CAP-129",
    "rota": "/preview-pv-batido",
    "descricao": "Executar demonstração local sem gravar atendimento.",
    "controle": "Exclusivo DEV/Preview controlado (D-026); não confundir demonstração com venda validada.",
    "pendencia": "",
    "decisao": "D-026"
  },
  {
    "id": "CAP-130",
    "rota": "/atendimento-presencial/prancheta/teste-produtos-essenciais",
    "descricao": "Simular estado local com exemplos controlados.",
    "controle": "Não usar demonstração para provar integração/SQL real.",
    "pendencia": "",
    "decisao": "D-026"
  }
] as const
