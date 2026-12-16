import { notFound } from 'next/navigation'
import { loginHomologacaoDisponivel } from '@/lib/auth/login-homologacao'
import Formulario from './formulario'

export const dynamic = 'force-dynamic'
export default function PaginaHomologacao() {
  if (!loginHomologacaoDisponivel()) notFound()
  return <Formulario />
}
