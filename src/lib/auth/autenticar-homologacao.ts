export async function autenticarHomologacao(
  autenticar: (credenciais: { email: string; password: string }) => PromiseLike<{ error: unknown }>,
  email: string,
  senha: string,
): Promise<boolean> {
  const { error } = await autenticar({ email: email.trim(), password: senha })
  return !error
}
