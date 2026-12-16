"""Corridas reais PG17.12 em bancos novos, Auth/clock fixtures, zero externo."""
import datetime
import json
import pathlib
import re
import subprocess
import time

CONTAINER = "lebebe-r04-d030-pg"
PREFIX = "r04_cancel_" + datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S")
info = json.loads(subprocess.check_output(["docker", "inspect", CONTAINER], text=True))[0]
assert info["HostConfig"]["NetworkMode"] == "none" and not info["Mounts"]
assert info["Config"]["Image"] == "public.ecr.aws/supabase/postgres:17.12.0.002"
fixture = subprocess.check_output(["node", "scripts/permissoes/fixture-cancelamento-continuado.mjs", "--emit-fixture"], text=True, encoding="utf-8")
fixture = re.sub(r"\bcreate role (?:anon|authenticated|service_role)[^;]*;", "", fixture, flags=re.I)
uid = lambda n: f"00000000-0000-4000-8000-{n:012}"
rec, item, context, command = uid(6), uid(7), uid(8), uid(9)
claims = json.dumps(dict(role="authenticated", sub=uid(2), session_id=uid(3), email="ator@example.invalid", exp=2208988800))
settings = f"select set_config('fixture.agora','2026-12-09T21:00:00Z',true);select set_config('laboratorio.matic','true',true);select set_config('request.jwt.claims','{claims}',true);set role authenticated;"


def args(database):
    return ["docker", "exec", "-i", CONTAINER, "psql", "-h", "/var/run/postgresql", "-U", "postgres", "-d", database, "-Atq", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose"]


def call(database, query, check=True):
    result = subprocess.run(args(database), input=query, text=True, encoding="utf-8", capture_output=True)
    if check and result.returncode:
        raise RuntimeError(result.stderr)
    return result


def sql(database, query):
    return call(database, query).stdout.strip()


def setup(suffix):
    database = PREFIX + suffix
    sql("postgres", "create database " + database + " template template0;")
    sql(database, fixture)
    sql(database, f"begin;select set_config('fixture.agora','2026-12-09T20:59:59Z',true);select set_config('laboratorio.matic','true',true);select set_config('request.jwt.claims','{claims}',true);update recebimento_continuidade_privado.configuracao set habilitado=true;set role authenticated;select public.conferir_delta_recebimento_com_continuidade('{context}','{command}','{rec}','{item}',1,1);commit;")
    return database


def spawn(database, query):
    process = subprocess.Popen(args(database), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8")
    process.stdin.write(query)
    process.stdin.close()
    return process


def finish(process):
    output, error = process.stdout.read(), process.stderr.read()
    return process.wait(timeout=10), output, error


def finalization(database):
    keys = ["recebimento", "links", "itens", "mapeamento_os", "volumes", "os", "classificacao_itens", "classificacao_sku", "pausas", "aprendizado", "divergencias", "codigos_divergencias", "nfes", "totais"]
    expression = "jsonb_build_object(" + ",".join(f"'{key}',public.ler_dados_finalizacao_recebimento('{rec}','{key}'," + (f"'{item}'" if key == "volumes" else "null") + ")" for key in keys) + ")"
    data = sql(database, "begin;" + settings + "select " + expression + ";rollback;").splitlines()[-1]
    snapshot = json.dumps(json.loads(data)).replace("'", "''")
    return f"select public.finalizar_recebimento_com_continuidade('{rec}','2026-12-09T21:00Z',120,false,null,null,null,'{snapshot}'::jsonb,null);"


def state(database):
    return json.loads(sql(database, f"select json_build_object('status',(select status from public.recebimentos where id='{rec}'),'fim',(select data_fim from public.recebimentos where id='{rec}'),'final_receipts',(select count(*)from recebimento_fronteira_privado.finalizacoes),'cancel_receipts',(select count(*)from recebimento_fronteira_privado.cancelamentos),'cancel_caps',(select count(*)from recebimento_fronteira_privado.cancelamentos_tx),'final_caps',(select count(*)from recebimento_fronteira_privado.finalizacoes_tx),'closed_contexts',(select count(*)from recebimento_continuidade_privado.operacoes where encerrado_em is not null),'closing_audits',(select count(*)from recebimento_continuidade_privado.auditoria where acao='contexto_encerrado'),'outbox',(select count(*)from recebimento_integracoes_privado.entregas))"))


proof = dict(server=sql("postgres", "select version()"), cases=[], external_calls=0, auth="fixtures; não Supabase Auth", container="network none/sem portas/mounts")
cancel_sql = f"select public.cancelar_recebimento_com_continuidade('{rec}');"
for winner in ["final", "cancel"]:
    database = setup("_" + winner)
    final_sql = finalization(database)
    first, second = (final_sql, cancel_sql) if winner == "final" else (cancel_sql, final_sql)
    a = spawn(database, "set application_name='r04_cancel_race_a';begin;" + settings + first + "select pg_sleep(2);commit;")
    time.sleep(0.3)
    b = spawn(database, "set application_name='r04_cancel_race_b';begin;" + settings + second + "commit;")
    samples = []
    for _ in range(3):
        samples.append(int(sql(database, "select count(*)from pg_stat_activity where application_name='r04_cancel_race_b'and cardinality(pg_blocking_pids(pid))>0")))
        time.sleep(0.05)
    code_a, _, error_a = finish(a)
    code_b, _, error_b = finish(b)
    assert code_a == 0, error_a
    assert code_b != 0 and "PT409" in error_b, error_b
    assert max(samples) == 1, samples
    actual = state(database)
    assert actual["status"] == ("fechado" if winner == "final" else "cancelado"), actual
    assert actual["final_receipts"] == int(winner == "final") and actual["cancel_receipts"] == int(winner == "cancel"), actual
    assert actual["cancel_caps"] == actual["final_caps"] == 0 and actual["closed_contexts"] == actual["closing_audits"] == 1, actual
    assert actual["outbox"] == (3 if winner == "final" else 0), actual
    proof["cases"].append(dict(case="corrida_vencedor_" + winner, blocking_samples=samples, final=actual, loser="PT409 sem efeitos"))
    if winner == "cancel":
        before = state(database)
        replay = sql(database, "begin;" + settings + cancel_sql + "commit;")
        get = sql(database, "begin;" + settings + f"select public.consultar_cancelamento_recebimento('{rec}');commit;")
        assert json.loads(replay.splitlines()[-1]) == dict(status="cancelado", efeito_novo=False), replay
        assert json.loads(get.splitlines()[-1])["confirmado"] is True, get
        assert state(database) == before
        proof["cases"].append(dict(case="resposta_perdida_cancel", result="getter próprio confirmado e replay sem efeito novo"))

database = setup("_rollback")
before = state(database)
sql(database, "create function public.null_cancel_receipt()returns trigger language plpgsql as $$begin return null;end$$;create trigger zzz_null_cancel_receipt before insert on recebimento_fronteira_privado.cancelamentos for each row execute function public.null_cancel_receipt();")
negative = call(database, "begin;" + settings + cancel_sql + "commit;", check=False)
assert negative.returncode and "PT409" in negative.stderr, negative.stderr
assert state(database) == before
proof["cases"].append(dict(case="RETURN_NULL_recibo", result="COMMIT PT409 e rollback status/recibo/contexto/auditoria"))
pathlib.Path(".env.r04-cancel-native.json").write_text(json.dumps(proof, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(proof, ensure_ascii=False))
