import type { ComponentProps } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'

// Extensão visual local: o controle legado usa o mesmo ícone para checked/mixed.
// Mantemos a semântica Radix e distinguimos o parcial por um traço explícito.
export function CheckboxCapacidade({ className, ...props }: ComponentProps<typeof Checkbox>) {
  return <Checkbox {...props} className={cn("relative inline-flex items-center justify-center rounded border-slate-300 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-white data-[state=indeterminate]:border-primary/40 data-[state=indeterminate]:bg-primary/10 data-[state=indeterminate]:[&_svg]:hidden data-[state=indeterminate]:after:absolute data-[state=indeterminate]:after:h-0.5 data-[state=indeterminate]:after:w-2 data-[state=indeterminate]:after:bg-primary", className)} />
}
