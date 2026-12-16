import { connection } from 'next/server'
import { periodoDe } from '@/components/login-cena/periodo'
import { PageClient } from './PageClient'

export default async function LoginPage() {
  // Renderiza a cada acesso: a cena e a saudação dependem do horário.
  await connection()
  return <PageClient periodoInicial={periodoDe(new Date())} />
}
