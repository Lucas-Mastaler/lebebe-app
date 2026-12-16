-- Somente metadado da rota existente; permissões e contrato de acesso preservados.
UPDATE public.app_modulos
SET rota_base = '/promocoes-do-mes/view'
WHERE chave = 'promocoes_mes_view'
  AND rota_base = '/promocoes-mes/view';
