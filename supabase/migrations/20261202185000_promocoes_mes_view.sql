INSERT INTO public.app_modulos (chave, nome, descricao, rota_base, categoria, publico, somente_superadmin, ativo, ordem)
VALUES ('promocoes_mes_view', 'Promoção do mês - Visualização', 'Consulta de promoções vigentes para usuários autenticados', '/promocoes-mes/view', 'interno', false, false, true, 69)
ON CONFLICT (chave) DO NOTHING;
