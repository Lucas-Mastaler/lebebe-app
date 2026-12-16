"""PG17.12 descartável, network none: fixtures Auth/clock, zero rede externa.

Requer container próprio lebebe-r04-d030-pg previamente criado. Não cria,
reseta ou restaura projetos Supabase e nunca usa env/credenciais reais.
"""
import datetime
import json
import pathlib
import re
import subprocess
import time

CONTAINER = "lebebe-r04-d030-pg"
DATABASE = "r04_aux_" + datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d%H%M%S")
info = json.loads(subprocess.check_output(["docker", "inspect", CONTAINER], text=True))[0]
assert info["HostConfig"]["NetworkMode"] == "none" and not info["Mounts"]
assert info["Config"]["Image"] == "public.ecr.aws/supabase/postgres:17.12.0.002"


def call(query, database=DATABASE, check=True):
    result = subprocess.run(["docker", "exec", "-i", CONTAINER, "psql", "-h", "/var/run/postgresql", "-U", "postgres", "-d", database, "-Atq", "-v", "ON_ERROR_STOP=1"], input=query, text=True, encoding="utf-8", capture_output=True)
    if check and result.returncode:
        raise RuntimeError(result.stderr)
    return result


def sql(query, database=DATABASE):
    return call(query, database).stdout.strip()


sql("create database " + DATABASE + " template template0;", "postgres")
fixture = subprocess.check_output(["node", "scripts/permissoes/fixture-auxiliares-continuados.mjs", "--emit-fixture"], text=True, encoding="utf-8")
fixture = re.sub(r"\bcreate role (?:anon|authenticated|service_role)[^;]*;", "", fixture, flags=re.I)
sql(fixture)
uid = lambda n: f"00000000-0000-4000-8000-{n:012}"
rec, item, context, command = uid(6), uid(7), uid(8), uid(9)
claims = json.dumps(dict(role="authenticated", sub=uid(2), session_id=uid(3), email="ator@example.invalid", exp=2208988800))
settings = f"select set_config('fixture.agora','2026-12-09T21:00:00Z',true);select set_config('laboratorio.matic','true',true);select set_config('request.jwt.claims','{claims}',true);set role authenticated;"
sql(f"begin;select set_config('fixture.agora','2026-12-09T20:59:59Z',true);select set_config('laboratorio.matic','true',true);select set_config('request.jwt.claims','{claims}',true);update recebimento_continuidade_privado.configuracao set habilitado=true;set role authenticated;select public.conferir_delta_recebimento_com_continuidade('{context}','{command}','{rec}','{item}',1,1);commit;")
sql(f"update public.recebimentos set timer_rodando=true,timer_segundos_totais=120,timer_ultima_acao='2026-12-09T20:40Z',ultima_atividade_conferencia='2026-12-09T20:40Z'where id='{rec}';")


def spawn(query):
    process = subprocess.Popen(["docker", "exec", "-i", CONTAINER, "psql", "-h", "/var/run/postgresql", "-U", "postgres", "-d", DATABASE, "-Atq", "-v", "ON_ERROR_STOP=1"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8")
    process.stdin.write(query)
    process.stdin.close()
    return process


def result(process):
    output, error = process.stdout.read(), process.stderr.read()
    assert process.wait(timeout=10) == 0, error
    return output


a = spawn(f"set application_name='r04_aux_reset_a';begin;{settings}select public.editar_recebimento_item_com_continuidade('{rec}','{item}','{{\"volumes_por_item\":2}}');select pg_sleep(2);commit;")
time.sleep(0.3)
b = spawn(f"set application_name='r04_aux_os_b';begin;{settings}select public.salvar_recebimento_os_com_continuidade('{rec}','1234','{{\"volumes_recebidos\":1,\"volumes_previstos\":3,\"atualizado_em_esperado\":null}}');commit;")
samples = []
for _ in range(3):
    samples.append(int(sql("select count(*) from pg_stat_activity where application_name='r04_aux_os_b' and cardinality(pg_blocking_pids(pid))>0")))
    time.sleep(0.05)
result(a)
result(b)
assert max(samples) == 1, samples
state = json.loads(sql(f"select json_build_object('vpi',(select volumes_por_item from public.recebimento_itens where id='{item}'),'received',(select volumes_recebidos_total from public.recebimento_itens where id='{item}'),'os',(select volumes_recebidos from public.recebimento_os where recebimento_id='{rec}'and os_numero='1234'),'aux_caps',(select count(*)from recebimento_fronteira_privado.auxiliares_tx),'reset_caps',(select count(*)from recebimento_escritas_privado.resets),'contexts',(select count(*)from recebimento_continuidade_privado.operacoes),'commands',(select count(*)from recebimento_continuidade_privado.comandos))"))
assert state == dict(vpi=2, received=0, os=1, aux_caps=0, reset_caps=0, contexts=1, commands=1), state


def snapshot():
    tables = ["public.recebimentos", "public.recebimento_itens", "public.recebimento_item_volumes", "public.recebimento_os", "public.recebimento_pausas", "recebimento_continuidade_privado.operacoes", "recebimento_continuidade_privado.comandos", "recebimento_continuidade_privado.auditoria", "recebimento_fronteira_privado.auxiliares_tx", "recebimento_escritas_privado.resets"]
    return {table: sql(f"select coalesce(jsonb_agg(to_jsonb(x)order by to_jsonb(x)::text),'[]')from {table} x") for table in tables}


before = snapshot()
sql("create function public.ignorar_aux()returns trigger language plpgsql as $$begin return null;end$$;create trigger zzz_ignorar_aux before update on public.recebimento_itens for each row execute function public.ignorar_aux();")
negative = call(f"begin;{settings}select public.editar_recebimento_item_com_continuidade('{rec}','{item}','{{\"volumes_por_item\":3}}');commit;", check=False)
assert negative.returncode and "item_nao_confirmado" in negative.stderr, negative.stderr
assert snapshot() == before
sql("drop trigger zzz_ignorar_aux on public.recebimento_itens;")

# Outra sessão real do fixture não herda a operação, mesmo com mesmo usuário.
sql(f"insert into auth.sessions values('{uid(61)}','{uid(2)}',null)")
other = settings.replace(uid(3), uid(61))
negative = call(f"begin;{other}select public.verificar_inatividade_recebimento_com_continuidade('{rec}');commit;", check=False)
assert negative.returncode and "continuidade_da_entidade_nao_confirmada" in negative.stderr, negative.stderr
assert snapshot() == before

# Recuperação deixa schema aditivo, desliga somente piloto e usa caller antigo.
sql("update recebimento_continuidade_privado.configuracao set habilitado=false")
negative = call(f"begin;{settings}select public.recalcular_recebimento_com_continuidade('{rec}');commit;", check=False)
assert negative.returncode and "piloto_desligado" in negative.stderr, negative.stderr
sql(f"begin;{settings}select public.recalcular_recebimento_atomico('{rec}');commit;")

proof = dict(server=sql("select version()"), cases=[dict(case="reset_continuado_concorrente_os", blocking_samples=samples, final=state), dict(case="RETURN_NULL_item", result="rollback integral em dez conjuntos"), dict(case="outra_sessao", result="negada sem mutacao"), dict(case="recuperacao_OFF", result="wrapper503 e caller antigo preservado")], external_calls=0, auth="fixtures; não Supabase Auth", container="network none/sem portas/mounts")
pathlib.Path(".env.r04-aux-native.json").write_text(json.dumps(proof, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(proof, ensure_ascii=False))
