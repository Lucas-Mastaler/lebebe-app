'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { autenticarHomologacao } from '@/lib/auth/autenticar-homologacao'

export default function Formulario() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  async function entrar(event: React.FormEvent) {
    event.preventDefault()
    setOcupado(true)
    setErro('')
    try {
      const auth = createClient().auth
      const autenticado = await autenticarHomologacao(credenciais => auth.signInWithPassword(credenciais), email, senha)
      if (!autenticado) {
        setErro('Não foi possível entrar. Confira os dados de acesso.')
        return
      }
      window.location.assign('/inicio')
    } catch {
      setErro('Não foi possível conectar. Tente novamente.')
    } finally {
      setSenha('')
      setOcupado(false)
    }
  }
  return <main className="mx-auto max-w-md p-8"><h1 className="text-xl font-semibold">Homologação DEV</h1><form onSubmit={entrar} className="mt-6 flex flex-col gap-4"><label>E-mail<input required type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} className="block w-full rounded border p-2" /></label><label>Senha<input required type="password" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} className="block w-full rounded border p-2" /></label>{erro && <p role="alert">{erro}</p>}<button disabled={ocupado} className="rounded bg-black p-2 text-white">{ocupado ? 'Entrando...' : 'Entrar'}</button></form></main>
}
